import { create } from 'zustand';
import { persist } from 'zustand/middleware';

/**
 * Réglages du launcher.
 *
 * Tous les choix faits dans « Réglages » vivent ici, sur cet appareil. Le
 * magasin est volontairement plat : une section par domaine, des valeurs
 * simples, pour que l'écran de réglages puisse tout exposer sans code spécial.
 */

export type LibraryView = 'grid' | 'list';
export type Density = 'compact' | 'comfortable' | 'spacious';
export type StudioPreset = 'web' | 'high' | 'archive';
export type UpdateChannel = 'stable' | 'beta';

export interface LibraryCollection {
  id: string;
  name: string;
  gameIds: string[];
  color: string;
}

export interface LaunchSession {
  gameId: string;
  title: string;
  startedAt: string;
}

export interface PlayerSession {
  gameId: string;
  title: string;
  at: string;
}

export interface ScanLogEntry {
  at: string;
  scanned: number;
  candidates: number;
  errors: number;
  durationMs: number;
}

export interface LauncherPreferences {
  library: {
    view: LibraryView;
    density: Density;
    favoritesFirst: boolean;
    continueCard: boolean;
    confirmRemove: boolean;
    showPlatform: boolean;
    showPlaytime: boolean;
    pageSize: number;
  };
  scan: {
    autoOnStart: boolean;
    useCache: boolean;
    journal: boolean;
    includeHome: boolean;
    timeoutSec: number;
    extraFolders: string[];
  };
  launch: {
    countdownSeconds: number;
    queue: boolean;
    argsByGame: Record<string, string>;
    resumeAfterCrash: boolean;
    quickLaunch: boolean;
    confirmScripts: boolean;
  };
  appearance: {
    miniMode: boolean;
    animationSpeed: number;
    reactiveBackground: boolean;
    backgroundIntensity: number;
    loungeEnabled: boolean;
    loungeIdleMinutes: number;
    showClock: boolean;
    highContrast: boolean;
    focusRing: boolean;
    roundedCorners: boolean;
    hoverMask: boolean;
  };
  studio: {
    preset: StudioPreset;
    exportFolder: string;
    queueRenders: boolean;
    beforeAfter: boolean;
    autosave: boolean;
    sharedAssets: boolean;
    keepOriginals: boolean;
  };
  progress: {
    weeklyGoalMinutes: number;
    streak: boolean;
    flames: boolean;
    friendsActivity: boolean;
    challenges: boolean;
    shareCaptures: boolean;
    highlightAchievements: boolean;
  };
  updates: {
    channel: UpdateChannel;
    autoCheck: boolean;
    keepSession: boolean;
    showNotes: boolean;
  };
  performance: {
    ecoMode: boolean;
    imageCache: boolean;
    virtualizeLists: boolean;
    diagnostics: boolean;
  };
  accessibility: {
    keyboardNav: boolean;
    textScale: number;
    describeAnimations: boolean;
    reduceFlashing: boolean;
    largeHitAreas: boolean;
    underlineLinks: boolean;
  };
  data: {
    activityDays: string[];
    collections: LibraryCollection[];
    scanLog: ScanLogEntry[];
    lastSession: LaunchSession | null;
    sessions: PlayerSession[];
  };
}

const DEFAULT_PREFERENCES_VALUE: LauncherPreferences = {
  library: {
    view: 'grid',
    density: 'comfortable',
    favoritesFirst: true,
    continueCard: true,
    confirmRemove: true,
    showPlatform: true,
    showPlaytime: true,
    pageSize: 48,
  },
  scan: {
    autoOnStart: false,
    useCache: true,
    journal: true,
    includeHome: true,
    timeoutSec: 120,
    extraFolders: [],
  },
  launch: {
    countdownSeconds: 3,
    queue: false,
    argsByGame: {},
    resumeAfterCrash: true,
    quickLaunch: true,
    confirmScripts: true,
  },
  appearance: {
    miniMode: false,
    animationSpeed: 1,
    reactiveBackground: true,
    backgroundIntensity: 65,
    loungeEnabled: false,
    loungeIdleMinutes: 5,
    showClock: true,
    highContrast: false,
    focusRing: true,
    roundedCorners: true,
    hoverMask: false,
  },
  studio: {
    preset: 'web',
    exportFolder: 'Téléchargements',
    queueRenders: true,
    beforeAfter: true,
    autosave: true,
    sharedAssets: true,
    keepOriginals: true,
  },
  progress: {
    weeklyGoalMinutes: 300,
    streak: true,
    flames: true,
    friendsActivity: true,
    challenges: true,
    shareCaptures: true,
    highlightAchievements: true,
  },
  updates: {
    channel: 'stable',
    autoCheck: true,
    keepSession: true,
    showNotes: true,
  },
  performance: {
    ecoMode: false,
    imageCache: true,
    virtualizeLists: true,
    diagnostics: true,
  },
  accessibility: {
    keyboardNav: true,
    textScale: 1,
    describeAnimations: true,
    reduceFlashing: false,
    largeHitAreas: false,
    underlineLinks: false,
  },
  data: {
    activityDays: [],
    collections: [],
    scanLog: [],
    lastSession: null,
    sessions: [],
  },
};

