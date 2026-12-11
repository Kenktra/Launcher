import { buildWaveTheme, type WaveTheme } from './palette';
import type { Palette } from '../types';

/**
 * Moteur temporel de l'onde de survol.
 *
 * Une onde naît au centre de la carte survolée, s'étend jusqu'aux coins de
 * l'écran, puis se rétracte quand le pointeur quitte réellement toutes les
 * cartes (un court délai évite de reculer lors d'un passage carte A → carte B).
 *
 * Le moteur possède le temps, l'ordre, le suivi du pointeur et la palette.
 * La couche React ne dessine que l'état courant : aucun rendu React par frame.
 */

export type WavePhase = 'expanding' | 'retracting';
export type WaveEdgeMode = 'fade' | 'pixels';
export type WaveExitMode = 'shrink' | 'fade' | 'pointer' | 'wipe';

export interface WaveConfig {
  /** Temps de propagation du centre de la carte au coin le plus lointain. */
  durationMs: number;
  /** 0..1 irrégularité organique du contour. */
  edgeIrregularity: number;
  /** 0..1 douceur de la progression (0 = linéaire, 1 = très lissée). */
  fluidity: number;
  /** 0..1 visibilité du liseré translucide. */
  rimOpacity: number;
  edgeMode: WaveEdgeMode;
  exitMode: WaveExitMode;
  reducedMotion: boolean;
}

export const DEFAULT_WAVE_CONFIG: WaveConfig = {
  durationMs: 900,
  edgeIrregularity: 0.38,
  fluidity: 0.65,
  rimOpacity: 0.55,
  edgeMode: 'fade',
  exitMode: 'shrink',
  reducedMotion: false,
};

