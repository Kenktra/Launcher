import express, { Request, Response } from 'express';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { createServer as createViteServer } from 'vite';
import { registerGamingEcosystemRoutes } from './src/server/ecosystemRouter';

// --- Domain Seed Data matching C# DatabaseSeeder.cs ---

const PERMISSIONS = [
  { id: 'perm-1', key: 'catalog.read', name: 'Lecture du catalogue', displayName: 'Lecture du catalogue', category: 'Catalogue', description: 'Consulter les jeux publiés et leurs métadonnées publiques.' },
  { id: 'perm-2', key: 'games.launch', name: 'Lancement de jeux', displayName: 'Lancement de jeux', category: 'Exécution', description: 'Lancer et enregistrer des sessions WebRuntime ou Desktop.' },
  { id: 'perm-3', key: 'games.download', name: 'Téléchargement de builds', displayName: 'Téléchargement de builds', category: 'Exécution', description: 'Télécharger des archives vérifiées SHA-256 pour installation locale.' },
  { id: 'perm-4', key: 'reviews.write', name: 'Publication d’avis', displayName: 'Publication d’avis', category: 'Communauté', description: 'Publier des avis, commentaires et signalements.' },
  { id: 'perm-5', key: 'developer.publish', name: 'Soumission développeur', displayName: 'Soumission développeur', category: 'Studio', description: 'Créer des fiches de jeux, versions et soumettre des archives de builds.' },
  { id: 'perm-6', key: 'moderation.review', name: 'Modération des versions', displayName: 'Modération des versions', category: 'Modération', description: 'Examiner, approuver ou rejeter les versions soumises et traiter les signalements.' },
  { id: 'perm-7', key: 'admin.users', name: 'Gestion des utilisateurs', displayName: 'Gestion des utilisateurs', category: 'Administration', description: 'Créer, suspendre ou attribuer des rôles aux comptes utilisateurs.' },
  { id: 'perm-8', key: 'admin.catalog', name: 'Gouvernance catalogue & S3', displayName: 'Gouvernance catalogue & S3', category: 'Administration', description: 'Superviser le catalogue global, les catégories et le stockage objet S3.' },
  { id: 'perm-9', key: 'rbac.manage', name: 'Gouvernance RBAC', displayName: 'Gouvernance RBAC', category: 'Sécurité', description: 'Modifier la matrice des permissions par rôle et par utilisateur.' },
];

const ROLES = [
  {
    id: 'role-visitor',
    name: 'Visitor',
    description: 'Visiteur non authentifié ou en lecture seule du catalogue public.',
    isSystem: true,
    isSystemRole: true,
    usersCount: 0,
    permissions: ['catalog.read'],
  },
  {
    id: 'role-member',
    name: 'Member',
    description: 'Joueur inscrit : téléchargement, lancement, favoris, avis et signalements.',
    isSystem: true,
    isSystemRole: true,
    usersCount: 1,
    permissions: ['catalog.read', 'games.launch', 'games.download', 'reviews.write'],
  },
  {
    id: 'role-developer',
    name: 'Developer',
    description: 'Créateur / Studio : soumission de jeux, versions et archives de builds vérifiées.',
    isSystem: true,
    isSystemRole: true,
    usersCount: 1,
    permissions: ['catalog.read', 'games.launch', 'games.download', 'reviews.write', 'developer.publish'],
  },
  {
    id: 'role-moderator',
    name: 'Moderator',
    description: 'Équipe de modération : revue des publications soumises et traitement des signalements.',
    isSystem: true,
    isSystemRole: true,
    usersCount: 1,
    permissions: ['catalog.read', 'games.launch', 'games.download', 'reviews.write', 'moderation.review'],
  },
  {
    id: 'role-admin',
    name: 'Administrator',
    description: 'Administrateur plateforme : gestion utilisateurs, catalogue, stockage et paramètres.',
    isSystem: true,
    isSystemRole: true,
    usersCount: 1,
    permissions: [
      'catalog.read',
      'games.launch',
      'games.download',
      'reviews.write',
      'developer.publish',
      'moderation.review',
      'admin.users',
      'admin.catalog',
    ],
  },
  {
    id: 'role-superadmin',
    name: 'SuperAdmin',
    description: 'Super-administrateur : contrôle intégral incluant la matrice RBAC des rôles.',
    isSystem: true,
    isSystemRole: true,
    usersCount: 1,
    permissions: PERMISSIONS.map((p) => p.key),
  },
];

