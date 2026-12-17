import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { isPlainObject } from '@/launcher/presets/schema';
import { NOTIFICATION_CATEGORIES } from '@/launcher/notifications/categories';
import { resolvePrefs, useNotificationsStore } from '@/launcher/notifications/store';
import { usePreferencesStore } from '@/launcher/preferences';
import { useLibraryLayoutStore, type LibraryLayout } from '@/launcher/library/layoutStore';
import { useMotionStore } from '@/launcher/motion/store';
import { useLiteStore } from '@/launcher/lite/store';
import { useMobileStore } from '@/launcher/mobile/mobileStore';
import { useThemeStore } from '@/stores/themeStore';
import { useWidgetStore, widgetMeta, type WidgetInstance } from '@/launcher/widgets/store';
import { shortcutApp } from '@/launcher/widgets/catalog';
import { useLauncherStore } from '@/launcher/store';
import {
  BUILTIN_PROFILE_IDS,
  PROFILE_FILE_FORMAT,
  PROFILE_MAX,
  PROFILE_NAME_MAX,
  PROFILE_VERSION,
  builtinProfiles,
  downloadProfileJson,
  normalizeProfile,
  parseProfileImport,
  type ProfileConfig,
  type UsageProfile,
} from './types';

export { downloadProfileJson };

