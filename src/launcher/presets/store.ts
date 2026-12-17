import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { OnyxPreset } from './schema';
import {
  applyPresetSections,
  capturePresetSections,
  presetSectionIds,
  type ApplyPresetResult,
} from './registry';
import './builtinSections';

export const PRESET_STORE_KEY = 'gl.launcher.presets.v1';

export interface PresetBackup {
  payload: Record<string, unknown>;
  at: string;
  source: string;
}

interface PresetStoreState {
  backup: PresetBackup | null;
  lastAppliedAt: string | null;
  applyPreset: (preset: OnyxPreset, sections: string[]) => ApplyPresetResult;
  rollback: () => ApplyPresetResult | null;
  clearBackup: () => void;
}

/**
 * Applique un preset section par section. La configuration courante est
 * sauvegardée avant toute application pour permettre un retour arrière.
 */
export const usePresetStore = create<PresetStoreState>()(
  persist(
    (set, get) => ({
      backup: null,
      lastAppliedAt: null,

      applyPreset: (preset, sections) => {
        const before = capturePresetSections();
        const result = applyPresetSections(preset.payload, sections);
        if (result.applied.length > 0) {
          set({
            backup: { payload: before, at: new Date().toISOString(), source: preset.name },
            lastAppliedAt: new Date().toISOString(),
          });
        }
        return result;
      },

      rollback: () => {
        const backup = get().backup;
        if (!backup) return null;
        const result = applyPresetSections(backup.payload, presetSectionIds());
        set({ backup: null, lastAppliedAt: new Date().toISOString() });
        return result;
      },

      clearBackup: () => set({ backup: null }),
    }),
    {
      name: PRESET_STORE_KEY,
      version: 1,
      partialize: (state) => ({ backup: state.backup, lastAppliedAt: state.lastAppliedAt }),
    },
  ),
);
