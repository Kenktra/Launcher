import type {
  AppearanceSettingsDto,
  AppearanceThemeDto,
  ControlModuleDto,
  ModuleCategory,
  ModuleScope,
  ThemeAvailability,
  ThemeStyle,
  ThemeTokensDto,
  UserPreferencesDto,
} from '../../shared/contracts/index';

export const NEUTRAL_GRAY_TOKENS: ThemeTokensDto = {
  canvas: '#0d0e10',
  base: '#17181b',
  surface: '#1d1f23',
  elevated: '#25272c',
  hover: '#2f3238',
  textPrimary: '#f1f2f4',
  textSecondary: '#a9adb5',
  textMuted: '#71767f',
  accentPrimary: '#d7dbe0',
  accentHover: '#f2f4f7',
  accentSoft: 'rgba(215, 219, 224, 0.14)',
  accentSecondary: '#9ba1aa',
  accentContrast: '#111214',
  borderSubtle: '#303339',
  borderStrong: '#474b53',
  rimTop: 'rgba(255, 255, 255, 0.10)',
  rimSide: 'rgba(255, 255, 255, 0.06)',
  rimBottom: 'rgba(0, 0, 0, 0.30)',
  specularGlow: 'rgba(255, 255, 255, 0.04)',
  causticHighlight: 'rgba(255, 255, 255, 0.03)',
  ambientShadow: 'rgba(0, 0, 0, 0.42)',
  elevatedShadow: 'rgba(0, 0, 0, 0.30)',
  waveDeepStart: '#101114',
  waveDeepMid: '#17191d',
  waveDeepEnd: '#0c0d0f',
  waveMidStart: '#202329',
  waveMidCenter: '#2a2d34',
  waveMidEnd: '#121316',
  waveCrestPrimary: '#8b9098',
  waveCrestSecondary: '#545962',
  orbPrimary: 'rgba(160, 166, 176, 0.10)',
  orbSecondary: 'rgba(120, 126, 136, 0.08)',
  orbTertiary: 'rgba(80, 85, 94, 0.10)',
  chartPrimary: '#d7dbe0',
  chartSecondary: '#9ba1aa',
  chartTertiary: '#656a73',
  fontSans: '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  fontMono: '"JetBrains Mono", "Cascadia Code", ui-monospace, SFMono-Regular, Menlo, monospace',
  radiusCard: 12,
  radiusControl: 9,
  spacingUnit: 4,
  shadowSoft: '0 1px 2px rgba(0, 0, 0, 0.24), 0 8px 24px -16px rgba(0, 0, 0, 0.55)',
  shadowStrong: '0 2px 6px rgba(0, 0, 0, 0.30), 0 18px 48px -24px rgba(0, 0, 0, 0.72)',
  transitionMs: 150,
};

export const LIQUID_GLASS_TOKENS: ThemeTokensDto = {
  canvas: '#080b12',
  base: 'rgba(15, 21, 33, 0.72)',
  surface: 'rgba(23, 32, 48, 0.56)',
  elevated: 'rgba(34, 46, 68, 0.64)',
  hover: 'rgba(48, 64, 92, 0.72)',
  textPrimary: '#f4f7fc',
  textSecondary: '#aebbd0',
  textMuted: '#74839b',
  accentPrimary: '#dbe7f7',
  accentHover: '#ffffff',
  accentSoft: 'rgba(219, 231, 247, 0.16)',
  accentSecondary: '#8fa6c4',
  accentContrast: '#080b12',
  borderSubtle: 'rgba(255, 255, 255, 0.12)',
  borderStrong: 'rgba(255, 255, 255, 0.24)',
  rimTop: 'rgba(255, 255, 255, 0.46)',
  rimSide: 'rgba(219, 231, 247, 0.24)',
  rimBottom: 'rgba(120, 145, 180, 0.16)',
  specularGlow: 'rgba(219, 231, 247, 0.22)',
  causticHighlight: 'rgba(160, 190, 230, 0.14)',
  ambientShadow: 'rgba(2, 5, 12, 0.75)',
  elevatedShadow: 'rgba(160, 190, 230, 0.16)',
  waveDeepStart: '#0a0f1a',
  waveDeepMid: '#16233a',
  waveDeepEnd: '#070a10',
  waveMidStart: '#1c2e4a',
  waveMidCenter: '#2d4a72',
  waveMidEnd: '#0d1624',
  waveCrestPrimary: '#dbe7f7',
  waveCrestSecondary: '#7f9ec7',
  orbPrimary: 'rgba(160, 190, 230, 0.22)',
  orbSecondary: 'rgba(110, 140, 180, 0.16)',
  orbTertiary: 'rgba(70, 95, 130, 0.20)',
  chartPrimary: '#dbe7f7',
  chartSecondary: '#8fa6c4',
  chartTertiary: '#5c7391',
  fontSans: '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  fontMono: '"JetBrains Mono", "Cascadia Code", ui-monospace, SFMono-Regular, Menlo, monospace',
  radiusCard: 16,
  radiusControl: 12,
  spacingUnit: 4,
  shadowSoft: '0 10px 30px -14px rgba(2, 5, 12, 0.75)',
  shadowStrong: '0 24px 54px -12px rgba(2, 5, 12, 0.82)',
  transitionMs: 220,
};

