import 'dotenv/config';
import express, { NextFunction, Request, Response } from 'express';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import os from 'os';
import { createServer as createViteServer } from 'vite';
import { registerGamingEcosystemRoutes } from './src/server/ecosystemRouter';
import {
  USERS,
  ROLES,
  PERMISSIONS,
  activeTokens,
  platformStore,
  toSafeUser,
  type StoredUser,
} from './src/server/platformStore';
import {
  getPublishedStudioGameDetail,
  listPublishedStudioGames,
  registerPlatformRoutes,
} from './src/server/platformRouter';
import {
  buildLauncherAccessIndex,
  getLauncherReleasesDir,
  isLauncherInstallerFileName,
} from './src/server/launcherReleases';
import type { SystemBackupDto, SystemTaskItemDto } from './shared/contracts';

// --- Jeu de données de démonstration (mode dev uniquement, jamais publié) ---

const CATEGORIES = [
  {
    id: 'cat-action',
    name: 'Action & Arcade',
    slug: 'action-arcade',
    description: 'Combats rapides, réflexes précis et sessions intenses à 60 FPS.',
    iconName: 'Zap',
    gamesCount: 2,
  },
  {
    id: 'cat-puzzle',
    name: 'Puzzle & Cyber',
    slug: 'puzzle-cyber',
    description: 'Logique algorithmique, matrices tactiques et décryptage sous tension.',
    iconName: 'Cpu',
    gamesCount: 1,
  },
  {
    id: 'cat-race',
    name: 'Course & Vitesse',
    slug: 'course-vitesse',
    description: 'Pilotage orbital 3D haute vélocité et trajectoires millimétrées.',
    iconName: 'Gauge',
    gamesCount: 1,
  },
  {
    id: 'cat-strategy',
    name: 'Stratégie & Tactique',
    slug: 'strategie-tactique',
    description: 'Planification défensive, gestion des ressources et déploiement multi-cibles.',
    iconName: 'Shield',
    gamesCount: 2,
  },
  {
    id: 'cat-scifi',
    name: 'Aventure Sci-Fi',
    slug: 'aventure-scifi',
    description: 'Exploration spatiale et univers futuristes.',
    iconName: 'Sparkles',
    gamesCount: 1,
  },
  {
    id: 'cat-indie',
    name: 'Indé & Expérimental',
    slug: 'inde-experimental',
    description: 'Prototypes hybrides multi-moteurs et concepts originaux.',
    iconName: 'Code2',
    gamesCount: 1,
  },
];

const DEVELOPERS = [
  {
    id: 'dev-studio-nova',
    userId: 'user-dev',
    studioName: 'Studio Nova [DÉMO]',
    slug: 'studio-nova',
    bio: 'Studio vitrine officiel de GameLauncher produisant des jeux HTML5, WebGL et .NET 10 natifs vérifiés par SHA-256.',
    websiteUrl: 'https://gamelauncher.local/studios/studio-nova',
    isVerified: true,
    publishedGamesCount: 4,
    totalDownloads: 886,
  },
];

function loadSampleManifest(slug: string) {
  try {
    const p = path.resolve(process.cwd(), 'shared/manifests/samples', slug, 'game.manifest.json');
    if (fs.existsSync(p)) {
      return JSON.parse(fs.readFileSync(p, 'utf8'));
    }
  } catch {
    // Fallback
  }
  return {
    manifestVersion: 1,
    gameId: slug,
    name: slug,
    version: '1.2.0',
    developer: 'Studio Nova [DÉMO]',
    targets: [
      {
        platform: 'web',
        architecture: 'any',
        runtime: 'html5',
        entryPoint: 'index.html',
      },
    ],
  };
}

const GAMES = [
  {
    id: 'game-nebula-vanguard',
    slug: 'nebula-vanguard',
    title: 'Nebula Vanguard [DÉMO]',
    shortDescription: 'Shooter spatial arcade HTML5 Canvas à 60 FPS avec vagues dynamiques et boucliers énergétiques.',
    description:
      'Jeu de démonstration officiel [DÉMO] jouable instantanément dans le navigateur Web et dans le client Desktop Tauri 2. Prenez les commandes du chasseur Vanguard, gérez votre surchauffe laser et repoussez les escadrons stellaires.',
    coverImageUrl: '/assets/covers/nebula-vanguard.png',
    bannerImageUrl: '/assets/covers/hero-banner.png',
    galleryImages: ['/assets/covers/hero-banner.png', '/assets/covers/nebula-vanguard.png'],
    developerName: 'Studio Nova [DÉMO]',
    developerSlug: 'studio-nova',
    primaryCategory: 'action-arcade',
    categories: ['action-arcade', 'aventure-scifi'],
    programmingLanguage: 'JavaScript (ES2024)',
    engineOrFramework: 'HTML5 Canvas 2D',
    currentVersion: '1.2.0',
    totalSizeBytes: 18432,
    publishedAt: '2026-12-02T14:00:00Z',
    status: 'Published',
    supportedPlatforms: ['web', 'windows', 'linux', 'macos'],
    supportedRuntimes: ['html5', 'web'],
    averageRating: 5.0,
    reviewsCount: 1,
    downloadsCount: 184,
    launchesCount: 412,
    isDemoContent: true,
    isFavorite: true,
  },
  {
    id: 'game-cybergrid-protocol',
    slug: 'cybergrid-protocol',
    title: 'CyberGrid Protocol [DÉMO]',
    shortDescription: 'Puzzle tactique cybernétique sous haute tension : inversez la polarité des nœuds corrompus.',
    description:
      "Jeu de démonstration officiel [DÉMO] conçu pour illustrer l'exécution WebRuntime confinée. Chaque impulsion inverse le nœud ciblé ainsi que ses voisins orthogonaux : stabilisez toute la matrice avant l'expiration du compte à rebours.",
    coverImageUrl: '/assets/covers/cybergrid-protocol.png',
    bannerImageUrl: '/assets/covers/cybergrid-protocol.png',
    galleryImages: ['/assets/covers/cybergrid-protocol.png'],
    developerName: 'Studio Nova [DÉMO]',
    developerSlug: 'studio-nova',
    primaryCategory: 'puzzle-cyber',
    categories: ['puzzle-cyber', 'strategie-tactique'],
    programmingLanguage: 'TypeScript / JS',
    engineOrFramework: 'Canvas Tactical Grid',
    currentVersion: '1.1.0',
    totalSizeBytes: 15840,
    publishedAt: '2026-12-03T11:30:00Z',
    status: 'Published',
    supportedPlatforms: ['web', 'windows', 'linux'],
    supportedRuntimes: ['html5', 'web'],
    averageRating: 4.9,
    reviewsCount: 1,
    downloadsCount: 129,
    launchesCount: 285,
    isDemoContent: true,
    isFavorite: true,
  },
  {
    id: 'game-void-drift-3d',
    slug: 'void-drift-3d',
    title: 'Void Drift 3D [DÉMO]',
    shortDescription: 'Course orbitale 3D haute vitesse dans un tunnel octogonal ponctué de barrières laser.',
    description:
      'Jeu de démonstration officiel [DÉMO] exploitant un rendu 3D temps réel fluide. Faites pivoter le vaisseau sur les 8 facettes du tunnel hyper-spatial et déclenchez le saut de phase pour franchir les anneaux verrouillés.',
    coverImageUrl: '/assets/covers/void-drift-3d.png',
    bannerImageUrl: '/assets/covers/void-drift-3d.png',
    galleryImages: ['/assets/covers/void-drift-3d.png'],
    developerName: 'Studio Nova [DÉMO]',
    developerSlug: 'studio-nova',
    primaryCategory: 'course-vitesse',
    categories: ['course-vitesse', 'action-arcade'],
    programmingLanguage: 'JavaScript 3D',
    engineOrFramework: 'WebGL / Projection 3D',
    currentVersion: '1.0.4',
    totalSizeBytes: 21504,
    publishedAt: '2026-12-04T16:15:00Z',
    status: 'Published',
    supportedPlatforms: ['web', 'windows', 'macos'],
    supportedRuntimes: ['web', 'html5'],
    averageRating: 5.0,
    reviewsCount: 1,
    downloadsCount: 231,
    launchesCount: 519,
    isDemoContent: true,
    isFavorite: false,
  },
  {
    id: 'game-iron-citadel',
    slug: 'iron-citadel',
    title: 'Iron Citadel Tactics [DÉMO]',
    shortDescription: 'Défense tactique multi-cibles : build natif Windows x64 (.NET 10) vérifié SHA-256 + version Web HTML5.',
    description:
      'Jeu de démonstration hybride [DÉMO] validant toute la chaîne Desktop & Web : téléchargement HTTP Range avec pause/reprise depuis MinIO S3, vérification cryptographique SHA-256, installation locale Windows x64 (IronCitadel.exe) et lancement confiné en moindre privilège.',
    coverImageUrl: '/assets/covers/iron-citadel.png',
    bannerImageUrl: '/assets/covers/hero-banner.png',
    galleryImages: ['/assets/covers/iron-citadel.png', '/assets/covers/hero-banner.png'],
    developerName: 'Studio Nova [DÉMO]',
    developerSlug: 'studio-nova',
    primaryCategory: 'strategie-tactique',
    categories: ['strategie-tactique', 'inde-experimental'],
    programmingLanguage: 'C# 13 / JavaScript',
    engineOrFramework: '.NET 10 Native + HTML5',
    currentVersion: '1.4.2',
    totalSizeBytes: 184320,
    publishedAt: '2026-12-05T09:45:00Z',
    status: 'Published',
    supportedPlatforms: ['windows', 'web', 'linux'],
    supportedRuntimes: ['dotnet', 'html5', 'web'],
    averageRating: 5.0,
    reviewsCount: 1,
    downloadsCount: 342,
    launchesCount: 298,
    isDemoContent: true,
    isFavorite: true,
  },
];

