import { buildWaveTheme, type WaveTheme } from './palette';
import type { Palette } from '../types';

/**
 * Moteur temporel des ondes de survol.
 *
 * Une onde appartient à une carte. Son centre est le centre géométrique de la
 * carte. Dès que le pointeur quitte cette carte, son onde s'inverse depuis son
 * rayon exact ; elle ne dépend jamais de la zone parente de la bibliothèque.
 *
 * Plusieurs ondes coexistent : la nouvelle passe au-dessus, les anciennes
 * continuent leur rétraction. Si le pointeur réentre sur une carte dont l'onde
 * se rétracte encore, cette onde repart depuis son rayon courant et remonte
 * au-dessus sans être dupliquée.
 *
 * Le moteur possède le temps, l'ordre et la palette. La couche React ne
 * dessine que l'état courant : aucun rendu React par image.
 */

export type WavePhase = 'expanding' | 'retracting';
export type WaveEdgeMode = 'fade' | 'pixels';
export type WaveExitMode = 'shrink' | 'fade' | 'pointer' | 'wipe';

export interface WaveConfig {
  /** Temps de propagation du centre de la carte au coin le plus lointain. */
  durationMs: number;
  /** 0..0.3 irrégularité organique du contour (fraction du rayon moyen). */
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
  edgeIrregularity: 0.12,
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
  gameId: string | null;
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

/** Progression temporelle adoucie, indépendante du nombre d'images. */
export function easedProgress(raw: number, fluidity: number): number {
  const t = clamp(raw);
  return t + (smoothstep(t) - t) * clamp(fluidity);
}

/** Inverse numérique de `easedProgress`, pour reprendre sans saut. */
export function progressToRaw(target: number, fluidity: number): number {
  const wanted = clamp(target);
  let low = 0;
  let high = 1;
  for (let index = 0; index < 18; index += 1) {
    const middle = (low + high) / 2;
    if (easedProgress(middle, fluidity) < wanted) low = middle;
    else high = middle;
  }
  return (low + high) / 2;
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
  return easedProgress(raw, wave.fluidity);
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
  private hoverSeq = 0;
  private orderSeq = 0;
  private pruneTimer: number | null = null;
  private suppressHoverUntil = 0;
  private scrollTimer: number | null = null;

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
        0.3,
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
    window.addEventListener('scroll', this.handleScroll, { passive: true, capture: true });
    document.addEventListener('pointerleave', this.handleDocumentLeave);
    window.addEventListener('blur', this.handleWindowBlur);
    this.pruneTimer = window.setInterval(() => this.prune(), 110);
  }

  detach(): void {
    if (!this.attached || typeof window === 'undefined') return;
    this.attached = false;
    window.removeEventListener('scroll', this.handleScroll, { capture: true });
    document.removeEventListener('pointerleave', this.handleDocumentLeave);
    window.removeEventListener('blur', this.handleWindowBlur);
    if (this.pruneTimer !== null) {
      window.clearInterval(this.pruneTimer);
      this.pruneTimer = null;
    }
    if (this.scrollTimer !== null) {
      window.clearTimeout(this.scrollTimer);
      this.scrollTimer = null;
    }
    this.waves = [];
    this.emit();
  }

