import { isSafeJson, isPlainObject } from '@/launcher/presets/schema';
import { BACKGROUND_IDS, BACKGROUND_PAGES } from '@/launcher/backgrounds/catalog';
import { NOTIFICATION_CATEGORIES, isNotificationCategory, type NotificationCategory } from '@/launcher/notifications/categories';
import { MOBILE_MAX_SHORTCUTS, DEFAULT_MOBILE_SHORTCUTS, mobileShortcut } from '@/launcher/mobile/mobileStore';
import { SHORTCUT_APPS, builtinWidget, shortcutApp } from '@/launcher/widgets/catalog';
import type { WidgetInstance } from '@/launcher/widgets/store';
import { isLiteMode, type LiteMode } from '@/launcher/lite/store';
import type {
  CardSize,
  LibraryInfoToggles,
  LibraryLayoutView,
} from '@/launcher/library/layoutStore';
import type { Density } from '@/launcher/preferences';

export const PROFILES_STORAGE_KEY = 'gl.launcher.profiles.v1';
export const PROFILE_FILE_FORMAT = 'onyx.profile';
export const PROFILE_VERSION = 1;
export const PROFILE_NAME_MAX = 50;
export const PROFILE_DESCRIPTION_MAX = 200;
export const PROFILE_MAX = 30;
export const PROFILE_MAX_WIDGETS = 12;

export type ProfileIcon = 'briefcase' | 'gamepad' | 'feather' | 'zap' | 'palette' | 'sliders';
export type ProfileBackgrounds = Record<string, string>;

export interface ProfileConfig {
  widgets: WidgetInstance[];
  mobileShortcuts: string[];
  library: {
    view: LibraryLayoutView;
    cardSize: CardSize;
    favoritesFirst: boolean;
    density: Density;
    pinned: string[];
    info: LibraryInfoToggles;
  };
  notifications: {
    disabledCategories: NotificationCategory[];
    priorityOnly: boolean;
  };
  motion: {
    springAnimations: boolean;
    hapticsEnabled: boolean;
    visualFallback: boolean;
  };
  backgrounds: ProfileBackgrounds;
  favoriteApps: string[];
  display: {
    miniMode: boolean;
    highContrast: boolean;
    reduceFlashing: boolean;
  };
  performance: {
    ecoMode: boolean;
    liteMode: LiteMode;
    reactiveBackground: boolean;
    animationSpeed: number;
  };
}

export interface UsageProfile extends ProfileConfig {
  id: string;
  name: string;
  description: string;
  builtin: boolean;
  icon: ProfileIcon;
  accent: string;
  createdAt: string;
  updatedAt: string;
}

/** Contenu publiable d’un profil dans la boutique (« Profils de travail »). */
export function profileShopPayload(profile: UsageProfile): Record<string, unknown> {
  return {
    profile: {
      name: profile.name,
      description: profile.description,
      icon: profile.icon,
      accent: profile.accent,
      widgets: profile.widgets,
      mobileShortcuts: profile.mobileShortcuts,
      library: profile.library,
      notifications: profile.notifications,
      motion: profile.motion,
      backgrounds: profile.backgrounds,
      favoriteApps: profile.favoriteApps,
      display: profile.display,
      performance: profile.performance,
    },
  };
}

const BUILTIN_STAMP = '2026-01-01T00:00:00.000Z';
const DEFAULT_INFO: LibraryInfoToggles = {
  platform: true,
  playtime: true,
  lastPlayed: true,
  favorite: true,
};
const ALL_PAGES = BACKGROUND_PAGES.map((page) => page.key);

function allBackgrounds(id: string): ProfileBackgrounds {
  return Object.fromEntries(ALL_PAGES.map((page) => [page, id]));
}

function baseConfig(): ProfileConfig {
  return {
    widgets: [
      { id: 'widget-clock', type: 'clock', w: 2, h: 1, config: { format: '24h', showDate: true } },
      { id: 'widget-notes', type: 'quickNotes', w: 2, h: 2, config: { text: '' } },
    ],
    mobileShortcuts: [...DEFAULT_MOBILE_SHORTCUTS],
    library: {
      view: 'covers',
      cardSize: 'md',
      favoritesFirst: true,
      density: 'comfortable',
      pinned: [],
      info: { ...DEFAULT_INFO },
    },
    notifications: { disabledCategories: [], priorityOnly: false },
    motion: { springAnimations: true, hapticsEnabled: true, visualFallback: true },
    backgrounds: allBackgrounds('waves'),
    favoriteApps: ['library', 'catalog', 'downloads', 'scanner'],
    display: { miniMode: false, highContrast: false, reduceFlashing: false },
    performance: {
      ecoMode: false,
      liteMode: 'off',
      reactiveBackground: true,
      animationSpeed: 1,
    },
  };
}

