import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export const MOTION_STORAGE_KEY = 'gl.launcher.motion.v1';

interface MotionStoreState {
  hapticsEnabled: boolean;
  springAnimations: boolean;
  visualFallback: boolean;
  setHapticsEnabled: (value: boolean) => void;
  setSpringAnimations: (value: boolean) => void;
  setVisualFallback: (value: boolean) => void;
  resetMotion: () => void;
}

const DEFAULTS = {
  hapticsEnabled: true,
  springAnimations: true,
  visualFallback: true,
};

export const useMotionStore = create<MotionStoreState>()(
  persist(
    (set) => ({
      ...DEFAULTS,
      setHapticsEnabled: (value) => set({ hapticsEnabled: Boolean(value) }),
      setSpringAnimations: (value) => set({ springAnimations: Boolean(value) }),
      setVisualFallback: (value) => set({ visualFallback: Boolean(value) }),
      resetMotion: () => set({ ...DEFAULTS }),
    }),
    {
      name: MOTION_STORAGE_KEY,
      version: 1,
      partialize: (state) => ({
        hapticsEnabled: state.hapticsEnabled,
        springAnimations: state.springAnimations,
        visualFallback: state.visualFallback,
      }),
      merge: (persisted, current) => {
        const raw = persisted as Partial<typeof DEFAULTS> | undefined;
        return {
          ...current,
          hapticsEnabled: raw?.hapticsEnabled !== false,
          springAnimations: raw?.springAnimations !== false,
          visualFallback: raw?.visualFallback !== false,
        };
      },
    },
  ),
);