const now = new Date().toISOString();

export const BUILTIN_THEMES: AppearanceThemeDto[] = [
  {
    id: 'neutral-gray',
    name: 'Neutral Gray',
    description:
      'Thème neutre par défaut : surfaces grises opaques, contrastes maîtrisés et cadres sobres qui laissent les visuels des jeux intacts.',
    style: 'neutral',
    status: 'published',
    availability: 'public',
    roles: [],
    userIds: [],
    recommended: true,
    version: 1,
    tokens: NEUTRAL_GRAY_TOKENS,
    createdBy: 'system',
    createdAt: now,
    updatedAt: now,
  },
  {
    id: 'liquid-glass',
    name: 'Liquid Glass',
    description:
      'Le thème historique du launcher : verre translucide, reflets spéculaires, vagues animées et profondeur optique.',
    style: 'glass',
    status: 'published',
    availability: 'public',
    roles: [],
    userIds: [],
    recommended: false,
    version: 1,
    tokens: LIQUID_GLASS_TOKENS,
    createdBy: 'system',
    createdAt: now,
    updatedAt: now,
  },
];

export const DEFAULT_APPEARANCE: AppearanceSettingsDto = {
  defaultThemeId: 'neutral-gray',
  mandatoryThemeId: null,
  roleThemes: {},
  allowUserThemeSelection: true,
  allowUserLayoutCustomization: true,
  updatedAt: now,
  updatedBy: 'system',
};

export const DEFAULT_PREFERENCES: UserPreferencesDto = {
  themeId: null,
  compactNavigation: false,
  reducedMotion: false,
  notifications: { inApp: true },
  updatedAt: now,
};

interface ModuleSeed {
  id: string;
  name: string;
  description: string;
  category: ModuleCategory;
  route: string | null;
  icon: string;
  implemented?: boolean;
  scope?: ModuleScope;
  permissions?: string[];
  dependencies?: string[];
  config?: Record<string, string | number | boolean>;
}