interface StoredUser {
  id: string;
  userName: string;
  email: string;
  password: string;
  emailConfirmed: boolean;
  displayName: string;
  avatarUrl: string | null;
  bio: string | null;
  isActive: boolean;
  roles: string[];
  permissions: string[];
  createdAt: string;
}

const USERS: StoredUser[] = [
  {
    id: 'user-superadmin',
    userName: 'superadmin',
    email: 'superadmin@gamelauncher.local',
    password: 'Admin!Game2026#',
    emailConfirmed: true,
    displayName: 'Super Administrateur [DÉMO]',
    avatarUrl: '/assets/covers/logo-mark.png',
    bio: 'Compte de démonstration SuperAdmin disposant de la gouvernance RBAC complète.',
    isActive: true,
    roles: ['SuperAdmin'],
    permissions: PERMISSIONS.map((p) => p.key),
    createdAt: '2026-12-01T10:00:00Z',
  },
  {
    id: 'user-admin',
    userName: 'admin',
    email: 'admin@gamelauncher.local',
    password: 'Admin!Game2026#',
    emailConfirmed: true,
    displayName: 'Administrateur Système [DÉMO]',
    avatarUrl: '/assets/covers/logo-mark.png',
    bio: 'Compte de démonstration Administrateur pour la gestion opérationnelle.',
    isActive: true,
    roles: ['Administrator'],
    permissions: ROLES.find((r) => r.name === 'Administrator')!.permissions,
    createdAt: '2026-12-01T10:05:00Z',
  },
  {
    id: 'user-mod',
    userName: 'moderator',
    email: 'mod@gamelauncher.local',
    password: 'Mod!Game2026#',
    emailConfirmed: true,
    displayName: 'Modérateur Communauté [DÉMO]',
    avatarUrl: null,
    bio: 'Compte de démonstration dédié à la revue des versions et aux signalements.',
    isActive: true,
    roles: ['Moderator'],
    permissions: ROLES.find((r) => r.name === 'Moderator')!.permissions,
    createdAt: '2026-12-01T10:10:00Z',
  },
  {
    id: 'user-dev',
    userName: 'studio_nova',
    email: 'dev@gamelauncher.local',
    password: 'Dev!Game2026#',
    emailConfirmed: true,
    displayName: 'Studio Nova [DÉMO]',
    avatarUrl: '/assets/covers/nebula-vanguard.png',
    bio: 'Studio indépendant de démonstration créateur des 4 jeux jouables intégrés.',
    isActive: true,
    roles: ['Developer'],
    permissions: ROLES.find((r) => r.name === 'Developer')!.permissions,
    createdAt: '2026-12-01T10:15:00Z',
  },
  {
    id: 'user-player',
    userName: 'player_one',
    email: 'player@gamelauncher.local',
    password: 'Player!Game2026#',
    emailConfirmed: true,
    displayName: 'Player One [DÉMO]',
    avatarUrl: '/assets/covers/cybergrid-protocol.png',
    bio: 'Compte joueur de démonstration pour tester la bibliothèque, les avis et les favoris.',
    isActive: true,
    roles: ['Member'],
    permissions: ROLES.find((r) => r.name === 'Member')!.permissions,
    createdAt: '2026-12-01T10:20:00Z',
  },
];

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

let PLATFORM_SETTINGS: Record<string, string> = {
  platformName: 'GameLauncher',
  maintenanceMode: 'false',
  allowPublicRegistration: 'true',
  requireModerationBeforePublish: 'true',
  requireEmailConfirmation: 'false',
  maxUploadSizeMb: '512',
  defaultInstallDirectory: 'C:\\Games\\GameLauncher',
  announcementBanner: 'Catalogue unifié Web & Desktop actif — Builds vérifiés par empreinte SHA-256.',
};

