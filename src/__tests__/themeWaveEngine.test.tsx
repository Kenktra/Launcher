import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_WAVE_CONFIG, themeWaveEngine, waveProgress } from '@/launcher/theme-wave/engine';
import { organicRadiusFactor } from '@/launcher/theme-wave/geometry';

const paletteA = {
  colors: [
    [120, 80, 200],
    [40, 200, 120],
    [220, 190, 60],
  ],
  dominant: [120, 80, 200],
};

const paletteB = {
  colors: [
    [220, 90, 60],
    [40, 120, 220],
    [60, 200, 190],
  ],
  dominant: [220, 90, 60],
};

const rect = { left: 20, top: 40, width: 220, height: 130 };
const otherRect = { left: 280, top: 40, width: 220, height: 130 };

describe('theme wave engine', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    themeWaveEngine.attach();
    themeWaveEngine.configure({ ...DEFAULT_WAVE_CONFIG, durationMs: 700, reducedMotion: false });
    themeWaveEngine.retractAll();
  });

  afterEach(() => {
    themeWaveEngine.detach();
    vi.clearAllTimers();
    vi.useRealTimers();
  });

  it('retracts when a focus or touch release sends no pointer point', () => {
    const token = themeWaveEngine.begin(rect, paletteA, 'game-a');
    expect(token).toBeGreaterThan(0);
    expect(themeWaveEngine.getSnapshot()).toHaveLength(1);

    // Clavier/tactile : pas de coordonnées, donc pas de pointermove qui
    // remettrait un état de survol global.
    themeWaveEngine.end(token);
    expect(themeWaveEngine.getSnapshot()[0]?.phase).toBe('retracting');
  });

  it('retracts A at once when B starts, and stacks B above A', () => {
    const tokenA = themeWaveEngine.begin(rect, paletteA, 'game-a');
    vi.advanceTimersByTime(300);
    themeWaveEngine.end(tokenA);
    const tokenB = themeWaveEngine.begin(otherRect, paletteB, 'game-b');

    const waves = themeWaveEngine.getSnapshot();
    expect(waves).toHaveLength(2);
    expect(waves[0]?.gameId).toBe('game-a');
    expect(waves[0]?.phase).toBe('retracting');
    expect(waves[1]?.gameId).toBe('game-b');
    expect(waves[1]?.phase).toBe('expanding');
    expect(waves[1]?.id).toBe(tokenB);
    expect(waves[1]?.center.x).toBe(otherRect.left + otherRect.width / 2);
  });

  it('resumes the same wave from its current radius on a fast re-entry', () => {
    const tokenA = themeWaveEngine.begin(rect, paletteA, 'game-a');
    vi.advanceTimersByTime(350);
    themeWaveEngine.end(tokenA);
    vi.advanceTimersByTime(120);
    const before = themeWaveEngine.getSnapshot()[0];
    expect(before?.phase).toBe('retracting');

    const resumedToken = themeWaveEngine.begin(rect, paletteA, 'game-a');
    const waves = themeWaveEngine.getSnapshot();
    expect(waves).toHaveLength(1);
    expect(resumedToken).toBe(tokenA);
    expect(waves[0]?.phase).toBe('expanding');
    expect(waves[0]?.id).toBe(tokenA);
    // Le rayon de départ n'est pas zéro : l'onde reprend là où elle était.
    expect(waveProgress(waves[0], performance.now())).toBeGreaterThan(0.1);
  });

  it('keeps a held wave at its maximal radius', () => {
    const token = themeWaveEngine.begin(rect, paletteA, 'game-a');
    vi.advanceTimersByTime(900);
    const wave = themeWaveEngine.getSnapshot()[0];
    expect(wave?.id).toBe(token);
    expect(wave?.phase).toBe('expanding');
    expect(waveProgress(wave, performance.now())).toBeCloseTo(1, 2);
  });

  it('gives a round contour at 0 % and a smooth 12 % wobble by default', () => {
    const sample = (irregularity: number) =>
      Array.from({ length: 720 }, (_, index) =>
        organicRadiusFactor((index / 720) * Math.PI * 2, 1.7, irregularity),
      );

    expect(sample(0).every((value) => Math.abs(value - 1) < 1e-9)).toBe(true);
    const wobble = sample(0.12);
    const spread = Math.max(...wobble) - Math.min(...wobble);
    expect(spread).toBeGreaterThan(0.1);
    expect(spread).toBeLessThan(0.24);
  });

  it('blocks a new wave right after a scroll', () => {
    window.dispatchEvent(new Event('scroll'));
    expect(themeWaveEngine.begin(rect, paletteA, 'game-a')).toBe(0);
  });

  it('keeps the 200 ms minimum duration from the settings slider', () => {
    themeWaveEngine.configure({ durationMs: 200 });
    expect(themeWaveEngine.getConfig().durationMs).toBe(200);
  });
});