const MODULE_SEEDS: ModuleSeed[] = [
  {
    id: 'library',
    name: 'Bibliothèque',
    description: 'Catalogue personnel, filtres, tri et accès aux fiches de jeux.',
    category: 'Catalogue',
    route: '/library',
    icon: 'Library',
    config: { defaultView: 'grid', showInstalledFirst: true },
  },
  {
    id: 'discover',
    name: 'Discover',
    description: 'Découverte éditoriale du catalogue public.',
    category: 'Catalogue',
    route: '/discover',
    icon: 'Compass',
  },
  {
    id: 'statistics',
    name: 'Statistiques',
    description: 'Temps de jeu, sessions, séries temporelles et répartition par jeu.',
    category: 'Progression',
    route: '/statistics',
    icon: 'BarChart3',
  },
  {
    id: 'profile',
    name: 'Profil joueur',
    description: 'Profil public, bio, avatar et préférences visibles.',
    category: 'Progression',
    route: '/profile',
    icon: 'User',
  },
  {
    id: 'achievements',
    name: 'Badges et succès',
    description: 'Succès débloqués, badges et découvertes.',
    category: 'Progression',
    route: '/discoveries',
    icon: 'Award',
    dependencies: ['statistics'],
  },
  {
    id: 'xp-levels',
    name: 'XP et niveaux',
    description: 'Progression XP, niveau et titre du joueur.',
    category: 'Progression',
    route: '/statistics',
    icon: 'Sparkles',
    dependencies: ['statistics'],
  },
  {
    id: 'friends',
    name: 'Amis',
    description: 'Demandes d’amis, comparaisons et confidentialité.',
    category: 'Social',
    route: '/friends',
    icon: 'Users',
    dependencies: ['profile'],
  },
  {
    id: 'friend-activity',
    name: 'Activité des amis',
    description: 'Flux d’activité sociale et sessions récentes des amis.',
    category: 'Social',
    route: '/friends',
    icon: 'Radio',
    dependencies: ['friends'],
  },
  {
    id: 'studios',
    name: 'Studios',
    description: 'Pages publiques et espaces de travail des studios.',
    category: 'Création',
    route: '/studios',
    icon: 'Store',
  },
  {
    id: 'publishing',
    name: 'Publication de jeux',
    description: 'Création de projets, soumission de versions et workflow de revue.',
    category: 'Création',
    route: '/studio',
    icon: 'UploadCloud',
    permissions: ['developer.publish'],
    dependencies: ['studios'],
  },
  {
    id: 'downloads',
    name: 'Téléchargements',
    description: 'File de téléchargement, reprise et vérification SHA-256.',
    category: 'Système',
    route: '/downloads',
    icon: 'Download',
    permissions: ['games.download'],
    config: { maxConcurrent: 3 },
  },
  {
    id: 'notifications',
    name: 'Notifications',
    description: 'Notifications de plateforme et de publication.',
    category: 'Système',
    route: '/notifications',
    icon: 'Bell',
  },
  {
    id: 'messaging',
    name: 'Messagerie',
    description: 'Messagerie privée entre membres. Le module doit être développé et validé avant activation.',
    category: 'Social',
    route: null,
    icon: 'MessageSquare',
    implemented: false,
  },
  {
    id: 'collections',
    name: 'Collections',
    description: 'Collections personnelles de jeux et catégories intelligentes.',
    category: 'Catalogue',
    route: '/collection',
    icon: 'FolderHeart',
    dependencies: ['library'],
  },
  {
    id: 'favorites',
    name: 'Favoris',
    description: 'Jeux favoris et accès rapide depuis la bibliothèque.',
    category: 'Catalogue',
    route: '/library',
    icon: 'Heart',
    dependencies: ['library'],
  },
  {
    id: 'leaderboard',
    name: 'Classements',
    description: 'Classement global des joueurs. Le module doit être développé et validé avant activation.',
    category: 'Social',
    route: null,
    icon: 'Trophy',
    implemented: false,
  },
  {
    id: 'play-history',
    name: 'Historique de jeu',
    description: 'Sessions passées, corrections et reprise d’activité.',
    category: 'Progression',
    route: '/statistics',
    icon: 'History',
    dependencies: ['statistics'],
  },
  {
    id: 'community',
    name: 'Pages communautaires',
    description: 'Pages communauté et profils de développeurs.',
    category: 'Social',
    route: '/community',
    icon: 'Globe',
  },
  {
    id: 'customization',
    name: 'Personnalisation du launcher',
    description: 'Préférences d’affichage, thème personnel et organisation de l’interface.',
    category: 'Personnalisation',
    route: '/settings',
    icon: 'Palette',
  },
];

export function createDefaultModules(): ControlModuleDto[] {
  return MODULE_SEEDS.map((seed) => ({
    id: seed.id,
    name: seed.name,
    description: seed.description,
    version: '1.0.0',
    category: seed.category,
    route: seed.route,
    icon: seed.icon,
    implemented: seed.implemented ?? true,
    enabled: seed.implemented ?? true,
    scope: seed.scope ?? 'public',
    hidden: false,
    roles: [],
    userIds: [],
    permissions: seed.permissions ?? [],
    dependencies: seed.dependencies ?? [],
    config: seed.config ?? {},
    history: [],
    createdAt: now,
    updatedAt: now,
  }));
}