export const DEFAULT_PREFERENCES: LauncherPreferences = Object.freeze(DEFAULT_PREFERENCES_VALUE);

export type PreferenceSection = Exclude<keyof LauncherPreferences, 'data'>;

function todayKey(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Jours consécutifs d'activité, en partant d'aujourd'hui ou d'hier. */
export function computeStreak(days: string[], now = new Date()): number {
  const unique = new Set(days);
  const cursor = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (!unique.has(todayKey(cursor))) cursor.setDate(cursor.getDate() - 1);
  let streak = 0;
  while (unique.has(todayKey(cursor)) && streak < 400) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

/**
 * Sept paliers de flamme. L'indice 0 correspond à l'absence de série.
 * Chaque seuil est le nombre de jours consécutifs qui ouvre le palier.
 */
export const FLAME_THRESHOLDS = [0, 1, 3, 7, 14, 30, 60, 100] as const;

/** Niveau de flamme : 0 à 7, pour l'affichage de la série. */
export function flameLevel(streak: number): number {
  if (!Number.isFinite(streak) || streak <= 0) return 0;
  let level = 0;
  for (let index = 1; index < FLAME_THRESHOLDS.length; index += 1) {
    if (streak >= FLAME_THRESHOLDS[index]) level = index;
  }
  return level;
}

/** Nombre de jours à atteindre pour le palier suivant, ou null au maximum. */
export function nextFlameThreshold(streak: number): number | null {
  const level = flameLevel(streak);
  return level >= FLAME_THRESHOLDS.length - 1 ? null : FLAME_THRESHOLDS[level + 1];
}

export const FLAME_LABELS = [
  'Aucune série',
  'Étincelle',
  'Braise',
  'Flamme',
  'Flamme vive',
  'Brasier',
  'Flamme bleue',
  'Flamme légendaire',
];

/** Les sept derniers jours, du plus ancien à aujourd'hui. */
export function lastSevenDays(days: string[], now = new Date()): { key: string; active: boolean }[] {
  const unique = new Set(days);
  const result: { key: string; active: boolean }[] = [];
  for (let offset = 6; offset >= 0; offset -= 1) {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    date.setDate(date.getDate() - offset);
    const key = todayKey(date);
    result.push({ key, active: unique.has(key) });
  }
  return result;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Fusionne des préférences enregistrées avec les valeurs par défaut.
 * Seules les clés connues et de même type sont reprises : une section absente
 * ou corrompue ne fait pas perdre les autres réglages du compte.
 */
export function mergePreferences(
  saved: Partial<LauncherPreferences> | undefined,
): LauncherPreferences {
  const result = structuredClone(DEFAULT_PREFERENCES) as LauncherPreferences;
  if (!isRecord(saved)) return result;
  for (const key of Object.keys(result) as (keyof LauncherPreferences)[]) {
    const value = (saved as Record<string, unknown>)[key];
    if (!isRecord(value)) continue;
    const target = result[key] as unknown as Record<string, unknown>;
    for (const field of Object.keys(target)) {
      if (!(field in value)) continue;
      const incoming = value[field];
      const current = target[field];
      if (Array.isArray(current)) {
        if (Array.isArray(incoming)) target[field] = incoming;
      } else if (isRecord(current)) {
        if (isRecord(incoming)) target[field] = { ...current, ...incoming };
      } else if (current === null) {
        if (incoming === null || isRecord(incoming)) target[field] = incoming;
      } else if (typeof incoming === typeof current) {
        target[field] = incoming;
      }
    }
  }
  return result;
}

interface PreferencesState {
  preferences: LauncherPreferences;
  update: <K extends PreferenceSection>(
    section: K,
    patch: Partial<LauncherPreferences[K]>,
  ) => void;
  updateData: (patch: Partial<LauncherPreferences['data']>) => void;
  resetSection: (section: PreferenceSection) => void;
  resetAll: () => void;
  recordActivity: () => void;
  addCollection: (name: string, color?: string) => string | null;
  removeCollection: (collectionId: string) => void;
  renameCollection: (collectionId: string, name: string) => void;
  toggleGameInCollection: (collectionId: string, gameId: string) => void;
  setGameArgs: (gameId: string, args: string) => void;
  noteLaunch: (game: { id: string; title: string }) => void;
  clearSession: () => void;
  addScanLog: (entry: Omit<ScanLogEntry, 'at'>) => void;
}

const COLLECTION_COLORS = ['#60A5FA', '#F472B6', '#34D399', '#FBBF24', '#A78BFA', '#FB7185'];

export const usePreferencesStore = create<PreferencesState>()(
  persist(
    (set, get) => ({
      preferences: mergePreferences(undefined),

      update: (section, patch) =>
        set((state) => ({
          preferences: {
            ...state.preferences,
            [section]: { ...state.preferences[section], ...patch },
          },
        })),

      updateData: (patch) =>
        set((state) => ({
          preferences: {
            ...state.preferences,
            data: { ...state.preferences.data, ...patch },
          },
        })),

      resetSection: (section) =>
        set((state) => ({
          preferences: {
            ...state.preferences,
            [section]: structuredClone(DEFAULT_PREFERENCES[section]),
          },
        })),

      resetAll: () => set({ preferences: mergePreferences(undefined) }),

      recordActivity: () => {
        const key = todayKey();
        const days = get().preferences.data.activityDays;
        if (days.includes(key)) return;
        set((state) => ({
          preferences: {
            ...state.preferences,
            data: {
              ...state.preferences.data,
              activityDays: [...days, key].slice(-400),
            },
          },
        }));
      },

      addCollection: (name, color) => {
        const clean = name.trim();
        if (!clean) return null;
        const state = get();
        if (
          state.preferences.data.collections.some(
            (collection) => collection.name.toLowerCase() === clean.toLowerCase(),
          )
        ) {
          return null;
        }
        const id = `col-${Date.now().toString(36)}`;
        const collection: LibraryCollection = {
          id,
          name: clean,
          gameIds: [],
          color:
            color ??
            COLLECTION_COLORS[state.preferences.data.collections.length % COLLECTION_COLORS.length],
        };
        set((current) => ({
          preferences: {
            ...current.preferences,
            data: {
              ...current.preferences.data,
              collections: [...current.preferences.data.collections, collection],
            },
          },
        }));
        return id;
      },

      removeCollection: (collectionId) =>
        set((state) => ({
          preferences: {
            ...state.preferences,
            data: {
              ...state.preferences.data,
              collections: state.preferences.data.collections.filter(
                (collection) => collection.id !== collectionId,
              ),
            },
          },
        })),

      renameCollection: (collectionId, name) => {
        const clean = name.trim();
        if (!clean) return;
        set((state) => ({
          preferences: {
            ...state.preferences,
            data: {
              ...state.preferences.data,
              collections: state.preferences.data.collections.map((collection) =>
                collection.id === collectionId ? { ...collection, name: clean } : collection,
              ),
            },
          },
        }));
      },

      toggleGameInCollection: (collectionId, gameId) =>
        set((state) => ({
          preferences: {
            ...state.preferences,
            data: {
              ...state.preferences.data,
              collections: state.preferences.data.collections.map((collection) => {
                if (collection.id !== collectionId) return collection;
                const exists = collection.gameIds.includes(gameId);
                return {
                  ...collection,
                  gameIds: exists
                    ? collection.gameIds.filter((id) => id !== gameId)
                    : [...collection.gameIds, gameId],
                };
              }),
            },
          },
        })),

      setGameArgs: (gameId, args) =>
        set((state) => {
          const argsByGame = { ...state.preferences.launch.argsByGame };
          if (args.trim()) argsByGame[gameId] = args.trim();
          else delete argsByGame[gameId];
          return {
            preferences: {
              ...state.preferences,
              launch: { ...state.preferences.launch, argsByGame },
            },
          };
        }),

      noteLaunch: (game) =>
        set((state) => ({
          preferences: {
            ...state.preferences,
            data: {
              ...state.preferences.data,
              lastSession: {
                gameId: game.id,
                title: game.title,
                startedAt: new Date().toISOString(),
              },
              sessions: [
                { gameId: game.id, title: game.title, at: new Date().toISOString() },
                ...state.preferences.data.sessions,
              ].slice(0, 200),
              activityDays: state.preferences.data.activityDays.includes(todayKey())
                ? state.preferences.data.activityDays
                : [...state.preferences.data.activityDays, todayKey()].slice(-400),
            },
          },
        })),

      clearSession: () =>
        set((state) => ({
          preferences: {
            ...state.preferences,
            data: { ...state.preferences.data, lastSession: null },
          },
        })),

      addScanLog: (entry) =>
        set((state) => ({
          preferences: {
            ...state.preferences,
            data: {
              ...state.preferences.data,
              scanLog: [
                { ...entry, at: new Date().toISOString() },
                ...state.preferences.data.scanLog,
              ].slice(0, 12),
            },
          },
        })),
    }),
    {
      name: 'gl.launcher.preferences.v1',
      version: 2,
      migrate: (persisted) => persisted as PreferencesState,
      partialize: (state) => ({ preferences: state.preferences }),
      merge: (persisted, current) => {
        const raw = persisted as { preferences?: Partial<LauncherPreferences> } | undefined;
        return { ...current, preferences: mergePreferences(raw?.preferences) };
      },
    },
  ),
);

export function usePreferences(): LauncherPreferences {
  return usePreferencesStore((state) => state.preferences);
}

/** Sélecteur ciblé : ne re-rend le composant que quand la valeur choisie change. */
export function usePreferencesSelector<T>(selector: (preferences: LauncherPreferences) => T): T {
  return usePreferencesStore((state) => selector(state.preferences));
}