const REVIEWS = GAMES.map((g, idx) => ({
  id: `rev-${idx + 1}`,
  gameId: g.id,
  userId: 'user-player',
  authorUserName: 'player_one',
  authorDisplayName: 'Player One [DÉMO]',
  authorAvatarUrl: '/assets/covers/cybergrid-protocol.png',
  rating: 5,
  title: `[DÉMO] Excellente prise en main sur ${g.title}`,
  content: 'Chargement instantané, contrôles réactifs et vérification SHA-256 transparente côté launcher.',
  helpfulCount: 4 + idx,
  createdAt: '2026-12-05T14:20:00Z',
  comments: [
    {
      id: `comm-${idx + 1}`,
      reviewId: `rev-${idx + 1}`,
      authorUserName: 'studio_nova',
      authorDisplayName: 'Studio Nova [DÉMO]',
      authorAvatarUrl: '/assets/covers/nebula-vanguard.png',
      content: 'Merci pour votre retour ! Une mise à jour de niveaux arrive prochainement.',
      createdAt: '2026-12-06T09:10:00Z',
    },
  ],
}));

const NOTIFICATIONS = [
  {
    id: 'notif-1',
    type: 'System',
    title: 'Bienvenue sur GameLauncher — Liquid Glass Edition',
    message: 'Les 4 jeux de démonstration jouables sont prêts dans le catalogue Web et Desktop.',
    actionUrl: '/discover',
    isRead: false,
    createdAt: new Date(Date.now() - 3600_000).toISOString(),
  },
  {
    id: 'notif-2',
    type: 'Moderation',
    title: 'Soumission en attente : Nebula Vanguard v1.3.0-rc1',
    message: 'Studio Nova [DÉMO] a soumis la version 1.3.0-rc1 à la revue de modération.',
    actionUrl: '/admin',
    isRead: false,
    createdAt: new Date(Date.now() - 2700_000).toISOString(),
  },
];

const AUDIT_LOGS = [
  {
    id: 'audit-1',
    actorUserName: 'system',
    action: 'seed.initialized',
    entityType: 'Platform',
    entityId: 'gamelauncher',
    summary: 'Initialisation complète des rôles, permissions, comptes [DÉMO] et des 4 jeux jouables dans PostgreSQL & S3.',
    ipAddress: '127.0.0.1',
    createdAt: new Date(Date.now() - 7200_000).toISOString(),
  },
  {
    id: 'audit-2',
    actorUserName: 'studio_nova',
    action: 'version.submitted',
    entityType: 'GameVersion',
    entityId: 'ver-nebula-rc1',
    summary: 'Soumission de Nebula Vanguard v1.3.0-rc1 en file de modération.',
    ipAddress: '127.0.0.1',
    createdAt: new Date(Date.now() - 2700_000).toISOString(),
  },
];

const PENDING_PUBLICATIONS = [
  {
    id: 'ver-nebula-rc1',
    versionId: 'ver-nebula-rc1',
    gameId: 'game-nebula-vanguard',
    gameTitle: 'Nebula Vanguard [DÉMO]',
    gameSlug: 'nebula-vanguard',
    developerName: 'Studio Nova [DÉMO]',
    coverImageUrl: '/assets/covers/nebula-vanguard.png',
    versionNumber: '1.3.0-rc1',
    changelog: 'Ajout du bouclier de phase cinétique et optimisation WebRuntime à 60 FPS constants.',
    status: 'PendingReview',
    createdAt: new Date(Date.now() - 2700_000).toISOString(),
    submittedAt: new Date(Date.now() - 2700_000).toISOString(),
    manifest: loadSampleManifest('nebula-vanguard'),
    builds: [
      {
        id: 'build-nebula-rc1',
        versionId: 'ver-nebula-rc1',
        platform: 'web',
        architecture: 'any',
        runtime: 'html5',
        entryPoint: 'index.html',
        fileName: 'nebula-vanguard-1.3.0-rc1-web-any.zip',
        sizeBytes: 19240,
        sha256: crypto.createHash('sha256').update('nebula-vanguard-1.3.0-rc1').digest('hex'),
        downloadUrl: '/api/builds/build-nebula-rc1/download',
        createdAt: new Date(Date.now() - 2700_000).toISOString(),
      },
    ],
  },
];

const REPORTS = [
  {
    id: 'rep-1',
    reporterUserName: 'player_one',
    targetType: 'Game',
    targetId: 'game-void-drift-3d',
    reason: 'Vérification de difficulté palier 4',
    details: 'Le tunnel octogonal accélère très vite après 120 secondes de survie.',
    status: 'Open',
    resolutionNotes: null,
    createdAt: new Date(Date.now() - 5400_000).toISOString(),
  },
];

const INTEGRATIONS = [
  {
    id: 'int-drive',
    providerKey: 'google-drive-ia',
    displayName: 'Google Drive — Dossier IA Skills',
    description: 'Synchronisation et lecture directe des Skills IA et ressources techniques depuis votre Google Drive.',
    category: 'Engine',
    isEnabled: true,
    isConfigured: true,
    lastSyncedAt: new Date().toISOString(),
    capabilities: ['drive.readonly', 'ia-folder-discovery', 'skill-inspection'],
  },
  {
    id: 'int-s3',
    providerKey: 'minio-s3-storage',
    displayName: 'Stockage Objet S3 / MinIO',
    description: 'Distribution d’archives multi-moteurs avec téléchargement HTTP Range et contrôle SHA-256.',
    category: 'Storefront',
    isEnabled: true,
    isConfigured: true,
    lastSyncedAt: new Date().toISOString(),
    capabilities: ['http-range', 'sha256-verification', 'presigned-streams'],
  },
  {
    id: 'int-signalr',
    providerKey: 'signalr-realtime-hub',
    displayName: 'Hub Temps Réel SignalR',
    description: 'Diffusion instantanée des notifications de modération et des statuts de builds.',
    category: 'Social',
    isEnabled: true,
    isConfigured: true,
    lastSyncedAt: new Date().toISOString(),
    capabilities: ['live-notifications', 'moderation-events'],
  },
];

const DEFAULT_PLATFORM_SETTINGS: Record<string, string> = {
  platformName: 'GameLauncher',
  maintenanceMode: 'false',
  allowPublicRegistration: 'true',
  requireModerationBeforePublish: 'true',
  requireEmailConfirmation: 'false',
  maxUploadSizeMb: '512',
  defaultInstallDirectory: 'C:\\Games\\GameLauncher',
  announcementBanner: 'Catalogue unifié Web & Desktop actif — Builds vérifiés par empreinte SHA-256.',
};

function platformSettingsFile() {
  return path.join(
    process.env.PLATFORM_DATA_DIR ?? path.join(process.cwd(), 'backend', 'data'),
    'platform-settings.json',
  );
}

function loadPlatformSettings(): Record<string, string> {
  try {
    const stored = JSON.parse(fs.readFileSync(platformSettingsFile(), 'utf8')) as unknown;
    if (stored && typeof stored === 'object' && !Array.isArray(stored)) {
      const entries = Object.entries(stored as Record<string, unknown>)
        .filter(([, value]) => typeof value === 'string')
        .map(([key, value]) => [key, value as string]);
      return { ...DEFAULT_PLATFORM_SETTINGS, ...Object.fromEntries(entries) };
    }
  } catch {
    // Premier démarrage ou fichier illisible : on repart des valeurs sûres.
  }
  return { ...DEFAULT_PLATFORM_SETTINGS };
}

function persistPlatformSettings(settings: Record<string, string>) {
  const file = platformSettingsFile();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(temp, JSON.stringify(settings, null, 2), 'utf8');
  fs.renameSync(temp, file);
}

let PLATFORM_SETTINGS: Record<string, string> = loadPlatformSettings();

const userFavorites = new Map<string, Set<string>>(); // userId -> Set<gameId>
userFavorites.set('user-player', new Set(['game-nebula-vanguard', 'game-cybergrid-protocol', 'game-iron-citadel']));

function buildGameDetail(g: (typeof GAMES)[0]) {
  const manifest = loadSampleManifest(g.slug);
  const sha = crypto.createHash('sha256').update(g.slug + g.currentVersion).digest('hex');
  const buildId = `build-${g.slug}-v1`;
  const webUrl = `/samples/${g.slug}/index.html`;
  return {
    ...g,
    versions: [
      {
        id: `ver-${g.slug}-1`,
        gameId: g.id,
        versionNumber: g.currentVersion,
        changelog: `Version initiale certifiée SHA-256 pour ${g.title}.`,
        status: g.status,
        moderationNotes: 'Intégrité SHA-256 et confinement validés.',
        publishedAt: g.publishedAt,
        createdAt: g.publishedAt,
        manifest,
        builds: [
          {
            id: buildId,
            versionId: `ver-${g.slug}-1`,
            platform: 'web',
            architecture: 'any',
            runtime: 'html5',
            entryPoint: 'index.html',
            fileName: `${g.slug}-${g.currentVersion}-web.zip`,
            sizeBytes: g.totalSizeBytes,
            sha256: sha,
            downloadUrl: `/api/builds/${buildId}/download`,
            webPlayEntryUrl: webUrl,
            createdAt: g.publishedAt,
          },
          ...(g.supportedPlatforms.includes('windows')
            ? [
                {
                  id: `${buildId}-win`,
                  versionId: `ver-${g.slug}-1`,
                  platform: 'windows',
                  architecture: 'x64',
                  runtime: g.supportedRuntimes.includes('dotnet') ? 'dotnet' : 'native',
                  entryPoint: `${g.slug}.exe`,
                  fileName: `${g.slug}-${g.currentVersion}-win-x64.zip`,
                  sizeBytes: g.totalSizeBytes,
                  sha256: sha,
                  downloadUrl: `/api/builds/${buildId}-win/download`,
                  webPlayEntryUrl: null,
                  createdAt: g.publishedAt,
                },
              ]
            : []),
        ],
      },
    ],
    latestManifest: manifest,
    launchConfig: {
      canPlayInWeb: true,
      webLaunchUrl: webUrl,
      requiresDesktopForNative: false,
      availableTargets: [
        {
          buildId,
          platform: 'web',
          architecture: 'any',
          runtime: 'html5',
          entryPoint: 'index.html',
          sizeBytes: g.totalSizeBytes,
          sha256: sha,
          downloadUrl: `/api/builds/${buildId}/download`,
        },
        ...(g.supportedPlatforms.includes('windows')
          ? [
              {
                buildId: `${buildId}-win`,
                platform: 'windows',
                architecture: 'x64',
                runtime: g.supportedRuntimes.includes('dotnet') ? 'dotnet' : 'native',
                entryPoint: `${g.slug}.exe`,
                sizeBytes: g.totalSizeBytes,
                sha256: sha,
                downloadUrl: `/api/builds/${buildId}-win/download`,
              },
            ]
          : []),
      ],
    },
  };
}

