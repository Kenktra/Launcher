import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type LiteMode = 'off' | 'manual' | 'auto';

export const LITE_STORAGE_KEY = 'gl.launcher.lite.v1';
export const MIN_LITE_THRESHOLD = 5;
export const MAX_LITE_THRESHOLD = 50;
export const DEFAULT_LITE_THRESHOLD = 15;

export function isLiteMode(value: unknown): value is LiteMode {
  return value === 'off' || value === 'manual' || value === 'auto';
}

export function clampLiteThreshold(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_LITE_THRESHOLD;
  return Math.min(MAX_LITE_THRESHOLD, Math.max(MIN_LITE_THRESHOLD, Math.round(value)));
}

/**
 * Le mode Lite est actif :
 * - en mode manuel ;
 * - en mode automatique quand le niveau de batterie est connu et ≤ seuil.
 */
export function isLiteActive(state: {
  mode: LiteMode;
  batteryLevel: number | null;
  batteryThreshold: number;
}): boolean {
  if (state.mode === 'manual') return true;
  if (state.mode !== 'auto') return false;
  if (typeof state.batteryLevel !== 'number' || !Number.isFinite(state.batteryLevel)) return false;
  return state.batteryLevel <= state.batteryThreshold;
}

interface LiteStoreState {
  mode: LiteMode;
  batteryThreshold: number;
  batteryLevel: number | null;
  batteryCharging: boolean | null;
  setMode: (mode: LiteMode) => void;
  setBatteryThreshold: (value: number) => void;
  setBatteryInfo: (level: number | null, charging: boolean | null) => void;
  resetLite: () => void;
}

export const useLiteStore = create<LiteStoreState>()(
  persist(
    (set) => ({
      mode: 'off',
      batteryThreshold: DEFAULT_LITE_THRESHOLD,
      batteryLevel: null,
      batteryCharging: null,

      setMode: (mode) => set({ mode: isLiteMode(mode) ? mode : 'off' }),
      setBatteryThreshold: (value) => set({ batteryThreshold: clampLiteThreshold(value) }),
      setBatteryInfo: (level, charging) =>
        set({
          batteryLevel:
            typeof level === 'number' && Number.isFinite(level) ? Math.min(100, Math.max(0, Math.round(level))) : null,
          batteryCharging: typeof charging === 'boolean' ? charging : null,
        }),
      resetLite: () =>
        set({ mode: 'off', batteryThreshold: DEFAULT_LITE_THRESHOLD, batteryCharging: null }),
    }),
    {
      name: LITE_STORAGE_KEY,
      version: 1,
      partialize: (state) => ({ mode: state.mode, batteryThreshold: state.batteryThreshold }),
      merge: (persisted, current) => {
        const raw = persisted as { mode?: unknown; batteryThreshold?: unknown } | undefined;
        return {
          ...current,
          mode: isLiteMode(raw?.mode) ? raw.mode : current.mode,
          batteryThreshold:
            typeof raw?.batteryThreshold === 'number'
              ? clampLiteThreshold(raw.batteryThreshold)
              : current.batteryThreshold,
        };
      },
    },
  ),
);

/** Hook réactif : vrai si le mode Lite doit être appliqué maintenant. */
export function useLiteActive(): boolean {
  return useLiteStore((state) => isLiteActive(state));
}

/** Lecture hors React. */
export function liteActiveNow(): boolean {
  return isLiteActive(useLiteStore.getState());
}
