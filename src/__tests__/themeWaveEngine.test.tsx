import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_WAVE_CONFIG, themeWaveEngine } from '@/launcher/theme-wave/engine';

const palette = {
  colors: [
    [120, 80, 200],
    [40, 200, 120],
    [220, 190, 60],
  ],
  dominant: [120, 80, 200],
};

const rect = { left: 20, top: 40, width: 220, height: 130 };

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
    const token = themeWaveEngine.begin(rect, palette);
    expect(token).toBeGreaterThan(0);
    expect(themeWaveEngine.getSnapshot()).toHaveLength(1);

    // Clavier/tactile : pas de coordonnées, donc pas de pointermove qui
    // remettrait pointerOverCard à false.
    themeWaveEngine.end(token);
    vi.advanceTimersByTime(150);

    expect(themeWaveEngine.getSnapshot()[0]?.phase).toBe('retracting');
  });

  it('blocks a new wave right after a scroll', () => {
    window.dispatchEvent(new Event('scroll'));
    expect(themeWaveEngine.begin(rect, palette)).toBe(0);
  });

  it('keeps the 200 ms minimum duration from the settings slider', () => {
    themeWaveEngine.configure({ durationMs: 200 });
    expect(themeWaveEngine.getConfig().durationMs).toBe(200);
  });
});