  /**
   * Démarre une onde au centre du rectangle fourni, ou reprend l'onde de la
   * même carte si elle est encore en rétraction.
   */
  begin(rect: WaveRectInput, palette: Palette, gameId?: string): number {
    if (typeof window === 'undefined') return 0;
    if (this.config.reducedMotion) return 0;
    // Une carte peut glisser sous un pointeur immobile pendant le défilement :
    // ne pas démarrer une onde que l'utilisateur n'a pas demandée.
    if (performance.now() < this.suppressHoverUntil) return 0;
    if (rect.width <= 0 || rect.height <= 0) return 0;

    const now = performance.now();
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
    const theme = buildWaveTheme(palette);

    if (gameId) {
      const existing = this.waves.find((wave) => wave.gameId === gameId);
      if (existing) {
        const current = waveProgress(existing, now);
        if (existing.phase === 'expanding') {
          // Deux entrées rapprochées (tactile + pointeur) ne doivent pas
          // créer deux ondes pour la même carte.
          const updated: WaveDescriptor = {
            ...existing,
            theme,
            center,
            maxRadius,
            order: ++this.orderSeq,
            irregularity: this.config.edgeIrregularity,
            rimOpacity: this.config.rimOpacity,
            edgeMode: this.config.edgeMode,
            exitMode: this.config.exitMode,
            fluidity: this.config.fluidity,
          };
          this.waves = [...this.waves.filter((wave) => wave.id !== existing.id), updated];
          this.emit();
          return existing.id;
        }
        if (current > 0.002) {
          // Réentrée : l'onde repart depuis son rayon courant et repasse
          // au-dessus des autres. Aucun retour à zéro, aucun doublon.
          const raw = progressToRaw(current, this.config.fluidity);
          const resumed: WaveDescriptor = {
            ...existing,
            theme,
            center,
            maxRadius,
            startedAt: now - raw * this.config.durationMs,
            durationMs: this.config.durationMs,
            irregularity: this.config.edgeIrregularity,
            rimOpacity: this.config.rimOpacity,
            edgeMode: this.config.edgeMode,
            exitMode: this.config.exitMode,
            fluidity: this.config.fluidity,
            phase: 'expanding',
            holdProgress: 1,
            retractStart: 0,
            retractDurationMs: 0,
            exitPoint: undefined,
            order: ++this.orderSeq,
          };
          this.waves = [...this.waves.filter((wave) => wave.id !== existing.id), resumed];
          this.emit();
          return existing.id;
        }
        this.waves = this.waves.filter((wave) => wave.id !== existing.id);
      }
    }

    const id = ++this.hoverSeq;
    const wave: WaveDescriptor = {
      id,
      order: ++this.orderSeq,
      seed: 0.5 + ((id * 2.399963229728653) % (Math.PI * 2)),
      gameId: gameId ?? null,
      center,
      theme,
      startedAt: now,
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
    };

    this.waves = [...this.waves, wave];
    this.emit();
    return id;
  }

  /**
   * Signale la sortie d'une carte : son onde s'inverse immédiatement, depuis
   * son rayon exact, même si le pointeur reste dans la zone parente.
   */
  end(token: number, point?: { x: number; y: number }): void {
    if (typeof window === 'undefined') return;
    const wave = this.waves.find((item) => item.id === token);
    if (!wave || wave.phase === 'retracting') return;

    const now = performance.now();
    const holdProgress = Math.max(0.012, waveProgress(wave, now));
    this.waves = this.waves.map((item) =>
      item.id === token
        ? {
            ...item,
            phase: 'retracting',
            exitPoint: point,
            holdProgress,
            retractStart: now,
            retractDurationMs: clamp(item.durationMs * 0.55, 320, 900),
          }
        : item,
    );
    this.emit();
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
        exitPoint: point,
        holdProgress: Math.max(0.012, waveProgress(wave, now)),
        retractStart: now,
        retractDurationMs: clamp(wave.durationMs * 0.55, 320, 900),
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

  private handleDocumentLeave = (): void => {
    this.retractAll();
  };

  private handleWindowBlur = (): void => {
    this.retractAll();
  };

  private handleScroll = (): void => {
    // Le défilement déplace les cartes sous un pointeur immobile : ne pas
    // démarrer une onde depuis un centre périmé, puis vérifier après le
    // défilement si la carte survolée est toujours sous le pointeur.
    this.suppressHoverUntil = performance.now() + 220;
    if (this.scrollTimer !== null) window.clearTimeout(this.scrollTimer);
    this.scrollTimer = window.setTimeout(() => {
      this.scrollTimer = null;
      if (typeof window.matchMedia !== 'function') return;
      if (!window.matchMedia('(hover: hover)').matches) return;
      const now = performance.now();
      let changed = false;
      const next = this.waves.map((wave) => {
        if (wave.phase !== 'expanding' || !wave.gameId) return wave;
        const card = Array.from(
          document.querySelectorAll<HTMLElement>('.game-card'),
        ).find((element) => element.dataset.gameId === wave.gameId);
        if (card?.matches(':hover')) return wave;
        changed = true;
        return {
          ...wave,
          phase: 'retracting' as const,
          exitPoint: undefined,
          holdProgress: Math.max(0.012, waveProgress(wave, now)),
          retractStart: now,
          retractDurationMs: clamp(wave.durationMs * 0.55, 320, 900),
        };
      });
      if (changed) {
        this.waves = next;
        this.emit();
      }
    }, 260);
  };

  private emit(): void {
    this.snapshot = this.waves.slice();
    for (const listener of this.listeners) listener();
  }
}

export const themeWaveEngine = new ThemeWaveEngine();