function makeBuiltin(
  id: string,
  name: string,
  description: string,
  icon: ProfileIcon,
  accent: string,
  config: ProfileConfig,
): UsageProfile {
  return {
    ...config,
    id,
    name,
    description,
    builtin: true,
    icon,
    accent,
    createdAt: BUILTIN_STAMP,
    updatedAt: BUILTIN_STAMP,
  };
}

export const BUILTIN_PROFILE_IDS = ['work', 'gaming', 'minimal', 'performance', 'creation', 'custom'] as const;
export type BuiltinProfileId = (typeof BUILTIN_PROFILE_IDS)[number];

/** Définitions des six modes proposés par défaut. */
export function builtinProfiles(): UsageProfile[] {
  const custom = baseConfig();
  const work: ProfileConfig = {
    ...baseConfig(),
    widgets: [
      { id: 'widget-clock', type: 'clock', w: 2, h: 1, config: { format: '24h', showDate: true } },
      { id: 'widget-notes', type: 'quickNotes', w: 2, h: 2, config: { text: '' } },
      { id: 'widget-calendar', type: 'calendar', w: 2, h: 2, config: {} },
      {
        id: 'widget-shortcuts',
        type: 'shortcuts',
        w: 2,
        h: 1,
        config: { apps: ['home', 'library', 'scanner', 'notifications', 'settings', 'presets'] },
      },
    ],
    mobileShortcuts: ['library', 'notifications', 'presets', 'settings', 'shop'],
    library: {
      view: 'covers',
      cardSize: 'sm',
      favoritesFirst: true,
      density: 'comfortable',
      pinned: [],
      info: { platform: true, playtime: false, lastPlayed: true, favorite: true },
    },
    notifications: {
      disabledCategories: ['friendActivity', 'communityPost', 'event', 'gameLaunched'],
      priorityOnly: false,
    },
    backgrounds: allBackgrounds('none'),
    favoriteApps: ['home', 'library', 'scanner', 'notifications', 'settings', 'presets'],
    display: { miniMode: false, highContrast: false, reduceFlashing: true },
    performance: {
      ecoMode: false,
      liteMode: 'off',
      reactiveBackground: false,
      animationSpeed: 0.8,
    },
  };
  const gaming: ProfileConfig = {
    ...baseConfig(),
    widgets: [
      { id: 'widget-clock', type: 'clock', w: 2, h: 1, config: { format: '24h', showDate: true } },
      { id: 'widget-gameStats', type: 'gameStats', w: 2, h: 1, config: {} },
      { id: 'widget-downloads', type: 'downloads', w: 2, h: 1, config: {} },
      { id: 'widget-friends', type: 'friends', w: 2, h: 2, config: {} },
      {
        id: 'widget-shortcuts',
        type: 'shortcuts',
        w: 2,
        h: 1,
        config: { apps: ['library', 'catalog', 'downloads', 'shop', 'widgets', 'notifications'] },
      },
    ],
    mobileShortcuts: ['library', 'catalog', 'downloads', 'friends', 'community', 'notifications'],
    backgrounds: allBackgrounds('aurora'),
    favoriteApps: ['library', 'catalog', 'downloads', 'shop', 'widgets', 'notifications'],
  };
  const minimal: ProfileConfig = {
    ...baseConfig(),
    widgets: [{ id: 'widget-clock', type: 'clock', w: 2, h: 1, config: { format: '24h', showDate: true } }],
    mobileShortcuts: ['library', 'settings'],
    library: {
      view: 'covers',
      cardSize: 'sm',
      favoritesFirst: true,
      density: 'compact',
      pinned: [],
      info: { platform: false, playtime: false, lastPlayed: false, favorite: true },
    },
    notifications: {
      disabledCategories: [
        'downloadStarted',
        'gameLaunched',
        'friendActivity',
        'communityPost',
        'event',
        'updateCompleted',
      ],
      priorityOnly: true,
    },
    motion: { springAnimations: false, hapticsEnabled: false, visualFallback: true },
    backgrounds: allBackgrounds('none'),
    favoriteApps: ['library'],
    display: { miniMode: false, highContrast: false, reduceFlashing: true },
    performance: {
      ecoMode: true,
      liteMode: 'off',
      reactiveBackground: false,
      animationSpeed: 0,
    },
  };
  const performance: ProfileConfig = {
    ...baseConfig(),
    widgets: [
      { id: 'widget-clock', type: 'clock', w: 2, h: 1, config: { format: '24h', showDate: true } },
      { id: 'widget-system', type: 'system', w: 2, h: 1, config: {} },
    ],
    mobileShortcuts: ['library', 'downloads', 'settings', 'widgets'],
    library: {
      view: 'covers',
      cardSize: 'sm',
      favoritesFirst: true,
      density: 'compact',
      pinned: [],
      info: { platform: false, playtime: false, lastPlayed: false, favorite: false },
    },
    notifications: {
      disabledCategories: [
        'downloadStarted',
        'downloadCompleted',
        'gameInstalled',
        'gameLaunched',
        'friendActivity',
        'communityPost',
        'event',
        'updateCompleted',
      ],
      priorityOnly: true,
    },
    motion: { springAnimations: false, hapticsEnabled: false, visualFallback: false },
    backgrounds: allBackgrounds('none'),
    favoriteApps: ['library', 'downloads', 'settings'],
    display: { miniMode: true, highContrast: false, reduceFlashing: true },
    performance: {
      ecoMode: true,
      liteMode: 'manual',
      reactiveBackground: false,
      animationSpeed: 0,
    },
  };
  const creation: ProfileConfig = {
    ...baseConfig(),
    widgets: [
      { id: 'widget-clock', type: 'clock', w: 2, h: 1, config: { format: '24h', showDate: true } },
      { id: 'widget-notes', type: 'quickNotes', w: 2, h: 2, config: { text: '' } },
      { id: 'widget-calendar', type: 'calendar', w: 2, h: 2, config: {} },
      {
        id: 'widget-shortcuts',
        type: 'shortcuts',
        w: 2,
        h: 1,
        config: { apps: ['themes', 'shop', 'presets', 'widgets', 'profiles', 'notifications'] },
      },
    ],
    mobileShortcuts: ['themes', 'shop', 'widgets', 'presets', 'notifications', 'settings'],
    library: {
      view: 'covers',
      cardSize: 'lg',
      favoritesFirst: false,
      density: 'comfortable',
      pinned: [],
      info: { platform: true, playtime: true, lastPlayed: true, favorite: true },
    },
    notifications: {
      disabledCategories: ['gameLaunched', 'downloadStarted'],
      priorityOnly: false,
    },
    backgrounds: allBackgrounds('prism'),
    favoriteApps: ['themes', 'shop', 'presets', 'widgets', 'profiles', 'notifications'],
  };
  return [
    makeBuiltin('work', 'Travail', 'Concentration maximale : fond sobre, widgets utiles et notifications filtrées.', 'briefcase', '#7C9CFF', work),
    makeBuiltin('gaming', 'Gaming', 'Bibliothèque, statistiques, amis et téléchargements à portée de main.', 'gamepad', '#3CE6B0', gaming),
    makeBuiltin('minimal', 'Minimal', 'L’essentiel seulement : une horloge, deux raccourcis, animations discrètes.', 'feather', '#A9ADB5', minimal),
    makeBuiltin('performance', 'Performance', 'Mode Lite immédiat, mode éco et arrière-plans figés pour libérer des ressources.', 'zap', '#FFB86B', performance),
    makeBuiltin('creation', 'Création', 'Outils de personnalisation, éditeur de thèmes et boutique au premier plan.', 'palette', '#C084FC', creation),
    makeBuiltin('custom', 'Personnalisé', 'Configuration neutre de référence, prête à être adaptée puis enregistrée.', 'sliders', '#9AB8FF', custom),
  ];
}