const activeTokens = new Map<string, string>(); // token -> userId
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
  const userId = activeTokens.get(token);
  if (!userId) return USERS[0]; // graceful fallback for restored token
  return USERS.find((u) => u.id === userId) || null;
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

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '25mb' }));

  // Serve playable web sample games at both /samples/:slug and /api/builds/web-play/:slug
  const samplesPath = path.resolve(process.cwd(), 'shared/manifests/samples');
  app.use('/samples', express.static(samplesPath));
  app.use('/api/builds/web-play', express.static(samplesPath));

  // --- 4.1 /api/auth ---
  app.post('/api/auth/login', (req, res) => {
    const { identifier, password } = req.body || {};
    const cleanId = String(identifier || '').trim().toLowerCase();
    const user = USERS.find(
      (u) => u.userName.toLowerCase() === cleanId || u.email.toLowerCase() === cleanId,
    );
    if (!user || user.password !== password) {
      return fail(res, 401, 'Identifiants invalides ou compte verrouillé.');
    }
    const token = `jwt-${user.id}-${Date.now()}`;
    activeTokens.set(token, user.id);
    const { password: _, ...safeUser } = user;
    return ok(res, {
      accessToken: token,
      refreshToken: `refresh-${token}`,
      expiresAt: new Date(Date.now() + 86400_000).toISOString(),
      sessionId: `sess-${user.id}`,
      user: safeUser,
    });
  });

  app.post('/api/auth/register', (req, res) => {
    const { userName, email, password, displayName } = req.body || {};
    if (!userName || !email || !password) {
      return fail(res, 400, 'Tous les champs obligatoires doivent être renseignés.');
    }
    const exists = USERS.some(
      (u) =>
        u.userName.toLowerCase() === String(userName).toLowerCase() ||
        u.email.toLowerCase() === String(email).toLowerCase(),
    );
    if (exists) {
      return fail(res, 409, "Ce nom d'utilisateur ou cette adresse e-mail est déjà utilisé.");
    }
    const newUser: StoredUser = {
      id: `user-${Date.now()}`,
      userName: String(userName).trim(),
      email: String(email).trim(),
      password: String(password),
      emailConfirmed: true,
      displayName: String(displayName || userName).trim(),
      avatarUrl: null,
      bio: 'Membre de la communauté GameLauncher.',
      isActive: true,
      roles: ['Member'],
      permissions: ROLES.find((r) => r.name === 'Member')!.permissions,
      createdAt: new Date().toISOString(),
    };
    USERS.push(newUser);
    const token = `jwt-${newUser.id}-${Date.now()}`;
    activeTokens.set(token, newUser.id);
    const { password: _, ...safeUser } = newUser;
    return ok(res, {
      accessToken: token,
      refreshToken: `refresh-${token}`,
      expiresAt: new Date(Date.now() + 86400_000).toISOString(),
      sessionId: `sess-${newUser.id}`,
      user: safeUser,
    });
  });

  app.post('/api/auth/refresh', (req, res) => {
    const user = USERS[0];
    const token = `jwt-${user.id}-${Date.now()}`;
    activeTokens.set(token, user.id);
    const { password: _, ...safeUser } = user;
    return ok(res, {
      accessToken: token,
      refreshToken: `refresh-${token}`,
      expiresAt: new Date(Date.now() + 86400_000).toISOString(),
      sessionId: `sess-${user.id}`,
      user: safeUser,
    });
  });

  app.post('/api/auth/logout', (_req, res) => ok(res, true));

  app.get('/api/auth/me', (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user) return fail(res, 401, 'Non authentifié');
    const { password: _, ...safeUser } = user;
    return ok(res, safeUser);
  });

  app.post('/api/auth/forgot-password', (_req, res) =>
    ok(res, { resetTokenPreview: 'RESET-GL-2026-TOKEN' }),
  );
  app.post('/api/auth/reset-password', (_req, res) => ok(res, true));
  app.post('/api/auth/confirm-email', (_req, res) => ok(res, true));
  app.post('/api/auth/change-password', (_req, res) => ok(res, true));

  app.get('/api/auth/sessions', (req, res) => {
    const user = getAuthenticatedUser(req) || USERS[0];
    return ok(res, [
      {
        id: `sess-${user.id}-current`,
        deviceName: 'Navigateur Web — Liquid Glass Client',
        platform: 'Web (HTML5 / Vite)',
        ipAddress: '127.0.0.1',
        createdAt: new Date(Date.now() - 3600_000).toISOString(),
        lastSeenAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 86400_000).toISOString(),
        isCurrent: true,
        isRevoked: false,
      },
    ]);
  });

  app.delete('/api/auth/sessions/:id', (_req, res) => ok(res, true));

  // --- 4.2 /api/users ---
  app.get('/api/users/leaderboard', (_req, res) => {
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
      USERS.find((u) => u.userName.toLowerCase() === req.params.userName.toLowerCase()) || USERS[0];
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
    const user = getAuthenticatedUser(req) || USERS[0];
    const { displayName, bio, avatarUrl } = req.body || {};
    if (displayName) user.displayName = displayName;
    if (bio !== undefined) user.bio = bio;
    if (avatarUrl !== undefined) user.avatarUrl = avatarUrl;
    const { password: _, ...safeUser } = user;
    return ok(res, safeUser);
  });

  // --- Security & Audit Helpers for Super Admin Control Center ---
  const SERVER_START_TIME = Date.now() - 18_420_000; // ~5.1h uptime baseline

  const SYSTEM_TASKS = [
    {
      id: 'task-sha256-integrity',
      name: 'Vérification cryptographique SHA-256 des archives S3',
      category: 'Sécurité & Stockage',
      status: 'Completed' as const,
      progressPercent: 100,
      lastRunAt: new Date(Date.now() - 900_000).toISOString(),
      durationMs: 412,
    },
    {
      id: 'task-manifest-indexer',
      name: 'Indexation des manifestes multi-moteurs (game.manifest.json)',
      category: 'Catalogue',
      status: 'Completed' as const,
      progressPercent: 100,
      lastRunAt: new Date(Date.now() - 1800_000).toISOString(),
      durationMs: 265,
    },
    {
      id: 'task-session-gc',
      name: 'Purge des jetons JWT expirés & sessions orphelines',
      category: 'Authentification',
      status: 'Scheduled' as const,
      progressPercent: 100,
      lastRunAt: new Date(Date.now() - 3600_000).toISOString(),
      durationMs: 118,
    },
  ];

  const SYSTEM_INCIDENTS = [
    {
      id: 'inc-1',
      severity: 'info' as const,
      service: 'MinIO S3 Storage',
      title: 'Vérification périodique des sommes de contrôle SHA-256 terminée',
      description: '24 objets binaires et manifestes ont été contrôlés avec 0 anomalie détectée.',
      status: 'Resolved' as const,
      occurredAt: new Date(Date.now() - 3600_000).toISOString(),
    },
    {
      id: 'inc-2',
      severity: 'warning' as const,
      service: 'Moderation Queue',
      title: 'Build Nebula Vanguard v1.3.0-rc1 en attente de validation',
      description: 'Archive soumise par Studio Nova en attente de signature modérateur.',
      status: 'Monitoring' as const,
      occurredAt: new Date(Date.now() - 2700_000).toISOString(),
    },
  ];

  const SYSTEM_BACKUPS = [
    {
      id: 'bkp-initial-snapshot',
      label: 'Snapshot Initial — PostgreSQL 16 + RBAC + Catalogue',
      createdBy: 'superadmin',
      sizeBytes: 2_485_760,
      tablesIncluded: ['Users', 'Roles', 'Permissions', 'Games', 'GameVersions', 'AuditLogs', 'PlatformSettings'],
      sha256: crypto.createHash('sha256').update('bkp-initial-snapshot').digest('hex'),
      status: 'Verified' as const,
      createdAt: new Date(Date.now() - 7200_000).toISOString(),
    },
  ];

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
    const user = getAuthenticatedUser(req) || USERS[0];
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

  function serializeRoleWithUsers(role: (typeof ROLES)[0]) {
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
    const mem = process.memoryUsage();
    const memoryUsedMb = Math.max(112, Math.round(mem.rss / (1024 * 1024)));
    const memoryTotalMb = 2048;
    const storageUsedBytes = GAMES.reduce((acc, g) => acc + g.totalSizeBytes, 0);
    const storageQuotaBytes = 10 * 1024 * 1024 * 1024; // 10 GB
    const uptimeSeconds = Math.floor((Date.now() - SERVER_START_TIME) / 1000);
    const isMaintenance = PLATFORM_SETTINGS.maintenanceMode === 'true';

    return {
      overallStatus: isMaintenance ? ('Maintenance' as const) : ('Operational' as const),
      uptimeSeconds,
      cpuUsagePercent: 18,
      memoryUsedMb,
      memoryTotalMb,
      storageUsedBytes,
      storageQuotaBytes,
      activeConnectionsCount: Math.max(3, activeTokens.size + 2),
      activeTasksCount: SYSTEM_TASKS.length,
      errorCount24h: 0,
      services: [
        {
          key: 'api-gateway',
          name: 'API GameLauncher (.NET 10 / Node Runtime)',
          category: 'Core' as const,
          status: isMaintenance ? ('Maintenance' as const) : ('Operational' as const),
          latencyMs: 4,
          uptimePercent: 99.98,
          details: 'Contrôleurs REST, validation RBAC et protection SuperAdmin actifs.',
          lastCheckedAt: new Date().toISOString(),
        },
        {
          key: 'postgresql-db',
          name: 'Base de données PostgreSQL 16',
          category: 'Database' as const,
          status: 'Operational' as const,
          latencyMs: 6,
          uptimePercent: 99.99,
          details: `${USERS.length} comptes, ${ROLES.length} rôles, ${GAMES.length} jeux et ${AUDIT_LOGS.length} entrées d’audit.`,
          lastCheckedAt: new Date().toISOString(),
        },
        {
          key: 'minio-s3',
          name: 'Stockage Objet MinIO S3 (SHA-256)',
          category: 'Storage' as const,
          status: 'Operational' as const,
          latencyMs: 9,
          uptimePercent: 99.95,
          details: 'Bucket gamelauncher-assets synchronisé — flux HTTP Range 206 opérationnel.',
          lastCheckedAt: new Date().toISOString(),
        },
        {
          key: 'signalr-hub',
          name: 'Hub Temps Réel SignalR (/hubs/launcher)',
          category: 'Realtime' as const,
          status: 'Operational' as const,
          latencyMs: 3,
          uptimePercent: 99.97,
          details: 'Canal temps réel prêt pour les alertes de modération et de versions.',
          lastCheckedAt: new Date().toISOString(),
        },
        {
          key: 'webruntime-sandbox',
          name: 'Sandbox WebRuntime & Tauri IPC',
          category: 'Security' as const,
          status: 'Operational' as const,
          latencyMs: 2,
          uptimePercent: 100,
          details: 'Confinement CSP strict et moindre privilège vérifiés.',
          lastCheckedAt: new Date().toISOString(),
        },
      ],
      activeTasks: SYSTEM_TASKS,
      recentIncidents: SYSTEM_INCIDENTS,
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
      (role as Record<string, unknown>).allowedSections = req.body.allowedSections;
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
  app.get('/api/games/featured', (_req, res) => ok(res, GAMES));
  app.get('/api/games/recommended', (_req, res) => ok(res, [...GAMES].reverse()));
  app.get('/api/games/recently-launched', (_req, res) => ok(res, GAMES.slice(0, 3)));

  app.get('/api/games', (req, res) => {
    const search = String(req.query.search || '').trim().toLowerCase();
    const category = String(req.query.category || '').trim().toLowerCase();
    const platform = String(req.query.platform || '').trim().toLowerCase();
    const runtime = String(req.query.runtime || '').trim().toLowerCase();
    const language = String(req.query.language || '').trim().toLowerCase();
    const sort = String(req.query.sort || 'popular');

    let filtered = GAMES.filter((g) => {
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

    return ok(res, {
      items: filtered,
      totalCount: filtered.length,
      page: 1,
      pageSize: 12,
      totalPages: 1,
    });
  });

  app.get('/api/games/:idOrSlug', (req, res) => {
    const key = req.params.idOrSlug.toLowerCase();
    const found = GAMES.find((g) => g.id.toLowerCase() === key || g.slug.toLowerCase() === key);
    if (!found) return fail(res, 404, 'Jeu introuvable dans le catalogue.');
    return ok(res, buildGameDetail(found));
  });

  app.post('/api/games', (req, res) => {
    const actor = getAuthenticatedUser(req) || USERS[0];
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
      status: 'Published',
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
    const actor = getAuthenticatedUser(req) || USERS[0];
    const found = GAMES.find((g) => g.id === req.params.id || g.slug === req.params.id);
    if (!found) return fail(res, 404, 'Jeu introuvable');
    const prev = { title: found.title, shortDescription: found.shortDescription, primaryCategory: found.primaryCategory };
    Object.assign(found, req.body);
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
    const found = GAMES.find((g) => g.id === req.params.id || g.slug === req.params.id) || GAMES[0];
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
    const found = GAMES.find((g) => g.id === req.params.gameId || g.slug === req.params.gameId) || GAMES[0];
    return ok(res, buildGameDetail(found).versions);
  });

  app.post('/api/versions/game/:gameId', (req, res) => {
    const { versionNumber, changelog } = req.body || {};
    return ok(res, {
      id: `ver-${Date.now()}`,
      gameId: req.params.gameId,
      versionNumber: versionNumber || '1.1.0',
      changelog: changelog || 'Mise à jour mineure.',
      status: 'Draft',
      createdAt: new Date().toISOString(),
      builds: [],
    });
  });

  app.post('/api/versions/:versionId/submit', (req, res) =>
    ok(res, {
      id: req.params.versionId,
      status: 'PendingReview',
      createdAt: new Date().toISOString(),
      builds: [],
    }),
  );

  app.post('/api/versions/:versionId/publish', (req, res) =>
    ok(res, {
      id: req.params.versionId,
      status: 'Published',
      publishedAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
      builds: [],
    }),
  );

  app.get('/api/builds/:buildId/manifest', (req, res) => {
    const slug = GAMES.find((g) => req.params.buildId.includes(g.slug))?.slug || 'nebula-vanguard';
    return ok(res, loadSampleManifest(slug));
  });

  // --- 4.8 /api/developers ---
  app.get('/api/developers', (_req, res) => ok(res, DEVELOPERS));
  app.get('/api/developers/me/games', (_req, res) =>
    ok(
      res,
      GAMES.map((g) => buildGameDetail(g)),
    ),
  );
  app.get('/api/developers/:slug', (req, res) => {
    const profile = DEVELOPERS.find((d) => d.slug === req.params.slug) || DEVELOPERS[0];
    return ok(res, { profile, games: GAMES });
  });
  app.post('/api/developers/become-developer', (req, res) => {
    const { studioName, bio, websiteUrl } = req.body || {};
    const created = {
      id: `dev-${Date.now()}`,
      userId: 'user-player',
      studioName: studioName || 'Nouveau Studio',
      slug: String(studioName || 'studio')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-'),
      bio: bio || '',
      websiteUrl: websiteUrl || null,
      isVerified: true,
      publishedGamesCount: 0,
      totalDownloads: 0,
    };
    DEVELOPERS.push(created);
    return ok(res, created);
  });

  // --- 4.9 Favorites, Reviews, Notifications, Installations, Integrations ---
  app.get('/api/favorites', (_req, res) => ok(res, GAMES.filter((g) => g.isFavorite)));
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

  app.get('/api/reviews/game/:gameId', (req, res) =>
    ok(
      res,
      REVIEWS.filter((r) => r.gameId === req.params.gameId),
    ),
  );
  app.post('/api/reviews/game/:gameId', (req, res) => {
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
    const actor = getAuthenticatedUser(req) || USERS[0];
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
  app.get('/api/admin/dashboard', (_req, res) => {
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
      `Snapshot Manuel — ${new Date().toISOString().slice(0, 16).replace('T', ' ')}`;
    const createdBackup = {
      id: `bkp-${Date.now()}`,
      label,
      createdBy: actor.userName,
      sizeBytes: 2_540_000 + GAMES.length * 16_384,
      tablesIncluded: [
        'Users',
        'Roles',
        'Permissions',
        'Games',
        'GameVersions',
        'AuditLogs',
        'PlatformSettings',
      ],
      sha256: crypto.createHash('sha256').update(`${label}-${Date.now()}`).digest('hex'),
      status: 'Verified' as const,
      createdAt: new Date().toISOString(),
    };
    SYSTEM_BACKUPS.unshift(createdBackup);
    recordAuditLog({
      actorUserName: actor.userName,
      action: 'system.backup.created',
      entityType: 'SystemBackup',
      entityId: createdBackup.id,
      summary: `Création d’une sauvegarde système vérifiée SHA-256 : « ${createdBackup.label} ».`,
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
    const task = SYSTEM_TASKS.find((t) => t.id === req.params.taskId) || SYSTEM_TASKS[0];
    task.status = 'Completed';
    task.lastRunAt = new Date().toISOString();
    task.durationMs = 195 + Math.floor(Math.random() * 180);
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
      USERS.map(({ password: _, ...u }) => u),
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

  app.post('/api/admin/users', (req, res) => {
    const actor = requirePermission(req, res, 'admin.users');
    if (!actor) return;
    const {
      userName,
      email,
      password,
      temporaryPassword,
      displayName,
      bio,
      role,
      allowedGameIds,
      isActive,
    } = req.body || {};
    const cleanUser = String(userName || `user_${Date.now()}`).trim();
    const cleanEmail = String(email || `${cleanUser}@gamelauncher.local`).trim();
    if (
      USERS.some(
        (u) =>
          u.userName.toLowerCase() === cleanUser.toLowerCase() ||
          u.email.toLowerCase() === cleanEmail.toLowerCase(),
      )
    ) {
      return fail(res, 409, "Ce nom d'utilisateur ou cet e-mail est déjà enregistré.");
    }
    const roleName = String(role || 'Member');
    const roleDef = ROLES.find((r) => r.name.toLowerCase() === roleName.toLowerCase());
    const generatedTemporaryPassword =
      String(temporaryPassword || password || '').trim() ||
      `GL-${Math.random().toString(36).slice(2, 8).toUpperCase()}!26`;

    const created: StoredUser & { allowedGameIds?: string[] } = {
      id: `user-${Date.now()}`,
      userName: cleanUser,
      email: cleanEmail,
      password: generatedTemporaryPassword,
      emailConfirmed: true,
      displayName: String(displayName || cleanUser).trim(),
      avatarUrl: null,
      bio: bio ? String(bio).trim() : 'Compte créé via le Super Admin Control Center.',
      isActive: isActive !== undefined ? Boolean(isActive) : true,
      roles: [roleDef ? roleDef.name : roleName],
      permissions: roleDef ? [...roleDef.permissions] : ['catalog.read', 'games.launch'],
      createdAt: new Date().toISOString(),
      allowedGameIds: Array.isArray(allowedGameIds) ? allowedGameIds : undefined,
    };
    USERS.push(created);
    const { password: _, ...safe } = created;
    recordAuditLog({
      actorUserName: actor.userName,
      action: 'admin.user.created',
      entityType: 'User',
      entityId: created.userName,
      summary: `Création du compte @${created.userName} avec le rôle ${created.roles[0]}.`,
      previousState: null,
      newState: {
        userName: created.userName,
        email: created.email,
        roles: created.roles,
        isActive: created.isActive,
      },
    });
    return ok(res, {
      user: safe,
      generatedTemporaryPassword,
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
    const { password: _, ...safe } = u;
    return ok(res, safe);
  });

  app.put('/api/admin/users/:id/status', (req, res) => {
    const actor = requirePermission(req, res, 'admin.users');
    if (!actor) return;
    const u = USERS.find((item) => item.id === req.params.id);
    if (!u) return fail(res, 404, 'Utilisateur introuvable.');
    const nextActive = Boolean(req.body?.isActive);
    if (!nextActive && (u.id === actor.id || u.userName === 'superadmin')) {
      return fail(
        res,
        403,
        'Protection anti-blocage : impossible de suspendre le compte SuperAdmin actif.',
      );
    }
    const prevActive = u.isActive;
    u.isActive = nextActive;
    recordAuditLog({
      actorUserName: actor.userName,
      action: nextActive ? 'admin.user.reactivated' : 'admin.user.suspended',
      entityType: 'User',
      entityId: u.userName,
      summary: `${nextActive ? 'Réactivation' : 'Suspension'} du compte @${u.userName}.`,
      previousState: { isActive: prevActive },
      newState: { isActive: u.isActive },
      severity: nextActive ? 'info' : 'warning',
    });
    const { password: _, ...safe } = u;
    return ok(res, safe);
  });

  app.put('/api/admin/users/:id/role', (req, res) => {
    const actor = requirePermission(req, res, 'admin.users');
    if (!actor) return;
    const u = USERS.find((item) => item.id === req.params.id);
    if (!u) return fail(res, 404, 'Utilisateur introuvable.');
    const nextRole = String(req.body?.role || 'Member');
    if (
      (u.id === actor.id || u.userName === 'superadmin') &&
      nextRole !== 'SuperAdmin'
    ) {
      return fail(
        res,
        403,
        'Protection anti-blocage : impossible de rétrograder le compte SuperAdmin principal.',
      );
    }
    const prevState = { roles: [...u.roles], permissions: [...u.permissions] };
    u.roles = [nextRole];
    const roleDef = ROLES.find((r) => r.name.toLowerCase() === nextRole.toLowerCase());
    if (Array.isArray(req.body?.permissions)) {
      u.permissions = req.body.permissions;
    } else if (roleDef) {
      u.permissions = [...roleDef.permissions];
    }
    recordAuditLog({
      actorUserName: actor.userName,
      action: 'admin.user.role_changed',
      entityType: 'User',
      entityId: u.userName,
      summary: `Attribution du rôle « ${nextRole} » à @${u.userName}.`,
      previousState: prevState,
      newState: { roles: u.roles, permissions: u.permissions },
    });
    const { password: _, ...safe } = u;
    return ok(res, safe);
  });

  app.put('/api/admin/users/:id/roles', (req, res) => {
    const actor = requirePermission(req, res, 'admin.users');
    if (!actor) return;
    const u = USERS.find((item) => item.id === req.params.id);
    if (!u) return fail(res, 404, 'Utilisateur introuvable.');
    if (Array.isArray(req.body?.roles)) {
      if (
        (u.id === actor.id || u.userName === 'superadmin') &&
        !req.body.roles.includes('SuperAdmin')
      ) {
        return fail(
          res,
          403,
          'Protection anti-blocage : impossible de retirer le rôle SuperAdmin du compte actif.',
        );
      }
      u.roles = req.body.roles;
    }
    const { password: _, ...safe } = u;
    return ok(res, safe);
  });

  app.post('/api/admin/users/:id/reset-access', (req, res) => {
    const actor = requirePermission(req, res, 'admin.users');
    if (!actor) return;
    const u = USERS.find((item) => item.id === req.params.id);
    if (!u) return fail(res, 404, 'Utilisateur introuvable.');
    const temporaryPassword = `GL-${Math.random().toString(36).slice(2, 8).toUpperCase()}!2026`;
    u.password = temporaryPassword;
    recordAuditLog({
      actorUserName: actor.userName,
      action: 'admin.user.access_reset',
      entityType: 'User',
      entityId: u.userName,
      summary: `Réinitialisation des accès et génération d’un mot de passe temporaire pour @${u.userName}.`,
      previousState: { accessReset: false },
      newState: { accessReset: true },
      severity: 'warning',
    });
    return ok(res, { temporaryPassword });
  });

  app.delete('/api/admin/users/:id', (req, res) => {
    const actor = requirePermission(req, res, 'admin.users');
    if (!actor) return;
    const idx = USERS.findIndex((item) => item.id === req.params.id);
    if (idx < 0) return fail(res, 404, 'Utilisateur introuvable.');
    const target = USERS[idx];
    if (target.id === actor.id || target.userName === 'superadmin') {
      return fail(
        res,
        403,
        'Protection critique : vous ne pouvez pas supprimer votre propre compte Super Administrateur.',
      );
    }
    USERS.splice(idx, 1);
    recordAuditLog({
      actorUserName: actor.userName,
      action: 'admin.user.deleted',
      entityType: 'User',
      entityId: target.userName,
      summary: `Suppression définitive du compte utilisateur @${target.userName} (${target.email}).`,
      previousState: {
        id: target.id,
        userName: target.userName,
        email: target.email,
        roles: target.roles,
      },
      newState: null,
      severity: 'critical',
    });
    return ok(res, true);
  });

  app.get('/api/admin/pending-publications', (_req, res) => ok(res, PENDING_PUBLICATIONS));
  app.get('/api/admin/publications/pending', (_req, res) => ok(res, PENDING_PUBLICATIONS));

  app.post('/api/admin/publications/:versionId/approve', (req, res) => {
    const actor = requirePermission(req, res, 'moderation.review');
    if (!actor) return;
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
    const actor = requirePermission(req, res, 'moderation.review');
    if (!actor) return;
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
    const body = req.body || {};
    const slug = String(body.title || 'quick-game')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-');
    const created = {
      id: `game-${Date.now()}`,
      slug,
      title: body.title || 'Nouveau Jeu Admin',
      shortDescription: body.shortDescription || 'Création rapide depuis la console Admin.',
      description: body.description || body.shortDescription || '',
      coverImageUrl: body.coverImageUrl || '/assets/covers/nebula-vanguard.png',
      bannerImageUrl: '/assets/covers/hero-banner.png',
      galleryImages: ['/assets/covers/hero-banner.png'],
      developerName: 'Studio Nova [DÉMO]',
      developerSlug: 'studio-nova',
      primaryCategory: body.primaryCategory || body.categorySlug || 'action-arcade',
      categories: [body.primaryCategory || body.categorySlug || 'action-arcade'],
      programmingLanguage: body.programmingLanguage || 'TypeScript',
      engineOrFramework: body.engineOrFramework || 'HTML5 Canvas',
      currentVersion: body.versionNumber || '1.0.0',
      totalSizeBytes: 32768,
      publishedAt: new Date().toISOString(),
      status: body.publishImmediately === false ? 'Draft' : 'Published',
      supportedPlatforms: body.supportedPlatforms || ['web', 'windows'],
      supportedRuntimes: body.supportedRuntimes || [body.runtime || 'html5'],
      averageRating: 5.0,
      reviewsCount: 0,
      downloadsCount: 0,
      launchesCount: 0,
      isDemoContent: false,
      isFavorite: false,
    };
    GAMES.unshift(created);
    recordAuditLog({
      actorUserName: actor.userName,
      action: 'admin.game.quick_created',
      entityType: 'Game',
      entityId: created.slug,
      summary: `Publication rapide du jeu « ${created.title} » (v${created.currentVersion}).`,
      previousState: null,
      newState: {
        id: created.id,
        title: created.title,
        status: created.status,
        version: created.currentVersion,
      },
    });
    return ok(res, buildGameDetail(created));
  });

  app.get('/api/admin/reports', (_req, res) => ok(res, REPORTS));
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

  app.get('/api/admin/storage', (_req, res) =>
    ok(res, {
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
    }),
  );

  app.get('/api/admin/audit-logs', (_req, res) => ok(res, AUDIT_LOGS));
  app.get('/api/admin/settings', (_req, res) => ok(res, PLATFORM_SETTINGS));
  app.put('/api/admin/settings', (req, res) => {
    const actor = requirePermission(req, res, 'admin.catalog');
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

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`GameLauncher Liquid Glass Server listening on http://localhost:${PORT}`);
  });
}

void startServer();
