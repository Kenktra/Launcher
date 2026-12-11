/**
 * Time-driven hover wave engine.
 *
 * A wave is born at the centre of the hovered game card. It expands until it
 * covers the viewport, and retracts from its current progress when the pointer
 * really leaves every game card (a short grace period avoids reversing when the
 * pointer only travels from one card to the next).
 *
 * The engine owns timing, ordering, pointer tracking and palette loading. The
 * React layer only draws each wave; no React render happens per frame.
 */

import { loadHoverTheme, peekHoverTheme, type HoverTheme } from './hoverTheme';
import { DEFAULT_THEME_WAVE_CONFIG, type ThemeWaveConfig } from './waveConfig';

export type WaveConfig = ThemeWaveConfig;

export type WavePhase = 'expanding' | 'retracting';

export interface WaveDescriptor {
  id: number;
  /** Hover sequence: the latest hover always paints above the previous ones. */
  order: number;
  center: { x: number; y: number };
  seed: number;
  theme: HoverTheme;
  startedAt: number;
  durationMs: number;
  maxRadius: number;
  irregularity: number;
  rimOpacity: number;
  phase: WavePhase;
  holdProgress: number;
  retractStart: number;
  retractDurationMs: number;
}

export interface HoverInput {
  rect: { left: number; top: number; width: number; height: number };
  coverUrl: string;
  title: string;
}

export const DEFAULT_WAVE_CONFIG: WaveConfig = { ...DEFAULT_THEME_WAVE_CONFIG };

const clamp = (value: number, min = 0, max = 1): number =>
  Math.min(max, Math.max(min, value));

const easeInOutCubic = (t: number): number => {
  const x = clamp(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
};

export function waveProgress(wave: WaveDescriptor, now: number): number {
  if (wave.phase === 'retracting') {
    const t = clamp((now - wave.retractStart) / Math.max(1, wave.retractDurationMs));
    return wave.holdProgress * (1 - easeInOutCubic(t));
  }
  // Constant, time-based propagation: the front stays visible during almost
  // the whole configured duration instead of snapping across the viewport.
  return clamp((now - wave.startedAt) / Math.max(1, wave.durationMs));
}

function hashSeed(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) % 100000;
}

class ThemeWaveEngine {
  private waves: WaveDescriptor[] = [];
  private snapshot: WaveDescriptor[] = [];
  private listeners = new Set<() => void>();
  private config: WaveConfig = { ...DEFAULT_WAVE_CONFIG };
  private attached = false;
  private pointerOverCard = false;
  private hoverSeq = 0;
  private leaveTimer: number | null = null;
  private pruneTimer: number | null = null;
  private suppressHoverUntil = 0;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = (): WaveDescriptor[] => this.snapshot;

  getConfig = (): WaveConfig => this.config;

  configure(config: Partial<WaveConfig>): void {
    this.config = {
      durationMs: clamp(config.durationMs ?? this.config.durationMs, 500, 3200),
      edgeIrregularity: clamp(
        config.edgeIrregularity ?? this.config.edgeIrregularity,
        0,
        1,
      ),
      rimOpacity: clamp(config.rimOpacity ?? this.config.rimOpacity, 0, 1),
    };
  }

  attach(): void {
    if (this.attached || typeof window === 'undefined') return;
    this.attached = true;
    window.addEventListener('pointermove', this.handlePointerMove, { passive: true });
    window.addEventListener('scroll', this.handleScroll, { passive: true, capture: true });
    document.addEventListener('pointerleave', this.handleDocumentLeave);
    window.addEventListener('blur', this.handleWindowBlur);
    this.pruneTimer = window.setInterval(() => this.prune(), 110);
  }

  detach(): void {
    if (!this.attached || typeof window === 'undefined') return;
    this.attached = false;
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('scroll', this.handleScroll, { capture: true });
    document.removeEventListener('pointerleave', this.handleDocumentLeave);
    window.removeEventListener('blur', this.handleWindowBlur);
    this.clearLeaveTimer();
    if (this.pruneTimer !== null) {
      window.clearInterval(this.pruneTimer);
      this.pruneTimer = null;
    }
    this.waves = [];
    this.emit();
  }

