import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { Express, Request, Response } from 'express';
import type {
  ActivePlayCalculationRule,
  AdminUserInspectorDto,
  AdminUserLibraryItemDto,
  AuthUserDto,
  BadgeDefinitionDto,
  EasterEggDefinitionDto,
  FriendComparisonDto,
  FriendProfileSummaryDto,
  GameAchievementTelemetryDto,
  GameSessionRecordDto,
  ManagedDownloadItemDto,
  PersonalGameCollectionDto,
  PerGameStatisticsDto,
  PlayerEcosystemBundleDto,
  PlayerGlobalStatisticsDto,
  PlayerPrivacySettingsDto,
  SocialActivityEventDto,
  StatisticsPeriodFilter,
  TimePointMetricDto,
  UniverseThresholdsConfigDto,
} from '../../shared/contracts/index';
import { platformStore } from './platformStore';
import {
  calculateEffectivePlaySeconds,
  canViewerAccessDomain,
  computePlayerXpAndLevel,
  DEFAULT_BADGE_DEFINITIONS,
  DEFAULT_EASTER_EGG_DEFINITIONS,
  DEFAULT_PRIVACY_SETTINGS,
  DEFAULT_UNIVERSE_THRESHOLDS,
  evaluatePlayerBadges,
  evaluatePlayerEasterEggs,
} from '../domain/gamingEcosystem';

export interface ServerUserRecord {
  id: string;
  userName: string;
  email: string;
  displayName: string;
  avatarUrl: string | null;
  bio: string | null;
  isActive: boolean;
  roles: string[];
  permissions: string[];
  createdAt: string;
}

export interface ServerGameRecord {
  id: string;
  slug: string;
  title: string;
  shortDescription: string;
  description: string;
  coverImageUrl: string;
  bannerImageUrl: string;
  developerName: string;
  developerSlug: string;
  primaryCategory: string;
  categories: string[];
  programmingLanguage: string;
  engineOrFramework: string;
  currentVersion: string;
  totalSizeBytes: number;
  publishedAt: string;
  status: string;
  supportedPlatforms: string[];
  supportedRuntimes: string[];
  averageRating: number;
  reviewsCount: number;
  downloadsCount: number;
  launchesCount: number;
  isDemoContent: boolean;
  isFavorite: boolean;
}

interface GameTelemetryRecord {
  available: boolean;
  completionPercent: number | null;
  isCompleted: boolean;
  achievements: GameAchievementTelemetryDto[] | null;
}

interface PlayerInternalEcosystemData {
  userId: string;
  activePlayCalcRule: ActivePlayCalculationRule;
  privacy: PlayerPrivacySettingsDto;
  preferredRenderMode: '3d' | '2d';
  cameraAutoRotate: boolean;
  ambientPreset: 'liquid_chrome' | 'obsidian_nebula' | 'crystalline_frost';
  exploredUniverseZones: Set<string>;
  unlockedBadgeTimestamps: Map<string, string>;
  discoveredEasterEggTimestamps: Map<string, string>;
  sessions: GameSessionRecordDto[];
  gameTelemetry: Map<string, GameTelemetryRecord>;
  collections: PersonalGameCollectionDto[];
  downloads: ManagedDownloadItemDto[];
  defaultInstallDirectory: string;
  friendStatuses: Map<string, 'accepted' | 'pending_incoming' | 'pending_outgoing' | 'blocked'>;
}

export interface EcosystemRouterDeps {
  app: Express;
  users: ServerUserRecord[];
  games: ServerGameRecord[] | (() => ServerGameRecord[]);
  getAuthenticatedUser: (req: Request) => ServerUserRecord | null;
  requirePermission: (req: Request, res: Response, permissionKey: string) => ServerUserRecord | null;
  recordAuditLog: (params: {
    actorUserName: string;
    action: string;
    entityType: string;
    entityId: string;
    summary: string;
    previousState?: unknown;
    newState?: unknown;
    severity?: 'info' | 'warning' | 'critical';
  }) => unknown;
  ok: <T>(res: Response, data: T, message?: string) => Response;
  fail: (res: Response, status: number, message: string) => Response;
}