export function profileModeLabel(name: string): string {
  return /^mode\s/i.test(name.trim()) ? name.trim() : `Mode ${name.trim()}`;
}

function stringList(raw: unknown, max: number): string[] {
  if (!Array.isArray(raw)) return [];
  return Array.from(new Set(raw.filter((entry): entry is string => typeof entry === 'string'))).slice(0, max);
}

function sanitizeWidgets(raw: unknown): WidgetInstance[] {
  if (!Array.isArray(raw)) return [];
  const widgets: WidgetInstance[] = [];
  const seenIds = new Set<string>();
  for (const entry of raw) {
    if (widgets.length >= PROFILE_MAX_WIDGETS) break;
    if (!isPlainObject(entry)) continue;
    const type = typeof entry.type === 'string' ? entry.type.trim().slice(0, 60) : '';
    const builtin = builtinWidget(type);
    if (!builtin && !/^community:[a-z0-9][a-z0-9-]{1,40}$/.test(type)) continue;
    if (seenIds.has(type)) continue;
    const rawId = typeof entry.id === 'string' && entry.id.trim() ? entry.id.trim().slice(0, 60) : `widget-${type.replace(/[^a-z0-9]+/gi, '-')}`;
    const id = seenIds.has(rawId) ? `${rawId}-${widgets.length + 1}` : rawId;
    const defaultSize = builtin?.defaultSize ?? { w: 2, h: 1 };
    const minSize = builtin?.minSize ?? { w: 1, h: 1 };
    const w = typeof entry.w === 'number' && Number.isFinite(entry.w) ? Math.round(entry.w) : defaultSize.w;
    const h = typeof entry.h === 'number' && Number.isFinite(entry.h) ? Math.round(entry.h) : defaultSize.h;
    const config =
      isPlainObject(entry.config) && isSafeJson(entry.config) ? (entry.config as Record<string, unknown>) : {};
    widgets.push({
      id,
      type,
      w: Math.min(4, Math.max(minSize.w, w)),
      h: Math.min(3, Math.max(minSize.h, h)),
      config,
      collapsed: entry.collapsed === true,
    });
    seenIds.add(id);
  }
  return widgets;
}