const CSS_COLOR_PATTERN =
  /^(#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})|rgba?\([^)]{3,80}\)|hsla?\([^)]{3,80}\)|transparent|currentColor)$/i;

const FONT_STACKS = new Set(
  [
    '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    '"IBM Plex Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    'Georgia, "Times New Roman", serif',
    '"JetBrains Mono", "Cascadia Code", ui-monospace, SFMono-Regular, Menlo, monospace',
    'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
  ].map((font) => font.toLowerCase()),
);

const HEX_COLOR_KEYS = new Set([
  'canvas',
  'base',
  'surface',
  'elevated',
  'hover',
  'textPrimary',
  'textSecondary',
  'textMuted',
  'accentPrimary',
  'accentHover',
  'accentSoft',
  'accentSecondary',
  'accentContrast',
  'borderSubtle',
  'borderStrong',
  'rimTop',
  'rimSide',
  'rimBottom',
  'specularGlow',
  'causticHighlight',
  'ambientShadow',
  'elevatedShadow',
  'waveDeepStart',
  'waveDeepMid',
  'waveDeepEnd',
  'waveMidStart',
  'waveMidCenter',
  'waveMidEnd',
  'waveCrestPrimary',
  'waveCrestSecondary',
  'orbPrimary',
  'orbSecondary',
  'orbTertiary',
  'chartPrimary',
  'chartSecondary',
  'chartTertiary',
]);

export function sanitizeThemeTokens(
  raw: Partial<ThemeTokensDto> | null | undefined,
  fallback: ThemeTokensDto = NEUTRAL_GRAY_TOKENS,
): ThemeTokensDto {
  const source = raw && typeof raw === 'object' ? raw : {};
  const out: Record<string, string | number> = { ...fallback };
  for (const key of HEX_COLOR_KEYS) {
    const candidate = source[key as keyof ThemeTokensDto];
    if (typeof candidate === 'string' && CSS_COLOR_PATTERN.test(candidate.trim())) {
      out[key] = candidate.trim().slice(0, 96);
    }
  }
  for (const key of ['fontSans', 'fontMono'] as const) {
    const candidate = source[key];
    if (typeof candidate === 'string' && FONT_STACKS.has(candidate.toLowerCase())) {
      out[key] = candidate;
    }
  }
  for (const key of ['radiusCard', 'radiusControl', 'spacingUnit', 'transitionMs'] as const) {
    const value = Number(source[key]);
    if (Number.isFinite(value)) {
      const limits: Record<typeof key, [number, number]> = {
        radiusCard: [0, 32],
        radiusControl: [0, 24],
        spacingUnit: [2, 10],
        transitionMs: [0, 800],
      };
      const [min, max] = limits[key];
      out[key] = Math.round(Math.min(max, Math.max(min, value)));
    }
  }
  for (const key of ['shadowSoft', 'shadowStrong'] as const) {
    const candidate = source[key];
    if (
      typeof candidate === 'string' &&
      candidate.length <= 240 &&
      !/[{}<>]/.test(candidate) &&
      !/url\s*\(|@import|expression\s*\(|javascript:/i.test(candidate)
    ) {
      out[key] = candidate.trim();
    }
  }
  return out as unknown as ThemeTokensDto;
}

export function sanitizeThemeStyle(value: unknown, fallback: ThemeStyle = 'neutral'): ThemeStyle {
  return value === 'glass' || value === 'neutral' ? value : fallback;
}

export function sanitizeAvailability(
  value: unknown,
  fallback: ThemeAvailability = 'private',
): ThemeAvailability {
  return value === 'public' || value === 'group' || value === 'admins' || value === 'private'
    ? value
    : fallback;
}

export function sanitizeScope(value: unknown, fallback: ModuleScope = 'public'): ModuleScope {
  return value === 'public' ||
    value === 'private' ||
    value === 'selected-users' ||
    value === 'roles' ||
    value === 'beta'
    ? value
    : fallback;
}

export function stringList(value: unknown, max = 80): string[] {
  if (!Array.isArray(value)) return [];
  return Array.from(
    new Set(
      value
        .filter((entry): entry is string => typeof entry === 'string')
        .map((entry) => entry.trim())
        .filter(Boolean)
        .map((entry) => entry.slice(0, max)),
    ),
  ).slice(0, 100);
}