export function registerGamingEcosystemRoutes(deps: EcosystemRouterDeps) {
  const {
    app,
    users,
    games: gamesSource,
    getAuthenticatedUser,
    requirePermission,
    recordAuditLog,
    ok,
    fail,
  } = deps;

  let badgeDefinitions: BadgeDefinitionDto[] = structuredClone(DEFAULT_BADGE_DEFINITIONS);
  let easterEggDefinitions: EasterEggDefinitionDto[] = structuredClone(DEFAULT_EASTER_EGG_DEFINITIONS);
  let universeThresholds: UniverseThresholdsConfigDto = structuredClone(DEFAULT_UNIVERSE_THRESHOLDS);

  const playerStore = new Map<string, PlayerInternalEcosystemData>();
  const globalActivityFeed: SocialActivityEventDto[] = [];
  const ecosystemDir = path.join(platformStore.dataDir, 'ecosystem');

  /** Les Maps/Sets de l'écosystème sont sérialisés dans un fichier par compte. */
  function serializePlayer(data: PlayerInternalEcosystemData): Record<string, unknown> {
    return {
      ...data,
      exploredUniverseZones: Array.from(data.exploredUniverseZones),
      unlockedBadgeTimestamps: Array.from(data.unlockedBadgeTimestamps.entries()),
      discoveredEasterEggTimestamps: Array.from(data.discoveredEasterEggTimestamps.entries()),
      gameTelemetry: Array.from(data.gameTelemetry.entries()),
      friendStatuses: Array.from(data.friendStatuses.entries()),
    };
  }

  function persistPlayer(userId: string, data: PlayerInternalEcosystemData): void {
    try {
      fs.mkdirSync(ecosystemDir, { recursive: true });
      const file = path.join(ecosystemDir, `${userId.replace(/[^a-zA-Z0-9_-]/g, '_')}.json`);
      const temporary = `${file}.tmp`;
      fs.writeFileSync(temporary, JSON.stringify(serializePlayer(data)), 'utf8');
      fs.renameSync(temporary, file);
    } catch {
      // Une erreur disque ne doit jamais casser une requête de jeu.
    }
  }

  function persistAllPlayers(): void {
    for (const [userId, data] of playerStore) persistPlayer(userId, data);
  }

  function revivePlayer(raw: unknown): PlayerInternalEcosystemData | null {
    if (!raw || typeof raw !== 'object') return null;
    const value = raw as Record<string, unknown>;
    if (!Array.isArray(value.sessions) || !Array.isArray(value.collections)) return null;
    const mapFrom = <T>(entries: unknown): Map<string, T> =>
      new Map(Array.isArray(entries) ? (entries as Array<[string, T]>) : []);
    return {
      userId: String(value.userId ?? ''),
      activePlayCalcRule: (value.activePlayCalcRule as ActivePlayCalculationRule) ?? 'balanced_5m_grace',
      privacy: { ...DEFAULT_PRIVACY_SETTINGS, ...(value.privacy as object) },
      preferredRenderMode: value.preferredRenderMode === '2d' ? '2d' : '3d',
      cameraAutoRotate: value.cameraAutoRotate !== false,
      ambientPreset: (value.ambientPreset as PlayerInternalEcosystemData['ambientPreset']) ?? 'liquid_chrome',
      exploredUniverseZones: new Set(
        Array.isArray(value.exploredUniverseZones)
          ? (value.exploredUniverseZones as string[])
          : [],
      ),
      unlockedBadgeTimestamps: mapFrom<string>(value.unlockedBadgeTimestamps),
      discoveredEasterEggTimestamps: mapFrom<string>(value.discoveredEasterEggTimestamps),
      sessions: value.sessions as GameSessionRecordDto[],
      gameTelemetry: mapFrom<GameTelemetryRecord>(value.gameTelemetry),
      collections: value.collections as PersonalGameCollectionDto[],
      downloads: Array.isArray(value.downloads) ? (value.downloads as ManagedDownloadItemDto[]) : [],
      defaultInstallDirectory:
        String(value.defaultInstallDirectory ?? '') || 'C:\\Games\\GameLauncher\\Library',
      friendStatuses: mapFrom<'accepted' | 'pending_incoming' | 'pending_outgoing' | 'blocked'>(
        value.friendStatuses,
      ),
    };
  }

  function loadPersistedPlayer(userId: string): PlayerInternalEcosystemData | null {
    try {
      const file = path.join(ecosystemDir, `${userId.replace(/[^a-zA-Z0-9_-]/g, '_')}.json`);
      if (!fs.existsSync(file)) return null;
      const revived = revivePlayer(JSON.parse(fs.readFileSync(file, 'utf8')));
      return revived && revived.userId === userId ? revived : null;
    } catch {
      return null;
    }
  }

  // Le catalogue est résolu à chaque requête : un jeu publié pendant la session
  // apparaît immédiatement dans l'inspecteur et les bibliothèques.
  const resolveGames = (): ServerGameRecord[] =>
    typeof gamesSource === 'function' ? gamesSource() : gamesSource;
  let games = resolveGames();
  app.use('/api/ecosystem', (_req, _res, next) => {
    games = resolveGames();
    next();
  });
  app.use('/api/admin/users', (_req, _res, next) => {
    games = resolveGames();
    next();
  });

  // Toute mutation réussie de l'écosystème est persistée sur disque.
  app.use('/api/ecosystem', (req, _res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      _res.on('finish', () => {
        if (_res.statusCode < 400) persistAllPlayers();
      });
    }
    next();
  });

  function isoDaysAgo(daysAgo: number, hourUtc = 20, minuteUtc = 15): string {
    const d = new Date(Date.now() - daysAgo * 86_400_000);
    d.setUTCHours(hourUtc, minuteUtc, 0, 0);
    return d.toISOString();
  }

  function createDefaultGameTelemetryForUser(isVeteran: boolean): Map<string, GameTelemetryRecord> {
    const map = new Map<string, GameTelemetryRecord>();
    // 1. Nebula Vanguard: Engine provides telemetry (completed + 4 achievements)
    map.set('game-nebula-vanguard', {
      available: true,
      completionPercent: isVeteran ? 100 : 65,
      isCompleted: isVeteran,
      achievements: [
        {
          id: 'ach-nebula-1',
          title: 'Baptême Orbital',
          description: 'Franchir la première vague d’intercepteurs sans perte de bouclier.',
          unlocked: true,
          unlockedAt: isoDaysAgo(12, 19, 10),
          rarityPercent: 78,
        },
        {
          id: 'ach-nebula-2',
          title: 'Surchauffe Maîtrisée',
          description: 'Maintenir la cadence laser plasma pendant 90 secondes sans blocage thermique.',
          unlocked: true,
          unlockedAt: isoDaysAgo(9, 21, 30),
          rarityPercent: 42,
        },
        {
          id: 'ach-nebula-3',
          title: 'Briseur d’Escadron',
          description: 'Éliminer 50 chasseurs stellaires au cours d’une même session.',
          unlocked: true,
          unlockedAt: isoDaysAgo(5, 22, 15),
          rarityPercent: 24,
        },
        {
          id: 'ach-nebula-4',
          title: 'Commandant Vanguard',
          description: 'Terminer la campagne orbitale Nebula Vanguard à 100%.',
          unlocked: isVeteran,
          unlockedAt: isVeteran ? isoDaysAgo(2, 23, 40) : null,
          rarityPercent: 11,
        },
      ],
    });

    // 2. CyberGrid Protocol: Engine provides telemetry (in progress + 3/5 achievements)
    map.set('game-cybergrid-protocol', {
      available: true,
      completionPercent: isVeteran ? 74 : 45,
      isCompleted: false,
      achievements: [
        {
          id: 'ach-cyber-1',
          title: 'Inversion Orthogonale',
          description: 'Stabiliser une matrice 4x4 en moins de 8 impulsions.',
          unlocked: true,
          unlockedAt: isoDaysAgo(10, 18, 25),
          rarityPercent: 64,
        },
        {
          id: 'ach-cyber-2',
          title: 'Décryptage Silencieux',
          description: 'Résoudre 3 secteurs consécutifs sans déclencher d’alerte réseau.',
          unlocked: true,
          unlockedAt: isoDaysAgo(6, 20, 45),
          rarityPercent: 31,
        },
        {
          id: 'ach-cyber-3',
          title: 'Architecte Logique',
          description: 'Atteindre le palier 7 du protocole CyberGrid.',
          unlocked: isVeteran,
          unlockedAt: isVeteran ? isoDaysAgo(3, 21, 5) : null,
          rarityPercent: 18,
        },
        {
          id: 'ach-cyber-4',
          title: 'Zéro Latence',
          description: 'Stabiliser un nœud critique à moins de 2 secondes de l’expiration.',
          unlocked: false,
          unlockedAt: null,
          rarityPercent: 9,
        },
      ],
    });

    // 3. Void Drift 3D: Engine does NOT provide internal telemetry (strictly launcher-computed stats only)
    map.set('game-void-drift-3d', {
      available: false,
      completionPercent: null,
      isCompleted: false,
      achievements: null,
    });

    // 4. Iron Citadel Tactics: Engine does NOT provide internal telemetry (strictly launcher-computed stats only)
    map.set('game-iron-citadel', {
      available: false,
      completionPercent: null,
      isCompleted: false,
      achievements: null,
    });

    return map;
  }

  function seedSessionsForUser(userId: string, multiplier = 1): GameSessionRecordDto[] {
    const rawPlans = [
      { gameIdx: 0, daysAgo: 38, hour: 18, activeSec: 2400, bgSec: 120, env: 'web' as const },
      { gameIdx: 1, daysAgo: 34, hour: 20, activeSec: 1950, bgSec: 60, env: 'web' as const },
      { gameIdx: 3, daysAgo: 29, hour: 21, activeSec: 3300, bgSec: 180, env: 'desktop' as const },
      { gameIdx: 0, daysAgo: 21, hour: 19, activeSec: 2850, bgSec: 90, env: 'web' as const },
      { gameIdx: 2, daysAgo: 14, hour: 22, activeSec: 1680, bgSec: 40, env: 'web' as const },
      { gameIdx: 1, daysAgo: 11, hour: 20, activeSec: 3120, bgSec: 110, env: 'web' as const },
      { gameIdx: 3, daysAgo: 8, hour: 21, activeSec: 4200, bgSec: 210, env: 'desktop' as const },
      { gameIdx: 0, daysAgo: 6, hour: 23, activeSec: 3600, bgSec: 80, env: 'web' as const },
      { gameIdx: 2, daysAgo: 4, hour: 19, activeSec: 2240, bgSec: 50, env: 'web' as const },
      { gameIdx: 1, daysAgo: 2, hour: 21, activeSec: 2760, bgSec: 75, env: 'web' as const },
      { gameIdx: 0, daysAgo: 1, hour: 22, activeSec: 3420, bgSec: 60, env: 'web' as const },
      { gameIdx: 3, daysAgo: 0, hour: Math.max(0, new Date().getUTCHours() - 2), activeSec: 2580, bgSec: 45, env: 'desktop' as const },
    ];

    return rawPlans.map((plan, idx) => {
      const g = games[plan.gameIdx % games.length] || games[0];
      const activePlaySeconds = Math.max(120, Math.round(plan.activeSec * multiplier));
      const backgroundSeconds = plan.bgSec;
      const effectivePlaySeconds = calculateEffectivePlaySeconds(
        activePlaySeconds,
        backgroundSeconds,
        'balanced_5m_grace',
      );
      const startIso = isoDaysAgo(plan.daysAgo, plan.hour, 10 + (idx % 35));
      const endIso = new Date(
        new Date(startIso).getTime() + (activePlaySeconds + backgroundSeconds) * 1000,
      ).toISOString();

      return {
        id: `gsess-${userId}-${idx + 1}`,
        userId,
        gameId: g.id,
        gameSlug: g.slug,
        gameTitle: g.title,
        coverImageUrl: g.coverImageUrl,
        categorySlug: g.primaryCategory,
        environment: plan.env,
        platform: plan.env === 'desktop' ? 'windows' : 'web',
        runtime: plan.env === 'desktop' ? 'dotnet' : 'html5',
        startedAt: startIso,
        endedAt: endIso,
        activePlaySeconds,
        backgroundSeconds,
        effectivePlaySeconds,
        status: 'completed',
        wasManuallyCorrected: false,
        correctionNote: null,
        source: 'launcher_computed',
      };
    });
  }

  function ensurePlayerEcosystem(user: ServerUserRecord): PlayerInternalEcosystemData {
    const existing = playerStore.get(user.id);
    if (existing) return existing;
    const persisted = loadPersistedPlayer(user.id);
    if (persisted) {
      playerStore.set(user.id, persisted);
      return persisted;
    }

    const isSuperOrPlayer = user.userName === 'superadmin' || user.userName === 'player_one';
    const multiplier =
      user.userName === 'superadmin'
        ? 1.15
        : user.userName === 'player_one'
          ? 1.0
          : user.userName === 'studio_nova'
            ? 0.85
            : 0.55;

    // Default privacy is strictly private by default for new users & primary account,
    // while demo friends (player_one & studio_nova) allow 'friends' on selected domains so comparison works immediately
    const privacy: PlayerPrivacySettingsDto =
      user.userName === 'player_one' || user.userName === 'studio_nova'
        ? {
            profileVisibility: 'friends',
            playTimeVisibility: 'friends',
            gamesStatsVisibility: 'friends',
            badgesVisibility: 'public',
            easterEggsVisibility: 'friends',
            universeVisibility: 'friends',
            activityFeedVisibility: 'friends',
            shareLiveActivity: true,
          }
        : user.userName === 'moderator'
          ? {
              ...DEFAULT_PRIVACY_SETTINGS,
              profileVisibility: 'friends',
              playTimeVisibility: 'private', // Strict private playTime for testing server-side redaction
              gamesStatsVisibility: 'private',
              badgesVisibility: 'friends',
              easterEggsVisibility: 'private',
              universeVisibility: 'private',
              activityFeedVisibility: 'private',
              shareLiveActivity: false,
            }
          : structuredClone(DEFAULT_PRIVACY_SETTINGS);

    const friendStatuses = new Map<
      string,
      'accepted' | 'pending_incoming' | 'pending_outgoing' | 'blocked'
    >();
    for (const other of users) {
      if (other.id === user.id) continue;
      if (other.userName === 'player_one' || other.userName === 'studio_nova' || other.userName === 'moderator') {
        friendStatuses.set(other.id, 'accepted');
      } else if (other.userName === 'admin') {
        friendStatuses.set(other.id, 'pending_incoming');
      }
    }

    const shaNebula = crypto.createHash('sha256').update('nebula-vanguard1.2.0').digest('hex');
    const shaCitadel = crypto.createHash('sha256').update('iron-citadel1.4.2').digest('hex');
    const shaCyber = crypto.createHash('sha256').update('cybergrid-protocol1.1.0').digest('hex');
    const shaVoid = crypto.createHash('sha256').update('void-drift-3d1.0.4').digest('hex');
    const demoSeed =
      process.env.SEED_DEMO_ACCOUNTS !== 'false' &&
      ['superadmin', 'player_one', 'studio_nova', 'moderator', 'admin', 'publication', 'outsider'].includes(
        user.userName,
      );

    const demoData: PlayerInternalEcosystemData = {
      userId: user.id,
      activePlayCalcRule: 'balanced_5m_grace',
      privacy,
      preferredRenderMode: universeThresholds.enable3DWebGLByDefault ? '3d' : '2d',
      cameraAutoRotate: true,
      ambientPreset: 'liquid_chrome',
      exploredUniverseZones: new Set(['core-monolith', 'island-nebula-vanguard', 'wave-ridge-0']),
      unlockedBadgeTimestamps: new Map(),
      discoveredEasterEggTimestamps: new Map(),
      sessions: seedSessionsForUser(user.id, multiplier),
      gameTelemetry: createDefaultGameTelemetryForUser(isSuperOrPlayer),
      collections: [
        {
          id: `col-${user.id}-1`,
          name: 'Sélection Sci-Fi & Cyber',
          description: 'Mes titres spatiaux et tactiques favoris à 60 FPS.',
          iconName: 'Sparkles',
          gameIds: ['game-nebula-vanguard', 'game-cybergrid-protocol'],
          isSystemSmartCategory: false,
          createdAt: isoDaysAgo(18),
          updatedAt: isoDaysAgo(2),
        },
        {
          id: `col-${user.id}-2`,
          name: 'Builds Natifs Certifiés SHA-256',
          description: 'Jeux installés localement avec contrôle cryptographique complet.',
          iconName: 'ShieldCheck',
          gameIds: ['game-iron-citadel', 'game-void-drift-3d'],
          isSystemSmartCategory: false,
          createdAt: isoDaysAgo(14),
          updatedAt: isoDaysAgo(1),
        },
      ],
      defaultInstallDirectory: 'C:\\Games\\GameLauncher\\Library',
      downloads: [
        {
          taskId: `dl-${user.id}-citadel`,
          gameId: 'game-iron-citadel',
          gameSlug: 'iron-citadel',
          gameTitle: 'Iron Citadel Tactics [DÉMO]',
          coverImageUrl: '/assets/covers/iron-citadel.png',
          versionNumber: '1.4.2',
          platform: 'windows',
          architecture: 'x64',
          runtime: 'dotnet',
          state: 'Completed',
          bytesDownloaded: 184320,
          totalBytes: 184320,
          progressPercent: 100,
          speedBytesPerSec: 0,
          etaSeconds: 0,
          destinationPath: 'C:\\Games\\GameLauncher\\Library\\iron-citadel',
          sha256Expected: shaCitadel,
          sha256Verified: true,
          isOfficialSourceVerified: true,
          startedAt: isoDaysAgo(8, 20, 0),
          completedAt: isoDaysAgo(8, 20, 2),
          errorMessage: null,
        },
        {
          taskId: `dl-${user.id}-nebula-update`,
          gameId: 'game-nebula-vanguard',
          gameSlug: 'nebula-vanguard',
          gameTitle: 'Nebula Vanguard [DÉMO]',
          coverImageUrl: '/assets/covers/nebula-vanguard.png',
          versionNumber: '1.3.0-rc1',
          platform: 'windows',
          architecture: 'x64',
          runtime: 'html5',
          state: 'UpdateAvailable',
          bytesDownloaded: 0,
          totalBytes: 24576,
          progressPercent: 0,
          speedBytesPerSec: 0,
          etaSeconds: null,
          destinationPath: 'C:\\Games\\GameLauncher\\Library\\nebula-vanguard',
          sha256Expected: shaNebula,
          sha256Verified: true,
          isOfficialSourceVerified: true,
          startedAt: isoDaysAgo(1, 14, 0),
          completedAt: null,
          errorMessage: null,
        },
        {
          taskId: `dl-${user.id}-cyber-active`,
          gameId: 'game-cybergrid-protocol',
          gameSlug: 'cybergrid-protocol',
          gameTitle: 'CyberGrid Protocol [DÉMO]',
          coverImageUrl: '/assets/covers/cybergrid-protocol.png',
          versionNumber: '1.1.0',
          platform: 'windows',
          architecture: 'x64',
          runtime: 'html5',
          state: 'Downloading',
          bytesDownloaded: 11200,
          totalBytes: 15840,
          progressPercent: 71,
          speedBytesPerSec: 2450,
          etaSeconds: 2,
          destinationPath: 'C:\\Games\\GameLauncher\\Library\\cybergrid-protocol',
          sha256Expected: shaCyber,
          sha256Verified: true,
          isOfficialSourceVerified: true,
          startedAt: new Date(Date.now() - 45_000).toISOString(),
          completedAt: null,
          errorMessage: null,
        },
        {
          taskId: `dl-${user.id}-void-queued`,
          gameId: 'game-void-drift-3d',
          gameSlug: 'void-drift-3d',
          gameTitle: 'Void Drift 3D [DÉMO]',
          coverImageUrl: '/assets/covers/void-drift-3d.png',
          versionNumber: '1.0.4',
          platform: 'windows',
          architecture: 'x64',
          runtime: 'web',
          state: 'Queued',
          bytesDownloaded: 0,
          totalBytes: 21504,
          progressPercent: 0,
          speedBytesPerSec: 0,
          etaSeconds: 9,
          destinationPath: 'C:\\Games\\GameLauncher\\Library\\void-drift-3d',
          sha256Expected: shaVoid,
          sha256Verified: true,
          isOfficialSourceVerified: true,
          startedAt: new Date(Date.now() - 20_000).toISOString(),
          completedAt: null,
          errorMessage: null,
        },
      ],
      friendStatuses,
    };

    // Un compte réel démarre avec un écosystème vide : aucune session, installation,
    // collection, ami ou statistique fictive. Seuls les comptes de démonstration
    // explicitement activés reçoivent les données marquées [DÉMO].
    const initialData: PlayerInternalEcosystemData = demoSeed
      ? demoData
      : {
          userId: user.id,
          activePlayCalcRule: 'balanced_5m_grace',
          privacy: structuredClone(DEFAULT_PRIVACY_SETTINGS),
          preferredRenderMode: universeThresholds.enable3DWebGLByDefault ? '3d' : '2d',
          cameraAutoRotate: true,
          ambientPreset: 'liquid_chrome',
          exploredUniverseZones: new Set(),
          unlockedBadgeTimestamps: new Map(),
          discoveredEasterEggTimestamps: new Map(),
          sessions: [],
          gameTelemetry: new Map(),
          collections: [],
          downloads: [],
          defaultInstallDirectory: 'C:\\Games\\GameLauncher\\Library',
          friendStatuses: new Map(),
        };

    playerStore.set(user.id, initialData);
    persistPlayer(user.id, initialData);
    return initialData;
  }

  // Seed initial social feed
  function initializeGlobalFeed() {
    if (globalActivityFeed.length > 0) return;
    globalActivityFeed.push(
      {
        id: 'act-1',
        actorUserId: 'user-player',
        actorUserName: 'player_one',
        actorDisplayName: 'Player One [DÉMO]',
        actorAvatarUrl: '/assets/covers/cybergrid-protocol.png',
        eventType: 'game_completed',
        title: 'a terminé Nebula Vanguard [DÉMO] à 100%',
        description: 'Campagne orbitale complétée et Portail Stellaire ouvert dans votre espace joueur.',
        targetId: 'game-nebula-vanguard',
        targetName: 'Nebula Vanguard [DÉMO]',
        createdAt: isoDaysAgo(2, 23, 42),
      },
      {
        id: 'act-2',
        actorUserId: 'user-dev',
        actorUserName: 'studio_nova',
        actorDisplayName: 'Studio Nova [DÉMO]',
        actorAvatarUrl: '/assets/covers/nebula-vanguard.png',
        eventType: 'easter_egg_discovered',
        title: 'a découvert le secret « Écho de la Nébuleuse »',
        description: 'Artéfact astral débloqué après une session nocturne prolongée.',
        targetId: 'egg-night-owl',
        targetName: 'Écho de la Nébuleuse',
        createdAt: isoDaysAgo(1, 23, 18),
      },
      {
        id: 'act-3',
        actorUserId: 'user-player',
        actorUserName: 'player_one',
        actorDisplayName: 'Player One [DÉMO]',
        actorAvatarUrl: '/assets/covers/cybergrid-protocol.png',
        eventType: 'badge_unlocked',
        title: 'a débloqué le badge « Architecte des Mondes »',
        description: '4 jeux différents réellement explorés sur la plateforme.',
        targetId: 'badge-exp-4-games',
        targetName: 'Architecte des Mondes',
        createdAt: isoDaysAgo(1, 19, 10),
      },
      {
        id: 'act-4',
        actorUserId: 'user-dev',
        actorUserName: 'studio_nova',
        actorDisplayName: 'Studio Nova [DÉMO]',
        actorAvatarUrl: '/assets/covers/nebula-vanguard.png',
        eventType: 'game_playing',
        title: 'a joué à Iron Citadel Tactics [DÉMO]',
        description: 'Session Desktop .NET 10 vérifiée SHA-256 (55 min de jeu effectif).',
        targetId: 'game-iron-citadel',
        targetName: 'Iron Citadel Tactics [DÉMO]',
        createdAt: isoDaysAgo(0, Math.max(0, new Date().getUTCHours() - 1), 30),
      },
    );
  }

  initializeGlobalFeed();

  function filterSessionsByPeriod(
    sessions: GameSessionRecordDto[],
    period: StatisticsPeriodFilter = 'all',
    customFrom?: string,
    customTo?: string,
  ): GameSessionRecordDto[] {
    if (period === 'all') return sessions;
    const now = Date.now();
    let cutoffMs = 0;
    let endMs = now + 86_400_000;

    if (period === 'today') {
      const startOfToday = new Date();
      startOfToday.setUTCHours(0, 0, 0, 0);
      cutoffMs = startOfToday.getTime();
    } else if (period === 'week') {
      cutoffMs = now - 7 * 86_400_000;
    } else if (period === 'month') {
      cutoffMs = now - 30 * 86_400_000;
    } else if (period === 'year') {
      cutoffMs = now - 365 * 86_400_000;
    } else if (period === 'custom') {
      cutoffMs = customFrom ? new Date(customFrom).getTime() : 0;
      endMs = customTo ? new Date(customTo).getTime() + 86_400_000 : endMs;
    }

    return sessions.filter((s) => {
      const t = new Date(s.startedAt).getTime();
      return t >= cutoffMs && t <= endMs;
    });
  }

  function buildPerGameStatistics(
    user: ServerUserRecord,
    data: PlayerInternalEcosystemData,
    game: ServerGameRecord,
    filteredSessions: GameSessionRecordDto[],
  ): PerGameStatisticsDto {
    const allGameSessions = data.sessions.filter((s) => s.gameId === game.id);
    const periodGameSessions = filteredSessions.filter((s) => s.gameId === game.id);

    const nowMs = Date.now();
    const weekAgoMs = nowMs - 7 * 86_400_000;
    const monthAgoMs = nowMs - 30 * 86_400_000;
    const prevMonthAgoMs = nowMs - 60 * 86_400_000;

    const totalEffectivePlaySeconds = periodGameSessions.reduce(
      (acc, s) => acc + s.effectivePlaySeconds,
      0,
    );
    const totalActivePlaySeconds = periodGameSessions.reduce(
      (acc, s) => acc + s.activePlaySeconds,
      0,
    );
    const totalBackgroundSeconds = periodGameSessions.reduce(
      (acc, s) => acc + s.backgroundSeconds,
      0,
    );
    const sessionsCount = periodGameSessions.length;
    const averageSessionSeconds =
      sessionsCount > 0 ? Math.round(totalEffectivePlaySeconds / sessionsCount) : 0;
    const bestSessionSeconds = periodGameSessions.reduce(
      (max, s) => Math.max(max, s.effectivePlaySeconds),
      0,
    );

    const sortedByDate = [...allGameSessions].sort(
      (a, b) => new Date(a.startedAt).getTime() - new Date(b.startedAt).getTime(),
    );
    const firstPlayedAt = sortedByDate[0]?.startedAt ?? null;
    const lastPlayedAt = sortedByDate[sortedByDate.length - 1]?.startedAt ?? null;

    const playTimeThisWeekSeconds = allGameSessions
      .filter((s) => new Date(s.startedAt).getTime() >= weekAgoMs)
      .reduce((acc, s) => acc + s.effectivePlaySeconds, 0);

    const playTimeThisMonthSeconds = allGameSessions
      .filter((s) => new Date(s.startedAt).getTime() >= monthAgoMs)
      .reduce((acc, s) => acc + s.effectivePlaySeconds, 0);

    const playTimeLastMonthSeconds = allGameSessions
      .filter((s) => {
        const t = new Date(s.startedAt).getTime();
        return t >= prevMonthAgoMs && t < monthAgoMs;
      })
      .reduce((acc, s) => acc + s.effectivePlaySeconds, 0);

    // Build 7-day series
    const dayLabels = ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'];
    const dailySeries: TimePointMetricDto[] = [];
    for (let d = 6; d >= 0; d--) {
      const dayStart = new Date(nowMs - d * 86_400_000);
      dayStart.setUTCHours(0, 0, 0, 0);
      const dayEnd = dayStart.getTime() + 86_400_000;
      const inDay = allGameSessions.filter((s) => {
        const t = new Date(s.startedAt).getTime();
        return t >= dayStart.getTime() && t < dayEnd;
      });
      dailySeries.push({
        label: d === 0 ? 'Auj.' : dayLabels[dayStart.getUTCDay()],
        dateIso: dayStart.toISOString().slice(0, 10),
        playTimeMinutes: Math.round(
          inDay.reduce((acc, s) => acc + s.effectivePlaySeconds, 0) / 60,
        ),
        sessionsCount: inDay.length,
      });
    }

    // Build 4-week series
    const weeklySeries: TimePointMetricDto[] = [3, 2, 1, 0].map((w) => {
      const startMs = nowMs - (w + 1) * 7 * 86_400_000;
      const endMs = nowMs - w * 7 * 86_400_000;
      const inWeek = allGameSessions.filter((s) => {
        const t = new Date(s.startedAt).getTime();
        return t >= startMs && t < endMs;
      });
      return {
        label: w === 0 ? 'Cette sem.' : `Sem. -${w}`,
        dateIso: new Date(startMs).toISOString().slice(0, 10),
        playTimeMinutes: Math.round(
          inWeek.reduce((acc, s) => acc + s.effectivePlaySeconds, 0) / 60,
        ),
        sessionsCount: inWeek.length,
      };
    });

    // Build 3-month series
    const monthlySeries: TimePointMetricDto[] = [2, 1, 0].map((m) => {
      const startMs = nowMs - (m + 1) * 30 * 86_400_000;
      const endMs = nowMs - m * 30 * 86_400_000;
      const inMonth = allGameSessions.filter((s) => {
        const t = new Date(s.startedAt).getTime();
        return t >= startMs && t < endMs;
      });
      return {
        label: m === 0 ? 'Ce mois' : `Mois -${m}`,
        dateIso: new Date(startMs).toISOString().slice(0, 10),
        playTimeMinutes: Math.round(
          inMonth.reduce((acc, s) => acc + s.effectivePlaySeconds, 0) / 60,
        ),
        sessionsCount: inMonth.length,
      };
    });

    const telemetry = data.gameTelemetry.get(game.id) ?? {
      available: false,
      completionPercent: null,
      isCompleted: false,
      achievements: null,
    };

    const _unusedUser = user;
    void _unusedUser;

    return {
      gameId: game.id,
      gameSlug: game.slug,
      gameTitle: game.title,
      coverImageUrl: game.coverImageUrl,
      primaryCategory: game.primaryCategory,
      isFavorite: platformStore.getUserFavoriteIds(user.id).includes(game.id),
      isInstalled: data.downloads.some(
        (d) => d.gameId === game.id && (d.state === 'Completed' || d.state === 'UpdateAvailable'),
      ),
      launchesCount: periodGameSessions.length,
      sessionsCount,
      totalEffectivePlaySeconds,
      totalActivePlaySeconds,
      totalBackgroundSeconds,
      averageSessionSeconds,
      bestSessionSeconds,
      firstPlayedAt,
      lastPlayedAt,
      playTimeThisWeekSeconds,
      playTimeThisMonthSeconds,
      playTimeLastMonthSeconds,
      reallyPlayed: totalEffectivePlaySeconds >= 60,
      gameTelemetryAvailable: telemetry.available,
      completionPercent: telemetry.available ? telemetry.completionPercent : null,
      isCompleted: telemetry.available ? telemetry.isCompleted : false,
      achievements: telemetry.available ? telemetry.achievements : null,
      dailySeries,
      weeklySeries,
      monthlySeries,
      recentSessions: [...periodGameSessions].sort(
        (a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime(),
      ),
    };
  }

  function buildPlayerEcosystemBundle(
    user: ServerUserRecord,
    period: StatisticsPeriodFilter = 'all',
    customFrom?: string,
    customTo?: string,
  ): PlayerEcosystemBundleDto {
    const data = ensurePlayerEcosystem(user);

    // Recalculate effective seconds for all sessions based on current activePlayCalcRule
    for (const s of data.sessions) {
      if (!s.wasManuallyCorrected) {
        s.effectivePlaySeconds = calculateEffectivePlaySeconds(
          s.activePlaySeconds,
          s.backgroundSeconds,
          data.activePlayCalcRule,
        );
      }
    }

    const filteredSessions = filterSessionsByPeriod(data.sessions, period, customFrom, customTo);
    const perGameAll = games.map((g) => buildPerGameStatistics(user, data, g, data.sessions));
    const perGamePeriod = games.map((g) => buildPerGameStatistics(user, data, g, filteredSessions));

    const totalEffectivePlaySeconds = perGamePeriod.reduce(
      (acc, g) => acc + g.totalEffectivePlaySeconds,
      0,
    );
    const totalActivePlaySeconds = perGamePeriod.reduce(
      (acc, g) => acc + g.totalActivePlaySeconds,
      0,
    );
    const totalBackgroundSeconds = perGamePeriod.reduce(
      (acc, g) => acc + g.totalBackgroundSeconds,
      0,
    );
    const totalSessionsCount = filteredSessions.length;
    const averageSessionSeconds =
      totalSessionsCount > 0 ? Math.round(totalEffectivePlaySeconds / totalSessionsCount) : 0;
    const bestSessionSeconds = filteredSessions.reduce(
      (max, s) => Math.max(max, s.effectivePlaySeconds),
      0,
    );

    const sortedPerGameByTime = [...perGamePeriod].sort(
      (a, b) => b.totalEffectivePlaySeconds - a.totalEffectivePlaySeconds,
    );
    const mostPlayed =
      sortedPerGameByTime[0] && sortedPerGameByTime[0].totalEffectivePlaySeconds > 0
        ? sortedPerGameByTime[0]
        : null;
    const favoriteGame =
      perGamePeriod.find((g) => g.isFavorite) ?? mostPlayed ?? perGamePeriod[0] ?? null;

    const allSessionsSorted = [...data.sessions].sort(
      (a, b) => new Date(a.startedAt).getTime() - new Date(b.startedAt).getTime(),
    );
    const firstSessionAt = allSessionsSorted[0]?.startedAt ?? null;
    const lastActivityAt =
      allSessionsSorted[allSessionsSorted.length - 1]?.endedAt ??
      allSessionsSorted[allSessionsSorted.length - 1]?.startedAt ??
      user.createdAt;

    const accountAgeDays = Math.max(
      1,
      Math.round((Date.now() - new Date(user.createdAt).getTime()) / 86_400_000),
    );

    // Totals across all time for progression (XP, badges, Easter eggs, votre espace joueur)
    const allTimeEffectiveSeconds = perGameAll.reduce(
      (acc, g) => acc + g.totalEffectivePlaySeconds,
      0,
    );
    const reallyPlayedGamesAll = perGameAll.filter((g) => g.reallyPlayed);
    const completedGamesAll = perGameAll.filter((g) => g.isCompleted);
    const genresExploredAll = new Set(reallyPlayedGamesAll.map((g) => g.primaryCategory)).size;
    const totalAchievementsUnlocked = perGameAll.reduce(
      (acc, g) => acc + (g.achievements ? g.achievements.filter((a) => a.unlocked).length : 0),
      0,
    );
    const hasNightSession = data.sessions.some((s) => {
      const h = new Date(s.startedAt).getUTCHours();
      return h >= 22 || h <= 4;
    });

    // First evaluate Easter eggs & badges with current counts
    const initialMetrics = {
      reallyPlayedGamesCount: reallyPlayedGamesAll.length,
      totalEffectiveHours: allTimeEffectiveSeconds / 3600,
      totalSessionsCount: data.sessions.length,
      completedGamesCount: completedGamesAll.length,
      achievementsUnlockedCount: totalAchievementsUnlocked,
      genresExploredCount: genresExploredAll,
      accountAgeDays,
      easterEggsDiscoveredCount: data.discoveredEasterEggTimestamps.size,
      badgesUnlockedCount: data.unlockedBadgeTimestamps.size,
      universeZonesExplored: data.exploredUniverseZones.size,
      hasNightSession,
      playerLevel: 1,
    };

    const evaluatedEggsPass1 = evaluatePlayerEasterEggs(
      easterEggDefinitions,
      initialMetrics,
      data.discoveredEasterEggTimestamps,
    );
    for (const egg of evaluatedEggsPass1) {
      if (egg.isDiscovered && egg.discoveredAt) {
        data.discoveredEasterEggTimestamps.set(egg.id, egg.discoveredAt);
      }
    }

    const evaluatedBadgesPass1 = evaluatePlayerBadges(
      badgeDefinitions,
      {
        ...initialMetrics,
        easterEggsDiscoveredCount: data.discoveredEasterEggTimestamps.size,
      },
      data.unlockedBadgeTimestamps,
    );
    for (const b of evaluatedBadgesPass1) {
      if (b.isUnlocked && b.unlockedAt) {
        data.unlockedBadgeTimestamps.set(b.id, b.unlockedAt);
      }
    }

    const xpBreakdown = computePlayerXpAndLevel({
      reallyPlayedGamesCount: reallyPlayedGamesAll.length,
      totalEffectiveHours: allTimeEffectiveSeconds / 3600,
      totalSessionsCount: data.sessions.length,
      completedGamesCount: completedGamesAll.length,
      achievementsUnlockedCount: totalAchievementsUnlocked,
      genresExploredCount: genresExploredAll,
      accountAgeDays,
      easterEggsDiscoveredCount: data.discoveredEasterEggTimestamps.size,
      badgesUnlockedCount: data.unlockedBadgeTimestamps.size,
      universeZonesExplored: data.exploredUniverseZones.size,
      hasNightSession,
      playerLevel: 1,
    });

    const finalMetrics = {
      ...initialMetrics,
      easterEggsDiscoveredCount: data.discoveredEasterEggTimestamps.size,
      badgesUnlockedCount: data.unlockedBadgeTimestamps.size,
      playerLevel: xpBreakdown.level,
    };

    const finalEasterEggs = evaluatePlayerEasterEggs(
      easterEggDefinitions,
      finalMetrics,
      data.discoveredEasterEggTimestamps,
    );
    const finalBadges = evaluatePlayerBadges(
      badgeDefinitions,
      finalMetrics,
      data.unlockedBadgeTimestamps,
    );

    // Aggregate daily/weekly/monthly series across all games
    const dailyPlayTimeSeries: TimePointMetricDto[] = (perGameAll[0]?.dailySeries ?? []).map(
      (pt, idx) => ({
        label: pt.label,
        dateIso: pt.dateIso,
        playTimeMinutes: perGameAll.reduce(
          (acc, g) => acc + (g.dailySeries[idx]?.playTimeMinutes ?? 0),
          0,
        ),
        sessionsCount: perGameAll.reduce(
          (acc, g) => acc + (g.dailySeries[idx]?.sessionsCount ?? 0),
          0,
        ),
      }),
    );

    const weeklyPlayTimeSeries: TimePointMetricDto[] = (perGameAll[0]?.weeklySeries ?? []).map(
      (pt, idx) => ({
        label: pt.label,
        dateIso: pt.dateIso,
        playTimeMinutes: perGameAll.reduce(
          (acc, g) => acc + (g.weeklySeries[idx]?.playTimeMinutes ?? 0),
          0,
        ),
        sessionsCount: perGameAll.reduce(
          (acc, g) => acc + (g.weeklySeries[idx]?.sessionsCount ?? 0),
          0,
        ),
      }),
    );

    const monthlyPlayTimeSeries: TimePointMetricDto[] = (perGameAll[0]?.monthlySeries ?? []).map(
      (pt, idx) => ({
        label: pt.label,
        dateIso: pt.dateIso,
        playTimeMinutes: perGameAll.reduce(
          (acc, g) => acc + (g.monthlySeries[idx]?.playTimeMinutes ?? 0),
          0,
        ),
        sessionsCount: perGameAll.reduce(
          (acc, g) => acc + (g.monthlySeries[idx]?.sessionsCount ?? 0),
          0,
        ),
      }),
    );

    const gameDistribution = perGamePeriod.map((g) => {
      const sharePercent =
        totalEffectivePlaySeconds > 0
          ? Math.round((g.totalEffectivePlaySeconds / totalEffectivePlaySeconds) * 100)
          : 0;
      return {
        gameId: g.gameId,
        gameSlug: g.gameSlug,
        gameTitle: g.gameTitle,
        coverImageUrl: g.coverImageUrl,
        playTimeSeconds: g.totalEffectivePlaySeconds,
        sharePercent,
        sessionsCount: g.sessionsCount,
      };
    });

    const statistics: PlayerGlobalStatisticsDto = {
      userId: user.id,
      userName: user.userName,
      displayName: user.displayName,
      avatarUrl: user.avatarUrl,
      accountCreatedAt: user.createdAt,
      accountAgeDays,
      level: xpBreakdown.level,
      levelTitle: xpBreakdown.title,
      totalXp: xpBreakdown.totalXp,
      currentLevelXp: xpBreakdown.currentLevelXp,
      nextLevelXp: xpBreakdown.nextLevelXp,
      levelProgressPercent: xpBreakdown.progressPercent,
      totalCatalogGamesCount: games.length,
      ownedOrAccessibleGamesCount: games.length,
      launchedGamesCount: perGamePeriod.filter((g) => g.launchesCount > 0).length,
      reallyPlayedGamesCount: perGamePeriod.filter((g) => g.reallyPlayed).length,
      completedGamesCount: perGamePeriod.filter((g) => g.isCompleted).length,
      installedGamesCount: perGamePeriod.filter((g) => g.isInstalled).length,
      favoriteGamesCount: perGamePeriod.filter((g) => g.isFavorite).length,
      totalEffectivePlaySeconds,
      totalActivePlaySeconds,
      totalBackgroundSeconds,
      totalSessionsCount,
      averageSessionSeconds,
      bestSessionSeconds,
      firstSessionAt,
      lastActivityAt,
      favoriteGame: favoriteGame
        ? {
            gameId: favoriteGame.gameId,
            slug: favoriteGame.gameSlug,
            title: favoriteGame.gameTitle,
            coverImageUrl: favoriteGame.coverImageUrl,
            playTimeSeconds: favoriteGame.totalEffectivePlaySeconds,
          }
        : null,
      mostPlayedGame: mostPlayed
        ? {
            gameId: mostPlayed.gameId,
            slug: mostPlayed.gameSlug,
            title: mostPlayed.gameTitle,
            coverImageUrl: mostPlayed.coverImageUrl,
            playTimeSeconds: mostPlayed.totalEffectivePlaySeconds,
          }
        : null,
      activePlayCalcRule: data.activePlayCalcRule,
      gameDistribution,
      dailyPlayTimeSeries,
      weeklyPlayTimeSeries,
      monthlyPlayTimeSeries,
      perGameStats: perGamePeriod,
      recentSessions: [...filteredSessions].sort(
        (a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime(),
      ),
    };

    // Build friends list with strict server-side privacy redaction
    const friends: FriendProfileSummaryDto[] = [];
    for (const [friendUserId, relationshipStatus] of data.friendStatuses.entries()) {
      const friendUser = users.find((u) => u.id === friendUserId);
      if (!friendUser) continue;
      const friendData = ensurePlayerEcosystem(friendUser);

      // Compute friend stats for summary
      const friendPerGame = games.map((g) =>
        buildPerGameStatistics(friendUser, friendData, g, friendData.sessions),
      );
      const friendTotalSec = friendPerGame.reduce(
        (acc, g) => acc + g.totalEffectivePlaySeconds,
        0,
      );
      const friendReallyPlayed = friendPerGame.filter((g) => g.reallyPlayed);
      const friendCompleted = friendPerGame.filter((g) => g.isCompleted);
      const friendXp = computePlayerXpAndLevel({
        reallyPlayedGamesCount: friendReallyPlayed.length,
        totalEffectiveHours: friendTotalSec / 3600,
        totalSessionsCount: friendData.sessions.length,
        completedGamesCount: friendCompleted.length,
        achievementsUnlockedCount: 4,
        genresExploredCount: new Set(friendReallyPlayed.map((g) => g.primaryCategory)).size,
        accountAgeDays: 14,
        easterEggsDiscoveredCount: friendData.discoveredEasterEggTimestamps.size || 2,
        badgesUnlockedCount: friendData.unlockedBadgeTimestamps.size || 4,
        universeZonesExplored: friendData.exploredUniverseZones.size,
        hasNightSession: true,
        playerLevel: 1,
      });

      const canViewPlayTime = canViewerAccessDomain(
        friendData.privacy,
        'playTimeVisibility',
        relationshipStatus,
      );
      const canViewStats = canViewerAccessDomain(
        friendData.privacy,
        'gamesStatsVisibility',
        relationshipStatus,
      );
      const canViewBadges = canViewerAccessDomain(
        friendData.privacy,
        'badgesVisibility',
        relationshipStatus,
      );
      const canViewEggs = canViewerAccessDomain(
        friendData.privacy,
        'easterEggsVisibility',
        relationshipStatus,
      );
      const canViewFeed = canViewerAccessDomain(
        friendData.privacy,
        'activityFeedVisibility',
        relationshipStatus,
      );

      const mostPlayedFriendGame = [...friendPerGame].sort(
        (a, b) => b.totalEffectivePlaySeconds - a.totalEffectivePlaySeconds,
      )[0];

      friends.push({
        userId: friendUser.id,
        userName: friendUser.userName,
        displayName: friendUser.displayName,
        avatarUrl: friendUser.avatarUrl,
        status: relationshipStatus,
        isOnline: friendUser.userName !== 'moderator',
        currentActivity:
          canViewFeed && friendData.privacy.shareLiveActivity
            ? friendUser.userName === 'player_one'
              ? 'Explore votre espace joueur (Niveau ' + friendXp.level + ')'
              : friendUser.userName === 'studio_nova'
                ? 'En jeu : Nebula Vanguard [DÉMO]'
                : null
            : null,
        level: canViewStats ? friendXp.level : null,
        totalPlayTimeHours: canViewPlayTime
          ? Math.round((friendTotalSec / 3600) * 10) / 10
          : null,
        reallyPlayedGamesCount: canViewStats ? friendReallyPlayed.length : null,
        badgesUnlockedCount: canViewBadges
          ? Math.max(4, friendData.unlockedBadgeTimestamps.size)
          : null,
        easterEggsDiscoveredCount: canViewEggs
          ? Math.max(2, friendData.discoveredEasterEggTimestamps.size)
          : null,
        favoriteGameTitle: canViewStats ? (mostPlayedFriendGame?.gameTitle ?? null) : null,
        privacyRedacted: !(canViewPlayTime && canViewStats && canViewBadges && canViewEggs),
      });
    }

    // Filter global activity feed by friend relationship & friend's activityFeedVisibility
    const visibleFeed = globalActivityFeed.filter((ev) => {
      if (ev.actorUserId === user.id) return true;
      const rel = data.friendStatuses.get(ev.actorUserId) ?? 'none';
      const actorUser = users.find((u) => u.id === ev.actorUserId);
      if (!actorUser) return false;
      const actorData = ensurePlayerEcosystem(actorUser);
      if (!actorData.privacy.shareLiveActivity) return false;
      return canViewerAccessDomain(actorData.privacy, 'activityFeedVisibility', rel);
    });

    // Bibliothèque personnelle autoritaire : sessions réellement jouées,
    // collections, favoris et ajouts explicites du Super Admin, moins les retraits.
    const overrides = platformStore.getLibraryOverride(user.id);
    const hiddenGames = new Set(overrides.hidden);
    const libraryGameIds = new Set<string>();
    for (const session of data.sessions) libraryGameIds.add(session.gameId);
    for (const collection of data.collections) {
      for (const gameId of collection.gameIds) libraryGameIds.add(gameId);
    }
    for (const gameId of platformStore.getUserFavoriteIds(user.id)) libraryGameIds.add(gameId);
    for (const addition of overrides.added) libraryGameIds.add(addition.gameId);
    for (const gameId of hiddenGames) libraryGameIds.delete(gameId);

    return {
      statistics,
      easterEggs: finalEasterEggs,
      badges: finalBadges,
      privacy: data.privacy,
      collections: data.collections,
      downloads: data.downloads,
      libraryGameIds: Array.from(libraryGameIds),
      friends,
      activityFeed: visibleFeed.slice(0, 25),
    };
  }

  // Event bus helper when a session ends or an achievement/zone is unlocked
  function emitEcosystemActivityIfAllowed(
    user: ServerUserRecord,
    data: PlayerInternalEcosystemData,
    eventType: SocialActivityEventDto['eventType'],
    title: string,
    description: string,
    targetId: string | null,
    targetName: string | null,
  ) {
    if (!data.privacy.shareLiveActivity || data.privacy.activityFeedVisibility === 'private') {
      return;
    }
    globalActivityFeed.unshift({
      id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      actorUserId: user.id,
      actorUserName: user.userName,
      actorDisplayName: user.displayName,
      actorAvatarUrl: user.avatarUrl,
      eventType,
      title,
      description,
      targetId,
      targetName,
      createdAt: new Date().toISOString(),
    });
  }

  // --- API ROUTES ---

  // 1. GET /api/ecosystem/me
  app.get('/api/ecosystem/me', (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user || !user.isActive) return fail(res, 401, 'Authentification requise.');
    const period = (req.query.period as StatisticsPeriodFilter) || 'all';
    const customFrom = req.query.customFrom as string | undefined;
    const customTo = req.query.customTo as string | undefined;
    const bundle = buildPlayerEcosystemBundle(user, period, customFrom, customTo);
    // Le module Succès/Badges est autoritaire : désactivé, les données ne sortent plus.
    if (!platformStore.isModuleEnabled('achievements', user)) {
      bundle.badges = [];
      bundle.easterEggs = [];
    }
    return ok(res, bundle);
  });

  // 2. GET /api/ecosystem/games/:idOrSlug/stats
  app.get('/api/ecosystem/games/:idOrSlug/stats', (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user || !user.isActive) return fail(res, 401, 'Authentification requise.');
    const data = ensurePlayerEcosystem(user);
    const game = games.find(
      (g) => g.id === req.params.idOrSlug || g.slug === req.params.idOrSlug,
    );
    if (!game) return fail(res, 404, 'Jeu introuvable dans le catalogue publié.');
    const stats = buildPerGameStatistics(user, data, game, data.sessions);
    return ok(res, stats);
  });

  // 3. POST /api/ecosystem/sessions/start (Automatic session start on game launch)
  app.post('/api/ecosystem/sessions/start', (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user || !user.isActive) return fail(res, 401, 'Authentification requise.');
    const data = ensurePlayerEcosystem(user);
    const { gameId, environment = 'web', platform = 'web', runtime = 'html5' } = req.body || {};
    const game = games.find((g) => g.id === gameId || g.slug === gameId);
    if (!game) return fail(res, 404, 'Jeu introuvable dans le catalogue publié.');

    // Prevent duplicate counting: if an active session already exists for this user & game within 30 minutes, recover/reuse it
    const existingActive = data.sessions.find(
      (s) => s.gameId === game.id && s.status === 'active',
    );
    if (existingActive) {
      return ok(res, existingActive, 'Session active existante reprise sans doublon.');
    }

    // Recover any stale active session on other games as interrupted_recovered
    for (const s of data.sessions) {
      if (s.status === 'active') {
        s.status = 'interrupted_recovered';
        s.endedAt = new Date().toISOString();
      }
    }

    const session: GameSessionRecordDto = {
      id: `gsess-${user.id}-${Date.now()}`,
      userId: user.id,
      gameId: game.id,
      gameSlug: game.slug,
      gameTitle: game.title,
      coverImageUrl: game.coverImageUrl,
      categorySlug: game.primaryCategory,
      environment: environment === 'desktop' ? 'desktop' : 'web',
      platform,
      runtime,
      startedAt: new Date().toISOString(),
      endedAt: null,
      activePlaySeconds: 0,
      backgroundSeconds: 0,
      effectivePlaySeconds: 0,
      status: 'active',
      wasManuallyCorrected: false,
      correctionNote: null,
      source: 'launcher_computed',
    };

    data.sessions.push(session);
    return ok(res, session);
  });

  // 4. POST /api/ecosystem/sessions/:id/heartbeat
  app.post('/api/ecosystem/sessions/:id/heartbeat', (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user || !user.isActive) return fail(res, 401, 'Authentification requise.');
    const data = ensurePlayerEcosystem(user);
    const session = data.sessions.find((s) => s.id === req.params.id);
    if (!session) return fail(res, 404, 'Session introuvable.');

    const {
      deltaActiveSeconds = 0,
      deltaBackgroundSeconds = 0,
      totalActiveSeconds,
      totalBackgroundSeconds,
      unlockAchievementId,
      completionPercent,
    } = req.body || {};

    if (typeof totalActiveSeconds === 'number') {
      session.activePlaySeconds = Math.max(0, Math.round(totalActiveSeconds));
    } else {
      session.activePlaySeconds += Math.max(0, Math.round(Number(deltaActiveSeconds) || 0));
    }

    if (typeof totalBackgroundSeconds === 'number') {
      session.backgroundSeconds = Math.max(0, Math.round(totalBackgroundSeconds));
    } else {
      session.backgroundSeconds += Math.max(0, Math.round(Number(deltaBackgroundSeconds) || 0));
    }

    session.effectivePlaySeconds = calculateEffectivePlaySeconds(
      session.activePlaySeconds,
      session.backgroundSeconds,
      data.activePlayCalcRule,
    );

    // Optional real telemetry bridge from supported games
    const telemetry = data.gameTelemetry.get(session.gameId);
    if (telemetry && telemetry.available) {
      if (typeof completionPercent === 'number') {
        telemetry.completionPercent = Math.max(
          telemetry.completionPercent ?? 0,
          Math.min(100, Math.round(completionPercent)),
        );
        if (telemetry.completionPercent >= 100) {
          telemetry.isCompleted = true;
        }
      }
      if (unlockAchievementId && telemetry.achievements) {
        const ach = telemetry.achievements.find((a) => a.id === unlockAchievementId);
        if (ach && !ach.unlocked) {
          ach.unlocked = true;
          ach.unlockedAt = new Date().toISOString();
        }
      }
    }

    return ok(res, session);
  });

  // 5. POST /api/ecosystem/sessions/:id/end
  app.post('/api/ecosystem/sessions/:id/end', (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user || !user.isActive) return fail(res, 401, 'Authentification requise.');
    const data = ensurePlayerEcosystem(user);
    const session = data.sessions.find((s) => s.id === req.params.id);
    if (!session) return fail(res, 404, 'Session introuvable.');

    const { totalActiveSeconds, totalBackgroundSeconds } = req.body || {};
    if (typeof totalActiveSeconds === 'number') {
      session.activePlaySeconds = Math.max(session.activePlaySeconds, Math.round(totalActiveSeconds));
    }
    if (typeof totalBackgroundSeconds === 'number') {
      session.backgroundSeconds = Math.max(
        session.backgroundSeconds,
        Math.round(totalBackgroundSeconds),
      );
    }
    if (session.activePlaySeconds === 0 && session.backgroundSeconds === 0) {
      const elapsedSec = Math.max(
        1,
        Math.round((Date.now() - new Date(session.startedAt).getTime()) / 1000),
      );
      session.activePlaySeconds = elapsedSec;
    }

    session.effectivePlaySeconds = calculateEffectivePlaySeconds(
      session.activePlaySeconds,
      session.backgroundSeconds,
      data.activePlayCalcRule,
    );
    session.endedAt = new Date().toISOString();
    session.status = 'completed';

    const prevEggsCount = data.discoveredEasterEggTimestamps.size;
    const prevBadgesCount = data.unlockedBadgeTimestamps.size;

    const bundle = buildPlayerEcosystemBundle(user);

    // Emit social feed events if new badges or Easter eggs unlocked
    if (data.discoveredEasterEggTimestamps.size > prevEggsCount) {
      const newlyDiscovered = bundle.easterEggs.find((e) => e.isDiscovered);
      if (newlyDiscovered) {
        emitEcosystemActivityIfAllowed(
          user,
          data,
          'easter_egg_discovered',
          `a découvert le secret « ${newlyDiscovered.title} »`,
          newlyDiscovered.unlockedDescription,
          newlyDiscovered.id,
          newlyDiscovered.title,
        );
      }
    }
    if (data.unlockedBadgeTimestamps.size > prevBadgesCount) {
      const newlyUnlocked = bundle.badges.find((b) => b.isUnlocked);
      if (newlyUnlocked) {
        emitEcosystemActivityIfAllowed(
          user,
          data,
          'badge_unlocked',
          `a débloqué le badge « ${newlyUnlocked.title} »`,
          newlyUnlocked.description,
          newlyUnlocked.id,
          newlyUnlocked.title,
        );
      }
    }
    if (session.effectivePlaySeconds >= 60) {
      emitEcosystemActivityIfAllowed(
        user,
        data,
        'game_playing',
        `a terminé une session sur ${session.gameTitle}`,
        `${Math.max(1, Math.round(session.effectivePlaySeconds / 60))} min de temps de jeu effectif comptabilisées.`,
        session.gameId,
        session.gameTitle,
      );
    }

    return ok(res, {
      session,
      bundle,
    });
  });

  // 6. PUT /api/ecosystem/sessions/:id/correct (Manual anomaly correction + active rule switch)
  app.put('/api/ecosystem/sessions/:id/correct', (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user || !user.isActive) return fail(res, 401, 'Authentification requise.');
    const data = ensurePlayerEcosystem(user);
    const session = data.sessions.find((s) => s.id === req.params.id);
    if (!session) return fail(res, 404, 'Session introuvable.');

    const { correctedEffectiveMinutes, correctionNote } = req.body || {};
    const minutes = Math.max(0, Math.min(1440, Number(correctedEffectiveMinutes) || 0));
    const prevSeconds = session.effectivePlaySeconds;

    session.effectivePlaySeconds = Math.round(minutes * 60);
    session.activePlaySeconds = session.effectivePlaySeconds;
    session.wasManuallyCorrected = true;
    session.status = 'manually_corrected';
    session.correctionNote =
      String(correctionNote || '').trim() || 'Correction manuelle d’une session anormale.';

    recordAuditLog({
      actorUserName: user.userName,
      action: 'ecosystem.session.corrected',
      entityType: 'GameSession',
      entityId: session.id,
      summary: `Correction manuelle de la session ${session.gameTitle} (${Math.round(prevSeconds / 60)} min → ${minutes} min).`,
      previousState: { effectivePlaySeconds: prevSeconds },
      newState: {
        effectivePlaySeconds: session.effectivePlaySeconds,
        correctionNote: session.correctionNote,
      },
    });

    const bundle = buildPlayerEcosystemBundle(user);
    return ok(res, bundle);
  });

  // 7. PUT /api/ecosystem/settings/active-time-rule
  app.put('/api/ecosystem/settings/active-time-rule', (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user || !user.isActive) return fail(res, 401, 'Authentification requise.');
    const data = ensurePlayerEcosystem(user);
    const rule = req.body?.activePlayCalcRule as ActivePlayCalculationRule;
    if (
      rule === 'strict_focus' ||
      rule === 'balanced_5m_grace' ||
      rule === 'all_open_time'
    ) {
      data.activePlayCalcRule = rule;
    }
    return ok(res, buildPlayerEcosystemBundle(user));
  });

  // 8. PUT /api/ecosystem/privacy
  app.put('/api/ecosystem/privacy', (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user || !user.isActive) return fail(res, 401, 'Authentification requise.');
    const data = ensurePlayerEcosystem(user);
    const allowedLevels = new Set(['private', 'friends', 'public']);
    const incoming = req.body || {};

    const keys = [
      'profileVisibility',
      'playTimeVisibility',
      'gamesStatsVisibility',
      'badgesVisibility',
      'easterEggsVisibility',
      'universeVisibility',
      'activityFeedVisibility',
    ] as const;
    for (const k of keys) {
      if (allowedLevels.has(incoming[k])) {
        data.privacy[k] = incoming[k] as 'private' | 'friends' | 'public';
      }
    }
    if (typeof incoming.shareLiveActivity === 'boolean') {
      data.privacy.shareLiveActivity = incoming.shareLiveActivity;
    }

    return ok(res, buildPlayerEcosystemBundle(user));
  });

  // 10. Personal Game Collections CRUD
  app.post('/api/ecosystem/collections', (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user || !user.isActive) return fail(res, 401, 'Authentification requise.');
    const data = ensurePlayerEcosystem(user);
    const { name, description, iconName, gameIds } = req.body || {};
    const cleanName = String(name || '').trim();
    if (!cleanName) return fail(res, 400, 'Le nom de la collection est requis.');

    const created: PersonalGameCollectionDto = {
      id: `col-${user.id}-${Date.now()}`,
      name: cleanName,
      description: String(description || 'Collection personnalisée.').trim(),
      iconName: String(iconName || 'FolderHeart'),
      gameIds: Array.isArray(gameIds) ? gameIds.filter((id) => typeof id === 'string') : [],
      isSystemSmartCategory: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    data.collections.push(created);
    return ok(res, buildPlayerEcosystemBundle(user));
  });

  app.put('/api/ecosystem/collections/:id', (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user || !user.isActive) return fail(res, 401, 'Authentification requise.');
    const data = ensurePlayerEcosystem(user);
    const col = data.collections.find((c) => c.id === req.params.id);
    if (!col) return fail(res, 404, 'Collection introuvable.');

    if (typeof req.body?.name === 'string' && req.body.name.trim()) {
      col.name = req.body.name.trim();
    }
    if (typeof req.body?.description === 'string') {
      col.description = req.body.description.trim();
    }
    if (Array.isArray(req.body?.gameIds)) {
      col.gameIds = req.body.gameIds.filter((id: unknown) => typeof id === 'string');
    }
    col.updatedAt = new Date().toISOString();
    return ok(res, buildPlayerEcosystemBundle(user));
  });

  app.delete('/api/ecosystem/collections/:id', (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user || !user.isActive) return fail(res, 401, 'Authentification requise.');
    const data = ensurePlayerEcosystem(user);
    data.collections = data.collections.filter((c) => c.id !== req.params.id);
    return ok(res, buildPlayerEcosystemBundle(user));
  });

  // 11. Unified DOWNLOAD CENTER endpoints
  app.get('/api/ecosystem/downloads', (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user || !user.isActive) return fail(res, 401, 'Authentification requise.');
    const data = ensurePlayerEcosystem(user);
    return ok(res, {
      defaultInstallDirectory: data.defaultInstallDirectory,
      downloads: data.downloads,
    });
  });

  app.post('/api/ecosystem/downloads/start', (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user || !user.isActive) return fail(res, 401, 'Authentification requise.');
    const data = ensurePlayerEcosystem(user);
    const { gameId, destinationPath } = req.body || {};
    const game = games.find((g) => g.id === gameId || g.slug === gameId);
    if (!game) return fail(res, 404, 'Jeu introuvable dans le catalogue publié.');
    const sha = crypto
      .createHash('sha256')
      .update(game.slug + game.currentVersion)
      .digest('hex');

    const existing = data.downloads.find((d) => d.gameId === game.id);
    if (existing) {
      existing.state = 'Downloading';
      existing.progressPercent = existing.progressPercent >= 100 ? 35 : Math.max(25, existing.progressPercent);
      existing.bytesDownloaded = Math.round((existing.totalBytes * existing.progressPercent) / 100);
      existing.speedBytesPerSec = 4200;
      existing.etaSeconds = 3;
      existing.errorMessage = null;
      if (destinationPath) existing.destinationPath = String(destinationPath);
    } else {
      data.downloads.unshift({
        taskId: `dl-${user.id}-${Date.now()}`,
        gameId: game.id,
        gameSlug: game.slug,
        gameTitle: game.title,
        coverImageUrl: game.coverImageUrl,
        versionNumber: game.currentVersion,
        platform: 'windows',
        architecture: 'x64',
        runtime: (game.supportedRuntimes[0] || 'html5') as GameSessionRecordDto['runtime'],
        state: 'Downloading',
        bytesDownloaded: Math.round(game.totalSizeBytes * 0.35),
        totalBytes: game.totalSizeBytes,
        progressPercent: 35,
        speedBytesPerSec: 4200,
        etaSeconds: 3,
        destinationPath:
          String(destinationPath || '').trim() ||
          `${data.defaultInstallDirectory}\\${game.slug}`,
        sha256Expected: sha,
        sha256Verified: true,
        isOfficialSourceVerified: true,
        startedAt: new Date().toISOString(),
        completedAt: null,
        errorMessage: null,
      });
    }

    return ok(res, buildPlayerEcosystemBundle(user));
  });

  app.put('/api/ecosystem/downloads/directory', (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user || !user.isActive) return fail(res, 401, 'Authentification requise.');
    const data = ensurePlayerEcosystem(user);
    const dir = String(req.body?.defaultInstallDirectory || '').trim();
    if (dir) {
      data.defaultInstallDirectory = dir;
    }
    return ok(res, {
      defaultInstallDirectory: data.defaultInstallDirectory,
      downloads: data.downloads,
    });
  });

  app.put('/api/ecosystem/downloads/:taskId/state', (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user || !user.isActive) return fail(res, 401, 'Authentification requise.');
    const data = ensurePlayerEcosystem(user);
    const task = data.downloads.find((d) => d.taskId === req.params.taskId);
    if (!task) return fail(res, 404, 'Tâche de téléchargement introuvable.');

    const action = String(req.body?.action || '');
    if (action === 'pause') {
      task.state = 'Paused';
      task.speedBytesPerSec = 0;
      task.etaSeconds = null;
    } else if (action === 'resume' || action === 'retry') {
      task.state = 'Downloading';
      task.speedBytesPerSec = 3850;
      task.etaSeconds = 2;
      task.errorMessage = null;
      if (task.progressPercent < 20) task.progressPercent = 45;
      task.bytesDownloaded = Math.round((task.totalBytes * task.progressPercent) / 100);
    } else if (action === 'complete') {
      task.state = 'Completed';
      task.progressPercent = 100;
      task.bytesDownloaded = task.totalBytes;
      task.speedBytesPerSec = 0;
      task.etaSeconds = 0;
      task.sha256Verified = true;
      task.completedAt = new Date().toISOString();
      task.errorMessage = null;
    } else if (action === 'cancel') {
      task.state = 'Cancelled';
      task.speedBytesPerSec = 0;
      task.etaSeconds = null;
    }

    return ok(res, buildPlayerEcosystemBundle(user));
  });

  app.delete('/api/ecosystem/downloads/:taskId', (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user || !user.isActive) return fail(res, 401, 'Authentification requise.');
    const data = ensurePlayerEcosystem(user);
    data.downloads = data.downloads.filter((d) => d.taskId !== req.params.taskId);
    return ok(res, buildPlayerEcosystemBundle(user));
  });

  // 12. FRIENDS ACTIVITY & Server-Enforced Comparison endpoints
  app.post('/api/ecosystem/friends/request', (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user || !user.isActive) return fail(res, 401, 'Authentification requise.');
    const data = ensurePlayerEcosystem(user);
    const targetIdentifier = String(req.body?.userNameOrEmail || '').trim().toLowerCase();
    const target = users.find(
      (u) =>
        u.userName.toLowerCase() === targetIdentifier ||
        u.email.toLowerCase() === targetIdentifier,
    );
    if (!target) return fail(res, 404, 'Aucun joueur trouvé avec cet identifiant.');
    if (target.id === user.id) return fail(res, 400, 'Vous ne pouvez pas vous ajouter vous-même.');

    data.friendStatuses.set(target.id, 'accepted');
    const targetData = ensurePlayerEcosystem(target);
    targetData.friendStatuses.set(user.id, 'accepted');

    return ok(res, buildPlayerEcosystemBundle(user));
  });

  app.put('/api/ecosystem/friends/:userId/respond', (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user || !user.isActive) return fail(res, 401, 'Authentification requise.');
    const data = ensurePlayerEcosystem(user);
    const action = String(req.body?.action || 'accept');
    if (action === 'accept') {
      data.friendStatuses.set(req.params.userId, 'accepted');
    } else if (action === 'decline' || action === 'remove') {
      data.friendStatuses.delete(req.params.userId);
    } else if (action === 'block') {
      data.friendStatuses.set(req.params.userId, 'blocked');
    }
    return ok(res, buildPlayerEcosystemBundle(user));
  });

  app.get('/api/ecosystem/friends/:userName/compare', (req, res) => {
    const viewer = getAuthenticatedUser(req) || users[0];
    const viewerBundle = buildPlayerEcosystemBundle(viewer);
    const viewerData = ensurePlayerEcosystem(viewer);

    const friendUser = users.find(
      (u) => u.userName.toLowerCase() === req.params.userName.toLowerCase(),
    );
    if (!friendUser) return fail(res, 404, 'Ami introuvable.');

    const friendBundle = buildPlayerEcosystemBundle(friendUser);
    const friendData = ensurePlayerEcosystem(friendUser);
    const relationship = viewerData.friendStatuses.get(friendUser.id) ?? 'none';

    const friendPlayTimeAllowed = canViewerAccessDomain(
      friendData.privacy,
      'playTimeVisibility',
      relationship,
    );
    const friendStatsAllowed = canViewerAccessDomain(
      friendData.privacy,
      'gamesStatsVisibility',
      relationship,
    );
    const friendBadgesAllowed = canViewerAccessDomain(
      friendData.privacy,
      'badgesVisibility',
      relationship,
    );
    const friendEggsAllowed = canViewerAccessDomain(
      friendData.privacy,
      'easterEggsVisibility',
      relationship,
    );

    const sharedGamesComparison = games.map((g) => {
      const myStat = viewerBundle.statistics.perGameStats.find((p) => p.gameId === g.id);
      const friendStat = friendBundle.statistics.perGameStats.find((p) => p.gameId === g.id);
      return {
        gameId: g.id,
        gameTitle: g.title,
        coverImageUrl: g.coverImageUrl,
        myPlayTimeHours:
          Math.round(((myStat?.totalEffectivePlaySeconds ?? 0) / 3600) * 10) / 10,
        friendPlayTimeHours:
          friendPlayTimeAllowed && friendStatsAllowed
            ? Math.round(((friendStat?.totalEffectivePlaySeconds ?? 0) / 3600) * 10) / 10
            : null,
      };
    });

    const comparison: FriendComparisonDto = {
      friendUserName: friendUser.userName,
      friendDisplayName: friendUser.displayName,
      friendAvatarUrl: friendUser.avatarUrl,
      friendPlayTimeAllowed,
      friendStatsAllowed,
      metrics: {
        myLevel: viewerBundle.statistics.level,
        friendLevel: friendStatsAllowed ? friendBundle.statistics.level : null,
        myTotalPlayTimeHours:
          Math.round((viewerBundle.statistics.totalEffectivePlaySeconds / 3600) * 10) / 10,
        friendTotalPlayTimeHours: friendPlayTimeAllowed
          ? Math.round((friendBundle.statistics.totalEffectivePlaySeconds / 3600) * 10) / 10
          : null,
        myReallyPlayedGames: viewerBundle.statistics.reallyPlayedGamesCount,
        friendReallyPlayedGames: friendStatsAllowed
          ? friendBundle.statistics.reallyPlayedGamesCount
          : null,
        myCompletedGames: viewerBundle.statistics.completedGamesCount,
        friendCompletedGames: friendStatsAllowed
          ? friendBundle.statistics.completedGamesCount
          : null,
        myBadgesCount: viewerBundle.badges.filter((b) => b.isUnlocked).length,
        friendBadgesCount: friendBadgesAllowed
          ? friendBundle.badges.filter((b) => b.isUnlocked).length
          : null,
        myEasterEggsCount: viewerBundle.easterEggs.filter((e) => e.isDiscovered).length,
        friendEasterEggsCount: friendEggsAllowed
          ? friendBundle.easterEggs.filter((e) => e.isDiscovered).length
          : null,
      },
      sharedGamesComparison,
    };

    return ok(res, comparison);
  });

  /**
   * Fusionne les statistiques réelles du joueur avec les corrections administratives
   * persistées (ajout/retrait), sans jamais prétendre qu’un jeu est installé.
   */
  function buildAdminLibrary(target: ServerUserRecord): AdminUserLibraryItemDto[] {
    const bundle = buildPlayerEcosystemBundle(target);
    const data = ensurePlayerEcosystem(target);
    const overrides = platformStore.getLibraryOverride(target.id);
    const hidden = new Set(overrides.hidden);
    const collectionIdsByGame = new Map<string, string[]>();
    for (const collection of data.collections) {
      for (const gameId of collection.gameIds) {
        collectionIdsByGame.set(gameId, [
          ...(collectionIdsByGame.get(gameId) ?? []),
          collection.id,
        ]);
      }
    }
    const completedDownloads = data.downloads.filter((download) => download.state === 'Completed');
    const additions = new Map(overrides.added.map((entry) => [entry.gameId, entry]));
    const rows = new Map<string, AdminUserLibraryItemDto>();

    for (const stats of bundle.statistics.perGameStats) {
      if (hidden.has(stats.gameId)) continue;
      const game = games.find((entry) => entry.id === stats.gameId);
      const completedDownload = completedDownloads.find(
        (download) => download.gameId === stats.gameId,
      );
      const collectionIds = collectionIdsByGame.get(stats.gameId) ?? [];
      const addition = additions.get(stats.gameId);
      const hasRealLibrarySignal =
        Boolean(addition) ||
        stats.isFavorite ||
        stats.isInstalled ||
        stats.sessionsCount > 0 ||
        collectionIds.length > 0;
      if (!hasRealLibrarySignal) continue;
      rows.set(stats.gameId, {
        gameId: stats.gameId,
        slug: stats.gameSlug,
        title: stats.gameTitle,
        coverImageUrl: stats.coverImageUrl,
        inLibrary: true,
        // Aucun inventaire local fiable n'est remonté : on ne prétend jamais
        // qu'un jeu est installé. On expose séparément le build téléchargé.
        installed: false,
        installedVersion: null,
        downloadedBuild: Boolean(completedDownload),
        downloadedVersion:
          completedDownload?.versionNumber ?? (stats.isInstalled ? game?.currentVersion ?? null : null),
        playtimeMinutes: Math.round(stats.totalEffectivePlaySeconds / 60),
        lastPlayedAt: stats.lastPlayedAt,
        isFavorite: stats.isFavorite,
        collectionIds,
        manuallyAdded: Boolean(addition),
        addedAt: addition?.addedAt ?? null,
        addedBy: addition?.addedBy ?? null,
      });
    }

    for (const [gameId, addition] of additions) {
      if (hidden.has(gameId) || rows.has(gameId)) continue;
      const game = games.find((entry) => entry.id === gameId);
      if (!game) continue;
      rows.set(gameId, {
        gameId,
        slug: game.slug,
        title: game.title,
        coverImageUrl: game.coverImageUrl || null,
        inLibrary: true,
        installed: false,
        installedVersion: null,
        downloadedBuild: false,
        downloadedVersion: null,
        playtimeMinutes: 0,
        lastPlayedAt: null,
        isFavorite: false,
        collectionIds: collectionIdsByGame.get(gameId) ?? [],
        manuallyAdded: true,
        addedAt: addition.addedAt,
        addedBy: addition.addedBy,
      });
    }

    return Array.from(rows.values());
  }

  // Fiche complète d’un utilisateur pour le centre de contrôle Super Admin.
  app.get('/api/admin/users/:id/inspector', (req, res) => {
    const actor = requirePermission(req, res, 'admin.users');
    if (!actor) return;
    const target =
      platformStore.findUserById(req.params.id) ??
      platformStore.users.find(
        (user) => user.userName.toLowerCase() === req.params.id.toLowerCase(),
      );
    if (!target) return fail(res, 404, 'Utilisateur introuvable.');

    const bundle = buildPlayerEcosystemBundle(target);
    const data = ensurePlayerEcosystem(target);
    const library = buildAdminLibrary(target);

    const userStudios = platformStore.studios
      .filter(
        (studio) =>
          studio.ownerUserId === target.id ||
          studio.members.some((member) => member.userId === target.id),
      )
      .map((studio) => {
        const membership = studio.members.find((member) => member.userId === target.id);
        return {
          id: studio.id,
          name: studio.name,
          role: studio.ownerUserId === target.id ? 'Owner' : membership?.role ?? 'Contributor',
          status: studio.status,
        };
      });
    const studioIds = new Set(userStudios.map((studio) => studio.id));
    const projects = platformStore.projects
      .filter(
        (project) => project.createdBy === target.userName || studioIds.has(project.studioId),
      )
      .map((project) => ({
        id: project.id,
        title: project.title,
        slug: project.slug,
        status: project.status,
        updatedAt: project.updatedAt,
      }));
    const reports = platformStore.reports
      .filter((report) => report.reportedBy.toLowerCase() === target.userName.toLowerCase())
      .map((report) => ({
        id: report.id,
        targetType: report.targetType,
        targetId: report.targetId,
        status: report.status,
        reason: report.reason,
        createdAt: report.createdAt,
      }));
    const recentAuditEvents = platformStore.auditLogs
      .filter(
        (log) =>
          log.actorUserName.toLowerCase() === target.userName.toLowerCase() ||
          log.entityId === target.id ||
          log.entityId.toLowerCase() === target.userName.toLowerCase(),
      )
      .slice(0, 20);

    const userDto: AuthUserDto = {
      id: target.id,
      userName: target.userName,
      email: target.email,
      emailConfirmed: target.emailConfirmed,
      displayName: target.displayName,
      avatarUrl: target.avatarUrl,
      bio: target.bio,
      isActive: target.isActive,
      roles: target.roles as AuthUserDto['roles'],
      permissions: target.permissions,
      createdAt: target.createdAt,
    };

    const effectiveTheme = platformStore.resolveThemeForUser(target);
    const payload: AdminUserInspectorDto = {
      user: userDto,
      lastLoginAt: target.lastLoginAt ?? null,
      activeSessions: platformStore.listUserSessions(target.id),
      recentAuditEvents,
      studios: userStudios,
      projects,
      reports,
      library,
      collections: data.collections.map((collection) => ({
        id: collection.id,
        name: collection.name,
        gameIds: collection.gameIds,
      })),
      downloads: data.downloads,
      badges: bundle.badges,
      stats: {
        totalPlaytimeMinutes: Math.round(
          bundle.statistics.totalEffectivePlaySeconds / 60,
        ),
        gamesInLibrary: library.filter((item) => item.inLibrary).length,
        installedGames: library.filter((item) => item.installed).length,
        downloadedBuilds: library.filter((item) => item.downloadedBuild).length,
        favorites: library.filter((item) => item.isFavorite).length,
        collections: data.collections.length,
        level: bundle.statistics.level,
        xp: bundle.statistics.totalXp,
        badges: bundle.badges.filter((badge) => badge.isUnlocked).length,
      },
      effectiveAccess: {
        roles: target.roles,
        permissions: target.permissions,
        themeId: effectiveTheme.id,
        theme: effectiveTheme,
        modules: platformStore.getEffectiveModules(target),
      },
    };
    return ok(res, payload);
  });

  app.post('/api/admin/users/:id/library', (req, res) => {
    const actor = requirePermission(req, res, 'admin.users');
    if (!actor) return;
    const target = platformStore.findUserById(req.params.id);
    if (!target) return fail(res, 404, 'Utilisateur introuvable.');
    const gameId = String(req.body?.gameId ?? '').trim();
    const game = games.find((entry) => entry.id === gameId && entry.status === 'Published');
    if (!game) return fail(res, 404, 'Jeu introuvable dans le catalogue publié.');
    ensurePlayerEcosystem(target);
    const current = platformStore.getLibraryOverride(target.id);
    const version =
      typeof req.body?.version === 'string' && req.body.version.trim()
        ? req.body.version.trim().slice(0, 40)
        : null;
    const existing = current.added.find((entry) => entry.gameId === gameId);
    const next = {
      added: existing
        ? current.added
        : [
            ...current.added,
            { gameId, version, addedAt: new Date().toISOString(), addedBy: actor.userName },
          ],
      hidden: current.hidden.filter((id) => id !== gameId),
    };
    platformStore.setLibraryOverride(target.id, next);
    platformStore.audit({
      actorUserName: actor.userName,
      action: 'admin.library.game.added',
      entityType: 'UserLibrary',
      entityId: target.id,
      summary: `Ajout de « ${game.title} » à la bibliothèque de ${target.userName}.`,
      previousState: current,
      newState: next,
    });
    return ok(
      res,
      { library: buildAdminLibrary(target) },
      'Jeu ajouté à la bibliothèque du compte (audité).',
    );
  });

  app.delete('/api/admin/users/:id/library/:gameId', (req, res) => {
    const actor = requirePermission(req, res, 'admin.users');
    if (!actor) return;
    const target = platformStore.findUserById(req.params.id);
    if (!target) return fail(res, 404, 'Utilisateur introuvable.');
    const gameId = String(req.params.gameId ?? '').trim();
    const game = games.find((entry) => entry.id === gameId);
    ensurePlayerEcosystem(target);
    const current = platformStore.getLibraryOverride(target.id);
    const next = {
      added: current.added.filter((entry) => entry.gameId !== gameId),
      hidden: Array.from(new Set([...current.hidden, gameId])),
    };
    platformStore.setLibraryOverride(target.id, next);
    platformStore.audit({
      actorUserName: actor.userName,
      action: 'admin.library.game.removed',
      entityType: 'UserLibrary',
      entityId: target.id,
      summary: `Retrait de « ${game?.title ?? gameId} » de la bibliothèque de ${target.userName}.`,
      previousState: current,
      newState: next,
      severity: 'warning',
    });
    return ok(
      res,
      { library: buildAdminLibrary(target) },
      'Jeu retiré de la bibliothèque du compte (audité).',
    );
  });

  // 13. SUPER ADMIN ECOSYSTEM GOVERNANCE ROUTES (/api/admin/ecosystem/*)
  app.get('/api/admin/ecosystem/overview', (req, res) => {
    const actor = requirePermission(req, res, 'admin.catalog');
    if (!actor) return;

    const allBundles = users.map((u) => buildPlayerEcosystemBundle(u));
    const totalEffectivePlayHours =
      Math.round(
        (allBundles.reduce((acc, b) => acc + b.statistics.totalEffectivePlaySeconds, 0) / 3600) *
          10,
      ) / 10;
    const totalRecordedSessions = allBundles.reduce(
      (acc, b) => acc + b.statistics.totalSessionsCount,
      0,
    );
    const totalUnlockedBadges = allBundles.reduce(
      (acc, b) => acc + b.badges.filter((x) => x.isUnlocked).length,
      0,
    );
    const totalDiscoveredEasterEggs = allBundles.reduce(
      (acc, b) => acc + b.easterEggs.filter((x) => x.isDiscovered).length,
      0,
    );

    return ok(res, {
      globalMetrics: {
        totalEffectivePlayHours,
        totalRecordedSessions,
        totalUnlockedBadges,
        totalDiscoveredEasterEggs,
        activeUniversesCount: allBundles.length,
        averagePlayerLevel:
          Math.round(
            (allBundles.reduce((acc, b) => acc + b.statistics.level, 0) /
              Math.max(1, allBundles.length)) *
              10,
          ) / 10,
      },
      badges: badgeDefinitions,
      easterEggs: easterEggDefinitions,
      universeThresholds,
    });
  });

  app.post('/api/admin/ecosystem/badges', (req, res) => {
    const actor = requirePermission(req, res, 'admin.catalog');
    if (!actor) return;
    const body = req.body || {};
    const cleanTitle = String(body.title || '').trim();
    if (!cleanTitle) return fail(res, 400, 'Le titre du badge est obligatoire.');

    const created: BadgeDefinitionDto = {
      id: `badge-${Date.now()}`,
      code: String(body.code || cleanTitle.toUpperCase().replace(/[^A-Z0-9]+/g, '_')),
      title: cleanTitle,
      description: String(body.description || 'Badge créé depuis le Super Admin Control Center.'),
      category: body.category || 'Exploration',
      rarity: body.rarity || 'rare',
      iconName: String(body.iconName || 'Award'),
      xpReward: Math.max(10, Number(body.xpReward) || 150),
      isSecret: Boolean(body.isSecret),
      isActive: body.isActive !== false,
      conditionMetric: body.conditionMetric || 'really_played_games',
      conditionThreshold: Math.max(1, Number(body.conditionThreshold) || 2),
    };
    badgeDefinitions.push(created);

    recordAuditLog({
      actorUserName: actor.userName,
      action: 'admin.ecosystem.badge_created',
      entityType: 'BadgeDefinition',
      entityId: created.code,
      summary: `Création du badge « ${created.title} » (${created.category} / ${created.rarity}, +${created.xpReward} XP).`,
      previousState: null,
      newState: created,
    });

    return ok(res, created);
  });

  app.put('/api/admin/ecosystem/badges/:id', (req, res) => {
    const actor = requirePermission(req, res, 'admin.catalog');
    if (!actor) return;
    const badge = badgeDefinitions.find((b) => b.id === req.params.id);
    if (!badge) return fail(res, 404, 'Badge introuvable.');

    const prev = structuredClone(badge);
    if (typeof req.body?.title === 'string' && req.body.title.trim()) {
      badge.title = req.body.title.trim();
    }
    if (typeof req.body?.description === 'string') {
      badge.description = req.body.description.trim();
    }
    if (typeof req.body?.isActive === 'boolean') {
      badge.isActive = req.body.isActive;
    }
    if (typeof req.body?.xpReward === 'number') {
      badge.xpReward = Math.max(10, req.body.xpReward);
    }
    if (typeof req.body?.conditionThreshold === 'number') {
      badge.conditionThreshold = Math.max(1, req.body.conditionThreshold);
    }

    recordAuditLog({
      actorUserName: actor.userName,
      action: 'admin.ecosystem.badge_updated',
      entityType: 'BadgeDefinition',
      entityId: badge.code,
      summary: `Modification du badge « ${badge.title} » (seuil: ${badge.conditionThreshold}, actif: ${badge.isActive}).`,
      previousState: prev,
      newState: badge,
    });

    return ok(res, badge);
  });

  app.post('/api/admin/ecosystem/easter-eggs', (req, res) => {
    const actor = requirePermission(req, res, 'admin.catalog');
    if (!actor) return;
    const body = req.body || {};
    const cleanTitle = String(body.title || '').trim();
    if (!cleanTitle) return fail(res, 400, "Le titre de l'Easter Egg est obligatoire.");

    const created: EasterEggDefinitionDto = {
      id: `egg-${Date.now()}`,
      code: String(body.code || cleanTitle.toUpperCase().replace(/[^A-Z0-9]+/g, '_')),
      title: cleanTitle,
      mysteriousHint: String(
        body.mysteriousHint || 'Un murmure parcourt les couches de verre liquide...',
      ),
      unlockedDescription: String(
        body.unlockedDescription || 'Secret découvert par votre exploration du launcher.',
      ),
      originStory: String(
        body.originStory || 'Créé depuis le centre de gouvernance Super Admin.',
      ),
      rarity: body.rarity || 'secret',
      rewardXp: Math.max(25, Number(body.rewardXp) || 250),
      visualEffectKey: String(body.visualEffectKey || 'astral_harmonic_shard'),
      isActive: body.isActive !== false,
      keepConditionHiddenUntilUnlocked: body.keepConditionHiddenUntilUnlocked !== false,
      conditions:
        Array.isArray(body.conditions) && body.conditions.length > 0
          ? body.conditions
          : [{ metric: 'really_played_games', operator: 'gte', threshold: 2 }],
    };
    easterEggDefinitions.push(created);

    recordAuditLog({
      actorUserName: actor.userName,
      action: 'admin.ecosystem.easter_egg_created',
      entityType: 'EasterEggDefinition',
      entityId: created.code,
      summary: `Création de l'Easter Egg « ${created.title} » (+${created.rewardXp} XP).`,
      previousState: null,
      newState: created,
    });

    return ok(res, created);
  });

  app.put('/api/admin/ecosystem/easter-eggs/:id', (req, res) => {
    const actor = requirePermission(req, res, 'admin.catalog');
    if (!actor) return;
    const egg = easterEggDefinitions.find((e) => e.id === req.params.id);
    if (!egg) return fail(res, 404, 'Easter Egg introuvable.');

    const prev = structuredClone(egg);
    if (typeof req.body?.title === 'string' && req.body.title.trim()) {
      egg.title = req.body.title.trim();
    }
    if (typeof req.body?.mysteriousHint === 'string') {
      egg.mysteriousHint = req.body.mysteriousHint.trim();
    }
    if (typeof req.body?.isActive === 'boolean') {
      egg.isActive = req.body.isActive;
    }
    if (typeof req.body?.keepConditionHiddenUntilUnlocked === 'boolean') {
      egg.keepConditionHiddenUntilUnlocked = req.body.keepConditionHiddenUntilUnlocked;
    }
    if (typeof req.body?.rewardXp === 'number') {
      egg.rewardXp = Math.max(25, req.body.rewardXp);
    }

    recordAuditLog({
      actorUserName: actor.userName,
      action: 'admin.ecosystem.easter_egg_updated',
      entityType: 'EasterEggDefinition',
      entityId: egg.code,
      summary: `Mise à jour de l'Easter Egg « ${egg.title} » (actif: ${egg.isActive}).`,
      previousState: prev,
      newState: egg,
    });

    return ok(res, egg);
  });
}