  beginCardHover(input: HoverInput): void {
    if (typeof window === 'undefined') return;
    // A card can slide under a still pointer while the page scrolls. Do not
    // start a wave from a card that the user did not intentionally hover.
    if (performance.now() < this.suppressHoverUntil) return;
    this.pointerOverCard = true;
    this.clearLeaveTimer();

    const order = ++this.hoverSeq;
    const center = {
      x: input.rect.left + input.rect.width / 2,
      y: input.rect.top + input.rect.height / 2,
    };

    const ready = peekHoverTheme(input.coverUrl, input.title);
    if (ready) {
      this.pushWave(order, center, ready, input.title);
      return;
    }

    void loadHoverTheme(input.coverUrl, input.title).then((theme) => {
      // Skip stale resolves (pointer moved to another card or left the cards).
      if (order === this.hoverSeq && this.pointerOverCard) {
        this.pushWave(order, center, theme, input.title);
      }
    });
  }

  /** Reverse every active wave from its current extent, without a reset. */
  retractAll(): void {
    const now = performance.now();
    let changed = false;
    const next = this.waves.map((wave) => {
      if (wave.phase === 'retracting') return wave;
      changed = true;
      return {
        ...wave,
        phase: 'retracting' as const,
        holdProgress: waveProgress(wave, now),
        retractStart: now,
        retractDurationMs: Math.max(360, Math.min(880, wave.durationMs * 0.55)),
      };
    });
    if (changed) {
      this.waves = next;
      this.emit();
    }
  }

  /** Called by a finishing renderer; safe to call at any time. */
  pruneNow(): void {
    this.prune();
  }

  private pushWave(
    order: number,
    center: { x: number; y: number },
    theme: HoverTheme,
    title: string,
  ): void {
    if (typeof window === 'undefined') return;
    const width = window.innerWidth;
    const height = window.innerHeight;
    const maxRadius =
      Math.max(
        Math.hypot(center.x, center.y),
        Math.hypot(width - center.x, center.y),
        Math.hypot(center.x, height - center.y),
        Math.hypot(width - center.x, height - center.y),
      ) + 140;

    const reduceMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const configuredDuration = clamp(this.config.durationMs, 500, 3200);
    const durationMs = reduceMotion ? Math.min(320, configuredDuration) : configuredDuration;

    const wave: WaveDescriptor = {
      id: order,
      order,
      center,
      seed: 0.5 + hashSeed(theme.key + title) / 25000,
      theme,
      startedAt: performance.now(),
      durationMs,
      maxRadius,
      irregularity: this.config.edgeIrregularity,
      rimOpacity: this.config.rimOpacity,
      phase: 'expanding',
      holdProgress: 1,
      retractStart: 0,
      retractDurationMs: Math.max(360, Math.min(880, durationMs * 0.55)),
    };

    this.waves = [...this.waves, wave].sort((a, b) => a.order - b.order);
    this.emit();
  }

  private prune(): void {
    const now = performance.now();
    const next = this.waves.filter(
      (wave) =>
        !(
          wave.phase === 'retracting' &&
          now >= wave.retractStart + wave.retractDurationMs + 40
        ),
    );
    if (next.length !== this.waves.length) {
      this.waves = next;
      this.emit();
    }
  }

  private scheduleLeave(delay = 95): void {
    this.clearLeaveTimer();
    this.leaveTimer = window.setTimeout(() => {
      this.leaveTimer = null;
      if (!this.pointerOverCard) {
        this.retractAll();
      }
    }, delay);
  }

  private clearLeaveTimer(): void {
    if (this.leaveTimer !== null) {
      window.clearTimeout(this.leaveTimer);
      this.leaveTimer = null;
    }
  }

  private handlePointerMove = (event: PointerEvent): void => {
    const target = event.target;
    const overCard =
      target instanceof Element && Boolean(target.closest('[data-game-card]'));
    if (overCard) {
      this.pointerOverCard = true;
      this.clearLeaveTimer();
      return;
    }
    if (this.pointerOverCard) {
      this.pointerOverCard = false;
      this.scheduleLeave();
    }
  };

  private handleDocumentLeave = (): void => {
    this.pointerOverCard = false;
    this.clearLeaveTimer();
    this.retractAll();
  };

  private handleWindowBlur = (): void => {
    this.pointerOverCard = false;
    this.clearLeaveTimer();
    this.retractAll();
  };

  private handleScroll = (): void => {
    // A scroll moves the cards under a stationary pointer: do not start a new
    // wave from a stale centre, but let an active wave finish normally.
    this.suppressHoverUntil = performance.now() + 220;
  };

  private emit(): void {
    this.snapshot = this.waves.slice();
    for (const listener of this.listeners) {
      listener();
    }
  }
}

export const themeWaveEngine = new ThemeWaveEngine();
export { easeInOutCubic };