function sanitizeBackgrounds(raw: unknown): ProfileBackgrounds {
  if (!isPlainObject(raw)) return {};
  const backgrounds: ProfileBackgrounds = {};
  for (const page of BACKGROUND_PAGES) {
    const value = raw[page.key];
    if (typeof value === 'string' && BACKGROUND_IDS.has(value)) backgrounds[page.key] = value;
  }
  return backgrounds;
}

const PROFILE_ICONS: ProfileIcon[] = ['briefcase', 'gamepad', 'feather', 'zap', 'palette', 'sliders'];

/** Valide et normalise un profil importé ou relu du stockage local. */
export function normalizeProfile(raw: unknown): UsageProfile | null {
  if (!isPlainObject(raw)) return null;
  const name = typeof raw.name === 'string' ? raw.name.trim().slice(0, PROFILE_NAME_MAX) : '';
  if (!name) return null;
  const base = baseConfig();
  const libraryRaw = isPlainObject(raw.library) ? raw.library : {};
  const infoRaw = isPlainObject(libraryRaw.info) ? libraryRaw.info : {};
  const view: LibraryLayoutView =
    libraryRaw.view === 'cards' || libraryRaw.view === 'list' ? libraryRaw.view : 'covers';
  const cardSize: CardSize = libraryRaw.cardSize === 'sm' || libraryRaw.cardSize === 'lg' ? libraryRaw.cardSize : 'md';
  const density: Density =
    libraryRaw.density === 'compact' || libraryRaw.density === 'spacious' ? libraryRaw.density : 'comfortable';
  const notificationsRaw = isPlainObject(raw.notifications) ? raw.notifications : {};
  const disabledCategories = Array.isArray(notificationsRaw.disabledCategories)
    ? Array.from(
        new Set(
          notificationsRaw.disabledCategories.filter(
            (entry): entry is NotificationCategory => isNotificationCategory(entry),
          ),
        ),
      )
    : [];
  const motionRaw = isPlainObject(raw.motion) ? raw.motion : {};
  const displayRaw = isPlainObject(raw.display) ? raw.display : {};
  const performanceRaw = isPlainObject(raw.performance) ? raw.performance : {};
  const animationSpeedRaw =
    typeof performanceRaw.animationSpeed === 'number' && Number.isFinite(performanceRaw.animationSpeed)
      ? performanceRaw.animationSpeed
      : 1;
  const mobileShortcuts = Array.from(
    new Set(
      (Array.isArray(raw.mobileShortcuts) ? raw.mobileShortcuts : []).filter(
        (entry): entry is string => typeof entry === 'string' && Boolean(mobileShortcut(entry)),
      ),
    ),
  ).slice(0, MOBILE_MAX_SHORTCUTS);
  const favoriteApps = stringList(raw.favoriteApps, 8).filter((id) => Boolean(shortcutApp(id)));
  const accent =
    typeof raw.accent === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw.accent) ? raw.accent.toUpperCase() : '#9AB8FF';
  const createdAt = typeof raw.createdAt === 'string' ? raw.createdAt : new Date().toISOString();
  const updatedAt = typeof raw.updatedAt === 'string' ? raw.updatedAt : createdAt;
  return {
    id: typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim().slice(0, 60) : `profile-${Date.now().toString(36)}`,
    name,
    description: typeof raw.description === 'string' ? raw.description.trim().slice(0, PROFILE_DESCRIPTION_MAX) : '',
    builtin: false,
    icon: PROFILE_ICONS.includes(raw.icon as ProfileIcon) ? (raw.icon as ProfileIcon) : 'sliders',
    accent,
    createdAt,
    updatedAt,
    widgets: sanitizeWidgets(raw.widgets),
    mobileShortcuts: mobileShortcuts.length > 0 ? mobileShortcuts : [...base.mobileShortcuts],
    library: {
      view,
      cardSize,
      favoritesFirst: libraryRaw.favoritesFirst !== false,
      density,
      pinned: stringList(libraryRaw.pinned, 60),
      info: {
        platform: infoRaw.platform !== false,
        playtime: infoRaw.playtime !== false,
        lastPlayed: infoRaw.lastPlayed !== false,
        favorite: infoRaw.favorite !== false,
      },
    },
    notifications: {
      disabledCategories,
      priorityOnly: notificationsRaw.priorityOnly === true,
    },
    motion: {
      springAnimations: motionRaw.springAnimations !== false,
      hapticsEnabled: motionRaw.hapticsEnabled !== false,
      visualFallback: motionRaw.visualFallback !== false,
    },
    backgrounds: sanitizeBackgrounds(raw.backgrounds),
    favoriteApps: favoriteApps.length > 0 ? favoriteApps : [...base.favoriteApps],
    display: {
      miniMode: displayRaw.miniMode === true,
      highContrast: displayRaw.highContrast === true,
      reduceFlashing: displayRaw.reduceFlashing === true,
    },
    performance: {
      ecoMode: performanceRaw.ecoMode === true,
      liteMode: isLiteMode(performanceRaw.liteMode) ? performanceRaw.liteMode : 'off',
      reactiveBackground: performanceRaw.reactiveBackground !== false,
      animationSpeed: Math.min(2, Math.max(0.25, Math.round(animationSpeedRaw * 10) / 10)),
    },
  };
}