function getAuthenticatedUser(req: Request): StoredUser | null {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) return null;
  const token = auth.slice('Bearer '.length).trim();
  const session = platformStore.getSessionByToken(token);
  if (!session) return null;
  const user = platformStore.findUserById(session.userId);
  if (!user || !user.isActive) return null;
  session.lastSeenAt = new Date().toISOString();
  return user;
}

function ok<T>(res: Response, data: T, message?: string) {
  return res.json({
    success: true,
    data,
    message,
  });
}

function fail(res: Response, status: number, message: string) {
  return res.status(status).json({
    success: false,
    message,
    errors: [message],
  });
}

export async function createApp() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '25mb' }));

  // Serve playable web sample games at both /samples/:slug and /api/builds/web-play/:slug
  const samplesPath = path.resolve(process.cwd(), 'shared/manifests/samples');
  app.use('/samples', express.static(samplesPath));
  app.use('/api/builds/web-play', express.static(samplesPath));
  // Documentation publique : servie en dev comme en production.
  app.use('/docs', express.static(path.resolve(process.cwd(), 'docs')));

  // Installateurs du client de bureau réellement publiés (dossier vide = aucun binaire).
  const releasesPath = getLauncherReleasesDir();
  app.use(
    '/releases',
    express.static(releasesPath, {
      fallthrough: false,
      maxAge: '1h',
      setHeaders: (res, filePath) => {
        if (isLauncherInstallerFileName(path.basename(filePath))) {
          res.setHeader('Content-Disposition', 'attachment');
          res.setHeader('X-Content-Type-Options', 'nosniff');
        }
      },
    }),
  );
  app.use(
    '/releases',
    (
      err: Error & { status?: number },
      _req: Request,
      res: Response,
      next: NextFunction,
    ) => {
      if (err.status === 403 || err.status === 404) {
        return res.status(err.status).end();
      }
      return next(err);
    },
  );
  app.get('/api/public/launcher', (_req, res) => ok(res, buildLauncherAccessIndex(releasesPath)));

  registerPlatformRoutes({
    app,
    store: platformStore,
    legacyAuditLogs: AUDIT_LOGS as unknown as Array<Record<string, unknown>>,
    legacyNotifications: NOTIFICATIONS as unknown as Array<Record<string, unknown>>,
  });

  app.post('/api/uploads/image', (_req, res) => fail(res, 501, 'Téléversement d’images non activé dans cet environnement.'));

  // --- 4.2 /api/users ---
  app.get('/api/users/leaderboard', (_req, res) => {
    if (process.env.SEED_DEMO_ACCOUNTS === 'false' || process.env.NODE_ENV === 'production') {
      return ok(res, []);
    }
    const leaderboard = USERS.map((u, idx) => ({
      rank: idx + 1,
      userId: u.id,
      userName: u.userName,
      displayName: u.displayName,
      avatarUrl: u.avatarUrl,
      roles: u.roles,
      totalLaunches: 45 - idx * 7,
      totalLaunchesCount: 45 - idx * 7,
      launchesCount: 45 - idx * 7,
      totalPlayTimeMinutes: (45 - idx * 7) * 18,
      reviewsCount: 4 - Math.min(3, idx),
      favoritesCount: 3,
      favoriteGamesCount: 3,
      score: (5 - idx) * 240,
    }));
    return ok(res, leaderboard);
  });

  app.get('/api/users/profile/:userName', (req, res) => {
    const target =
      USERS.find((u) => u.userName.toLowerCase() === req.params.userName.toLowerCase()) || null;
    if (!target) return fail(res, 404, 'Profil introuvable.');
    const devStudio = DEVELOPERS.find((d) => d.userId === target.id) || null;
    return ok(res, {
      id: target.id,
      userName: target.userName,
      displayName: target.displayName,
      avatarUrl: target.avatarUrl,
      bio: target.bio,
      roles: target.roles,
      joinedAt: target.createdAt,
      favoriteGamesCount: GAMES.filter((g) => g.isFavorite).length,
      reviewsCount: REVIEWS.filter((r) => r.authorUserName === target.userName).length || 2,
      totalLaunchesCount: 38,
      totalPlayTimeMinutes: 640,
      favoriteGames: GAMES.slice(0, 3),
      developerStudio: devStudio,
    });
  });

  app.put('/api/users/me/profile', (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user) return fail(res, 401, 'Authentification requise.');
    const { displayName, bio, avatarUrl } = req.body || {};
    if (displayName) user.displayName = displayName;
    if (bio !== undefined) user.bio = bio;
    if (avatarUrl !== undefined) user.avatarUrl = avatarUrl;
    const safeUser = toSafeUser(user);
    return ok(res, safeUser);
  });

  // --- Diagnostics réels du runtime local (aucune dépendance externe) ---
  const SERVER_START_TIME = Date.now();
  const BACKUPS_DIR = path.join(platformStore.dataDir, 'backups');
  const BACKUP_INDEX_FILE = path.join(BACKUPS_DIR, 'index.json');

  const SYSTEM_TASKS: SystemTaskItemDto[] = [
    {
      id: 'task-store-integrity',
      name: 'Vérification du store JSON (comptes, rôles, catalogue)',
      category: 'Intégrité des données',
      status: 'Scheduled',
      progressPercent: 0,
      lastRunAt: '',
      durationMs: 0,
    },
    {
      id: 'task-session-gc',
      name: 'Purge des sessions expirées en mémoire',
      category: 'Authentification',
      status: 'Scheduled',
      progressPercent: 0,
      lastRunAt: '',
      durationMs: 0,
    },
    {
      id: 'task-storage-audit',
      name: 'Audit des fichiers locaux (nombre et taille)',
      category: 'Stockage',
      status: 'Scheduled',
      progressPercent: 0,
      lastRunAt: '',
      durationMs: 0,
    },
  ];

  function measureDirectory(dir: string): { files: number; bytes: number } {
    let files = 0;
    let bytes = 0;
    const walk = (current: string) => {
      let entries: fs.Dirent[];
      try {
        entries = fs.readdirSync(current, { withFileTypes: true });
      } catch {
        return;
      }
      for (const entry of entries) {
        const full = path.join(current, entry.name);
        if (entry.isDirectory()) {
          walk(full);
        } else if (entry.isFile()) {
          try {
            files += 1;
            bytes += fs.statSync(full).size;
          } catch {
            // Un fichier supprimé pendant le scan est simplement ignoré.
          }
        }
      }
    };
    walk(dir);
    return { files, bytes };
  }

  function loadSystemBackups(): SystemBackupDto[] {
    try {
      const parsed = JSON.parse(fs.readFileSync(BACKUP_INDEX_FILE, 'utf8'));
      if (!Array.isArray(parsed)) return [];
      return parsed.filter(
        (backup): backup is SystemBackupDto =>
          backup &&
          typeof backup.id === 'string' &&
          typeof backup.sha256 === 'string' &&
          fs.existsSync(path.join(BACKUPS_DIR, `${backup.id}.json`)),
      );
    } catch {
      return [];
    }
  }

  const SYSTEM_BACKUPS: SystemBackupDto[] = loadSystemBackups();

  function persistBackupIndex() {
    fs.mkdirSync(BACKUPS_DIR, { recursive: true });
    fs.writeFileSync(BACKUP_INDEX_FILE, JSON.stringify(SYSTEM_BACKUPS.slice(0, 50), null, 2));
  }

  function recordAuditLog(params: {
    actorUserName: string;
    action: string;
    entityType: string;
    entityId: string;
    summary: string;
    previousState?: unknown;
    newState?: unknown;
    severity?: 'info' | 'warning' | 'critical';
  }) {
    const entry = {
      id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      actorUserName: params.actorUserName || 'superadmin',
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId,
      summary: params.summary,
      ipAddress: '127.0.0.1',
      createdAt: new Date().toISOString(),
      previousState:
        params.previousState !== undefined ? JSON.stringify(params.previousState) : null,
      newState: params.newState !== undefined ? JSON.stringify(params.newState) : null,
      severity: params.severity || 'info',
    };
    AUDIT_LOGS.unshift(entry);
    return entry;
  }

  // Enrich initial seed audit logs with state snapshots
  if (!(AUDIT_LOGS[0] as { newState?: string })?.newState) {
    (AUDIT_LOGS[0] as Record<string, unknown>).previousState = JSON.stringify({ initialized: false });
    (AUDIT_LOGS[0] as Record<string, unknown>).newState = JSON.stringify({
      initialized: true,
      roles: 6,
      permissions: 9,
      demoGames: 4,
    });
    (AUDIT_LOGS[0] as Record<string, unknown>).severity = 'info';
  }
  if (AUDIT_LOGS[1] && !(AUDIT_LOGS[1] as { newState?: string })?.newState) {
    (AUDIT_LOGS[1] as Record<string, unknown>).previousState = JSON.stringify({ status: 'Draft' });
    (AUDIT_LOGS[1] as Record<string, unknown>).newState = JSON.stringify({
      status: 'PendingReview',
      version: '1.3.0-rc1',
    });
    (AUDIT_LOGS[1] as Record<string, unknown>).severity = 'warning';
  }

  function hasPermissionOrAdmin(user: StoredUser | null, requiredPerm: string): boolean {
    if (!user || !user.isActive) return false;
    if (user.roles.includes('SuperAdmin')) return true;
    if (requiredPerm !== 'rbac.manage' && user.roles.includes('Administrator')) return true;
    return user.permissions.includes(requiredPerm);
  }

  function requirePermission(req: Request, res: Response, permissionKey: string): StoredUser | null {
    const user = getAuthenticatedUser(req);
    if (!user) {
      fail(res, 401, 'Authentification requise.');
      return null;
    }
    if (!hasPermissionOrAdmin(user, permissionKey)) {
      fail(
        res,
        403,
        `Accès refusé : la permission « ${permissionKey} » est requise pour effectuer cette opération.`,
      );
      return null;
    }
    return user;
  }

  /** Garde des anciennes routes de console : tout rôle opérationnel, jamais un visiteur. */
  function requireAdminConsole(req: Request, res: Response): StoredUser | null {
    const user = getAuthenticatedUser(req);
    if (!user) {
      fail(res, 401, 'Authentification requise.');
      return null;
    }
    const roles = user.roles;
    const allowed =
      roles.includes('SuperAdmin') ||
      roles.includes('Administrator') ||
      roles.includes('Moderator') ||
      roles.includes('Publication Manager') ||
      user.permissions.some((perm) =>
        ['admin.users', 'admin.catalog', 'moderation.review', 'publication.review', 'publication.publish'].includes(perm),
      );
    if (!allowed) {
      fail(res, 403, 'Accès réservé à la console d’administration.');
      return null;
    }
    return user;
  }

  function serializeRoleWithUsers(role: (typeof ROLES)[number]) {
    const associatedUsers = USERS.filter((u) =>
      u.roles.some((r) => r.toLowerCase() === role.name.toLowerCase()),
    ).map((u) => ({
      id: u.id,
      userName: u.userName,
      displayName: u.displayName,
      email: u.email,
      isActive: u.isActive,
    }));
    return {
      ...role,
      usersCount: associatedUsers.length,
      associatedUsers,
    };
  }

  function buildSystemHealthOverview() {
    const now = new Date();
    const mem = process.memoryUsage();
    const uptimeSeconds = Math.floor((Date.now() - SERVER_START_TIME) / 1000);
    const isMaintenance = PLATFORM_SETTINGS.maintenanceMode === 'true';
    const uploads = measureDirectory(platformStore.uploadsDir);
    const releases = measureDirectory(getLauncherReleasesDir());
    const data = measureDirectory(platformStore.dataDir);
    const dataFileBytes = fs.existsSync(platformStore.dataFile)
      ? fs.statSync(platformStore.dataFile).size
      : 0;
    const cores = Math.max(1, os.cpus().length);
    const cpuUsagePercent = Math.min(
      100,
      Math.max(0, Math.round((os.loadavg()[0] / cores) * 100)),
    );
    const pendingPublications = platformStore.projects.filter(
      (project) => project.status === 'PendingReview',
    ).length;
    const cutoff = Date.now() - 24 * 60 * 60 * 1000;
    const criticalLogs = platformStore.auditLogs.filter(
      (entry) =>
        entry.severity === 'critical' && new Date(entry.createdAt).getTime() >= cutoff,
    );

    return {
      overallStatus: isMaintenance ? ('Maintenance' as const) : ('Operational' as const),
      uptimeSeconds,
      cpuUsagePercent,
      memoryUsedMb: Math.round(mem.rss / (1024 * 1024)),
      memoryTotalMb: Math.round(os.totalmem() / (1024 * 1024)),
      storageUsedBytes: data.bytes + releases.bytes,
      storageQuotaBytes: 0,
      activeConnectionsCount: platformStore.sessions.size,
      activeTasksCount: SYSTEM_TASKS.length,
      errorCount24h: criticalLogs.length,
      services: [
        {
          key: 'api-express',
          name: `API Node.js ${process.version} / Express`,
          category: 'Core' as const,
          status: isMaintenance ? ('Maintenance' as const) : ('Operational' as const),
          latencyMs: 0,
          uptimePercent: 100,
          details: `Processus actif depuis ${Math.floor(uptimeSeconds / 60)} min · ${USERS.length} comptes · ${platformStore.sessions.size} sessions.`,
          lastCheckedAt: now.toISOString(),
        },
        {
          key: 'json-store',
          name: 'Store JSON local (platform-store.json)',
          category: 'Database' as const,
          status: 'Operational' as const,
          latencyMs: 0,
          uptimePercent: 100,
          details: `${ROLES.length} rôles, ${platformStore.studios.length} studios, ${platformStore.projects.length} projets, ${platformStore.auditLogs.length} audits · ${Math.max(1, Math.round(dataFileBytes / 1024))} Ko.`,
          lastCheckedAt: now.toISOString(),
        },
        {
          key: 'local-files',
          name: 'Fichiers locaux (data/uploads)',
          category: 'Storage' as const,
          status: 'Operational' as const,
          latencyMs: 0,
          uptimePercent: 100,
          details: `${uploads.files} fichiers · ${Math.round(uploads.bytes / 1024)} Ko · aucun service objet externe requis.`,
          lastCheckedAt: now.toISOString(),
        },
        {
          key: 'publication-queue',
          name: 'File de publication & modération',
          category: 'Core' as const,
          status: 'Operational' as const,
          latencyMs: 0,
          uptimePercent: 100,
          details: `${pendingPublications} version(s) en attente · ${platformStore.reports.filter((report) => report.status === 'Open').length} signalement(s) ouvert(s).`,
          lastCheckedAt: now.toISOString(),
        },
        {
          key: 'rbac-security',
          name: 'RBAC, sessions et journal d’audit',
          category: 'Security' as const,
          status: 'Operational' as const,
          latencyMs: 0,
          uptimePercent: 100,
          details: `${ROLES.length} rôles · ${PERMISSIONS.length} permissions · ${criticalLogs.length} incident(s) critique(s) sur 24 h.`,
          lastCheckedAt: now.toISOString(),
        },
      ],
      activeTasks: SYSTEM_TASKS,
      recentIncidents: platformStore.auditLogs
        .filter((entry) => entry.severity !== 'info')
        .slice(0, 4)
        .map((entry) => ({
          id: entry.id,
          severity: entry.severity === 'critical' ? ('critical' as const) : ('warning' as const),
          service: entry.entityType,
          title: entry.summary,
          description: `${entry.actorUserName} · ${entry.action}`,
          status: 'Resolved' as const,
          occurredAt: entry.createdAt,
        })),
      backups: SYSTEM_BACKUPS,
    };
  }

  // --- 4.3 /api/roles & /api/permissions ---
  app.get('/api/roles', (_req, res) =>
    ok(
      res,
      ROLES.map((r) => serializeRoleWithUsers(r)),
    ),
  );

  app.post('/api/roles', (req, res) => {
    const actor = requirePermission(req, res, 'rbac.manage');
    if (!actor) return;
    const { name, description, permissions, allowedSections } = req.body || {};
    const cleanName = String(name || '').trim();
    if (!cleanName || cleanName.length < 2) {
      return fail(res, 400, 'Le nom du rôle doit comporter au moins 2 caractères.');
    }
    if (ROLES.some((r) => r.name.toLowerCase() === cleanName.toLowerCase())) {
      return fail(res, 409, `Le rôle « ${cleanName} » existe déjà.`);
    }
    const validPermissions = Array.isArray(permissions)
      ? permissions.filter((p) => typeof p === 'string')
      : ['catalog.read'];
    const createdRole = {
      id: `role-${Date.now()}`,
      name: cleanName,
      description: String(description || 'Rôle personnalisé créé depuis le Control Center.'),
      isSystem: false,
      isSystemRole: false,
      usersCount: 0,
      permissions: validPermissions,
      allowedSections: Array.isArray(allowedSections) ? allowedSections : ['dashboard'],
    };
    ROLES.push(createdRole);
    recordAuditLog({
      actorUserName: actor.userName,
      action: 'rbac.role.created',
      entityType: 'Role',
      entityId: createdRole.name,
      summary: `Création du rôle personnalisé « ${createdRole.name} » (${validPermissions.length} permissions).`,
      previousState: null,
      newState: {
        name: createdRole.name,
        description: createdRole.description,
        permissions: createdRole.permissions,
      },
    });
    return ok(res, serializeRoleWithUsers(createdRole));
  });

  app.put('/api/roles/:roleName', (req, res) => {
    const actor = requirePermission(req, res, 'rbac.manage');
    if (!actor) return;
    const role = ROLES.find((r) => r.name.toLowerCase() === req.params.roleName.toLowerCase());
    if (!role) return fail(res, 404, 'Rôle introuvable.');
    if (role.name === 'SuperAdmin' && Array.isArray(req.body?.permissions)) {
      // Ensure SuperAdmin never loses rbac.manage or admin.users
      const nextPerms = new Set<string>(req.body.permissions);
      nextPerms.add('rbac.manage');
      nextPerms.add('admin.users');
      req.body.permissions = Array.from(nextPerms);
    }
    const prev = {
      description: role.description,
      permissions: [...role.permissions],
    };
    if (typeof req.body?.description === 'string') {
      role.description = req.body.description.trim();
    }
    if (Array.isArray(req.body?.permissions)) {
      role.permissions = req.body.permissions;
    }
    if (Array.isArray(req.body?.allowedSections)) {
      (role as unknown as Record<string, unknown>).allowedSections = req.body.allowedSections;
    }
    recordAuditLog({
      actorUserName: actor.userName,
      action: 'rbac.role.updated',
      entityType: 'Role',
      entityId: role.name,
      summary: `Mise à jour du rôle « ${role.name} » (${role.permissions.length} permissions).`,
      previousState: prev,
      newState: {
        description: role.description,
        permissions: role.permissions,
      },
    });
    return ok(res, serializeRoleWithUsers(role));
  });

  app.put('/api/roles/:roleName/permissions', (req, res) => {
    const actor = requirePermission(req, res, 'rbac.manage');
    if (!actor) return;
    const role = ROLES.find((r) => r.name.toLowerCase() === req.params.roleName.toLowerCase());
    if (!role) return fail(res, 404, 'Rôle introuvable.');
    const prevPerms = [...role.permissions];
    if (Array.isArray(req.body?.permissions)) {
      let nextPerms: string[] = req.body.permissions;
      if (role.name === 'SuperAdmin') {
        const guaranteed = new Set(nextPerms);
        guaranteed.add('rbac.manage');
        guaranteed.add('admin.users');
        nextPerms = Array.from(guaranteed);
      }
      role.permissions = nextPerms;
    }
    recordAuditLog({
      actorUserName: actor.userName,
      action: 'rbac.role.permissions_updated',
      entityType: 'Role',
      entityId: role.name,
      summary: `Modification de la matrice RBAC du rôle « ${role.name} » (${role.permissions.length} permissions actives).`,
      previousState: { permissions: prevPerms },
      newState: { permissions: role.permissions },
    });
    return ok(res, serializeRoleWithUsers(role));
  });

  app.delete('/api/roles/:roleName', (req, res) => {
    const actor = requirePermission(req, res, 'rbac.manage');
    if (!actor) return;
    const idx = ROLES.findIndex((r) => r.name.toLowerCase() === req.params.roleName.toLowerCase());
    if (idx < 0) return fail(res, 404, 'Rôle introuvable.');
    const targetRole = ROLES[idx];
    if (targetRole.isSystem || targetRole.isSystemRole) {
      return fail(
        res,
        403,
        `Protection système : le rôle natif « ${targetRole.name} » ne peut pas être supprimé.`,
      );
    }
    const assignedUsers = USERS.filter((u) =>
      u.roles.some((r) => r.toLowerCase() === targetRole.name.toLowerCase()),
    );
    if (assignedUsers.length > 0) {
      return fail(
        res,
        409,
        `Impossible de supprimer le rôle « ${targetRole.name} » car ${assignedUsers.length} utilisateur(s) y sont encore rattachés.`,
      );
    }
    ROLES.splice(idx, 1);
    recordAuditLog({
      actorUserName: actor.userName,
      action: 'rbac.role.deleted',
      entityType: 'Role',
      entityId: targetRole.name,
      summary: `Suppression du rôle personnalisé « ${targetRole.name} ».`,
      previousState: { name: targetRole.name, permissions: targetRole.permissions },
      newState: null,
      severity: 'warning',
    });
    return ok(res, true);
  });

  app.get('/api/permissions', (_req, res) => ok(res, PERMISSIONS));

  app.post('/api/permissions/assign-user', (req, res) => {
    const actor = requirePermission(req, res, 'rbac.manage');
    if (!actor) return;
    const { userId, permissions } = req.body || {};
    const u = USERS.find((item) => item.id === userId);
    if (!u) return fail(res, 404, 'Utilisateur introuvable.');
    const prevPerms = [...u.permissions];
    if (Array.isArray(permissions)) {
      let nextPerms: string[] = permissions;
      if (u.roles.includes('SuperAdmin')) {
        const s = new Set(nextPerms);
        s.add('rbac.manage');
        s.add('admin.users');
        nextPerms = Array.from(s);
      }
      u.permissions = nextPerms;
    }
    recordAuditLog({
      actorUserName: actor.userName,
      action: 'rbac.user.permissions_updated',
      entityType: 'User',
      entityId: u.userName,
      summary: `Mise à jour des permissions individuelles de @${u.userName} (${u.permissions.length} permissions).`,
      previousState: { permissions: prevPerms },
      newState: { permissions: u.permissions },
    });
    return ok(res, true);
  });

  // --- 4.4 /api/categories ---
  app.get('/api/categories', (_req, res) => ok(res, CATEGORIES));
  app.post('/api/categories', (req, res) => {
    const actor = requirePermission(req, res, 'admin.catalog');
    if (!actor) return;
    const { name, description, iconName } = req.body || {};
    const slug = String(name || 'categorie')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-');
    const created = {
      id: `cat-${Date.now()}`,
      name: name || 'Nouvelle catégorie',
      slug,
      description: description || '',
      iconName: iconName || 'Folder',
      gamesCount: 0,
    };
    CATEGORIES.push(created);
    recordAuditLog({
      actorUserName: actor.userName,
      action: 'catalog.category.created',
      entityType: 'Category',
      entityId: created.slug,
      summary: `Création de la catégorie « ${created.name} ».`,
      previousState: null,
      newState: created,
    });
    return ok(res, created);
  });
  app.put('/api/categories/:id', (req, res) => {
    const actor = requirePermission(req, res, 'admin.catalog');
    if (!actor) return;
    const cat = CATEGORIES.find((c) => c.id === req.params.id);
    if (cat) {
      const prev = { ...cat };
      Object.assign(cat, req.body);
      recordAuditLog({
        actorUserName: actor.userName,
        action: 'catalog.category.updated',
        entityType: 'Category',
        entityId: cat.slug,
        summary: `Modification de la catégorie « ${cat.name} ».`,
        previousState: prev,
        newState: cat,
      });
    }
    return ok(res, cat);
  });
  app.delete('/api/categories/:id', (req, res) => {
    const actor = requirePermission(req, res, 'admin.catalog');
    if (!actor) return;
    const idx = CATEGORIES.findIndex((c) => c.id === req.params.id);
    if (idx >= 0) {
      const removed = CATEGORIES[idx];
      CATEGORIES.splice(idx, 1);
      recordAuditLog({
        actorUserName: actor.userName,
        action: 'catalog.category.deleted',
        entityType: 'Category',
        entityId: removed.slug,
        summary: `Suppression de la catégorie « ${removed.name} ».`,
        previousState: removed,
        newState: null,
        severity: 'warning',
      });
    }
    return ok(res, true);
  });

  // --- 4.5 /api/games ---
  // Le catalogue de démonstration n'est exposé qu'en développement.
  const includeLegacyCatalog =
    process.env.SEED_DEMO_ACCOUNTS !== 'false' && process.env.NODE_ENV !== 'production';
  // Catalogue public = uniquement les jeux de studios réellement publiés.
  // Les fiches de démonstration legacy ne sont jamais exposées via /api/games.
  const allPublishedGames = () => listPublishedStudioGames();

  app.get('/api/games/featured', (_req, res) => ok(res, allPublishedGames()));
  app.get('/api/games/recommended', (_req, res) =>
    ok(res, [...allPublishedGames()].reverse()),
  );
  app.get('/api/games/recently-launched', (_req, res) => ok(res, allPublishedGames().slice(0, 3)));

  app.get('/api/games', (req, res) => {
    const search = String(req.query.search || '').trim().toLowerCase();
    const category = String(req.query.category || '').trim().toLowerCase();
    const platform = String(req.query.platform || '').trim().toLowerCase();
    const runtime = String(req.query.runtime || '').trim().toLowerCase();
    const language = String(req.query.language || '').trim().toLowerCase();
    const sort = String(req.query.sort || 'popular');

    let filtered = allPublishedGames().filter((g) => {
      if (
        search &&
        !g.title.toLowerCase().includes(search) &&
        !g.shortDescription.toLowerCase().includes(search) &&
        !g.engineOrFramework.toLowerCase().includes(search) &&
        !g.developerName.toLowerCase().includes(search)
      ) {
        return false;
      }
      if (
        category &&
        g.primaryCategory.toLowerCase() !== category &&
        !g.categories.some((c) => c.toLowerCase() === category)
      ) {
        return false;
      }
      if (platform && !g.supportedPlatforms.some((p) => p.toLowerCase() === platform)) {
        return false;
      }
      if (runtime && !g.supportedRuntimes.some((r) => r.toLowerCase() === runtime)) {
        return false;
      }
      if (language && !g.programmingLanguage.toLowerCase().includes(language)) {
        return false;
      }
      return true;
    });

    if (sort === 'newest') {
      filtered = [...filtered].sort((a, b) =>
        String(b.publishedAt).localeCompare(String(a.publishedAt)),
      );
    } else if (sort === 'rating') {
      filtered = [...filtered].sort((a, b) => b.averageRating - a.averageRating);
    } else if (sort === 'title') {
      filtered = [...filtered].sort((a, b) => a.title.localeCompare(b.title));
    } else {
      filtered = [...filtered].sort((a, b) => b.launchesCount - a.launchesCount);
    }

    const page = Math.max(1, Number.parseInt(String(req.query.page ?? '1'), 10) || 1);
    const pageSize = Math.min(
      48,
      Math.max(1, Number.parseInt(String(req.query.pageSize ?? '12'), 10) || 12),
    );
    const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
    const safePage = Math.min(page, totalPages);
    const items = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

    return ok(res, {
      items,
      totalCount: filtered.length,
      page: safePage,
      pageSize,
      totalPages,
    });
  });

  app.get('/api/games/:idOrSlug', (req, res) => {
    const key = req.params.idOrSlug.toLowerCase();
    const studioGame = getPublishedStudioGameDetail(key);
    if (studioGame) return ok(res, studioGame);
    return fail(res, 404, 'Jeu introuvable dans le catalogue.');
  });

  app.post('/api/games', (req, res) => {
    if (!requirePermission(req, res, 'admin.catalog')) return;
    const actor = getAuthenticatedUser(req);
    if (!actor) return fail(res, 401, 'Authentification requise.');
    const body = req.body || {};
    const slug =
      body.slug ||
      String(body.title || 'nouveau-jeu')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-');
    const created = {
      id: `game-${Date.now()}`,
      slug,
      title: body.title || 'Nouveau Jeu',
      shortDescription: body.shortDescription || '',
      description: body.description || body.shortDescription || '',
      coverImageUrl: body.coverImageUrl || '/assets/covers/nebula-vanguard.png',
      bannerImageUrl: body.bannerImageUrl || '/assets/covers/hero-banner.png',
      galleryImages: body.galleryImages || ['/assets/covers/hero-banner.png'],
      developerName: 'Studio Nova [DÉMO]',
      developerSlug: 'studio-nova',
      primaryCategory: body.primaryCategory || 'action-arcade',
      categories: body.categories || [body.primaryCategory || 'action-arcade'],
      programmingLanguage: body.programmingLanguage || 'TypeScript',
      engineOrFramework: body.engineOrFramework || 'HTML5 Canvas',
      currentVersion: '1.0.0',
      totalSizeBytes: 24576,
      publishedAt: new Date().toISOString(),
      status: 'Draft',
      supportedPlatforms: body.supportedPlatforms || ['web', 'windows'],
      supportedRuntimes: body.supportedRuntimes || ['html5', 'web'],
      averageRating: 5.0,
      reviewsCount: 0,
      downloadsCount: 1,
      launchesCount: 1,
      isDemoContent: false,
      isFavorite: false,
    };
    GAMES.unshift(created);
    recordAuditLog({
      actorUserName: actor.userName,
      action: 'catalog.game.created',
      entityType: 'Game',
      entityId: created.slug,
      summary: `Création de la fiche jeu « ${created.title} ».`,
      previousState: null,
      newState: { id: created.id, title: created.title, version: created.currentVersion },
    });
    return ok(res, buildGameDetail(created));
  });

  app.put('/api/games/:id', (req, res) => {
    if (!requirePermission(req, res, 'admin.catalog')) return;
    const actor = getAuthenticatedUser(req);
    if (!actor) return fail(res, 401, 'Authentification requise.');
    const found = GAMES.find((g) => g.id === req.params.id || g.slug === req.params.id);
    if (!found) return fail(res, 404, 'Jeu introuvable');
    const prev = { title: found.title, shortDescription: found.shortDescription, primaryCategory: found.primaryCategory };
    const updates = { ...(req.body || {}) } as Record<string, unknown>;
    // Le statut de publication ne peut jamais être modifié par la surface legacy :
    // il est réservé au workflow de revue de la plateforme.
    delete updates.status;
    delete updates.publishedAt;
    Object.assign(found, updates);
    recordAuditLog({
      actorUserName: actor.userName,
      action: 'catalog.game.updated',
      entityType: 'Game',
      entityId: found.slug,
      summary: `Mise à jour des métadonnées de « ${found.title} ».`,
      previousState: prev,
      newState: { title: found.title, shortDescription: found.shortDescription, primaryCategory: found.primaryCategory },
    });
    return ok(res, buildGameDetail(found));
  });

  app.delete('/api/games/:id', (req, res) => {
    if (!requirePermission(req, res, 'admin.catalog')) return;
    const actor = requirePermission(req, res, 'admin.catalog');
    if (!actor) return;
    const idx = GAMES.findIndex((g) => g.id === req.params.id || g.slug === req.params.id);
    if (idx >= 0) {
      const removed = GAMES[idx];
      GAMES.splice(idx, 1);
      recordAuditLog({
        actorUserName: actor.userName,
        action: 'catalog.game.deleted',
        entityType: 'Game',
        entityId: removed.slug,
        summary: `Suppression du jeu « ${removed.title} » du catalogue.`,
        previousState: { id: removed.id, title: removed.title },
        newState: null,
        severity: 'warning',
      });
    }
    return ok(res, true);
  });

  app.post('/api/games/:id/launch', (req, res) => {
    if (!includeLegacyCatalog) return fail(res, 404, 'Jeu introuvable dans le catalogue publié.');
    const found = GAMES.find(
      (g) =>
        (g.id === req.params.id || g.slug === req.params.id) && g.status === 'Published',
    );
    if (!found) return fail(res, 404, 'Jeu introuvable dans le catalogue publié.');
    found.launchesCount += 1;
    return ok(res, {
      launchId: `launch-${Date.now()}`,
      allowed: true,
      webLaunchUrl: `/samples/${found.slug}/index.html`,
      buildId: `build-${found.slug}-v1`,
      message: 'Session WebRuntime autorisée.',
    });
  });

  // --- 4.6 /api/versions & /api/builds ---
  app.get('/api/versions/game/:gameId', (req, res) => {
    if (!includeLegacyCatalog) return fail(res, 404, 'Jeu introuvable dans le catalogue publié.');
    const found = GAMES.find(
      (g) =>
        (g.id === req.params.gameId || g.slug === req.params.gameId) &&
        g.status === 'Published',
    );
    if (!found) return fail(res, 404, 'Jeu introuvable dans le catalogue publié.');
    return ok(res, buildGameDetail(found).versions);
  });

  app.post('/api/versions/game/:gameId', (_req, res) =>
    fail(
      res,
      410,
      'La création de version legacy est retirée : utilisez le studio.',
    ),
  );

  app.post('/api/versions/:versionId/submit', (_req, res) =>
    fail(
      res,
      410,
      'La soumission legacy est retirée : utilisez le parcours de publication du studio.',
    ),
  );

  app.post('/api/versions/:versionId/publish', (_req, res) =>
    fail(
      res,
      410,
      'La publication legacy est retirée : utilisez la revue de publication de la plateforme.',
    ),
  );

  app.get('/api/builds/:buildId/manifest', (req, res) => {
    if (!includeLegacyCatalog) return fail(res, 404, 'Build introuvable.');
    const slug = GAMES.find(
      (g) => g.status === 'Published' && req.params.buildId.includes(g.slug),
    )?.slug;
    if (!slug) return fail(res, 404, 'Build introuvable.');
    return ok(res, loadSampleManifest(slug));
  });

  // --- 4.8 /api/developers ---
  app.get('/api/developers', (_req, res) => {
    if (!includeLegacyCatalog) return ok(res, []);
    return ok(res, DEVELOPERS);
  });
  app.get('/api/developers/me/games', (_req, res) => {
    if (!includeLegacyCatalog) return ok(res, []);
    return ok(
      res,
      GAMES.filter((g) => g.status === 'Published').map((g) => buildGameDetail(g)),
    );
  });
  app.get('/api/developers/:slug', (req, res) => {
    if (!includeLegacyCatalog) return fail(res, 404, 'Profil développeur introuvable.');
    const profile = DEVELOPERS.find((d) => d.slug === req.params.slug) || DEVELOPERS[0];
    return ok(res, { profile, games: GAMES.filter((g) => g.status === 'Published') });
  });
  // --- 4.9 Favorites, Reviews, Notifications, Installations, Integrations ---
  app.get('/api/favorites', (_req, res) => {
    if (!includeLegacyCatalog) return ok(res, []);
    return ok(res, GAMES.filter((g) => g.isFavorite && g.status === 'Published'));
  });
  app.post('/api/favorites/:gameId', (req, res) => {
    const g = GAMES.find((item) => item.id === req.params.gameId);
    if (g) g.isFavorite = true;
    return ok(res, true);
  });
  app.delete('/api/favorites/:gameId', (req, res) => {
    const g = GAMES.find((item) => item.id === req.params.gameId);
    if (g) g.isFavorite = false;
    return ok(res, true);
  });

  app.get('/api/reviews/game/:gameId', (req, res) => {
    if (!includeLegacyCatalog) return ok(res, []);
    return ok(
      res,
      REVIEWS.filter((r) => r.gameId === req.params.gameId),
    );
  });
  app.post('/api/reviews/game/:gameId', (req, res) => {
    if (!includeLegacyCatalog) {
      return fail(res, 410, 'Les avis legacy sont retirés ; utilisez la plateforme.');
    }
    const user = getAuthenticatedUser(req) || USERS[4];
    const { rating, title, content } = req.body || {};
    const rev = {
      id: `rev-${Date.now()}`,
      gameId: req.params.gameId,
      userId: user.id,
      authorUserName: user.userName,
      authorDisplayName: user.displayName,
      authorAvatarUrl: user.avatarUrl || '',
      rating: Number(rating || 5),
      title: String(title || 'Avis joueur'),
      content: String(content || ''),
      helpfulCount: 1,
      createdAt: new Date().toISOString(),
      comments: [],
    };
    REVIEWS.unshift(rev);
    return ok(res, rev);
  });

  app.post('/api/reviews/:reviewId/comments', (req, res) => {
    const user = getAuthenticatedUser(req) || USERS[4];
    const rev = REVIEWS.find((r) => r.id === req.params.reviewId);
    const comm = {
      id: `comm-${Date.now()}`,
      reviewId: req.params.reviewId,
      authorUserName: user.userName,
      authorDisplayName: user.displayName,
      authorAvatarUrl: user.avatarUrl || '',
      content: String(req.body?.content || ''),
      createdAt: new Date().toISOString(),
    };
    if (rev) rev.comments.push(comm);
    return ok(res, comm);
  });

  app.delete('/api/reviews/:reviewId', (req, res) => {
    const idx = REVIEWS.findIndex((r) => r.id === req.params.reviewId);
    if (idx >= 0) REVIEWS.splice(idx, 1);
    return ok(res, true);
  });

  app.post('/api/reviews/report', (req, res) => {
    const user = getAuthenticatedUser(req) || USERS[4];
    const report = {
      id: `rep-${Date.now()}`,
      reporterUserName: user.userName,
      targetType: req.body?.targetType || 'Game',
      targetId: req.body?.targetId || 'game-nebula-vanguard',
      reason: req.body?.reason || 'Signalement utilisateur',
      details: req.body?.details || '',
      status: 'Open' as const,
      resolutionNotes: null,
      createdAt: new Date().toISOString(),
    };
    REPORTS.unshift(report);
    return ok(res, report);
  });
  app.post('/api/reviews/reports', (req, res) => {
    const user = getAuthenticatedUser(req) || USERS[4];
    const report = {
      id: `rep-${Date.now()}`,
      reporterUserName: user.userName,
      targetType: req.body?.targetType || 'Game',
      targetId: req.body?.targetId || 'game-nebula-vanguard',
      reason: req.body?.reason || 'Signalement utilisateur',
      details: req.body?.details || '',
      status: 'Open' as const,
      resolutionNotes: null,
      createdAt: new Date().toISOString(),
    };
    REPORTS.unshift(report);
    return ok(res, report);
  });

  app.get('/api/installations', (_req, res) => ok(res, []));
  app.post('/api/installations/sync', (req, res) => ok(res, req.body));
  app.delete('/api/installations/:gameId', (_req, res) => ok(res, true));

  app.get('/api/notifications', (_req, res) => ok(res, NOTIFICATIONS));
  app.post('/api/notifications/:id/read', (req, res) => {
    const n = NOTIFICATIONS.find((item) => item.id === req.params.id);
    if (n) n.isRead = true;
    return ok(res, true);
  });
  app.put('/api/notifications/:id/read', (req, res) => {
    const n = NOTIFICATIONS.find((item) => item.id === req.params.id);
    if (n) n.isRead = true;
    return ok(res, true);
  });
  app.post('/api/notifications/read-all', (_req, res) => {
    NOTIFICATIONS.forEach((n) => {
      n.isRead = true;
    });
    return ok(res, true);
  });
  app.put('/api/notifications/read-all', (_req, res) => {
    NOTIFICATIONS.forEach((n) => {
      n.isRead = true;
    });
    return ok(res, true);
  });

  app.get('/api/integrations', (_req, res) => ok(res, INTEGRATIONS));
  app.put('/api/integrations/:providerKey', (req, res) => {
    const found = INTEGRATIONS.find((i) => i.providerKey === req.params.providerKey);
    if (found) Object.assign(found, req.body);
    return ok(res, found || INTEGRATIONS[0]);
  });
  app.put('/api/integrations/:providerKey/toggle', (req, res) => {
    const actor = getAuthenticatedUser(req);
    if (!actor) return fail(res, 401, 'Authentification requise.');
    const found = INTEGRATIONS.find((i) => i.providerKey === req.params.providerKey);
    if (found) {
      const prev = found.isEnabled;
      found.isEnabled =
        req.body?.isEnabled !== undefined ? Boolean(req.body.isEnabled) : !found.isEnabled;
      recordAuditLog({
        actorUserName: actor.userName,
        action: 'integration.toggled',
        entityType: 'Integration',
        entityId: found.providerKey,
        summary: `Plugin « ${found.displayName} » ${found.isEnabled ? 'activé' : 'désactivé'}.`,
        previousState: { isEnabled: prev },
        newState: { isEnabled: found.isEnabled },
      });
    }
    return ok(res, found || INTEGRATIONS[0]);
  });
  app.post('/api/integrations/:providerKey/sync', (req, res) => {
    const found = INTEGRATIONS.find((i) => i.providerKey === req.params.providerKey);
    if (found) found.lastSyncedAt = new Date().toISOString();
    return ok(res, {
      syncedItems: 4,
      message: `Synchronisation de ${found?.displayName || 'plugin'} effectuée avec succès.`,
      lastSyncedAt: found?.lastSyncedAt || new Date().toISOString(),
      plugin: found || INTEGRATIONS[0],
    });
  });

  app.all('/api/installations/check-updates', (_req, res) => ok(res, []));
  app.post('/hubs/launcher/negotiate', (_req, res) =>
    res.json({
      negotiateVersion: 1,
      connectionId: 'liquid-glass-conn-1',
      connectionToken: 'liquid-glass-token-1',
      availableTransports: [],
    }),
  );

  // --- 4.10 /api/admin (RBAC-Protected Super Admin Control Center) ---
  app.get('/api/admin/dashboard', (req, res) => {
    if (!requireAdminConsole(req, res)) return;
    const activeCount = USERS.filter((u) => u.isActive).length;
    const suspendedCount = USERS.filter((u) => !u.isActive).length;
    const totalLaunches = GAMES.reduce((acc, g) => acc + g.launchesCount, 0);
    const totalDownloads = GAMES.reduce((acc, g) => acc + g.downloadsCount, 0);

    return ok(res, {
      totalUsers: USERS.length,
      activeUsers: activeCount,
      newUsersCount: Math.max(2, USERS.length - 3),
      suspendedUsersCount: suspendedCount,
      activeSessionsCount: Math.max(3, activeTokens.size + 2),
      totalConnectionsCount: 148 + activeTokens.size,
      totalDevelopers: DEVELOPERS.length,
      totalGames: GAMES.length,
      publishedGames: GAMES.filter((g) => g.status === 'Published').length,
      pendingModerations: PENDING_PUBLICATIONS.length,
      openReports: REPORTS.filter((r) => r.status === 'Open').length,
      totalDownloads,
      totalLaunches,
      storageUsedBytes: GAMES.reduce((acc, g) => acc + g.totalSizeBytes, 0),
      storageObjectsCount: 24,
      recentAuditLogs: AUDIT_LOGS.slice(0, 20),
      systemHealth: buildSystemHealthOverview(),
      activitySeries: [
        { label: 'Lun', launches: 185, downloads: 92, activeUsers: 4 },
        { label: 'Mar', launches: 210, downloads: 118, activeUsers: 5 },
        { label: 'Mer', launches: 194, downloads: 105, activeUsers: 4 },
        { label: 'Jeu', launches: 248, downloads: 142, activeUsers: 5 },
        { label: 'Ven', launches: 276, downloads: 164, activeUsers: 5 },
        { label: 'Sam', launches: 312, downloads: 185, activeUsers: activeCount },
        { label: 'Auj.', launches: totalLaunches - 1190, downloads: totalDownloads - 720, activeUsers: activeCount },
      ],
    });
  });

  app.get('/api/admin/system-health', (req, res) => {
    const actor = requirePermission(req, res, 'admin.catalog');
    if (!actor) return;
    return ok(res, buildSystemHealthOverview());
  });

  app.post('/api/admin/system/backups', (req, res) => {
    const actor = requirePermission(req, res, 'admin.catalog');
    if (!actor) return;
    const label =
      String(req.body?.label || '').trim() ||
      `Sauvegarde locale — ${new Date().toISOString().slice(0, 16).replace('T', ' ')}`;

    platformStore.flushNow();
    const source = fs.readFileSync(platformStore.dataFile);
    const sha256 = crypto.createHash('sha256').update(source).digest('hex');
    const backupId = `bkp-${Date.now()}`;
    const backupPath = path.join(BACKUPS_DIR, `${backupId}.json`);

    fs.mkdirSync(BACKUPS_DIR, { recursive: true });
    fs.writeFileSync(backupPath, source, { mode: 0o600 });
    const copyHash = crypto.createHash('sha256').update(fs.readFileSync(backupPath)).digest('hex');

    const createdBackup: SystemBackupDto = {
      id: backupId,
      label,
      createdBy: actor.userName,
      sizeBytes: source.byteLength,
      tablesIncluded: [
        'users',
        'roles',
        'permissions',
        'studios',
        'projects',
        'notifications',
        'auditLogs',
        'reports',
      ],
      sha256,
      status: copyHash === sha256 ? 'Verified' : 'Completed',
      createdAt: new Date().toISOString(),
    };
    SYSTEM_BACKUPS.unshift(createdBackup);
    persistBackupIndex();
    recordAuditLog({
      actorUserName: actor.userName,
      action: 'system.backup.created',
      entityType: 'SystemBackup',
      entityId: createdBackup.id,
      summary: `Création d’une sauvegarde locale vérifiée SHA-256 : « ${createdBackup.label} ».`,
      previousState: null,
      newState: {
        id: createdBackup.id,
        label: createdBackup.label,
        sha256: createdBackup.sha256.slice(0, 16),
      },
    });
    return ok(res, createdBackup);
  });

  app.post('/api/admin/system/tasks/:taskId/run', (req, res) => {
    const actor = requirePermission(req, res, 'admin.catalog');
    if (!actor) return;
    const task = SYSTEM_TASKS.find((t) => t.id === req.params.taskId);
    if (!task) return fail(res, 404, 'Tâche système inconnue.');

    const startedAt = Date.now();
    try {
      if (task.id === 'task-store-integrity') {
        const parsed = JSON.parse(fs.readFileSync(platformStore.dataFile, 'utf8'));
        if (!Array.isArray(parsed.users) || !Array.isArray(parsed.roles)) {
          throw new Error('Structure du store invalide.');
        }
      } else if (task.id === 'task-session-gc') {
        const now = Date.now();
        for (const [sessionId, session] of platformStore.sessions) {
          if (session.revoked || new Date(session.expiresAt).getTime() <= now) {
            activeTokens.delete(session.token);
            platformStore.sessions.delete(sessionId);
          }
        }
      } else if (task.id === 'task-storage-audit') {
        measureDirectory(platformStore.uploadsDir);
      }
    } catch (error) {
      task.status = 'Scheduled';
      return fail(
        res,
        500,
        error instanceof Error ? error.message : 'La tâche système a échoué.',
      );
    }

    task.status = 'Completed';
    task.progressPercent = 100;
    task.lastRunAt = new Date().toISOString();
    task.durationMs = Date.now() - startedAt;
    recordAuditLog({
      actorUserName: actor.userName,
      action: 'system.task.executed',
      entityType: 'SystemTask',
      entityId: task.id,
      summary: `Exécution manuelle de la tâche système « ${task.name} » (${task.durationMs} ms).`,
      previousState: { status: 'Scheduled' },
      newState: { status: 'Completed', durationMs: task.durationMs },
    });
    return ok(res, task);
  });

  app.get('/api/admin/users', (req, res) => {
    const actor = requirePermission(req, res, 'admin.users');
    if (!actor) return;
    return ok(
      res,
      USERS.map((u) => toSafeUser(u)),
    );
  });

  app.get('/api/admin/users/:id/activity', (req, res) => {
    const actor = requirePermission(req, res, 'admin.users');
    if (!actor) return;
    const target = USERS.find((u) => u.id === req.params.id || u.userName === req.params.id);
    if (!target) return fail(res, 404, 'Utilisateur introuvable.');
    const userAudit = AUDIT_LOGS.filter(
      (log) =>
        log.actorUserName.toLowerCase() === target.userName.toLowerCase() ||
        log.entityId.toLowerCase() === target.userName.toLowerCase() ||
        log.entityId === target.id,
    ).slice(0, 12);

    return ok(res, {
      userId: target.id,
      userName: target.userName,
      displayName: target.displayName,
      lastLoginAt: new Date(Date.now() - 1200_000).toISOString(),
      totalConnectionsCount: target.roles.includes('SuperAdmin') ? 64 : 19,
      activeSessions: [
        {
          id: `sess-${target.id}-web`,
          deviceName: 'Client Web Liquid Glass (Chrome / Edge)',
          platform: 'Web (HTML5 / Vite)',
          ipAddress: '127.0.0.1',
          createdAt: new Date(Date.now() - 5400_000).toISOString(),
          lastSeenAt: new Date().toISOString(),
          expiresAt: new Date(Date.now() + 86400_000).toISOString(),
          isCurrent: target.id === actor.id,
          isRevoked: false,
        },
      ],
      recentAuditEvents: userAudit,
    });
  });

  app.put('/api/admin/users/:id', (req, res) => {
    const actor = requirePermission(req, res, 'admin.users');
    if (!actor) return;
    const u = USERS.find((item) => item.id === req.params.id);
    if (!u) return fail(res, 404, 'Utilisateur introuvable.');

    // Self-lockout protection for SuperAdmin
    if (
      (u.id === actor.id || u.userName === 'superadmin') &&
      req.body?.isActive === false
    ) {
      return fail(
        res,
        403,
        'Protection anti-blocage : un Super Administrateur ne peut pas suspendre son propre compte.',
      );
    }

    const prev = {
      displayName: u.displayName,
      email: u.email,
      bio: u.bio,
      isActive: u.isActive,
      roles: [...u.roles],
      permissions: [...u.permissions],
    };

    if (typeof req.body?.displayName === 'string' && req.body.displayName.trim()) {
      u.displayName = req.body.displayName.trim();
    }
    if (typeof req.body?.email === 'string' && req.body.email.trim()) {
      u.email = req.body.email.trim();
    }
    if (req.body?.bio !== undefined) {
      u.bio = req.body.bio ? String(req.body.bio) : null;
    }
    if (typeof req.body?.isActive === 'boolean') {
      u.isActive = req.body.isActive;
    }
    if (req.body?.role || Array.isArray(req.body?.roles)) {
      const nextRoles = Array.isArray(req.body.roles)
        ? req.body.roles
        : [String(req.body.role)];
      if (
        (u.id === actor.id || u.userName === 'superadmin') &&
        !nextRoles.includes('SuperAdmin')
      ) {
        return fail(
          res,
          403,
          'Protection anti-blocage : impossible de retirer le rôle SuperAdmin du compte Super Administrateur principal.',
        );
      }
      u.roles = nextRoles;
      const matchedRole = ROLES.find(
        (r) => r.name.toLowerCase() === String(nextRoles[0] || '').toLowerCase(),
      );
      if (matchedRole && !Array.isArray(req.body?.permissions)) {
        u.permissions = [...matchedRole.permissions];
      }
    }
    if (Array.isArray(req.body?.permissions)) {
      u.permissions = req.body.permissions;
    }
    if (Array.isArray(req.body?.allowedGameIds)) {
      (u as StoredUser & { allowedGameIds?: string[] }).allowedGameIds = req.body.allowedGameIds;
    }

    recordAuditLog({
      actorUserName: actor.userName,
      action: 'admin.user.updated',
      entityType: 'User',
      entityId: u.userName,
      summary: `Modification de la fiche utilisateur @${u.userName} (${u.displayName}).`,
      previousState: prev,
      newState: {
        displayName: u.displayName,
        email: u.email,
        bio: u.bio,
        isActive: u.isActive,
        roles: u.roles,
      },
    });
    const safe = toSafeUser(u);
    return ok(res, safe);
  });

  app.get('/api/admin/pending-publications', (req, res) => {
    if (!requireAdminConsole(req, res)) return;
    return ok(res, PENDING_PUBLICATIONS);
  });
  app.get('/api/admin/publications/pending', (req, res) => {
    if (!requireAdminConsole(req, res)) return;
    return ok(res, PENDING_PUBLICATIONS);
  });

  app.post('/api/admin/publications/:versionId/approve', (req, res) => {
    const actor = requirePermission(req, res, 'publication.review');
    if (!actor) return;
    if (!actor.roles.includes('SuperAdmin')) {
      return fail(res, 403, 'Seul le Super Admin peut approuver une publication.');
    }
    const idx = PENDING_PUBLICATIONS.findIndex((p) => p.versionId === req.params.versionId);
    const pub = idx >= 0 ? PENDING_PUBLICATIONS[idx] : null;
    if (idx >= 0) PENDING_PUBLICATIONS.splice(idx, 1);
    recordAuditLog({
      actorUserName: actor.userName,
      action: 'moderation.version.approved',
      entityType: 'GameVersion',
      entityId: req.params.versionId,
      summary: `Approbation et publication de ${pub?.gameTitle || 'version'} v${pub?.versionNumber || '1.3.0'}.`,
      previousState: { status: 'PendingReview' },
      newState: { status: 'Published', notes: req.body?.notes || 'Certifié SHA-256' },
    });
    return ok(res, { id: req.params.versionId, status: 'Published' });
  });

  app.post('/api/admin/publications/:versionId/reject', (req, res) => {
    const actor = requirePermission(req, res, 'publication.review');
    if (!actor) return;
    if (!actor.roles.includes('SuperAdmin')) {
      return fail(res, 403, 'Seul le Super Admin peut refuser une publication.');
    }
    const idx = PENDING_PUBLICATIONS.findIndex((p) => p.versionId === req.params.versionId);
    const pub = idx >= 0 ? PENDING_PUBLICATIONS[idx] : null;
    if (idx >= 0) PENDING_PUBLICATIONS.splice(idx, 1);
    recordAuditLog({
      actorUserName: actor.userName,
      action: 'moderation.version.rejected',
      entityType: 'GameVersion',
      entityId: req.params.versionId,
      summary: `Rejet de ${pub?.gameTitle || 'version'} (${req.body?.reason || 'Non-conformité'}).`,
      previousState: { status: 'PendingReview' },
      newState: { status: 'Rejected', reason: req.body?.reason },
      severity: 'warning',
    });
    return ok(res, { id: req.params.versionId, status: 'Rejected' });
  });

  app.post('/api/admin/games/quick-create', (req, res) => {
    const actor = requirePermission(req, res, 'admin.catalog');
    if (!actor) return;
    return fail(
      res,
      410,
      'La création rapide est retirée : utilisez le studio et le parcours de publication en 7 étapes.',
    );
  });

  app.get('/api/admin/reports', (req, res) => {
    if (!requireAdminConsole(req, res)) return;
    return ok(res, REPORTS);
  });
  app.put('/api/admin/reports/:id/resolve', (req, res) => {
    const actor = requirePermission(req, res, 'moderation.review');
    if (!actor) return;
    const rep = REPORTS.find((r) => r.id === req.params.id);
    if (rep) {
      const prevStatus = rep.status;
      rep.status = req.body?.status || 'Resolved';
      rep.resolutionNotes = req.body?.resolutionNotes || 'Traité par la modération.';
      recordAuditLog({
        actorUserName: actor.userName,
        action: 'moderation.report.resolved',
        entityType: 'Report',
        entityId: rep.id,
        summary: `Signalement ${rep.id} passé à l’état « ${rep.status} ».`,
        previousState: { status: prevStatus },
        newState: { status: rep.status, resolutionNotes: rep.resolutionNotes },
      });
    }
    return ok(res, rep || REPORTS[0]);
  });

  app.get('/api/admin/storage', (req, res) => {
    if (!requireAdminConsole(req, res)) return;
    return ok(res, {
      bucketName: 'gamelauncher-assets',
      endpoint: 'http://127.0.0.1:9000',
      provider: 'MinIO S3 Compatible',
      isHealthy: true,
      totalBytes: GAMES.reduce((acc, g) => acc + g.totalSizeBytes, 0),
      usedBytes: GAMES.reduce((acc, g) => acc + g.totalSizeBytes, 0),
      objectsCount: 24,
      recentObjects: GAMES.map((g) => ({
        key: `builds/${g.slug}/${g.slug}-${g.currentVersion}.zip`,
        sizeBytes: g.totalSizeBytes,
        lastModified: g.publishedAt,
        contentType: 'application/zip',
        sha256: crypto.createHash('sha256').update(g.slug + g.currentVersion).digest('hex'),
      })),
      objects: GAMES.map((g) => ({
        key: `builds/${g.slug}/${g.slug}-${g.currentVersion}.zip`,
        sizeBytes: g.totalSizeBytes,
        lastModified: g.publishedAt,
        contentType: 'application/zip',
      })),
    });
  });

  app.get('/api/admin/audit-logs', (req, res) => {
    if (!requireAdminConsole(req, res)) return;
    return ok(res, AUDIT_LOGS);
  });
  app.get('/api/admin/settings', (req, res) => {
    if (!requireAdminConsole(req, res)) return;
    return ok(res, PLATFORM_SETTINGS);
  });
  app.put('/api/admin/settings', (req, res) => {
    const actor = requirePermission(req, res, 'platform.settings');
    if (!actor) return;
    const prevSettings = { ...PLATFORM_SETTINGS };
    const raw = req.body?.settings || req.body || {};
    const sanitized: Record<string, string> = {};
    for (const [k, v] of Object.entries(raw)) {
      if (k !== 'settings' && v !== undefined && v !== null) {
        sanitized[k] = String(v);
      }
    }
    PLATFORM_SETTINGS = { ...PLATFORM_SETTINGS, ...sanitized };
    persistPlatformSettings(PLATFORM_SETTINGS);
    recordAuditLog({
      actorUserName: actor.userName,
      action: 'system.settings.updated',
      entityType: 'PlatformSettings',
      entityId: 'global',
      summary: `Mise à jour des paramètres globaux de la plateforme (${Object.keys(sanitized).join(', ')}).`,
      previousState: prevSettings,
      newState: PLATFORM_SETTINGS,
    });
    return ok(res, PLATFORM_SETTINGS);
  });

  // --- 4.11 Gaming Ecosystem Routes (Stats, MY UNIVERSE, DISCOVERIES, MY COLLECTION, DOWNLOAD CENTER, FRIENDS ACTIVITY) ---
  registerGamingEcosystemRoutes({
    app,
    users: USERS,
    games: GAMES,
    getAuthenticatedUser,
    requirePermission,
    recordAuditLog,
    ok,
    fail,
  });

  // Vite middleware for development, static dist for production
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  return { app, port: PORT };
}

async function startServer() {
  const { app, port } = await createApp();
  app.listen(port, '0.0.0.0', () => {
    console.log(`GameLauncher Liquid Glass Server listening on http://localhost:${port}`);
  });
}

const isDirectRun = process.argv[1] && /server\.(ts|js)$/.test(process.argv[1]);
if (isDirectRun) {
  void startServer();
}
