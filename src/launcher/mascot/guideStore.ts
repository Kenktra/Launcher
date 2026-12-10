import { create } from 'zustand';

/**
 * État non persistant de la visite guidée.
 * Le fait que Nester soit actif ou non reste dans les préférences du compte.
 */
interface GuideState {
  tourOpen: boolean;
  runId: number;
  startTour: () => void;
  stopTour: () => void;
}

export const useGuideStore = create<GuideState>()((set) => ({
  tourOpen: false,
  runId: 0,
  startTour: () => set((state) => ({ tourOpen: true, runId: state.runId + 1 })),
  stopTour: () => set({ tourOpen: false }),
}));