function makeId(): string {
  return `profile-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function cloneConfig<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function accountKey(): string {
  return useLauncherStore.getState().profile?.pseudo?.trim() || 'local';
}

function configFromProfile(profile: UsageProfile): ProfileConfig {
  return {
    widgets: cloneConfig(profile.widgets),
    mobileShortcuts: [...profile.mobileShortcuts],
    library: cloneConfig(profile.library),
    notifications: cloneConfig(profile.notifications),
    motion: { ...profile.motion },
    backgrounds: { ...profile.backgrounds },
    favoriteApps: [...profile.favoriteApps],
    display: { ...profile.display },
    performance: { ...profile.performance },
  };
}

/** Capture l'état réel du launcher pour créer ou mettre à jour un profil. */
export function captureCurrentProfileConfig(): ProfileConfig {
  const prefs = usePreferencesStore.getState().preferences;
  const layoutStore = useLibraryLayoutStore.getState();
  const layout: LibraryLayout | undefined = layoutStore.layouts.find(
    (entry) => entry.id === layoutStore.activeLayoutId,
  );
  const community = useWidgetStore.getState().community;
  const widgets: WidgetInstance[] = useWidgetStore
    .getState()
    .instances.filter((instance) => Boolean(widgetMeta(instance.type, community)))
    .slice(0, 12)
    .map((instance) => ({
      id: instance.id,
      type: instance.type,
      w: instance.w,
      h: instance.h,
      config: cloneConfig(instance.config ?? {}),
      collapsed: Boolean(instance.collapsed),
    }));
  const shortcutsWidget = widgets.find((instance) => instance.type === 'shortcuts');
  const favoriteApps = Array.isArray(shortcutsWidget?.config.apps)
    ? (shortcutsWidget!.config.apps as unknown[])
        .filter((id): id is string => typeof id === 'string' && Boolean(shortcutApp(id)))
        .slice(0, 8)
    : [];
  const account = accountKey();
  const notifPrefs = resolvePrefs(useNotificationsStore.getState(), account);
  const disabledCategories = NOTIFICATION_CATEGORIES.filter(
    (category) => notifPrefs.categories[category.id] === false,
  ).map((category) => category.id);
  const motion = useMotionStore.getState();
  const lite = useLiteStore.getState();
  const rawBackgrounds = useThemeStore.getState().customization.backgrounds ?? {};
  return {
    widgets,
    mobileShortcuts: [...useMobileStore.getState().shortcuts],
    library: {
      view: layout?.view ?? 'covers',
      cardSize: layout?.cardSize ?? 'md',
      favoritesFirst: prefs.library.favoritesFirst,
      density: prefs.library.density,
      pinned: layout ? [...layout.pinned] : [],
      info: layout ? { ...layout.info } : { platform: true, playtime: true, lastPlayed: true, favorite: true },
    },
    notifications: {
      disabledCategories,
      priorityOnly: notifPrefs.priorityOnly,
    },
    motion: {
      springAnimations: motion.springAnimations,
      hapticsEnabled: motion.hapticsEnabled,
      visualFallback: motion.visualFallback,
    },
    backgrounds: { ...rawBackgrounds },
    favoriteApps: favoriteApps.length > 0 ? favoriteApps : ['library', 'catalog', 'downloads', 'scanner'],
    display: {
      miniMode: prefs.appearance.miniMode,
      highContrast: prefs.appearance.highContrast,
      reduceFlashing: prefs.accessibility.reduceFlashing,
    },
    performance: {
      ecoMode: prefs.performance.ecoMode,
      liteMode: lite.mode,
      reactiveBackground: prefs.appearance.reactiveBackground,
      animationSpeed: prefs.appearance.animationSpeed,
    },
  };
}

/** Applique immédiatement tous les réglages d'un profil, sans redémarrage. */
export function applyProfileConfig(config: ProfileConfig): void {
  const community = useWidgetStore.getState().community;
  const instances: WidgetInstance[] = [];
  for (const raw of config.widgets.slice(0, 12)) {
    const meta = widgetMeta(raw.type, community);
    if (!meta) continue;
    const id = raw.id || `widget-${raw.type.replace(/[^a-z0-9]+/gi, '-')}`;
    const next: WidgetInstance = {
      id: instances.some((entry) => entry.id === id) ? `${id}-${instances.length + 1}` : id,
      type: raw.type,
      w: Math.min(4, Math.max(meta.minSize.w, Math.round(raw.w))),
      h: Math.min(3, Math.max(meta.minSize.h, Math.round(raw.h))),
      config: cloneConfig(raw.config ?? {}),
      collapsed: Boolean(raw.collapsed),
    };
    if (next.type === 'shortcuts') {
      const apps = (Array.isArray(next.config.apps) ? next.config.apps : config.favoriteApps)
        .filter((entry): entry is string => typeof entry === 'string' && Boolean(shortcutApp(entry)))
        .slice(0, 8);
      next.config = { ...next.config, apps };
    }
    instances.push(next);
  }
  useWidgetStore.setState({ instances });

  if (config.mobileShortcuts.length > 0) {
    useMobileStore.getState().setShortcuts(config.mobileShortcuts);
  } else {
    useMobileStore.getState().resetShortcuts();
  }

  const prefsStore = usePreferencesStore.getState();
  prefsStore.update('library', {
    favoritesFirst: config.library.favoritesFirst,
    density: config.library.density,
  });
  prefsStore.update('appearance', {
    miniMode: config.display.miniMode,
    highContrast: config.display.highContrast,
    reactiveBackground: config.performance.reactiveBackground,
    animationSpeed: config.performance.animationSpeed,
  });
  prefsStore.update('accessibility', { reduceFlashing: config.display.reduceFlashing });
  prefsStore.update('performance', { ecoMode: config.performance.ecoMode });
  useLibraryLayoutStore.getState().updateActive({
    view: config.library.view,
    cardSize: config.library.cardSize,
    pinned: [...config.library.pinned],
    info: { ...config.library.info },
  });

  const account = accountKey();
  const notif = useNotificationsStore.getState();
  for (const category of NOTIFICATION_CATEGORIES) {
    notif.setCategoryEnabled(account, category.id, !config.notifications.disabledCategories.includes(category.id));
  }
  useNotificationsStore.getState().updatePrefs(account, { priorityOnly: config.notifications.priorityOnly });

  useMotionStore.setState({
    springAnimations: config.motion.springAnimations,
    hapticsEnabled: config.motion.hapticsEnabled,
    visualFallback: config.motion.visualFallback,
  });
  useLiteStore.getState().setMode(config.performance.liteMode);
  if (Object.keys(config.backgrounds).length > 0) {
    useThemeStore.getState().customizeUi({ backgrounds: { ...config.backgrounds } });
  }
}

function uniqueName(profiles: UsageProfile[], requested: string, ignoreId?: string): string {
  const clean = requested.trim().slice(0, PROFILE_NAME_MAX) || 'Nouveau profil';
  let candidate = clean;
  let suffix = 2;
  while (
    profiles.some(
      (profile) => profile.id !== ignoreId && profile.name.toLowerCase() === candidate.toLowerCase(),
    )
  ) {
    candidate = `${clean.slice(0, PROFILE_NAME_MAX - 4)} ${suffix}`;
    suffix += 1;
  }
  return candidate;
}

export interface CreateProfileResult {
  ok: boolean;
  id?: string;
  error?: string;
}

interface ProfileStoreState {
  profiles: UsageProfile[];
  activeProfileId: string;
  applyProfile: (id: string) => boolean;
  createProfile: (input: { name: string; fromCurrent?: boolean; baseId?: string }) => CreateProfileResult;
  duplicateProfile: (id: string) => string | null;
  renameProfile: (id: string, name: string) => boolean;
  deleteProfile: (id: string) => boolean;
  captureIntoProfile: (id: string) => boolean;
  exportProfile: (id: string) => boolean;
  importProfile: (input: unknown) => CreateProfileResult;
  restoreFromPreset: (raw: unknown) => boolean;
}

/** Le magasin conserve les six modes intégrés et les profils créés par l'utilisateur. */
export const useProfileStore = create<ProfileStoreState>()(
  persist(
    (set, get) => ({
      profiles: builtinProfiles(),
      activeProfileId: 'custom',

      applyProfile: (id) => {
        const profile = get().profiles.find((entry) => entry.id === id);
        if (!profile) return false;
        applyProfileConfig(configFromProfile(profile));
        set({ activeProfileId: profile.id });
        return true;
      },

      createProfile: ({ name, fromCurrent = true, baseId = 'custom' }) => {
        const profiles = get().profiles;
        if (profiles.length >= 6 + PROFILE_MAX) {
          return { ok: false, error: `Limite de ${PROFILE_MAX} profils personnels atteinte.` };
        }
        const clean = name.trim().slice(0, PROFILE_NAME_MAX);
        if (!clean) return { ok: false, error: 'Donne un nom au profil.' };
        if (profiles.some((profile) => profile.name.toLowerCase() === clean.toLowerCase())) {
          return { ok: false, error: 'Un profil porte déjà ce nom.' };
        }
        const base = profiles.find((profile) => profile.id === baseId) ?? profiles.find((entry) => entry.id === 'custom')!;
        const config = fromCurrent ? captureCurrentProfileConfig() : configFromProfile(base);
        const now = new Date().toISOString();
        const profile: UsageProfile = {
          ...config,
          id: makeId(),
          name: clean,
          description: fromCurrent
            ? 'Créé depuis la configuration actuelle du launcher.'
            : `Basé sur le mode ${base.name}.`,
          builtin: false,
          icon: base.icon,
          accent: base.accent,
          createdAt: now,
          updatedAt: now,
        };
        set({ profiles: [...profiles, profile] });
        return { ok: true, id: profile.id };
      },

      duplicateProfile: (id) => {
        const profiles = get().profiles;
        const source = profiles.find((profile) => profile.id === id);
        if (!source) return null;
        const customCount = profiles.filter((profile) => !profile.builtin).length;
        if (customCount >= PROFILE_MAX) return null;
        const now = new Date().toISOString();
        const copy: UsageProfile = {
          ...cloneConfig(source),
          id: makeId(),
          name: uniqueName(profiles, `${source.name} (copie)`),
          description: source.description,
          builtin: false,
          createdAt: now,
          updatedAt: now,
        };
        set({ profiles: [...profiles, copy] });
        return copy.id;
      },

      renameProfile: (id, name) => {
        const profiles = get().profiles;
        const target = profiles.find((profile) => profile.id === id);
        if (!target || target.builtin) return false;
        const clean = name.trim().slice(0, PROFILE_NAME_MAX);
        if (!clean) return false;
        if (profiles.some((profile) => profile.id !== id && profile.name.toLowerCase() === clean.toLowerCase())) {
          return false;
        }
        set({
          profiles: profiles.map((profile) =>
            profile.id === id
              ? { ...profile, name: clean, updatedAt: new Date().toISOString() }
              : profile,
          ),
        });
        return true;
      },

      deleteProfile: (id) => {
        const profiles = get().profiles;
        const target = profiles.find((profile) => profile.id === id);
        if (!target || target.builtin) return false;
        const next = profiles.filter((profile) => profile.id !== id);
        const wasActive = get().activeProfileId === id;
        set({ profiles: next, activeProfileId: wasActive ? 'custom' : get().activeProfileId });
        if (wasActive) get().applyProfile('custom');
        return true;
      },

      captureIntoProfile: (id) => {
        const profiles = get().profiles;
        const target = profiles.find((profile) => profile.id === id);
        if (!target || target.builtin) return false;
        const config = captureCurrentProfileConfig();
        const updated: UsageProfile = {
          ...target,
          ...config,
          updatedAt: new Date().toISOString(),
        };
        set({ profiles: profiles.map((profile) => (profile.id === id ? updated : profile)) });
        return true;
      },

      exportProfile: (id) => {
        const profile = get().profiles.find((entry) => entry.id === id);
        if (!profile) return false;
        return downloadProfileJson(profile);
      },

      importProfile: (input) => {
        const parsed = parseProfileImport(input);
        if (!parsed) return { ok: false, error: 'Profil illisible ou format incompatible.' };
        const profiles = get().profiles;
        const now = new Date().toISOString();
        const existing = profiles.find(
          (profile) =>
            !profile.builtin &&
            (profile.id === parsed.id || profile.name.toLowerCase() === parsed.name.toLowerCase()),
        );
        if (existing) {
          const updated: UsageProfile = {
            ...parsed,
            id: existing.id,
            name: existing.name,
            description: parsed.description || existing.description,
            builtin: false,
            createdAt: existing.createdAt,
            updatedAt: now,
          };
          set({ profiles: profiles.map((profile) => (profile.id === existing.id ? updated : profile)) });
          return { ok: true, id: existing.id };
        }
        const customCount = profiles.filter((profile) => !profile.builtin).length;
        if (customCount >= PROFILE_MAX) {
          return { ok: false, error: `Limite de ${PROFILE_MAX} profils personnels atteinte.` };
        }
        const imported: UsageProfile = {
          ...parsed,
          id: makeId(),
          name: uniqueName(profiles, parsed.name),
          builtin: false,
          createdAt: now,
          updatedAt: now,
        };
        set({ profiles: [...profiles, imported] });
        return { ok: true, id: imported.id };
      },

      restoreFromPreset: (raw) => {
        if (!isPlainObject(raw)) return false;
        const builtins = builtinProfiles();
        const restored: UsageProfile[] = [];
        const seen = new Set<string>();
        if (Array.isArray(raw.customProfiles)) {
          for (const entry of raw.customProfiles) {
            const profile = normalizeProfile(entry);
            if (!profile) continue;
            const id = BUILTIN_PROFILE_IDS.includes(profile.id as never) ? makeId() : profile.id;
            if (seen.has(id)) continue;
            seen.add(id);
            restored.push({ ...profile, id, builtin: false });
            if (restored.length >= PROFILE_MAX) break;
          }
        }
        const profiles = [...builtins, ...restored];
        const requested = typeof raw.activeProfileId === 'string' ? raw.activeProfileId : get().activeProfileId;
        const active = profiles.some((profile) => profile.id === requested) ? requested : 'custom';
        set({ profiles, activeProfileId: active });
        get().applyProfile(active);
        return true;
      },
    }),
    {
      name: 'gl.launcher.profiles.v1',
      version: 1,
      partialize: (state) => ({
        activeProfileId: state.activeProfileId,
        customProfiles: state.profiles.filter((profile) => !profile.builtin),
      }),
      merge: (persisted, current) => {
        const raw = isPlainObject(persisted) ? persisted : {};
        const builtins = builtinProfiles();
        const custom: UsageProfile[] = [];
        const seen = new Set<string>();
        if (Array.isArray(raw.customProfiles)) {
          for (const entry of raw.customProfiles) {
            const profile = normalizeProfile(entry);
            if (!profile) continue;
            const id = BUILTIN_PROFILE_IDS.includes(profile.id as never) ? makeId() : profile.id;
            if (seen.has(id)) continue;
            seen.add(id);
            custom.push({ ...profile, id, builtin: false });
            if (custom.length >= PROFILE_MAX) break;
          }
        }
        const profiles = [...builtins, ...custom];
        const activeProfileId =
          typeof raw.activeProfileId === 'string' && profiles.some((profile) => profile.id === raw.activeProfileId)
            ? raw.activeProfileId
            : 'custom';
        return { ...current, profiles, activeProfileId };
      },
    },
  ),
);