export interface WaveRectInput {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface WaveDescriptor {
  id: number;
  order: number;
  seed: number;
  center: { x: number; y: number };
  exitPoint?: { x: number; y: number };
  theme: WaveTheme;
  startedAt: number;
  durationMs: number;
  maxRadius: number;
  irregularity: number;
  rimOpacity: number;
  edgeMode: WaveEdgeMode;
  exitMode: WaveExitMode;
  fluidity: number;
  phase: WavePhase;
  holdProgress: number;
  retractStart: number;
  retractDurationMs: number;
  released: boolean;
}

export const clamp = (value: number, min = 0, max = 1): number =>
  Math.min(max, Math.max(min, value));

export function smoothstep(value: number): number {
  const t = clamp(value);
  return t * t * (3 - 2 * t);
}

export function easeInOutCubic(value: number): number {
  const t = clamp(value);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

/** Avancement 0..1 du rayon de l'onde à l'instant donné. */
export function waveProgress(wave: WaveDescriptor, now: number): number {
  if (wave.phase === 'retracting') {
    if (wave.exitMode === 'fade') return wave.holdProgress;
    const t = easeInOutCubic(
      clamp((now - wave.retractStart) / Math.max(1, wave.retractDurationMs)),
    );
    return wave.holdProgress * (1 - t);
  }
  // Progression temporelle constante : le front reste visible pendant presque
  // toute la durée configurée au lieu de traverser l'écran d'un coup.
  const raw = clamp((now - wave.startedAt) / Math.max(1, wave.durationMs));
  return raw + (smoothstep(raw) - raw) * wave.fluidity;
}

/** Opacité globale de l'onde (utilisée par la sortie en fondu). */
export function waveAlpha(wave: WaveDescriptor, now: number): number {
  if (wave.phase !== 'retracting' || wave.exitMode !== 'fade') return 1;
  return (
    1 -
    easeInOutCubic(clamp((now - wave.retractStart) / Math.max(1, wave.retractDurationMs)))
  );
}

/** Fraction de largeur encore visible (utilisée par la sortie en balayage). */
export function waveWipe(wave: WaveDescriptor, now: number): number {
  if (wave.phase !== 'retracting' || wave.exitMode !== 'wipe') return 1;
  return (
    1 -
    easeInOutCubic(clamp((now - wave.retractStart) / Math.max(1, wave.retractDurationMs)))
  );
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
  private pendingExitPoint: { x: number; y: number } | undefined;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = (): WaveDescriptor[] => this.snapshot;

  getConfig = (): WaveConfig => this.config;

  configure(partial: Partial<WaveConfig>): void {
    this.config = {
      durationMs: clamp(partial.durationMs ?? this.config.durationMs, 200, 1500),
      edgeIrregularity: clamp(
        partial.edgeIrregularity ?? this.config.edgeIrregularity,
        0,
        1,
      ),
      fluidity: clamp(partial.fluidity ?? this.config.fluidity, 0, 1),
      rimOpacity: clamp(partial.rimOpacity ?? this.config.rimOpacity, 0, 1),
      edgeMode: partial.edgeMode ?? this.config.edgeMode,
      exitMode: partial.exitMode ?? this.config.exitMode,
      reducedMotion: partial.reducedMotion ?? this.config.reducedMotion,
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

  /** Démarre une onde au centre du rectangle fourni. */
  begin(rect: WaveRectInput, palette: Palette): number {
    if (typeof window === 'undefined') return 0;
    if (this.config.reducedMotion) return 0;
    // Une carte peut glisser sous un pointeur immobile pendant le défilement :
    // ne pas démarrer une onde que l'utilisateur n'a pas demandée.
    if (performance.now() < this.suppressHoverUntil) return 0;
    if (rect.width === 0 || rect.height === 0) return 0;

    this.pointerOverCard = true;
    this.clearLeaveTimer();

    const id = ++this.hoverSeq;
    const center = {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    };
    const maxRadius =
      Math.max(
        Math.hypot(center.x, center.y),
        Math.hypot(window.innerWidth - center.x, center.y),
        Math.hypot(center.x, window.innerHeight - center.y),
        Math.hypot(window.innerWidth - center.x, window.innerHeight - center.y),
      ) + 60;

    const wave: WaveDescriptor = {
      id,
      order: id,
      seed: 0.5 + ((id * 2.399963) % (Math.PI * 2)),
      center,
      theme: buildWaveTheme(palette),
      startedAt: performance.now(),
      durationMs: this.config.durationMs,
      maxRadius,
      irregularity: this.config.edgeIrregularity,
      rimOpacity: this.config.rimOpacity,
      edgeMode: this.config.edgeMode,
      exitMode: this.config.exitMode,
      fluidity: this.config.fluidity,
      phase: 'expanding',
      holdProgress: 1,
      retractStart: 0,
      retractDurationMs: 0,
      released: false,
    };

    this.waves = [...this.waves, wave];
    this.emit();
    return id;
  }

  /** Remplace la palette d'une onde encore active (palette arrivée en retard). */
  updateTheme(token: number, palette: Palette): void {
    const index = this.waves.findIndex((wave) => wave.id === token);
    if (index < 0) return;
    if (this.waves[index].phase === 'retracting') return;
    const theme = buildWaveTheme(palette);
    this.waves = this.waves.map((wave, at) => (at === index ? { ...wave, theme } : wave));
    this.emit();
  }

  /** Signale la fin du survol : l'onde se rétracte quand plus aucune n'est active. */
  end(token: number, point?: { x: number; y: number }): void {
    if (typeof window === 'undefined') return;
    const wave = this.waves.find((item) => item.id === token);
    if (!wave || wave.phase === 'retracting') return;

    this.waves = this.waves.map((item) =>
      item.id === token ? { ...item, released: true } : item,
    );
    this.emit();

    // Clavier et tactile n'envoient pas de coordonnées : aucun pointermove ne
    // viendra effacer l'état « pointeur sur une carte ». On le libère ici,
    // sinon l'onde resterait pleine jusqu'au prochain mouvement de souris.
    const releasedWithoutPointer = point === undefined;
    if (releasedWithoutPointer) this.pointerOverCard = false;

    const hasOtherActive = this.waves.some(
      (item) => item.id !== token && item.phase !== 'retracting' && !item.released,
    );
    if (hasOtherActive) return;
    const hoverCapable =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(hover: hover)').matches
        : true;
    // Sur un écran tactile, un `:hover` collant ne doit pas bloquer la sortie.
    if (!releasedWithoutPointer && hoverCapable && document.querySelector('.game-card:hover')) {
      return;
    }

    this.pendingExitPoint = point;
    this.clearLeaveTimer();
    this.leaveTimer = window.setTimeout(() => {
      this.leaveTimer = null;
      if (this.pointerOverCard) return;
      const exitPoint = this.pendingExitPoint;
      this.pendingExitPoint = undefined;
      this.retractAll(exitPoint);
    }, 90);
  }

  /** Rétracte toutes les ondes depuis leur étendue actuelle, sans remise à zéro. */
  retractAll(point?: { x: number; y: number }): void {
    const now = performance.now();
    let changed = false;
    const next = this.waves.map((wave) => {
      if (wave.phase === 'retracting') return wave;
      changed = true;
      return {
        ...wave,
        phase: 'retracting' as const,
        released: true,
        exitPoint: point,
        holdProgress: waveProgress(wave, now),
        retractStart: now,
        retractDurationMs: clamp(wave.durationMs * 0.55, 360, 880),
      };
    });
    if (changed) {
      this.waves = next;
      this.emit();
    }
  }

  /** Appelé par un rendu qui se termine ; sans danger à tout moment. */
  pruneNow(): void {
    this.prune();
  }

  private prune(): void {
    const now = performance.now();
    const next = this.waves.filter(
      (wave) =>
        !(
          wave.phase === 'retracting' &&
          now >= wave.retractStart + wave.retractDurationMs + 60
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
      if (!this.pointerOverCard) this.retractAll();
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
      target instanceof Element && Boolean(target.closest('.game-card'));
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
    // Le défilement déplace les cartes sous un pointeur immobile : ne pas
    // démarrer une onde depuis un centre périmé, mais laisser finir l'onde active.
    this.suppressHoverUntil = performance.now() + 220;
  };

  private emit(): void {
    this.snapshot = this.waves.slice();
    for (const listener of this.listeners) listener();
  }
}

export const themeWaveEngine = new ThemeWaveEngine();
