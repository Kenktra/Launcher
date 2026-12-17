import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { LucideIcon } from 'lucide-react';
import {
  Bell,
  Compass,
  Download,
  Globe2,
  Home,
  Layers,
  Library,
  PackageOpen,
  Palette,
  Puzzle,
  Radar,
  Rocket,
  Settings,
  SlidersHorizontal,
  Store,
  TrendingUp,
  UserRound,
  Users,
} from 'lucide-react';

export interface MobileShortcut {
  id: string;
  label: string;
  to: string;
  icon: LucideIcon;
}

/** Raccourcis proposés dans le panneau « Plus » du bas de l'écran. */
export const MOBILE_SHORTCUTS: MobileShortcut[] = [
  { id: 'library', label: 'Bibliothèque', to: '/library', icon: Library },
  { id: 'catalog', label: 'Catalogue', to: '/catalog', icon: Compass },
  { id: 'downloads', label: 'Téléchargements', to: '/downloads', icon: Download },
  { id: 'scanner', label: 'Scanner', to: '/scanner', icon: Radar },
  { id: 'community', label: 'Communauté', to: '/community', icon: Globe2 },
  { id: 'friends', label: 'Amis', to: '/friends', icon: Users },
  { id: 'profile', label: 'Mon profil', to: '/profile', icon: UserRound },
  { id: 'progress', label: 'Progression', to: '/progress', icon: TrendingUp },
  { id: 'widgets', label: 'Widgets', to: '/widgets', icon: Puzzle },
  { id: 'presets', label: 'Presets', to: '/presets', icon: PackageOpen },
  { id: 'publish', label: 'Publier', to: '/publish', icon: Rocket },
  { id: 'dlcs', label: 'DLC', to: '/dlcs', icon: Layers },
  { id: 'notifications', label: 'Notifications', to: '/notifications', icon: Bell },
  { id: 'themes', label: 'Thèmes', to: '/themes', icon: Palette },
  { id: 'shop', label: 'Boutique', to: '/shop', icon: Store },
  { id: 'settings', label: 'Réglages', to: '/settings', icon: Settings },
  { id: 'control', label: 'Centre de contrôle', to: '/control-center', icon: SlidersHorizontal },
];

export const MOBILE_SHORTCUTS_STORAGE_KEY = 'gl.launcher.mobile.v1';
export const MOBILE_MAX_SHORTCUTS = 6;
export const DEFAULT_MOBILE_SHORTCUTS = ['library', 'catalog', 'downloads', 'scanner'];

export function mobileShortcut(id: string): MobileShortcut | undefined {
  return MOBILE_SHORTCUTS.find((shortcut) => shortcut.id === id);
}

interface MobileStoreState {
  shortcuts: string[];
  hapticOnTap: boolean;
  toggleShortcut: (id: string) => boolean;
  setShortcuts: (ids: string[]) => void;
  resetShortcuts: () => void;
  setHapticOnTap: (value: boolean) => void;
}

export const useMobileStore = create<MobileStoreState>()(
  persist(
    (set, get) => ({
      shortcuts: [...DEFAULT_MOBILE_SHORTCUTS],
      hapticOnTap: true,

      toggleShortcut: (id) => {
        if (!mobileShortcut(id)) return false;
        const current = get().shortcuts;
        if (current.includes(id)) {
          if (current.length <= 1) return false;
          set({ shortcuts: current.filter((item) => item !== id) });
          return true;
        }
        if (current.length >= MOBILE_MAX_SHORTCUTS) return false;
        set({ shortcuts: [...current, id] });
        return true;
      },

      setShortcuts: (ids) => {
        const valid = Array.from(new Set(ids.filter((id) => Boolean(mobileShortcut(id))))).slice(0, MOBILE_MAX_SHORTCUTS);
        if (valid.length > 0) set({ shortcuts: valid });
      },

      resetShortcuts: () => set({ shortcuts: [...DEFAULT_MOBILE_SHORTCUTS] }),
      setHapticOnTap: (value) => set({ hapticOnTap: Boolean(value) }),
    }),
    {
      name: MOBILE_SHORTCUTS_STORAGE_KEY,
      version: 1,
      partialize: (state) => ({ shortcuts: state.shortcuts, hapticOnTap: state.hapticOnTap }),
      merge: (persisted, current) => {
        const raw = persisted as { shortcuts?: unknown; hapticOnTap?: unknown } | undefined;
        const shortcuts = Array.isArray(raw?.shortcuts)
          ? Array.from(new Set(raw.shortcuts.filter((id): id is string => typeof id === 'string' && Boolean(mobileShortcut(id))))).slice(0, MOBILE_MAX_SHORTCUTS)
          : current.shortcuts;
        return {
          ...current,
          shortcuts: shortcuts.length > 0 ? shortcuts : current.shortcuts,
          hapticOnTap: raw?.hapticOnTap !== false,
        };
      },
    },
  ),
);