/** Enveloppe exportable et versionnée d'un profil. */
export function buildProfileExport(profile: UsageProfile): Record<string, unknown> {
  return {
    format: PROFILE_FILE_FORMAT,
    version: PROFILE_VERSION,
    exportedAt: new Date().toISOString(),
    profile: {
      name: profile.name,
      description: profile.description,
      icon: profile.icon,
      accent: profile.accent,
      widgets: profile.widgets,
      mobileShortcuts: profile.mobileShortcuts,
      library: profile.library,
      notifications: profile.notifications,
      motion: profile.motion,
      backgrounds: profile.backgrounds,
      favoriteApps: profile.favoriteApps,
      display: profile.display,
      performance: profile.performance,
    },
  };
}

/** Extrait le profil d'un fichier ou d'une publication de boutique. */
export function parseProfileImport(input: unknown): UsageProfile | null {
  let raw: unknown = input;
  if (typeof input === 'string') {
    try {
      raw = JSON.parse(input);
    } catch {
      return null;
    }
  }
  if (!isPlainObject(raw)) return null;
  if ('format' in raw) {
    if (raw.format !== PROFILE_FILE_FORMAT) return null;
    if (typeof raw.version !== 'number' || !Number.isInteger(raw.version) || raw.version < 1 || raw.version > PROFILE_VERSION) {
      return null;
    }
  }
  const inner = isPlainObject(raw.profile) ? raw.profile : raw;
  return normalizeProfile(inner);
}

export function downloadProfileJson(profile: UsageProfile): boolean {
  try {
    if (typeof document === 'undefined' || typeof URL.createObjectURL !== 'function') return false;
    const payload = buildProfileExport(profile);
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${profile.name.replace(/[^a-z0-9-_]+/gi, '-').toLowerCase() || 'profil'}.onyx-profile.json`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
    return true;
  } catch {
    return false;
  }
}

export { NOTIFICATION_CATEGORIES, MOBILE_MAX_SHORTCUTS, SHORTCUT_APPS };
