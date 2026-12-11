export interface ThemeWaveConfig {
  /** Full propagation time from card centre to the farthest screen corner. */
  durationMs: number;
  /** 0..1 organic irregularity of the wave contour. */
  edgeIrregularity: number;
  /** 0..1 visibility of the thin translucent front halo. */
  rimOpacity: number;
}

export const DEFAULT_THEME_WAVE_CONFIG: ThemeWaveConfig = {
  durationMs: 1600,
  edgeIrregularity: 0.58,
  rimOpacity: 0.62,
};
