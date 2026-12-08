/**
 * GameLauncher — Platform Router
 *
 * Routes opérationnelles (Express) pour l'authentification sécurisée,
 * le Super Admin unique, les rôles, les studios et le workflow de publication.
 * Toutes les permissions sont contrôlées côté serveur.
 */
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { Express, Request, Response } from 'express';
import express from 'express';
import {
  MAX_FILE_BYTES,
  PUBLICATION_STATUSES,
  RESERVED_SUPER_ADMIN_USERNAME,
  STUDIO_ROLES,
  SUPER_ADMIN_ROLE,
  canTransition,
  hashPassword,
  isHttpUrl,
  newId,
  platformStore,
  publicUser,
  sha256,
  slugify,
  toSafeUser,
  verifyPassword,
  type PlatformStore,
  type ProjectFile,
  type PublicationStatus,
  type StoredUser,
  type StudioProject,
  type StudioRecord,
  type StudioRole,
  type ProjectVersion,
} from './platformStore';
import type { GameDetailDto, GameSummaryDto } from '../../shared/contracts';

export interface PlatformRouterOptions {
  app: Express;
  store?: PlatformStore;
  getPlatformSettings?: () => Record<string, string>;
}

type Authed = { user: StoredUser; sessionId: string };

const REGISTER_RATE = new Map<string, number[]>();

function ok<T>(res: Response, data: T, message?: string) {
  return res.json({ success: true, data, message });
}

function fail(res: Response, status: number, message: string, code?: string) {
  return res.status(status).json({ success: false, message, errors: [message], code });
}

function clientIp(req: Request): string {
  return (req.ip || req.socket?.remoteAddress || '127.0.0.1').replace(/^::ffff:/, '');
}

function str(value: unknown, max = 5000): string {
  return typeof value === 'string' ? value.slice(0, max) : '';
}

function num(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

function arr<T = unknown>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

function semverLike(value: string): boolean {
  return /^v?\d+(\.\d+){1,3}([-+][0-9A-Za-z.-]+)?$/.test(value.trim());
}

const ALLOWED_UPLOAD_EXTENSIONS = new Set([
  '.zip', '.7z', '.tar', '.gz', '.tgz', '.exe', '.msi', '.dll', '.pck', '.apk', '.jar', '.wasm',
  '.html', '.htm', '.js', '.mjs', '.css', '.json', '.map', '.png', '.jpg', '.jpeg', '.webp',
  '.gif', '.svg', '.mp4', '.webm', '.ogg', '.mp3', '.wav', '.glb', '.gltf', '.unity3d',
  '.txt', '.pdf', '.woff', '.woff2', '.ttf', '.otf',
]);

const BLOCKED_UPLOAD_EXTENSIONS = new Set([
  '.bat', '.cmd', '.ps1', '.psm1', '.vbs', '.vbe', '.scr', '.lnk', '.hta', '.php', '.phtml',
  '.cgi', '.pl', '.sh', '.bash', '.reg', '.url', '.jsp', '.asp', '.aspx',
]);

const EXECUTABLE_EXTENSIONS = new Set(['.exe', '.msi', '.dll', '.apk', '.jar', '.wasm']);

const SUSPICIOUS_PATTERNS: Array<{ label: string; pattern: RegExp }> = [
  { label: 'php-tag', pattern: /<\?php/i },
  { label: 'powershell-encoded', pattern: /powershell(\.exe)?\s+-(enc|encodedcommand)/i },
  { label: 'shell-reverse', pattern: /\/dev\/tcp\//i },
  { label: 'eval-obfuscation', pattern: /eval\s*\(\s*atob\s*\(/i },
];

function extensionOf(name: string): string {
  return path.extname(name).toLowerCase();
}

function detectMagic(buf: Buffer, ext: string): boolean {
  if (buf.length < 4) return false;
  const hex = buf.subarray(0, 8).toString('hex');
  if (ext === '.zip' || ext === '.jar' || ext === '.apk' || ext === '.unity3d') {
    return hex.startsWith('504b0304') || hex.startsWith('504b0506');
  }
  if (ext === '.7z') return hex.startsWith('377abcaf271c');
  if (ext === '.gz' || ext === '.tgz') return hex.startsWith('1f8b');
  if (ext === '.exe' || ext === '.dll' || ext === '.msi') return hex.startsWith('4d5a');
  if (ext === '.png') return hex.startsWith('89504e47');
  if (ext === '.jpg' || ext === '.jpeg') return hex.startsWith('ffd8ff');
  if (ext === '.gif') return buf.subarray(0, 6).toString('ascii').startsWith('GIF8');
  if (ext === '.webp') return buf.subarray(0, 4).toString('ascii') === 'RIFF';
  if (ext === '.pdf') return buf.subarray(0, 4).toString('ascii') === '%PDF';
  if (ext === '.wasm') return hex.startsWith('0061736d');
  // Formats texte : vérification de décodabilité plutôt que signature.
  if (['.html', '.htm', '.js', '.mjs', '.css', '.json', '.txt', '.svg', '.map'].includes(ext)) {
    const sample = buf.subarray(0, 512).toString('utf8');
    return !sample.includes('\u0000');
  }
  return true;
}

function fileKind(ext: string): ProjectFile['kind'] {
  if (['.zip', '.7z', '.tar', '.gz', '.tgz'].includes(ext)) return 'archive';
  if (['.html', '.htm', '.js', '.mjs', '.css'].includes(ext)) return 'web-bundle';
  if (['.exe', '.dll', '.jar', '.apk', '.wasm'].includes(ext)) return 'executable';
  if (['.msi'].includes(ext)) return 'installer';
  if (['.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg'].includes(ext)) return 'image';
  return 'other';
}

interface ChecklistItem {
  key: string;
  label: string;
  ok: boolean;
  hint: string;
}

function isWebOnly(project: StudioProject, platforms: StudioProject['platforms'] = project.platforms): boolean {
  return platforms.length === 1 && platforms[0] === 'web';
}

function projectChecklist(project: StudioProject): ChecklistItem[] {
  const currentVersion = project.versions.find((v) => v.id === project.currentVersionId);
  const hasFiles = (currentVersion?.files.length ?? 0) > 0;
  const web = isWebOnly(project);
  return [
    {
      key: 'title',
      label: 'Nom du jeu',
      ok: project.title.trim().length >= 3,
      hint: '3 caractères minimum.',
    },
    {
      key: 'shortDescription',
      label: 'Description courte',
      ok: project.shortDescription.trim().length >= 20,
      hint: '20 caractères minimum pour la fiche publique.',
    },
    {
      key: 'description',
      label: 'Description complète',
      ok: project.description.trim().length >= 80,
      hint: '80 caractères minimum.',
    },
    {
      key: 'cover',
      label: 'Image de couverture',
      ok: Boolean(project.coverImageUrl && project.coverImageUrl.trim()),
      hint: 'Une couverture est requise pour le catalogue.',
    },
    {
      key: 'logo',
      label: 'Logo du jeu',
      ok: Boolean(project.logoUrl && project.logoUrl.trim()),
      hint: 'Format carré recommandé (512×512).',
    },
    {
      key: 'category',
      label: 'Catégorie et genre',
      ok: Boolean(project.categorySlug && project.genre),
      hint: 'Sélectionnez une catégorie et un genre.',
    },
    {
      key: 'platforms',
      label: 'Plateformes compatibles',
      ok: project.platforms.length > 0,
      hint: 'Au moins une plateforme.',
    },
    {
      key: 'screenshots',
      label: 'Captures d’écran',
      ok: project.screenshots.length >= 2,
      hint: 'Au moins deux captures publiques.',
    },
    {
      key: 'version',
      label: 'Numéro de version',
      ok: Boolean(currentVersion && semverLike(currentVersion.versionNumber)),
      hint: 'Format 1.0.0.',
    },
    {
      key: 'files',
      label: 'Fichiers du jeu',
      ok: web ? hasFiles || Boolean(project.webLaunchUrl) : hasFiles,
      hint: web
        ? 'Téléversez un bundle web ou renseignez une URL de lancement.'
        : 'Téléversez au moins une archive ou un exécutable.',
    },
    {
      key: 'requirements',
      label: 'Configuration minimale',
      ok: web || project.minRequirements.trim().length >= 10,
      hint: web ? 'Non requis pour un jeu web.' : 'Décrivez la configuration minimale.',
    },
    {
      key: 'instructions',
      label: 'Instructions d’installation',
      ok: web || project.installInstructions.trim().length >= 10,
      hint: web ? 'Non requis pour un jeu web.' : 'Indiquez les étapes d’installation.',
    },
  ];
}

function publicPresentation(project: StudioProject) {
  const snapshot = project.publishedSnapshot;
  return snapshot ?? project;
}

/** Empreinte du dossier examiné : métadonnées publiques + fichiers de la version. */
function reviewSnapshotHash(project: StudioProject, version: ProjectVersion): string {
  const pub = project;
  return sha256(
    JSON.stringify({
      title: pub.title,
      shortDescription: pub.shortDescription,
      description: pub.description,
      logoUrl: pub.logoUrl,
      coverImageUrl: pub.coverImageUrl,
      screenshots: pub.screenshots,
      trailerUrl: pub.trailerUrl,
      genre: pub.genre,
      categorySlug: pub.categorySlug,
      technologies: pub.technologies,
      platforms: pub.platforms,
      minRequirements: pub.minRequirements,
      webLaunchUrl: pub.webLaunchUrl,
      installInstructions: pub.installInstructions,
      dependencies: pub.dependencies,
      usefulLinks: pub.usefulLinks,
      versionNumber: version.versionNumber,
      changelog: version.changelog,
      files: version.files.map((f) => ({
        id: f.id,
        name: f.name,
        sizeBytes: f.sizeBytes,
        sha256: f.sha256,
        platform: f.platform,
        runtime: f.runtime,
        entryPoint: f.entryPoint,
      })),
    }),
  );
}

function toGameSummary(project: StudioProject, studio: StudioRecord | undefined) {
  const version = project.versions.find((v) => v.id === project.publishedVersionId);
  const files = version?.files ?? [];
  const pub = publicPresentation(project);
  return {
    id: project.id,
    slug: project.slug,
    title: pub.title,
    shortDescription: pub.shortDescription,
    coverImageUrl: pub.coverImageUrl || '/assets/covers/hero-banner.png',
    bannerImageUrl: pub.coverImageUrl || '/assets/covers/hero-banner.png',
    developerName: studio?.name ?? 'Studio indépendant',
    developerSlug: studio?.slug ?? 'studio',
    primaryCategory: pub.categorySlug,
    categories: [pub.categorySlug, pub.genre].filter(Boolean),
    programmingLanguage: pub.technologies[0] ?? 'Multi-plateforme',
    engineOrFramework: pub.technologies.join(', ') || 'Multi-plateforme',
    currentVersion: version?.versionNumber ?? project.versions[0]?.versionNumber ?? '1.0.0',
    totalSizeBytes: files.reduce((acc, f) => acc + f.sizeBytes, 0),
    publishedAt: version?.reviewedAt ?? project.updatedAt,
    status: 'Published',
    supportedPlatforms: pub.platforms,
    supportedRuntimes: Array.from(new Set(files.map((f) => f.runtime))).filter(Boolean),
    averageRating: 0,
    reviewsCount: 0,
    downloadsCount: 0,
    launchesCount: 0,
    isDemoContent: false,
    isFavorite: false,
  };
}

function toGameDetail(project: StudioProject, studio: StudioRecord | undefined) {
  const summary = toGameSummary(project, studio);
  const versions = project.versions
    .filter((v) => v.id === project.publishedVersionId)
    .map((v) => ({
      id: v.id,
      gameId: project.id,
      versionNumber: v.versionNumber,
      changelog: v.changelog,
      status: v.status,
      moderationNotes: v.reviewNote,
      publishedAt: v.reviewedAt ?? v.createdAt,
      createdAt: v.createdAt,
      manifest: null,
      builds: v.files.map((f) => ({
        id: f.id,
        versionId: v.id,
        platform: f.platform,
        architecture: f.architecture,
        runtime: f.runtime,
        entryPoint: f.entryPoint,
        fileName: f.name,
        sizeBytes: f.sizeBytes,
        sha256: f.sha256,
        downloadUrl: `/api/builds/project-file/${f.id}/download`,
        webPlayEntryUrl: project.webLaunchUrl,
        createdAt: f.uploadedAt,
      })),
    }));

  const publishedVersion = project.versions.find((v) => v.id === project.publishedVersionId);
  const firstWebFile = publishedVersion?.files.find((f) => f.kind === 'web-bundle');
  const canPlayInWeb = Boolean(project.webLaunchUrl || (isWebOnly(project) && firstWebFile));

  const pub = publicPresentation(project);
  return {
    ...summary,
    description: pub.description,
    galleryImages: pub.screenshots,
    versions,
    latestManifest: null,
    minRequirements: pub.minRequirements,
    installInstructions: pub.installInstructions,
    dependencies: pub.dependencies,
    usefulLinks: pub.usefulLinks,
    trailerUrl: pub.trailerUrl,
    launchConfig: {
      canPlayInWeb,
      webLaunchUrl: pub.webLaunchUrl,
      requiresDesktopForNative: !isWebOnly(project, pub.platforms),
      availableTargets: (publishedVersion?.files ?? []).map((f) => ({
        buildId: f.id,
        platform: f.platform,
        architecture: f.architecture,
        runtime: f.runtime,
        entryPoint: f.entryPoint,
        sizeBytes: f.sizeBytes,
        sha256: f.sha256,
        downloadUrl: `/api/builds/project-file/${f.id}/download`,
      })),
    },
  };
}

/** Visible publiquement dès qu'une version a été publiée, même si une mise à jour est en revue. */
export function isPubliclyVisible(project: StudioProject): boolean {
  return Boolean(project.publishedVersionId) && !['Suspended', 'Archived'].includes(project.status);
}

function studioPublic(studio: StudioRecord, store: PlatformStore) {
  const projects = store.projects.filter(
    (p) => p.studioId === studio.id && isPubliclyVisible(p),
  );
  const members = studio.isPublicMembers
    ? studio.members.map((m) => {
        const user = store.findUserById(m.userId);
        return {
          userId: m.userId,
          userName: user?.userName ?? 'inconnu',
          displayName: user?.displayName ?? 'Membre',
          avatarUrl: user?.avatarUrl ?? null,
          role: m.role,
        };
      })
    : [];
  return {
    id: studio.id,
    slug: studio.slug,
    name: studio.name,
    description: studio.description,
    presentation: studio.presentation,
    logoUrl: studio.logoUrl,
    bannerUrl: studio.bannerUrl,
    websiteUrl: studio.websiteUrl,
    links: studio.links,
    news: studio.news,
    isPublicMembers: studio.isPublicMembers,
    members,
    membersCount: studio.members.length,
    projects: projects.map((p) => toGameSummary(p, studio)),
    createdAt: studio.createdAt,
  };
}

function projectManageView(project: StudioProject, studio: StudioRecord | undefined) {
  const checklist = projectChecklist(project);
  return {
    ...project,
    studioName: studio?.name ?? '',
    studioSlug: studio?.slug ?? '',
    checklist,
    missingCount: checklist.filter((c) => !c.ok).length,
  };
}

/* -------------------------------------------------------------------------- */
/* Métriques réelles de l'écosystème                                          */
/* -------------------------------------------------------------------------- */

interface EcosystemMetrics {
  downloads: number;
  launches: number;
  playtimeMinutes: number;
  libraryEntries: number;
  favoriteEntries: number;
  activitySeries: Array<{
    label: string;
    launches: number;
    downloads: number;
    activeUsers: number;
  }>;
}

/**
 * Agrège les fichiers réellement écrits par les joueurs (sessions, téléchargements).
 * Aucun chiffre de démonstration n'est injecté ici.
 */
function collectEcosystemMetrics(store: PlatformStore): EcosystemMetrics {
  const days = 14;
  const buckets = new Map<string, { launches: number; downloads: number; users: Set<string> }>();
  const labels: string[] = [];
  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const date = new Date();
    date.setHours(0, 0, 0, 0);
    date.setDate(date.getDate() - offset);
    const key = date.toISOString().slice(0, 10);
    labels.push(key);
    buckets.set(key, { launches: 0, downloads: 0, users: new Set() });
  }

  let downloads = 0;
  let launches = 0;
  let playtimeSeconds = 0;
  const library = new Set<string>();
  const directory = path.join(store.dataDir, 'ecosystem');
  let files: string[] = [];
  try {
    files = fs.readdirSync(directory).filter((file) => file.endsWith('.json'));
  } catch {
    files = [];
  }

  for (const file of files) {
    try {
      const raw = JSON.parse(fs.readFileSync(path.join(directory, file), 'utf8')) as Record<
        string,
        unknown
      >;
      const userId = String(raw.userId ?? file);
      const sessions = Array.isArray(raw.sessions) ? raw.sessions : [];
      const downloadItems = Array.isArray(raw.downloads) ? raw.downloads : [];
      for (const session of sessions) {
        const value = session as Record<string, unknown>;
        launches += 1;
        playtimeSeconds += Number(value.effectivePlaySeconds ?? 0) || 0;
        if (value.gameId) library.add(`${userId}|${String(value.gameId)}`);
        const startedAt = String(value.startedAt ?? '').slice(0, 10);
        const bucket = buckets.get(startedAt);
        if (bucket) {
          bucket.launches += 1;
          bucket.users.add(userId);
        }
      }
      for (const item of downloadItems) {
        const value = item as Record<string, unknown>;
        downloads += 1;
        if (value.gameId) library.add(`${userId}|${String(value.gameId)}`);
        const startedAt = String(value.startedAt ?? '').slice(0, 10);
        const bucket = buckets.get(startedAt);
        if (bucket) bucket.downloads += 1;
      }
    } catch {
      // Un fichier corrompu est ignoré : il ne doit pas casser le tableau de bord.
    }
  }

  return {
    downloads,
    launches,
    playtimeMinutes: Math.round(playtimeSeconds / 60),
    libraryEntries: library.size,
    favoriteEntries: store.users.reduce(
      (sum, user) => sum + store.getUserFavoriteIds(user.id).length,
      0,
    ),
    activitySeries: labels.map((key) => {
      const bucket = buckets.get(key)!;
      return {
        label: `${key.slice(8, 10)}/${key.slice(5, 7)}`,
        launches: bucket.launches,
        downloads: bucket.downloads,
        activeUsers: bucket.users.size,
      };
    }),
  };
}

/* -------------------------------------------------------------------------- */
/* Router                                                                      */
/* -------------------------------------------------------------------------- */

export function registerPlatformRoutes(options: PlatformRouterOptions) {
  const { app } = options;
  const store = options.store ?? platformStore;
  const getPlatformSettings: () => Record<string, string> =
    options.getPlatformSettings ?? (() => ({}));

  /* ----------------------------- Helpers -------------------------------- */

  function resolveAuth(req: Request): Authed | null {
    const header = req.headers.authorization;
    if (!header || !header.startsWith('Bearer ')) return null;
    const token = header.slice('Bearer '.length).trim();
    const session = store.getSessionByToken(token);
    if (!session) return null;
    const user = store.findUserById(session.userId);
    if (!user || !user.isActive) return null;
    session.lastSeenAt = new Date().toISOString();
    return { user, sessionId: session.id };
  }

  function requireAuth(req: Request, res: Response): Authed | null {
    const auth = resolveAuth(req);
    if (!auth) {
      fail(res, 401, 'Authentification requise.');
      return null;
    }
    return auth;
  }

  function hasPermission(user: StoredUser, permissionKey: string): boolean {
    if (!user.isActive) return false;
    if (user.roles.includes(SUPER_ADMIN_ROLE)) return true;
    return user.permissions.includes(permissionKey);
  }

  function requirePermission(req: Request, res: Response, permissionKey: string): Authed | null {
    const auth = requireAuth(req, res);
    if (!auth) return null;
    if (!hasPermission(auth.user, permissionKey)) {
      fail(res, 403, `Accès refusé : la permission « ${permissionKey} » est requise.`);
      return null;
    }
    return auth;
  }

  function requireSuperAdmin(req: Request, res: Response): Authed | null {
    const auth = requireAuth(req, res);
    if (!auth) return null;
    if (!auth.user.roles.includes(SUPER_ADMIN_ROLE) || !store.isReservedAccount(auth.user)) {
      fail(res, 403, 'Action réservée au Super Admin unique de la plateforme.');
      return null;
    }
    return auth;
  }

  function authResponse(user: StoredUser, sessionId: string) {
    const session = store.sessions.get(sessionId);
    return {
      accessToken: session?.token ?? '',
      refreshToken: session?.refreshToken ?? '',
      expiresAt: session?.expiresAt ?? new Date(Date.now() + 3600_000).toISOString(),
      sessionId,
      user: toSafeUser(user),
    };
  }

  function rateKey(req: Request, scope: string, identifier = '') {
    return `${scope}:${clientIp(req)}:${identifier.toLowerCase()}`;
  }

  /* ------------------------------ Landing ------------------------------- */

  app.get('/api/public/landing', (_req, res) => {
    const published = store.projects.filter((p) => isPubliclyVisible(p));
    const studios = store.studios.filter((s) => s.status === 'Active');
    return ok(res, {
      platform: {
        name: 'GameLauncher',
        tagline: 'Découvrez, jouez et publiez des jeux indépendants.',
        version: '2.0.0 Liquid Glass',
      },
      counts: {
        publishedGames: published.length,
        studios: studios.length,
        players: store.users.filter((u) => u.isActive).length,
      },
      featuredGames: published.slice(0, 6).map((p) =>
        toGameSummary(p, studios.find((s) => s.id === p.studioId)),
      ),
      studios: studios.slice(0, 4).map((s) => ({
        slug: s.slug,
        name: s.name,
        logoUrl: s.logoUrl,
        description: s.description,
        gamesCount: store.projects.filter((p) => p.studioId === s.id && isPubliclyVisible(p)).length,
      })),
      superAdminInitialized: store.superAdminState.initialized,
    });
  });

  app.get('/api/public/games', (req, res) => {
    const search = str(req.query.search, 120).trim().toLowerCase();
    const category = str(req.query.category, 80).trim().toLowerCase();
    const platform = str(req.query.platform, 40).trim().toLowerCase();
    const sort = str(req.query.sort, 20) || 'newest';
    const studios = store.studios;
    let items = store.projects
      .filter((p) => isPubliclyVisible(p))
      .map((p) => toGameSummary(p, studios.find((s) => s.id === p.studioId)));

    if (search) {
      items = items.filter(
        (g) =>
          g.title.toLowerCase().includes(search) ||
          g.shortDescription.toLowerCase().includes(search) ||
          g.developerName.toLowerCase().includes(search),
      );
    }
    if (category) {
      items = items.filter(
        (g) => g.primaryCategory.toLowerCase() === category || g.categories.some((c) => c.toLowerCase() === category),
      );
    }
    if (platform) {
      items = items.filter((g) => g.supportedPlatforms.some((p) => p.toLowerCase() === platform));
    }
    if (sort === 'title') items = [...items].sort((a, b) => a.title.localeCompare(b.title));
    if (sort === 'newest') items = [...items].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));

    const page = Math.max(1, Number(req.query.page) || 1);
    const pageSize = Math.min(48, Math.max(1, Number(req.query.pageSize) || 12));
    return ok(res, {
      items: items.slice((page - 1) * pageSize, page * pageSize),
      totalCount: items.length,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(items.length / pageSize)),
    });
  });

  app.get('/api/public/games/:slug', (req, res) => {
    const key = req.params.slug.toLowerCase();
    const project = store.projects.find((p) => p.slug.toLowerCase() === key);
    if (!project || !isPubliclyVisible(project)) {
      return fail(res, 404, 'Ce jeu n’est pas publié.');
    }
    return ok(res, toGameDetail(project, store.studios.find((s) => s.id === project.studioId)));
  });

  app.get('/api/public/studios', (_req, res) => {
    return ok(
      res,
      store.studios
        .filter((s) => s.status === 'Active')
        .map((s) => studioPublic(s, store)),
    );
  });

  app.get('/api/public/studios/:slug', (req, res) => {
    const studio = store.studios.find(
      (s) => s.slug.toLowerCase() === req.params.slug.toLowerCase() && s.status === 'Active',
    );
    if (!studio) return fail(res, 404, 'Studio introuvable.');
    return ok(res, studioPublic(studio, store));
  });

  /* ------------------------------ Auth ---------------------------------- */

  app.get('/api/auth/superadmin/bootstrap-status', (_req, res) => {
    return ok(res, {
      userName: RESERVED_SUPER_ADMIN_USERNAME,
      initialized: store.superAdminState.initialized,
      initializedAt: store.superAdminState.initializedAt,
      bootstrapRequired: !store.superAdminState.initialized,
    });
  });

  app.post('/api/auth/superadmin/bootstrap', (req, res) => {
    const limit = store.bootstrapLimiter.hit(rateKey(req, 'bootstrap'));
    if (limit.blocked) {
      res.setHeader('Retry-After', String(limit.retryAfterSeconds));
      return fail(res, 429, `Trop de tentatives. Réessayez dans ${limit.retryAfterSeconds}s.`, 'RATE_LIMITED');
    }
    const { bootstrapToken, password, confirmPassword } = req.body || {};
    if (String(password || '') !== String(confirmPassword || '')) {
      return fail(res, 400, 'La confirmation du mot de passe ne correspond pas.', 'PASSWORD_MISMATCH');
    }
    const result = store.bootstrapSuperAdmin(String(bootstrapToken || ''), String(password || ''));
    if (!result.ok) {
      const status = result.code === 'SUPERADMIN_ALREADY_INITIALIZED' ? 409 : 403;
      store.audit({
        actorUserName: RESERVED_SUPER_ADMIN_USERNAME,
        action: 'superadmin.bootstrap.failed',
        entityType: 'User',
        entityId: 'user-kenktra-7003',
        summary: `Échec d’initialisation du Super Admin (${result.code}).`,
        severity: 'warning',
        ipAddress: clientIp(req),
      });
      return fail(res, status, result.error, result.code);
    }
    const session = store.createSession(result.user, {
      deviceName: str(req.headers['user-agent'], 120),
      platform: 'web',
      ipAddress: clientIp(req),
    });
    return ok(res, authResponse(result.user, session.id), 'Super Admin initialisé.');
  });

  app.post('/api/auth/login', (req, res) => {
    const { identifier, password, deviceName, platform } = req.body || {};
    const cleanId = str(identifier, 200).trim();
    if (!cleanId || !str(password, 200)) {
      return fail(res, 400, 'Identifiant et mot de passe requis.', 'MISSING_CREDENTIALS');
    }

    const isReservedLogin = cleanId.toLowerCase() === RESERVED_SUPER_ADMIN_USERNAME.toLowerCase();
    if (isReservedLogin && !store.superAdminState.initialized) {
      return fail(
        res,
        409,
        'Le Super Admin n’est pas encore initialisé. Utilisez la page d’initialisation avec le jeton de déploiement.',
        'SUPERADMIN_BOOTSTRAP_REQUIRED',
      );
    }

    const limitKey = rateKey(req, 'login', cleanId);
    const existing = store.loginLimiter.isBlocked(limitKey);
    if (existing.blocked) {
      res.setHeader('Retry-After', String(existing.retryAfterSeconds));
      return fail(
        res,
        429,
        `Trop de tentatives de connexion. Réessayez dans ${existing.retryAfterSeconds}s.`,
        'RATE_LIMITED',
      );
    }

    const user = store.findUserByIdentifier(cleanId);
    const passwordOk = Boolean(user && verifyPassword(String(password), user.passwordHash));
    if (!user || !passwordOk) {
      store.loginLimiter.hit(limitKey);
      store.audit({
        actorUserName: cleanId.slice(0, 60),
        action: 'auth.login.failed',
        entityType: 'Auth',
        entityId: cleanId.slice(0, 60),
        summary: 'Tentative de connexion refusée.',
        severity: 'warning',
        ipAddress: clientIp(req),
      });
      return fail(res, 401, 'Identifiants invalides.', 'INVALID_CREDENTIALS');
    }
    if (!user.isActive) {
      return fail(res, 403, 'Ce compte est désactivé. Contactez un administrateur.', 'ACCOUNT_DISABLED');
    }

    store.loginLimiter.reset(limitKey);
    const session = store.createSession(user, {
      deviceName: str(deviceName, 120) || str(req.headers['user-agent'], 120),
      platform: str(platform, 40) || 'web',
      ipAddress: clientIp(req),
    });
    store.audit({
      actorUserName: user.userName,
      action: 'auth.login.succeeded',
      entityType: 'Auth',
      entityId: user.id,
      summary: `Connexion réussie (${session.platform}).`,
      ipAddress: clientIp(req),
    });
    return ok(res, authResponse(user, session.id));
  });

  app.post('/api/auth/refresh', (req, res) => {
    const refreshToken = str(req.body?.refreshToken, 300);
    const session = store.getSessionByRefreshToken(refreshToken);
    if (!session) return fail(res, 401, 'Session expirée. Reconnectez-vous.', 'REFRESH_INVALID');
    const user = store.findUserById(session.userId);
    if (!user || !user.isActive) return fail(res, 403, 'Compte indisponible.', 'ACCOUNT_DISABLED');
    store.rotateSession(session);
    return ok(res, authResponse(user, session.id));
  });

  app.post('/api/auth/logout', (req, res) => {
    const auth = resolveAuth(req);
    if (auth) {
      store.revokeSession(auth.sessionId);
      store.audit({
        actorUserName: auth.user.userName,
        action: 'auth.logout',
        entityType: 'Auth',
        entityId: auth.user.id,
        summary: 'Déconnexion de la session courante.',
        ipAddress: clientIp(req),
      });
    }
    return ok(res, true);
  });

  app.get('/api/auth/me', (req, res) => {
    const auth = requireAuth(req, res);
    if (!auth) return undefined;
    return ok(res, toSafeUser(auth.user));
  });

  app.post('/api/auth/change-password', (req, res) => {
    const auth = requireAuth(req, res);
    if (!auth) return undefined;
    const { currentPassword, newPassword } = req.body || {};
    if (!verifyPassword(String(currentPassword || ''), auth.user.passwordHash)) {
      return fail(res, 403, 'Mot de passe actuel incorrect.', 'INVALID_CURRENT_PASSWORD');
    }
    const next = String(newPassword || '');
    if (next.length < 12 || !/[a-z]/.test(next) || !/[A-Z]/.test(next) || !/[0-9]/.test(next)) {
      return fail(
        res,
        400,
        'Le nouveau mot de passe doit contenir au moins 12 caractères, minuscules, majuscules et chiffres.',
        'WEAK_PASSWORD',
      );
    }
    auth.user.passwordHash = hashPassword(next);
    store.revokeAllSessions(auth.user.id, auth.sessionId);
    store.audit({
      actorUserName: auth.user.userName,
      action: 'auth.password.changed',
      entityType: 'User',
      entityId: auth.user.id,
      summary: 'Mot de passe modifié ; autres sessions révoquées.',
      severity: 'warning',
      ipAddress: clientIp(req),
    });
    return ok(res, true, 'Mot de passe mis à jour.');
  });

  app.post('/api/auth/forgot-password', (req, res) => {
    const identifier = str(req.body?.email || req.body?.identifier, 200).trim();
    const limiter = store.loginLimiter.hit(rateKey(req, 'forgot', identifier));
    if (limiter.blocked) {
      return fail(res, 429, 'Trop de demandes. Réessayez plus tard.', 'RATE_LIMITED');
    }
    const user = store.findUserByIdentifier(identifier);
    let devResetToken: string | null = null;
    if (user) {
      const { token, expiresAt } = store.resetPasswordToken(user);
      console.log(
        `[mot-de-passe] Jeton de réinitialisation pour ${user.userName} (expire ${expiresAt}) : ${token}`,
      );
      if (process.env.NODE_ENV !== 'production') devResetToken = token;
    }
    // Réponse volontairement générique : ne révèle pas l'existence du compte.
    return ok(
      res,
      devResetToken ? { resetTokenPreview: devResetToken } : true,
      'Si un compte correspond à cet identifiant, une procédure de récupération a été émise (consultez les logs serveur).',
    );
  });

  app.post('/api/auth/reset-password', (req, res) => {
    const identifier = str(req.body?.email || req.body?.identifier, 200).trim();
    const token = str(req.body?.token, 300).trim();
    const newPassword = String(req.body?.newPassword || '');
    const user = store.findUserByIdentifier(identifier);
    if (!user || !store.consumePasswordResetToken(user, token)) {
      return fail(res, 403, 'Jeton de réinitialisation invalide ou expiré.', 'INVALID_RESET_TOKEN');
    }
    if (newPassword.length < 12 || !/[a-z]/.test(newPassword) || !/[A-Z]/.test(newPassword) || !/[0-9]/.test(newPassword)) {
      return fail(res, 400, 'Mot de passe trop faible (12 caractères, majuscules, minuscules, chiffres).', 'WEAK_PASSWORD');
    }
    user.passwordHash = hashPassword(newPassword);
    store.revokeAllSessions(user.id);
    store.audit({
      actorUserName: user.userName,
      action: 'auth.password.reset',
      entityType: 'User',
      entityId: user.id,
      summary: 'Mot de passe réinitialisé via jeton de récupération.',
      severity: 'warning',
      ipAddress: clientIp(req),
    });
    return ok(res, true, 'Mot de passe réinitialisé.');
  });

  app.get('/api/auth/sessions', (req, res) => {
    const auth = requireAuth(req, res);
    if (!auth) return undefined;
    return ok(res, store.listUserSessions(auth.user.id, auth.sessionId));
  });

  app.delete('/api/auth/sessions/:id', (req, res) => {
    const auth = requireAuth(req, res);
    if (!auth) return undefined;
    const session = store.sessions.get(req.params.id);
    if (!session || session.userId !== auth.user.id) {
      return fail(res, 404, 'Session introuvable.');
    }
    store.revokeSession(session.id);
    return ok(res, true);
  });

  app.post('/api/auth/register', (req, res) => {
    if (getPlatformSettings().allowPublicRegistration === 'false') {
      return fail(
        res,
        403,
        'Les inscriptions publiques sont désactivées par le Super Admin.',
        'REGISTRATION_DISABLED',
      );
    }
    const { userName, email, password, displayName } = req.body || {};
    const cleanUserName = str(userName, 32).trim();
    const cleanEmail = str(email, 160).trim();
    const pwd = String(password || '');
    const key = rateKey(req, 'register');
    const recent = (REGISTER_RATE.get(key) ?? []).filter((t) => Date.now() - t < 3600_000);
    if (recent.length >= 5) {
      return fail(res, 429, 'Trop de créations de comptes depuis cette adresse.', 'RATE_LIMITED');
    }
    if (!/^[A-Za-z0-9_.-]{3,32}$/.test(cleanUserName)) {
      return fail(res, 400, 'Le nom d’utilisateur doit contenir 3 à 32 caractères (lettres, chiffres, . _ -).', 'INVALID_USERNAME');
    }
    if (cleanUserName.toLowerCase() === RESERVED_SUPER_ADMIN_USERNAME.toLowerCase()) {
      return fail(res, 409, 'Ce nom d’utilisateur est réservé.', 'RESERVED_USERNAME');
    }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(cleanEmail)) {
      return fail(res, 400, 'Adresse e-mail invalide.', 'INVALID_EMAIL');
    }
    if (pwd.length < 10 || !/[a-zA-Z]/.test(pwd) || !/[0-9]/.test(pwd)) {
      return fail(res, 400, 'Le mot de passe doit contenir au moins 10 caractères, avec lettres et chiffres.', 'WEAK_PASSWORD');
    }
    const duplicate = store.users.find(
      (u) =>
        u.userName.toLowerCase() === cleanUserName.toLowerCase() ||
        u.email.toLowerCase() === cleanEmail.toLowerCase(),
    );
    if (duplicate) {
      return fail(res, 409, 'Ce nom d’utilisateur ou cette adresse e-mail est déjà utilisé.', 'DUPLICATE_ACCOUNT');
    }
    const memberRole = store.roles.find((r) => r.name === 'Member');
    const user: StoredUser = {
      id: newId('user'),
      userName: cleanUserName,
      email: cleanEmail,
      passwordHash: hashPassword(pwd),
      emailConfirmed: false,
      displayName: str(displayName, 60).trim() || cleanUserName,
      avatarUrl: null,
      bio: 'Membre de la communauté GameLauncher.',
      isActive: true,
      roles: ['Member'],
      permissions: memberRole?.permissions ?? ['catalog.read', 'games.launch', 'games.download', 'reviews.write'],
      createdAt: new Date().toISOString(),
    };
    store.users.push(user);
    recent.push(Date.now());
    REGISTER_RATE.set(key, recent);
    store.save();
    store.audit({
      actorUserName: user.userName,
      action: 'auth.register',
      entityType: 'User',
      entityId: user.id,
      summary: 'Création d’un compte membre.',
      newState: { userName: user.userName, email: user.email },
      ipAddress: clientIp(req),
    });
    const session = store.createSession(user, {
      deviceName: str(req.headers['user-agent'], 120),
      platform: 'web',
      ipAddress: clientIp(req),
    });
    return ok(res, authResponse(user, session.id));
  });

  /* --------------------------- Notifications ---------------------------- */

  app.get('/api/me/notifications', (req, res) => {
    const auth = requireAuth(req, res);
    if (!auth) return undefined;
    const preferences = store.getUserPreferences(auth.user.id);
    if (!preferences.notifications.inApp) return ok(res, []);
    const items = store.notifications
      .filter((n) => n.userId === auth.user.id && n.title !== '__password_reset__')
      .slice(0, 100);
    return ok(res, items);
  });

  app.post('/api/me/notifications/:id/read', (req, res) => {
    const auth = requireAuth(req, res);
    if (!auth) return undefined;
    const notif = store.notifications.find((n) => n.id === req.params.id && n.userId === auth.user.id);
    if (!notif) return fail(res, 404, 'Notification introuvable.');
    notif.read = true;
    store.save();
    return ok(res, true);
  });

  /* ------------------------------- Users -------------------------------- */

  app.put('/api/users/me/profile', (req, res) => {
    const auth = requireAuth(req, res);
    if (!auth) return undefined;
    const { displayName, bio, avatarUrl } = req.body || {};
    if (displayName !== undefined) {
      const next = str(displayName, 60).trim();
      if (next.length < 2) return fail(res, 400, 'Nom d’affichage trop court.');
      auth.user.displayName = next;
    }
    if (bio !== undefined) auth.user.bio = str(bio, 500).trim() || null;
    if (avatarUrl !== undefined) {
      const next = str(avatarUrl, 500).trim();
      if (next && !isHttpUrl(next) && !next.startsWith('/')) {
        return fail(res, 400, 'URL d’avatar invalide.');
      }
      auth.user.avatarUrl = next || null;
    }
    store.save();
    store.audit({
      actorUserName: auth.user.userName,
      action: 'user.profile.updated',
      entityType: 'User',
      entityId: auth.user.id,
      summary: 'Mise à jour du profil public.',
    });
    return ok(res, toSafeUser(auth.user));
  });

  app.get('/api/users/profile/:userName', (req, res) => {
    const target = store.users.find(
      (u) => u.userName.toLowerCase() === req.params.userName.toLowerCase() && u.isActive,
    );
    if (!target) return fail(res, 404, 'Profil introuvable.');
    const studios = store.studios.filter((s) => s.members.some((m) => m.userId === target.id));
    return ok(res, {
      ...publicUser(target),
      joinedAt: target.createdAt,
      studios: studios.map((s) => ({ slug: s.slug, name: s.name, logoUrl: s.logoUrl })),
      developerStudio: studios[0] ? { studioName: studios[0].name, slug: studios[0].slug } : null,
      favoriteGamesCount: 0,
      reviewsCount: 0,
      totalLaunchesCount: 0,
      totalPlayTimeMinutes: 0,
      favoriteGames: [],
    });
  });

  app.post('/api/admin/users', (req, res) => {
    const auth = requirePermission(req, res, 'admin.users');
    if (!auth) return undefined;
    const userName = str(req.body?.userName, 32).trim();
    const email = str(req.body?.email, 160).trim();
    const requestedRole = str(req.body?.role, 40) || 'Member';
    if (!/^[A-Za-z0-9_.-]{3,32}$/.test(userName)) {
      return fail(res, 400, 'Nom d’utilisateur invalide (3 à 32 caractères).');
    }
    if (userName.toLowerCase() === RESERVED_SUPER_ADMIN_USERNAME.toLowerCase()) {
      return fail(res, 403, 'Ce nom d’utilisateur est réservé au Super Admin.', 'RESERVED_USERNAME');
    }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      return fail(res, 400, 'Adresse e-mail invalide.');
    }
    if (store.users.some((u) => u.userName.toLowerCase() === userName.toLowerCase() || u.email.toLowerCase() === email.toLowerCase())) {
      return fail(res, 409, 'Un compte utilise déjà cet identifiant ou cette adresse e-mail.');
    }
    if (!store.roles.some((r) => r.name === requestedRole)) {
      return fail(res, 400, 'Rôle inconnu.');
    }
    const privileged = ['SuperAdmin', 'Administrator', 'Moderator', 'Publication Manager'].includes(requestedRole);
    if (privileged && !auth.user.roles.includes(SUPER_ADMIN_ROLE)) {
      return fail(res, 403, 'Seul le Super Admin peut créer un administrateur.', 'PRIVILEGED_ROLE');
    }
    if (requestedRole === SUPER_ADMIN_ROLE) {
      return fail(res, 403, 'Il ne peut exister qu’un seul Super Admin.', 'SECOND_SUPERADMIN_FORBIDDEN');
    }
    const providedPassword = String(req.body?.password || req.body?.temporaryPassword || '');
    const temporaryPassword =
      providedPassword.length >= 10
        ? providedPassword
        : `GL-${crypto.randomBytes(4).toString('hex')}-${crypto.randomBytes(2).toString('hex')}`;
    const role = store.roles.find((r) => r.name === requestedRole);
    const user: StoredUser = {
      id: newId('user'),
      userName,
      email,
      passwordHash: hashPassword(temporaryPassword),
      emailConfirmed: true,
      displayName: str(req.body?.displayName, 60).trim() || userName,
      avatarUrl: null,
      bio: str(req.body?.bio, 500).trim() || null,
      isActive: req.body?.isActive !== false,
      roles: [requestedRole],
      permissions: role?.permissions ?? [],
      createdAt: new Date().toISOString(),
    };
    store.users.push(user);
    store.save();
    store.audit({
      actorUserName: auth.user.userName,
      action: 'admin.user.created',
      entityType: 'User',
      entityId: user.id,
      summary: `Création du compte ${user.userName} (${requestedRole}).`,
      newState: { userName: user.userName, role: requestedRole },
      severity: 'warning',
    });
    return ok(res, { user: toSafeUser(user), generatedTemporaryPassword: temporaryPassword }, 'Compte créé.');
  });

  app.put('/api/admin/users/:id', (req, res) => {
    const auth = requirePermission(req, res, 'admin.users');
    if (!auth) return undefined;
    const target = store.findUserById(req.params.id);
    if (!target) return fail(res, 404, 'Utilisateur introuvable.');
    if (store.isReservedAccount(target)) {
      return fail(res, 403, 'Le compte Super Admin ne peut pas être modifié par cette route.', 'RESERVED_ACCOUNT');
    }
    if (req.body?.displayName !== undefined) {
      const next = str(req.body.displayName, 60).trim();
      if (next.length < 2) return fail(res, 400, 'Nom d’affichage trop court.');
      target.displayName = next;
    }
    if (req.body?.bio !== undefined) target.bio = str(req.body.bio, 500).trim() || null;
    if (Array.isArray(req.body?.roles)) {
      const roles = arr<string>(req.body.roles).filter((r) => store.roles.some((role) => role.name === r));
      if (roles.length === 0) return fail(res, 400, 'Au moins un rôle est requis.');
      if (roles.includes(SUPER_ADMIN_ROLE)) {
        return fail(res, 403, 'Il ne peut exister qu’un seul Super Admin.', 'SECOND_SUPERADMIN_FORBIDDEN');
      }
      if (
        roles.some((r) =>
          ['SuperAdmin', 'Administrator', 'Moderator', 'Publication Manager'].includes(r),
        ) &&
        !auth.user.roles.includes(SUPER_ADMIN_ROLE)
      ) {
        return fail(
          res,
          403,
          'Seul le Super Admin peut attribuer un rôle administratif privilégié.',
          'PRIVILEGED_ROLE',
        );
      }
      target.roles = roles;
      target.permissions = Array.from(
        new Set(store.roles.filter((r) => roles.includes(r.name)).flatMap((r) => r.permissions)),
      );
    }
    if (typeof req.body?.isActive === 'boolean') {
      if (target.id === auth.user.id && !req.body.isActive) {
        return fail(res, 403, 'Auto-désactivation interdite.');
      }
      target.isActive = req.body.isActive;
      if (!target.isActive) store.revokeAllSessions(target.id);
    }
    store.save();
    store.audit({
      actorUserName: auth.user.userName,
      action: 'admin.user.updated',
      entityType: 'User',
      entityId: target.id,
      summary: `Mise à jour du compte ${target.userName}.`,
      severity: 'warning',
    });
    return ok(res, toSafeUser(target));
  });

  app.put('/api/admin/users/:id/role', (req, res) => {
    const auth = requireAuth(req, res);
    if (!auth) return undefined;
    if (!hasPermission(auth.user, 'admin.users')) return fail(res, 403, 'Permission « admin.users » requise.');
    const target = store.findUserById(req.params.id);
    if (!target) return fail(res, 404, 'Utilisateur introuvable.');
    if (store.isReservedAccount(target)) return fail(res, 403, 'Le Super Admin réservé est protégé.', 'RESERVED_ACCOUNT');
    const roleName = str(req.body?.role, 40);
    if (!store.roles.some((r) => r.name === roleName)) return fail(res, 400, 'Rôle inconnu.');
    if (roleName === SUPER_ADMIN_ROLE) {
      return fail(res, 403, 'Il ne peut exister qu’un seul Super Admin.', 'SECOND_SUPERADMIN_FORBIDDEN');
    }
    if (['Administrator', 'Moderator', 'Publication Manager'].includes(roleName) && !auth.user.roles.includes(SUPER_ADMIN_ROLE)) {
      return fail(res, 403, 'Seul le Super Admin peut nommer un administrateur.', 'PRIVILEGED_ROLE');
    }
    if (target.id === auth.user.id) return fail(res, 403, 'Vous ne pouvez pas modifier votre propre rôle.', 'SELF_ROLE_CHANGE');
    const role = store.roles.find((r) => r.name === roleName)!;
    target.roles = [roleName];
    const extraPermissions = arr<string>(req.body?.permissions).filter((p) =>
      store.permissions.some((perm) => perm.key === p),
    );
    if (extraPermissions.length > 0 && !auth.user.roles.includes(SUPER_ADMIN_ROLE)) {
      return fail(res, 403, 'Seul le Super Admin peut attribuer des permissions individuelles.', 'PRIVILEGED_PERMISSIONS');
    }
    target.permissions = Array.from(new Set([...role.permissions, ...extraPermissions]));
    store.revokeAllSessions(target.id);
    store.save();
    store.audit({
      actorUserName: auth.user.userName,
      action: 'admin.user.role.updated',
      entityType: 'User',
      entityId: target.id,
      summary: `${target.userName} a désormais le rôle ${roleName}.`,
      newState: { roles: target.roles, permissions: target.permissions },
      severity: 'warning',
    });
    return ok(res, toSafeUser(target));
  });

  app.post('/api/admin/users/:id/reset-access', (req, res) => {
    const auth = requirePermission(req, res, 'admin.users');
    if (!auth) return undefined;
    const target = store.findUserById(req.params.id);
    if (!target) return fail(res, 404, 'Utilisateur introuvable.');
    if (store.isReservedAccount(target)) {
      return fail(res, 403, 'Le mot de passe du Super Admin ne peut être réinitialisé que par sa propre procédure.', 'RESERVED_ACCOUNT');
    }
    const temporaryPassword = `GL-${crypto.randomBytes(4).toString('hex')}-${crypto.randomBytes(2).toString('hex')}`;
    target.passwordHash = hashPassword(temporaryPassword);
    store.revokeAllSessions(target.id);
    store.save();
    store.audit({
      actorUserName: auth.user.userName,
      action: 'admin.user.access.reset',
      entityType: 'User',
      entityId: target.id,
      summary: `Accès de ${target.userName} réinitialisé (sessions révoquées).`,
      severity: 'warning',
    });
    return ok(res, { temporaryPassword }, 'Accès réinitialisé. Transmettez le mot de passe temporaire.');
  });

  /* -------------------------------- RBAC -------------------------------- */

  app.get('/api/roles', (req, res) => {
    const auth = requirePermission(req, res, 'admin.users');
    if (!auth) return undefined;
    const roles = store.roles.map((role) => {
      const associatedUsers = store.users
        .filter((u) => u.roles.some((r) => r.toLowerCase() === role.name.toLowerCase()))
        .map((u) => ({ id: u.id, userName: u.userName, displayName: u.displayName, isActive: u.isActive }));
      return {
        ...role,
        usersCount: associatedUsers.length,
        associatedUsers,
        isProtected: role.name === SUPER_ADMIN_ROLE,
      };
    });
    return ok(res, roles);
  });

  app.get('/api/permissions', (_req, res) => ok(res, store.permissions));

  app.post('/api/roles', (req, res) => {
    const auth = requireSuperAdmin(req, res);
    if (!auth) return undefined;
    const name = str(req.body?.name, 40).trim();
    if (!/^[A-Za-zÀ-ÿ0-9 _-]{2,40}$/.test(name)) {
      return fail(res, 400, 'Nom de rôle invalide (2 à 40 caractères).');
    }
    if (store.roles.some((r) => r.name.toLowerCase() === name.toLowerCase())) {
      return fail(res, 409, 'Ce rôle existe déjà.');
    }
    if (name.toLowerCase() === SUPER_ADMIN_ROLE.toLowerCase() || name.toLowerCase() === 'super admin') {
      return fail(res, 403, 'Le rôle SuperAdmin est unique et protégé.');
    }
    const requested = arr<string>(req.body?.permissions).filter((p) =>
      store.permissions.some((perm) => perm.key === p),
    );
    const role = {
      id: newId('role'),
      name,
      description: str(req.body?.description, 500),
      isSystem: false,
      isSystemRole: false,
      permissions: requested,
    };
    store.roles.push(role);
    store.audit({
      actorUserName: auth.user.userName,
      action: 'rbac.role.created',
      entityType: 'Role',
      entityId: role.id,
      summary: `Création du rôle « ${role.name} ».`,
      newState: role,
      severity: 'warning',
    });
    return ok(res, role);
  });

  app.put('/api/roles/:roleName/permissions', (req, res) => {
    const auth = requireSuperAdmin(req, res);
    if (!auth) return undefined;
    const role = store.roles.find((r) => r.name.toLowerCase() === req.params.roleName.toLowerCase());
    if (!role) return fail(res, 404, 'Rôle introuvable.');
    if (role.isProtected || role.name === SUPER_ADMIN_ROLE) {
      return fail(res, 403, 'Les permissions du SuperAdmin sont immuables.');
    }
    const previous = [...role.permissions];
    role.permissions = arr<string>(req.body?.permissions).filter((p) =>
      store.permissions.some((perm) => perm.key === p),
    );
    for (const user of store.users) {
      if (user.roles.includes(role.name) && !user.roles.includes(SUPER_ADMIN_ROLE)) {
        user.permissions = role.permissions;
      }
    }
    store.save();
    store.audit({
      actorUserName: auth.user.userName,
      action: 'rbac.role.permissions.updated',
      entityType: 'Role',
      entityId: role.id,
      summary: `Permissions du rôle « ${role.name} » mises à jour.`,
      previousState: previous,
      newState: role.permissions,
      severity: 'warning',
    });
    return ok(res, role);
  });

  app.put('/api/roles/:roleName', (req, res) => {
    const auth = requireSuperAdmin(req, res);
    if (!auth) return undefined;
    const role = store.roles.find((r) => r.name.toLowerCase() === req.params.roleName.toLowerCase());
    if (!role) return fail(res, 404, 'Rôle introuvable.');
    if (role.isProtected || role.name === SUPER_ADMIN_ROLE) {
      return fail(res, 403, 'Le rôle SuperAdmin est protégé.');
    }
    if (role.isSystem && req.body?.name !== undefined && str(req.body.name, 40).trim() !== role.name) {
      return fail(res, 403, 'Un rôle système ne peut pas être renommé.');
    }
    const previousPermissions = [...role.permissions];
    if (Array.isArray(req.body?.permissions)) {
      role.permissions = Array.from(
        new Set(
          arr<string>(req.body.permissions).filter((permission) =>
            store.permissions.some((entry) => entry.key === permission),
          ),
        ),
      );
      for (const user of store.users) {
        if (user.roles.includes(role.name) && !user.roles.includes(SUPER_ADMIN_ROLE)) {
          user.permissions = [...role.permissions];
        }
      }
    }
    const nextName = str(req.body?.name, 40).trim();
    if (nextName && nextName.toLowerCase() !== role.name.toLowerCase()) {
      if (nextName.toLowerCase() === SUPER_ADMIN_ROLE.toLowerCase()) {
        return fail(res, 403, 'Le nom SuperAdmin est réservé.');
      }
      const previousName = role.name;
      role.name = nextName;
      for (const user of store.users) {
        user.roles = user.roles.map((r) => (r === previousName ? nextName : r));
      }
    }
    if (req.body?.description !== undefined) role.description = str(req.body.description, 500);
    store.save();
    if (Array.isArray(req.body?.permissions)) {
      store.audit({
        actorUserName: auth.user.userName,
        action: 'rbac.role.permissions.updated',
        entityType: 'Role',
        entityId: role.id,
        summary: `Permissions du rôle « ${role.name} » mises à jour.`,
        previousState: previousPermissions,
        newState: role.permissions,
        severity: 'warning',
      });
    }
    return ok(res, role);
  });

  app.delete('/api/roles/:roleName', (req, res) => {
    const auth = requireSuperAdmin(req, res);
    if (!auth) return undefined;
    const index = store.roles.findIndex(
      (r) => r.name.toLowerCase() === req.params.roleName.toLowerCase(),
    );
    if (index < 0) return fail(res, 404, 'Rôle introuvable.');
    const role = store.roles[index];
    if (role.isProtected || role.isSystem || role.name === SUPER_ADMIN_ROLE) {
      return fail(res, 403, 'Les rôles système sont protégés.');
    }
    const usersWithRole = store.users.filter((u) => u.roles.includes(role.name));
    if (usersWithRole.length > 0) {
      return fail(res, 409, `Ce rôle est attribué à ${usersWithRole.length} utilisateur(s).`);
    }
    store.roles.splice(index, 1);
    store.audit({
      actorUserName: auth.user.userName,
      action: 'rbac.role.deleted',
      entityType: 'Role',
      entityId: role.id,
      summary: `Suppression du rôle « ${role.name} ».`,
      severity: 'warning',
    });
    return ok(res, true);
  });

  app.post('/api/permissions/assign-user', (req, res) => {
    const auth = requireSuperAdmin(req, res);
    if (!auth) return undefined;
    const userId = str(req.body?.userId, 80);
    const target = store.findUserById(userId);
    if (!target) return fail(res, 404, 'Utilisateur introuvable.');
    if (store.isReservedAccount(target)) return fail(res, 403, 'Le compte Super Admin est protégé.');

    // Accepte soit une liste complète (`permissions`), soit un basculement unitaire.
    const requestedList = arr<string>(req.body?.permissions).filter((p) =>
      store.permissions.some((perm) => perm.key === p),
    );
    if (Array.isArray(req.body?.permissions)) {
      const previousPermissions = [...target.permissions];
      target.permissions = Array.from(new Set(requestedList));
      store.save();
      store.audit({
        actorUserName: auth.user.userName,
        action: 'rbac.user.permissions.updated',
        entityType: 'User',
        entityId: target.id,
        summary: `Permissions de ${target.userName} mises à jour.`,
        previousState: previousPermissions,
        newState: target.permissions,
        severity: 'warning',
      });
      return ok(res, true);
    }

    const permissionKey = str(req.body?.permission, 80);
    const enabled = Boolean(req.body?.enabled);
    if (!store.permissions.some((p) => p.key === permissionKey)) {
      return fail(res, 400, 'Permission inconnue.');
    }
    target.permissions = enabled
      ? Array.from(new Set([...target.permissions, permissionKey]))
      : target.permissions.filter((p) => p !== permissionKey);
    store.save();
    store.audit({
      actorUserName: auth.user.userName,
      action: 'rbac.user.permission.updated',
      entityType: 'User',
      entityId: target.id,
      summary: `Permission « ${permissionKey} » ${enabled ? 'accordée' : 'retirée'} à ${target.userName}.`,
      severity: 'warning',
    });
    return ok(res, toSafeUser(target));
  });

  /* ------------------------------- Studios ------------------------------ */

  function studioAccess(user: StoredUser, studio: StudioRecord, write = false) {
    if (user.roles.includes(SUPER_ADMIN_ROLE)) return true;
    const membership = studio.members.find((m) => m.userId === user.id);
    if (write) {
      // Aucune permission globale ne donne le droit d'écrire dans un studio :
      // seuls ses membres Owner/Manager/Developer (ou le Super Admin) le peuvent.
      return Boolean(
        membership &&
          ['Owner', 'Manager', 'Developer'].includes(membership.role),
      );
    }
    if (membership) return true;
    return hasPermission(user, 'studios.manage');
  }

  function projectStudio(project: StudioProject): StudioRecord | undefined {
    return store.studios.find((s) => s.id === project.studioId);
  }

  function projectAccess(user: StoredUser, project: StudioProject, write = false) {
    const studio = projectStudio(project);
    if (!studio) return false;
    if (write) return studioAccess(user, studio, true);
    if (user.roles.includes(SUPER_ADMIN_ROLE) || isStudioMember(user, studio)) return true;
    // La permission globale studios.manage permet d'administrer les studios,
    // pas de lire leurs brouillons privés. Les réviseurs ne voient que les
    // dossiers effectivement soumis.
    if (!hasPermission(user, 'publication.review')) return false;
    return ['PendingReview', 'Approved', 'Scheduled', 'Published', 'Suspended', 'ChangesRequested', 'Rejected'].includes(
      project.status,
    );
  }

  function isStudioMember(user: StoredUser, studio: StudioRecord | undefined): boolean {
    if (!studio) return false;
    if (user.roles.includes(SUPER_ADMIN_ROLE)) return true;
    return studio.members.some((member) => member.userId === user.id);
  }


  /**
   * Vue projet adaptée à l'appelant : les réviseurs ne voient jamais les
   * versions en cours de rédaction, même sur un projet déjà publié.
   */
  function projectViewFor(user: StoredUser, project: StudioProject) {
    const view = projectManageView(project, projectStudio(project));
    if (user.roles.includes(SUPER_ADMIN_ROLE) || isStudioMember(user, projectStudio(project))) {
      return view;
    }
    view.versions = project.versions.filter((version) => version.status !== 'Draft');
    if (!view.versions.some((version) => version.id === project.pendingVersionId)) {
      view.pendingVersionId = null;
    }
    return view;
  }

  app.get('/api/studios', (_req, res) => {
    return ok(
      res,
      store.studios
        .filter((s) => s.status === 'Active')
        .map((s) => studioPublic(s, store)),
    );
  });

  app.post('/api/studios', (req, res) => {
    const auth = requireAuth(req, res);
    if (!auth) return undefined;
    const name = str(req.body?.name, 80).trim();
    const requestedSlug = slugify(str(req.body?.slug, 60) || name);
    if (name.length < 3) return fail(res, 400, 'Le nom du studio doit contenir au moins 3 caractères.');
    if (!requestedSlug) return fail(res, 400, 'Identifiant de studio invalide.');
    if (store.studios.some((s) => s.slug === requestedSlug)) {
      return fail(res, 409, 'Cet identifiant de studio est déjà pris.');
    }
    const logoUrl = str(req.body?.logoUrl, 500).trim() || null;
    const bannerUrl = str(req.body?.bannerUrl, 500).trim() || null;
    const websiteUrl = str(req.body?.websiteUrl, 500).trim() || null;
    if (logoUrl && !isHttpUrl(logoUrl) && !logoUrl.startsWith('/')) return fail(res, 400, 'URL de logo invalide.');
    if (bannerUrl && !isHttpUrl(bannerUrl) && !bannerUrl.startsWith('/')) return fail(res, 400, 'URL de bannière invalide.');
    if (websiteUrl && !isHttpUrl(websiteUrl)) return fail(res, 400, 'URL de site web invalide.');

    const now = new Date().toISOString();
    const studio: StudioRecord = {
      id: newId('studio'),
      slug: requestedSlug,
      name,
      description: str(req.body?.description, 500),
      presentation: str(req.body?.presentation, 4000),
      logoUrl,
      bannerUrl,
      websiteUrl,
      links: arr<{ label: string; url: string }>(req.body?.links)
        .slice(0, 6)
        .filter((l) => l && isHttpUrl(String(l.url)) && String(l.label).trim())
        .map((l) => ({ label: String(l.label).slice(0, 60), url: String(l.url).slice(0, 400) })),
      ownerUserId: auth.user.id,
      members: [{ userId: auth.user.id, role: 'Owner', joinedAt: now, addedBy: auth.user.id }],
      isPublicMembers: req.body?.isPublicMembers !== false,
      status: 'Active',
      news: [],
      createdAt: now,
      updatedAt: now,
    };
    store.studios.push(studio);
    store.save();
    store.audit({
      actorUserName: auth.user.userName,
      action: 'studio.created',
      entityType: 'Studio',
      entityId: studio.id,
      summary: `Création du studio « ${studio.name} ».`,
      newState: { slug: studio.slug, owner: auth.user.userName },
    });
    return ok(res, studioPublic(studio, store), 'Studio créé.');
  });

  app.get('/api/studios/mine', (req, res) => {
    const auth = requireAuth(req, res);
    if (!auth) return undefined;
    const studios = store.studios.filter((s) => s.members.some((m) => m.userId === auth.user.id));
    return ok(
      res,
      studios.map((s) => {
        const membership = s.members.find((m) => m.userId === auth.user!.id);
        const projects = store.projects.filter((p) => p.studioId === s.id);
        return {
          ...studioPublic(s, store),
          myRole: membership?.role ?? 'Contributor',
          privateProjects: projects.map((p) => ({
            id: p.id,
            slug: p.slug,
            title: p.title,
            status: p.status,
            updatedAt: p.updatedAt,
            coverImageUrl: p.coverImageUrl,
            missingCount: projectChecklist(p).filter((c) => !c.ok).length,
          })),
          membersDetailed: s.members.map((m) => {
            const user = store.findUserById(m.userId);
            return {
              userId: m.userId,
              userName: user?.userName ?? 'inconnu',
              displayName: user?.displayName ?? 'Membre',
              email: user?.email ?? '',
              avatarUrl: user?.avatarUrl ?? null,
              role: m.role,
              joinedAt: m.joinedAt,
            };
          }),
        };
      }),
    );
  });

  app.put('/api/studios/:id', (req, res) => {
    const auth = requireAuth(req, res);
    if (!auth) return undefined;
    const studio = store.studios.find((s) => s.id === req.params.id || s.slug === req.params.id);
    if (!studio) return fail(res, 404, 'Studio introuvable.');
    if (!studioAccess(auth.user, studio, true)) {
      return fail(res, 403, 'Vous n’avez pas la permission de modifier ce studio.');
    }
    const previous = { name: studio.name, description: studio.description };
    if (req.body?.name !== undefined) {
      const next = str(req.body.name, 80).trim();
      if (next.length < 3) return fail(res, 400, 'Nom de studio trop court.');
      studio.name = next;
    }
    if (req.body?.description !== undefined) studio.description = str(req.body.description, 500);
    if (req.body?.presentation !== undefined) studio.presentation = str(req.body.presentation, 4000);
    for (const field of ['logoUrl', 'bannerUrl', 'websiteUrl'] as const) {
      if (req.body?.[field] !== undefined) {
        const next = str(req.body[field], 500).trim();
        if (next && !isHttpUrl(next) && !next.startsWith('/')) return fail(res, 400, `URL ${field} invalide.`);
        studio[field] = next || null;
      }
    }
    if (req.body?.isPublicMembers !== undefined) {
      studio.isPublicMembers = Boolean(req.body.isPublicMembers);
    }
    if (Array.isArray(req.body?.links)) {
      studio.links = arr<{ label: string; url: string }>(req.body.links)
        .slice(0, 6)
        .filter((l) => l && isHttpUrl(String(l.url)))
        .map((l) => ({ label: String(l.label).slice(0, 60), url: String(l.url).slice(0, 400) }));
    }
    studio.updatedAt = new Date().toISOString();
    store.save();
    store.audit({
      actorUserName: auth.user.userName,
      action: 'studio.updated',
      entityType: 'Studio',
      entityId: studio.id,
      summary: `Mise à jour du studio « ${studio.name} ».`,
      previousState: previous,
      newState: { name: studio.name, description: studio.description },
    });
    return ok(res, studioPublic(studio, store));
  });

  app.delete('/api/studios/:id', (req, res) => {
    const auth = requireAuth(req, res);
    if (!auth) return undefined;
    const studio = store.studios.find((s) => s.id === req.params.id);
    if (!studio) return fail(res, 404, 'Studio introuvable.');
    const isOwner = studio.members.some((m) => m.userId === auth.user.id && m.role === 'Owner');
    if (!isOwner && !auth.user.roles.includes(SUPER_ADMIN_ROLE)) {
      return fail(res, 403, 'Seul le propriétaire du studio ou le Super Admin peut le supprimer.');
    }
    if (store.projects.some((p) => p.studioId === studio.id && p.status === 'Published')) {
      return fail(res, 409, 'Archivez d’abord les jeux publiés de ce studio.');
    }
    store.studios.splice(store.studios.indexOf(studio), 1);
    store.removeProjectsForStudio(studio.id);
    store.save();
    store.audit({
      actorUserName: auth.user.userName,
      action: 'studio.deleted',
      entityType: 'Studio',
      entityId: studio.id,
      summary: `Suppression du studio « ${studio.name} ».`,
      severity: 'warning',
    });
    return ok(res, true);
  });

  app.post('/api/studios/:id/members', (req, res) => {
    const auth = requireAuth(req, res);
    if (!auth) return undefined;
    const studio = store.studios.find((s) => s.id === req.params.id);
    if (!studio) return fail(res, 404, 'Studio introuvable.');
    const membership = studio.members.find((m) => m.userId === auth.user.id);
    const isOwner = membership?.role === 'Owner';
    const isManager = membership?.role === 'Manager';
    if (!isOwner && !isManager && !auth.user.roles.includes(SUPER_ADMIN_ROLE)) {
      return fail(res, 403, 'Seul le propriétaire ou un responsable peut gérer les membres.');
    }
    const target = store.findUserByIdentifier(str(req.body?.identifier || req.body?.userName, 200));
    if (!target) return fail(res, 404, 'Utilisateur introuvable.');
    if (studio.members.some((m) => m.userId === target.id)) {
      return fail(res, 409, 'Cet utilisateur est déjà membre du studio.');
    }
    const role = str(req.body?.role, 30) as StudioRole;
    if (!STUDIO_ROLES.includes(role) || role === 'Owner') {
      return fail(res, 400, 'Rôle interne invalide. Le rôle Propriétaire ne peut pas être attribué.');
    }
    if (isManager && (role === 'Manager')) {
      return fail(res, 403, 'Seul le propriétaire peut nommer un responsable.');
    }
    studio.members.push({
      userId: target.id,
      role,
      joinedAt: new Date().toISOString(),
      addedBy: auth.user.id,
    });
    studio.updatedAt = new Date().toISOString();
    store.save();
    store.notify({
      userId: target.id,
      title: `Vous avez rejoint ${studio.name}`,
      message: `Rôle interne : ${role}.`,
      tone: 'success',
      link: `/studio`,
    });
    store.audit({
      actorUserName: auth.user.userName,
      action: 'studio.member.added',
      entityType: 'Studio',
      entityId: studio.id,
      summary: `${target.userName} ajouté au studio avec le rôle ${role}.`,
    });
    return ok(res, studioPublic(studio, store));
  });

  app.put('/api/studios/:id/members/:userId', (req, res) => {
    const auth = requireAuth(req, res);
    if (!auth) return undefined;
    const studio = store.studios.find((s) => s.id === req.params.id);
    if (!studio) return fail(res, 404, 'Studio introuvable.');
    const membership = studio.members.find((m) => m.userId === auth.user.id);
    const isOwner = membership?.role === 'Owner';
    const isManager = membership?.role === 'Manager';
    if (!isOwner && !isManager && !auth.user.roles.includes(SUPER_ADMIN_ROLE)) {
      return fail(res, 403, 'Permission insuffisante.');
    }
    const targetMember = studio.members.find((m) => m.userId === req.params.userId);
    if (!targetMember) return fail(res, 404, 'Membre introuvable.');
    if (targetMember.role === 'Owner') return fail(res, 403, 'Le propriétaire du studio est protégé.');
    const role = str(req.body?.role, 30) as StudioRole;
    if (!STUDIO_ROLES.includes(role) || role === 'Owner') {
      return fail(res, 400, 'Rôle interne invalide.');
    }
    if (isManager && !isOwner) return fail(res, 403, 'Seul le propriétaire peut modifier les rôles internes.');
    targetMember.role = role;
    studio.updatedAt = new Date().toISOString();
    store.save();
    return ok(res, studioPublic(studio, store));
  });

  app.delete('/api/studios/:id/members/:userId', (req, res) => {
    const auth = requireAuth(req, res);
    if (!auth) return undefined;
    const studio = store.studios.find((s) => s.id === req.params.id);
    if (!studio) return fail(res, 404, 'Studio introuvable.');
    const membership = studio.members.find((m) => m.userId === auth.user.id);
    const isOwner = membership?.role === 'Owner';
    if (!isOwner && !auth.user.roles.includes(SUPER_ADMIN_ROLE)) {
      return fail(res, 403, 'Seul le propriétaire peut retirer un membre.');
    }
    const target = studio.members.find((m) => m.userId === req.params.userId);
    if (!target) return fail(res, 404, 'Membre introuvable.');
    if (target.userId === studio.ownerUserId) {
      return fail(res, 403, 'Le propriétaire ne peut pas être retiré du studio.');
    }
    studio.members = studio.members.filter((m) => m.userId !== target.userId);
    studio.updatedAt = new Date().toISOString();
    store.save();
    store.audit({
      actorUserName: auth.user.userName,
      action: 'studio.member.removed',
      entityType: 'Studio',
      entityId: studio.id,
      summary: `Retrait du membre ${target.userId}.`,
    });
    return ok(res, studioPublic(studio, store));
  });

  /* ------------------------------- Projects ----------------------------- */

  function createDraftVersion(userName: string, versionNumber = '1.0.0'): ProjectVersion {
    return {
      id: newId('ver'),
      versionNumber,
      changelog: '',
      files: [],
      status: 'Draft',
      submittedAt: null,
      reviewedAt: null,
      reviewNote: null,
      reviewSnapshotHash: null,
      createdBy: userName,
      createdAt: new Date().toISOString(),
    };
  }

  app.post('/api/studios/:studioId/projects', (req, res) => {
    const auth = requireAuth(req, res);
    if (!auth) return undefined;
    const studio = store.studios.find((s) => s.id === req.params.studioId);
    if (!studio) return fail(res, 404, 'Studio introuvable.');
    const membership = studio.members.find((m) => m.userId === auth.user.id);
    const canCreate = ['Owner', 'Manager', 'Developer'].includes(membership?.role ?? '');
    if (!canCreate && !auth.user.roles.includes(SUPER_ADMIN_ROLE)) {
      return fail(res, 403, 'Votre rôle interne ne permet pas de créer un projet.');
    }
    const title = str(req.body?.title, 120).trim();
    if (title.length < 3) return fail(res, 400, 'Le nom du jeu est requis.');
    const baseSlug = slugify(str(req.body?.slug, 60) || title);
    if (!baseSlug) return fail(res, 400, 'Nom de jeu invalide.');
    let slug = baseSlug;
    let suffix = 2;
    while (store.projects.some((p) => p.slug === slug)) {
      slug = `${baseSlug}-${suffix}`;
      suffix += 1;
    }
    const version = createDraftVersion(auth.user.userName, str(req.body?.versionNumber, 20) || '1.0.0');
    const now = new Date().toISOString();
    const project: StudioProject = {
      id: newId('proj'),
      studioId: studio.id,
      slug,
      title,
      shortDescription: str(req.body?.shortDescription, 400),
      description: str(req.body?.description, 8000),
      logoUrl: str(req.body?.logoUrl, 500).trim() || null,
      coverImageUrl: str(req.body?.coverImageUrl, 500).trim() || null,
      screenshots: arr<string>(req.body?.screenshots).slice(0, 12).map((s) => String(s).slice(0, 500)),
      trailerUrl: str(req.body?.trailerUrl, 500).trim() || null,
      genre: str(req.body?.genre, 60),
      categorySlug: str(req.body?.categorySlug, 60),
      technologies: arr<string>(req.body?.technologies).slice(0, 12).map((t) => String(t).slice(0, 40)),
      platforms: arr<StudioProject['platforms'][number]>(req.body?.platforms)
        .filter((p) => ['windows', 'linux', 'macos', 'web'].includes(p))
        .slice(0, 4),
      minRequirements: str(req.body?.minRequirements, 2000),
      webLaunchUrl: str(req.body?.webLaunchUrl, 500).trim() || null,
      installInstructions: str(req.body?.installInstructions, 4000),
      dependencies: str(req.body?.dependencies, 2000),
      usefulLinks: arr<{ label: string; url: string }>(req.body?.usefulLinks)
        .slice(0, 6)
        .filter((l) => l && isHttpUrl(String(l.url)))
        .map((l) => ({ label: String(l.label).slice(0, 60), url: String(l.url).slice(0, 400) })),
      status: 'Draft',
      versions: [version],
      currentVersionId: version.id,
      publishedVersionId: null,
      pendingVersionId: null,
      publishedSnapshot: null,
      reviewHistory: [],
      createdBy: auth.user.userName,
      createdAt: now,
      updatedAt: now,
    };
    store.projects.push(project);
    store.save();
    store.audit({
      actorUserName: auth.user.userName,
      action: 'project.created',
      entityType: 'Project',
      entityId: project.id,
      summary: `Création du projet « ${project.title} » (${studio.name}).`,
      newState: { slug: project.slug, status: project.status },
    });
    return ok(res, projectManageView(project, studio), 'Brouillon créé.');
  });

  app.get('/api/studio/projects', (req, res) => {
    const auth = requireAuth(req, res);
    if (!auth) return undefined;
    // L'espace « Mon studio » ne liste que les projets des studios dont on est membre.
    const accessible = store.projects.filter((p) => isStudioMember(auth.user, projectStudio(p)));
    return ok(
      res,
      accessible.map((p) => projectViewFor(auth.user, p)),
    );
  });

  app.get('/api/studio/projects/:id', (req, res) => {
    const auth = requireAuth(req, res);
    if (!auth) return undefined;
    const project = store.projects.find((p) => p.id === req.params.id || p.slug === req.params.id);
    if (!project) return fail(res, 404, 'Projet introuvable.');
    if (!projectAccess(auth.user, project)) return fail(res, 403, 'Accès refusé à ce projet.');
    return ok(res, projectViewFor(auth.user, project));
  });

  app.put('/api/studio/projects/:id', (req, res) => {
    const auth = requireAuth(req, res);
    if (!auth) return undefined;
    const project = store.projects.find((p) => p.id === req.params.id);
    if (!project) return fail(res, 404, 'Projet introuvable.');
    const studio = projectStudio(project);
    const membership = studio?.members.find((m) => m.userId === auth.user.id);
    const canEdit = ['Owner', 'Manager', 'Developer'].includes(membership?.role ?? '');
    if (!canEdit && !auth.user.roles.includes(SUPER_ADMIN_ROLE)) {
      return fail(res, 403, 'Votre rôle interne ne permet pas de modifier ce projet.');
    }
    const openDraft = project.versions.find((v) => v.id === project.currentVersionId);
    if (!openDraft || openDraft.status !== 'Draft') {
      return fail(
        res,
        409,
        'Cette version est verrouillée (soumise, approuvée ou publiée). Créez une nouvelle version pour la modifier.',
        'LOCKED_PROJECT',
      );
    }
    const body = req.body || {};
    const assignString = (key: keyof StudioProject, max: number) => {
      if (body[key] !== undefined) (project[key] as unknown as string) = str(body[key], max);
    };
    if (body.title !== undefined && str(body.title, 120).trim().length < 3) {
      return fail(res, 400, 'Nom de jeu trop court.');
    }
    assignString('title', 120);
    assignString('shortDescription', 400);
    assignString('description', 8000);
    assignString('genre', 60);
    assignString('categorySlug', 60);
    assignString('minRequirements', 2000);
    assignString('installInstructions', 4000);
    assignString('dependencies', 2000);
    for (const field of ['logoUrl', 'coverImageUrl', 'trailerUrl', 'webLaunchUrl'] as const) {
      if (body[field] !== undefined) {
        const next = str(body[field], 500).trim();
        if (next && !isHttpUrl(next) && !next.startsWith('/')) {
          return fail(res, 400, `URL invalide pour ${field}.`);
        }
        project[field] = next || null;
      }
    }
    if (body.screenshots !== undefined) {
      project.screenshots = arr<string>(body.screenshots)
        .slice(0, 12)
        .map((s) => String(s).slice(0, 500))
        .filter((s) => s.startsWith('http') || s.startsWith('/'));
    }
    if (body.technologies !== undefined) {
      project.technologies = arr<string>(body.technologies).slice(0, 12).map((t) => String(t).slice(0, 40));
    }
    if (body.platforms !== undefined) {
      project.platforms = arr<StudioProject['platforms'][number]>(body.platforms)
        .filter((p) => ['windows', 'linux', 'macos', 'web'].includes(p))
        .slice(0, 4);
    }
    if (body.usefulLinks !== undefined) {
      project.usefulLinks = arr<{ label: string; url: string }>(body.usefulLinks)
        .slice(0, 6)
        .filter((l) => l && isHttpUrl(String(l.url)))
        .map((l) => ({ label: String(l.label).slice(0, 60), url: String(l.url).slice(0, 400) }));
    }
    const openVersion = project.versions.find((v) => v.id === project.currentVersionId);
    if (openVersion && !['PendingReview', 'Published'].includes(openVersion.status)) {
      if (body.changelog !== undefined) openVersion.changelog = str(body.changelog, 4000);
      if (body.versionNumber !== undefined) {
        const nextNumber = str(body.versionNumber, 20).trim();
        if (nextNumber && nextNumber !== openVersion.versionNumber) {
          if (!semverLike(nextNumber)) return fail(res, 400, 'Numéro de version invalide (ex: 1.2.0).');
          if (project.versions.some((v) => v.id !== openVersion.id && v.versionNumber === nextNumber)) {
            return fail(res, 409, 'Cette version existe déjà.');
          }
          openVersion.versionNumber = nextNumber;
        }
      }
    }
    if (project.status === 'Draft' && projectChecklist(project).filter((c) => !c.ok).length < projectChecklist(project).length) {
      project.status = 'Preparing';
    }
    project.updatedAt = new Date().toISOString();
    store.save();
    return ok(res, projectManageView(project, studio), 'Brouillon enregistré.');
  });

  app.delete('/api/studio/projects/:id', (req, res) => {
    const auth = requireAuth(req, res);
    if (!auth) return undefined;
    const project = store.projects.find((p) => p.id === req.params.id);
    if (!project) return fail(res, 404, 'Projet introuvable.');
    const studio = projectStudio(project);
    const isOwner = studio?.ownerUserId === auth.user.id;
    if (!isOwner && !auth.user.roles.includes(SUPER_ADMIN_ROLE)) {
      return fail(res, 403, 'Seul le propriétaire du studio peut supprimer un projet.');
    }
    if (project.status === 'Published') {
      return fail(res, 409, 'Un jeu publié doit être archivé, pas supprimé.');
    }
    store.projects.splice(store.projects.indexOf(project), 1);
    store.save();
    store.audit({
      actorUserName: auth.user.userName,
      action: 'project.deleted',
      entityType: 'Project',
      entityId: project.id,
      summary: `Suppression du projet « ${project.title} ».`,
      severity: 'warning',
    });
    return ok(res, true);
  });

  app.post('/api/studio/projects/:id/versions', (req, res) => {
    const auth = requireAuth(req, res);
    if (!auth) return undefined;
    const project = store.projects.find((p) => p.id === req.params.id);
    if (!project) return fail(res, 404, 'Projet introuvable.');
    if (!projectAccess(auth.user, project, true)) return fail(res, 403, 'Permission insuffisante.');
    if (project.pendingVersionId) {
      return fail(res, 409, 'Une version est déjà en attente de vérification.', 'PENDING_VERSION_EXISTS');
    }
    const versionNumber = str(req.body?.versionNumber, 20).trim();
    if (!semverLike(versionNumber)) return fail(res, 400, 'Numéro de version invalide (ex: 1.2.0).');
    if (project.versions.some((v) => v.versionNumber === versionNumber)) {
      return fail(res, 409, 'Cette version existe déjà.');
    }
    const version = createDraftVersion(auth.user.userName, versionNumber);
    version.changelog = str(req.body?.changelog, 4000);
    project.versions.unshift(version);
    project.currentVersionId = version.id;
    if (project.status === 'Published') {
      // La version publique reste active pendant la vérification de la mise à jour.
      project.status = 'Published';
    } else if (project.status === 'Approved' || project.status === 'Scheduled') {
      project.status = 'Preparing';
    }
    project.updatedAt = new Date().toISOString();
    store.save();
    store.audit({
      actorUserName: auth.user.userName,
      action: 'project.version.created',
      entityType: 'Project',
      entityId: project.id,
      summary: `Nouvelle version ${versionNumber} pour « ${project.title} ».`,
    });
    return ok(res, projectManageView(project, projectStudio(project)));
  });

  app.post('/api/studio/projects/:id/validate', (req, res) => {
    const auth = requireAuth(req, res);
    if (!auth) return undefined;
    const project = store.projects.find((p) => p.id === req.params.id);
    if (!project) return fail(res, 404, 'Projet introuvable.');
    if (!projectAccess(auth.user, project)) return fail(res, 403, 'Accès refusé.');
    const checklist = projectChecklist(project);
    return ok(res, {
      valid: checklist.every((c) => c.ok),
      checklist,
      missingCount: checklist.filter((c) => !c.ok).length,
    });
  });

  app.post('/api/studio/projects/:id/submit', (req, res) => {
    const auth = requireAuth(req, res);
    if (!auth) return undefined;
    const project = store.projects.find((p) => p.id === req.params.id);
    if (!project) return fail(res, 404, 'Projet introuvable.');
    const studio = projectStudio(project);
    const membership = studio?.members.find((m) => m.userId === auth.user.id);
    const canSubmit = ['Owner', 'Manager', 'Developer', 'Contributor'].includes(membership?.role ?? '');
    if (!canSubmit && !auth.user.roles.includes(SUPER_ADMIN_ROLE)) {
      return fail(res, 403, 'Permission insuffisante pour soumettre ce projet.');
    }
    if (project.pendingVersionId) return fail(res, 409, 'Une version est déjà en attente de vérification.');
    const version = project.versions.find((v) => v.id === project.currentVersionId);
    if (!version) return fail(res, 409, 'Aucune version à soumettre.');
    const checklist = projectChecklist(project);
    const missing = checklist.filter((c) => !c.ok);
    if (missing.length > 0) {
      return fail(res, 400, `Dossier incomplet : ${missing.map((m) => m.label).join(', ')}.`, 'INCOMPLETE_PROJECT');
    }
    const now = new Date().toISOString();
    const previousStatus = project.status;
    version.status = 'PendingReview';
    version.submittedAt = now;
    version.reviewNote = null;
    project.pendingVersionId = version.id;
    project.status = 'PendingReview';
    project.updatedAt = now;
    project.reviewHistory.unshift({
      id: newId('rev'),
      action: 'Submitted',
      actorUserName: auth.user.userName,
      reason: str(req.body?.note, 1000) || null,
      at: now,
      fromStatus: previousStatus,
      toStatus: 'PendingReview',
    });
    // Notifie tous les Super Admins (un seul) et les gestionnaires de publication.
    const reviewers = store.users.filter(
      (u) => u.roles.includes(SUPER_ADMIN_ROLE) || u.permissions.includes('publication.review'),
    );
    for (const reviewer of reviewers) {
      store.notify({
        userId: reviewer.id,
        title: 'Nouvelle publication à vérifier',
        message: `${project.title} v${version.versionNumber} — ${studio?.name ?? 'Studio'}`,
        tone: 'warning',
        link: `/admin?section=publication-review`,
      });
    }
    store.save();
    store.audit({
      actorUserName: auth.user.userName,
      action: 'project.submitted',
      entityType: 'Project',
      entityId: project.id,
      summary: `« ${project.title} » v${version.versionNumber} soumis à vérification.`,
      previousState: { status: previousStatus },
      newState: { status: project.status, version: version.versionNumber },
      severity: 'warning',
    });
    return ok(res, projectManageView(project, studio), 'Projet soumis à la vérification du Super Admin.');
  });

  /* ------------------------------ File uploads -------------------------- */

  const rawUpload = express.raw({ type: '*/*', limit: MAX_FILE_BYTES });

  app.post('/api/studio/projects/:id/files', rawUpload, (req, res) => {
    const auth = requireAuth(req, res);
    if (!auth) return undefined;
    const project = store.projects.find((p) => p.id === req.params.id);
    if (!project) return fail(res, 404, 'Projet introuvable.');
    const studio = projectStudio(project);
    const membership = studio?.members.find((m) => m.userId === auth.user.id);
    const canUpload = ['Owner', 'Manager', 'Developer', 'Contributor'].includes(membership?.role ?? '');
    if (!canUpload && !auth.user.roles.includes(SUPER_ADMIN_ROLE)) {
      return fail(res, 403, 'Votre rôle interne ne permet pas de téléverser des fichiers.');
    }
    const version = project.versions.find((v) => v.id === project.currentVersionId);
    if (!version) return fail(res, 409, 'Aucune version ouverte.');
    if (version.status !== 'Draft') {
      return fail(res, 409, 'Version verrouillée : créez une nouvelle version pour téléverser des fichiers.', 'LOCKED_PROJECT');
    }
    if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
      return fail(res, 400, 'Aucun fichier reçu (Content-Type: application/octet-stream requis).', 'EMPTY_UPLOAD');
    }
    const buf = req.body as Buffer;
    if (buf.length > MAX_FILE_BYTES) return fail(res, 413, 'Fichier trop volumineux.');

    const rawName = str(req.query.filename, 200).trim() || 'fichier.bin';
    const safeName = path.basename(rawName).replace(/[^\w.\- ()]/g, '_').slice(0, 120);
    const ext = extensionOf(safeName);
    if (BLOCKED_UPLOAD_EXTENSIONS.has(ext)) {
      return fail(res, 415, `Extension interdite : ${ext}.`, 'FORBIDDEN_FILE_TYPE');
    }
    if (!ALLOWED_UPLOAD_EXTENSIONS.has(ext)) {
      return fail(res, 415, `Extension non autorisée : ${ext || 'inconnue'}.`, 'UNSUPPORTED_FILE_TYPE');
    }
    const platform = str(req.query.platform, 20) as ProjectFile['platform'];
    if (!['windows', 'linux', 'macos', 'web'].includes(platform)) {
      return fail(res, 400, 'Plateforme invalide.');
    }
    const magicOk = detectMagic(buf, ext);
    const sample = buf.subarray(0, Math.min(buf.length, 2 * 1024 * 1024)).toString('utf8');
    const suspicious = SUSPICIOUS_PATTERNS.filter((p) => p.pattern.test(sample)).map((p) => p.label);
    const isExecutable = EXECUTABLE_EXTENSIONS.has(ext);
    if (isExecutable && platform === 'web') {
      return fail(res, 415, 'Un exécutable ne peut pas être téléversé pour la plateforme web.', 'PLATFORM_MISMATCH');
    }
    if (!magicOk && ['archive', 'executable', 'installer', 'image'].includes(fileKind(ext))) {
      return fail(res, 415, 'Signature binaire incohérente avec l’extension annoncée.', 'MAGIC_BYTES_MISMATCH');
    }

    fs.mkdirSync(path.join(store.uploadsDir, project.id), { recursive: true });
    const storedName = `${newId('file')}${ext}`;
    const destination = path.join(store.uploadsDir, project.id, path.basename(storedName));
    fs.writeFileSync(destination, buf, { mode: 0o600 });
    const checksum = sha256(buf);

    const file: ProjectFile = {
      id: newId('asset'),
      name: safeName,
      sizeBytes: buf.length,
      sha256: checksum,
      platform,
      architecture: (str(req.query.architecture, 10) as ProjectFile['architecture']) || 'any',
      runtime: str(req.query.runtime, 40) || 'native',
      entryPoint: str(req.query.entryPoint, 200) || 'index.html',
      kind: fileKind(ext),
      storedName,
      uploadedBy: auth.user.userName,
      uploadedAt: new Date().toISOString(),
      checks: {
        checksum: 'verified',
        magicBytes: magicOk ? 'verified' : 'unrecognized',
        antivirus: 'not_available',
        forbiddenContent: suspicious.length > 0 ? 'flagged' : 'clean',
        notes: [
          'Somme SHA-256 calculée côté serveur.',
          'Aucune analyse antivirus n’est disponible sur cette infrastructure.',
          ...(suspicious.length > 0 ? [`Motifs suspects détectés : ${suspicious.join(', ')}`] : []),
        ],
      },
    };
    version.files.push(file);
    project.updatedAt = new Date().toISOString();
    store.save();
    store.audit({
      actorUserName: auth.user.userName,
      action: 'project.file.uploaded',
      entityType: 'Project',
      entityId: project.id,
      summary: `Fichier « ${safeName} » téléversé (${buf.length} octets, SHA-256 vérifié).`,
      newState: { sha256: checksum, platform, checks: file.checks },
      severity: suspicious.length > 0 ? 'warning' : 'info',
    });
    return ok(res, file, 'Fichier téléversé et empreinte SHA-256 calculée.');
  });

  app.delete('/api/studio/projects/:id/files/:fileId', (req, res) => {
    const auth = requireAuth(req, res);
    if (!auth) return undefined;
    const project = store.projects.find((p) => p.id === req.params.id);
    if (!project) return fail(res, 404, 'Projet introuvable.');
    if (!projectAccess(auth.user, project, true)) return fail(res, 403, 'Permission insuffisante.');
    const version = project.versions.find((v) => v.id === project.currentVersionId);
    if (!version) return fail(res, 409, 'Aucune version ouverte.');
    if (version.status !== 'Draft') {
      return fail(res, 409, 'Version verrouillée : impossible de supprimer un fichier examiné.', 'LOCKED_PROJECT');
    }
    const file = version.files.find((f) => f.id === req.params.fileId);
    if (!file) return fail(res, 404, 'Fichier introuvable.');
    version.files = version.files.filter((f) => f.id !== file.id);
    if (file.storedName) {
      try {
        fs.unlinkSync(path.join(store.uploadsDir, project.id, path.basename(file.storedName)));
      } catch {
        /* fichier déjà absent */
      }
    }
    store.save();
    return ok(res, true);
  });

  app.get('/api/builds/project-file/:fileId/download', (req, res) => {
    const storeMatch = store.projects
      .flatMap((p) => p.versions.flatMap((v) => v.files.map((f) => ({ p, v, f }))))
      .find((entry) => entry.f.id === req.params.fileId);
    if (!storeMatch || !storeMatch.f.storedName) return fail(res, 404, 'Fichier introuvable.');
    const { p: project, v: version, f: file } = storeMatch;
    const auth = resolveAuth(req);
    const isPublishedBuild =
      isPubliclyVisible(project) &&
      project.publishedVersionId === version.id &&
      version.status === 'Published';
    const studioMember = Boolean(auth && isStudioMember(auth.user, projectStudio(project)));
    const canReview = Boolean(
      auth &&
        (studioMember ||
          (version.status !== 'Draft' && projectAccess(auth.user, project))),
    );
    if (!isPublishedBuild && !canReview) {
      return fail(res, 403, 'Ce fichier n’est pas public ou n’appartient pas à la version publiée.');
    }
    const storedName = file.storedName as string;
    const filePath = path.join(store.uploadsDir, project.id, path.basename(storedName));
    if (!fs.existsSync(filePath)) return fail(res, 404, 'Fichier absent du stockage.');
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Disposition', `attachment; filename="${file.name.replace(/"/g, '')}"`);
    res.setHeader('X-Content-SHA256', file.sha256);
    return res.sendFile(filePath);
  });

  /* ------------------------- Publication workflow ----------------------- */

  /* ---------------------- Tableau de bord & signalements ---------------- */

  app.get('/api/admin/dashboard', (req, res) => {
    const auth = requirePermission(req, res, 'admin.catalog');
    if (!auth) return undefined;
    const now = Date.now();
    const sevenDaysAgo = now - 7 * 24 * 60 * 60 * 1000;
    const files = store.projects.flatMap((project) =>
      project.versions.flatMap((version) => version.files),
    );
    const studioMemberIds = new Set(
      store.studios.flatMap((studio) => studio.members.map((member) => member.userId)),
    );
    const metrics = collectEcosystemMetrics(store);
    return ok(res, {
      totalUsers: store.users.length,
      activeUsers: store.users.filter((user) => user.isActive).length,
      newUsersCount: store.users.filter(
        (user) => new Date(user.createdAt).getTime() >= sevenDaysAgo,
      ).length,
      suspendedUsersCount: store.users.filter((user) => !user.isActive).length,
      activeSessionsCount: store.countActiveSessions(),
      totalConnectionsCount: store.countActiveSessions(),
      totalDevelopers: studioMemberIds.size,
      totalGames: store.projects.length,
      publishedGames: store.projects.filter(isPubliclyVisible).length,
      pendingModerations: store.projects.filter((project) => project.status === 'PendingReview').length,
      openReports: store.reports.filter((report) => ['Open', 'Reviewing'].includes(report.status)).length,
      totalDownloads: metrics.downloads,
      totalLaunches: metrics.launches,
      totalPlaytimeMinutes: metrics.playtimeMinutes,
      libraryEntriesCount: metrics.libraryEntries,
      favoritesCount: metrics.favoriteEntries,
      storageUsedBytes: files.reduce((sum, file) => sum + file.sizeBytes, 0),
      storageObjectsCount: files.length,
      recentAuditLogs: store.auditLogs.slice(0, 12).map((entry) => ({
        id: entry.id,
        actorUserName: entry.actorUserName,
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId,
        summary: entry.summary,
        ipAddress: entry.ipAddress,
        createdAt: entry.createdAt,
        previousState: entry.previousState,
        newState: entry.newState,
        severity: entry.severity,
      })),
      activitySeries: metrics.activitySeries,
    });
  });

  app.get('/api/admin/audit-logs', (req, res) => {
    const auth = requirePermission(req, res, 'admin.users');
    if (!auth) return undefined;
    return ok(
      res,
      store.auditLogs.slice(0, 500).map((entry) => ({
        id: entry.id,
        actorUserName: entry.actorUserName,
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId,
        summary: entry.summary,
        ipAddress: entry.ipAddress,
        createdAt: entry.createdAt,
        previousState: entry.previousState,
        newState: entry.newState,
        severity: entry.severity,
      })),
    );
  });

  app.get('/api/admin/storage', (req, res) => {
    const auth = requirePermission(req, res, 'admin.catalog');
    if (!auth) return undefined;
    const isSuperAdmin = auth.user.roles.includes(SUPER_ADMIN_ROLE);
    const objects = store.projects.flatMap((project) =>
      (isSuperAdmin
        ? project.versions
        : project.versions.filter((version) => version.status !== 'Draft')
      ).flatMap((version) =>
        version.files.map((file) => ({
          key: `builds/${project.slug}/${version.versionNumber}/${file.name}`,
          sizeBytes: file.sizeBytes,
          lastModified: file.uploadedAt,
          contentType: 'application/octet-stream',
        })),
      ),
    );
    const usedBytes = objects.reduce((sum, object) => sum + object.sizeBytes, 0);
    return ok(res, {
      bucketName: path.basename(store.uploadsDir),
      endpoint: 'stockage local du serveur',
      provider: 'Filesystem',
      isHealthy: true,
      totalBytes: usedBytes,
      usedBytes,
      objectsCount: objects.length,
      recentObjects: objects.slice(0, 12),
      objects,
    });
  });

  function toReportDto(report: (typeof store.reports)[number]) {
    return {
      id: report.id,
      reporterUserName: report.reportedBy,
      targetType:
        report.targetType === 'project'
          ? ('Game' as const)
          : report.targetType === 'studio'
            ? ('User' as const)
            : ('Review' as const),
      targetId: report.targetId,
      reason: report.reason,
      details: report.details,
      status:
        report.status === 'Reviewing'
          ? ('Investigating' as const)
          : report.status === 'Resolved'
            ? ('Resolved' as const)
            : report.status === 'Dismissed'
              ? ('Dismissed' as const)
              : ('Open' as const),
      resolutionNotes: report.resolutionNote ?? null,
      createdAt: report.createdAt,
    };
  }

  app.get('/api/admin/reports', (req, res) => {
    const auth = requirePermission(req, res, 'moderation.review');
    if (!auth) return undefined;
    return ok(res, store.reports.map(toReportDto));
  });

  app.put('/api/admin/reports/:id/resolve', (req, res) => {
    const auth = requirePermission(req, res, 'moderation.review');
    if (!auth) return undefined;
    const report = store.reports.find((item) => item.id === req.params.id);
    if (!report) return fail(res, 404, 'Signalement introuvable.');
    const status = String(req.body?.status || 'Resolved');
    const mappedStatus =
      status === 'Investigating'
        ? ('Reviewing' as const)
        : status === 'Dismissed'
          ? ('Dismissed' as const)
          : ('Resolved' as const);
    report.status = mappedStatus;
    report.resolutionNote = str(req.body?.resolutionNotes, 2000) || null;
    store.save();
    store.audit({
      actorUserName: auth.user.userName,
      action: 'report.resolved',
      entityType: 'Report',
      entityId: report.id,
      summary: `Signalement ${report.id} → ${mappedStatus}.`,
      newState: { status: mappedStatus, note: report.resolutionNote },
      severity: 'info',
    });
    return ok(res, toReportDto(report), 'Signalement mis à jour.');
  });

  app.get(
    ['/api/admin/publications/pending', '/api/admin/pending-publications'],
    (req, res) => {
      const auth = requirePermission(req, res, 'publication.review');
      if (!auth) return undefined;
      const items = store.projects
        .filter((project) => project.pendingVersionId)
        .map((project) => {
          const studio = projectStudio(project);
          const version = project.versions.find((entry) => entry.id === project.pendingVersionId);
          return {
            id: version?.id ?? project.pendingVersionId,
            versionId: version?.id ?? project.pendingVersionId,
            gameId: project.id,
            gameTitle: project.title,
            gameSlug: project.slug,
            developerName: studio?.name ?? 'Studio indépendant',
            coverImageUrl: project.coverImageUrl,
            versionNumber: version?.versionNumber ?? '—',
            changelog: version?.changelog ?? '',
            status: project.status,
            createdAt: project.updatedAt,
            submittedAt: version?.submittedAt ?? project.updatedAt,
          };
        })
        .sort((a, b) => String(b.submittedAt).localeCompare(String(a.submittedAt)));
      return ok(res, items);
    },
  );

  app.get('/api/admin/publication-queue', (req, res) => {
    const auth = requirePermission(req, res, 'publication.review');
    if (!auth) return undefined;
    const studioFilter = str(req.query.studio, 80);
    const items = store.projects
      .filter((p) => p.pendingVersionId !== null)
      .filter((p) => !studioFilter || p.studioId === studioFilter)
      .map((project) => {
        const studio = projectStudio(project);
        const version = project.versions.find((v) => v.id === project.pendingVersionId);
        const owner = studio ? store.findUserById(studio.ownerUserId) : undefined;
        return {
          projectId: project.id,
          versionId: version?.id ?? null,
          title: project.title,
          slug: project.slug,
          studioName: studio?.name ?? '',
          studioSlug: studio?.slug ?? '',
          ownerUserName: owner?.userName ?? '',
          versionNumber: version?.versionNumber ?? '',
          changelog: version?.changelog ?? '',
          description: project.description,
          shortDescription: project.shortDescription,
          coverImageUrl: project.coverImageUrl,
          logoUrl: project.logoUrl,
          screenshots: project.screenshots,
          platforms: project.platforms,
          technologies: project.technologies,
          categorySlug: project.categorySlug,
          genre: project.genre,
          files: version?.files ?? [],
          totalSizeBytes: (version?.files ?? []).reduce((a, f) => a + f.sizeBytes, 0),
          submittedAt: version?.submittedAt ?? project.updatedAt,
          status: project.status,
          reviewHistory: project.reviewHistory,
          isUpdate: Boolean(project.publishedVersionId),
        };
      })
      .sort((a, b) => String(a.submittedAt).localeCompare(String(b.submittedAt)));
    return ok(res, items);
  });

  app.get('/api/admin/projects', (req, res) => {
    const auth = requirePermission(req, res, 'publication.review');
    if (!auth) return undefined;
    const reviewStatuses = [
      'PendingReview',
      'Approved',
      'Scheduled',
      'Published',
      'Suspended',
      'ChangesRequested',
      'Rejected',
    ];
    const isSuperAdmin = auth.user.roles.includes(SUPER_ADMIN_ROLE);
    const visible = isSuperAdmin
      ? store.projects
      : store.projects.filter((project) => reviewStatuses.includes(project.status));
    return ok(
      res,
      visible.map((p) => ({
        ...projectViewFor(auth.user, p),
        publishedVersion: p.versions.find((v) => v.id === p.publishedVersionId) ?? null,
      })),
    );
  });

  function reviewDecision(
    projectId: string,
    action: 'approve' | 'reject' | 'request-changes',
    actor: StoredUser,
    reason: string,
    ip: string,
  ) {
    const project = store.projects.find((p) => p.id === projectId);
    if (!project) return { error: 404, message: 'Projet introuvable.' } as const;
    const version = project.versions.find((v) => v.id === (project.pendingVersionId ?? project.currentVersionId));
    if (!version) return { error: 409, message: 'Aucune version en revue.' } as const;
    const studio = projectStudio(project);
    const ownerId = studio?.ownerUserId;
    const now = new Date().toISOString();
    const fromStatus = project.status;
    const targetStatus: PublicationStatus =
      action === 'approve' ? 'Approved' : action === 'reject' ? 'Rejected' : 'ChangesRequested';
    if (!canTransition(fromStatus, targetStatus)) {
      return {
        error: 409,
        message: `Transition de publication refusée : ${fromStatus} → ${targetStatus}.`,
      } as const;
    }
    version.status = action === 'approve' ? 'Approved' : 'Draft';
    version.reviewedAt = now;
    version.reviewNote = reason || null;
    version.reviewSnapshotHash = action === 'approve' ? reviewSnapshotHash(project, version) : null;
    project.status = targetStatus;
    project.pendingVersionId = null;
    project.updatedAt = now;
    project.reviewHistory.unshift({
      id: newId('rev'),
      action: action === 'approve' ? 'Approved' : action === 'reject' ? 'Rejected' : 'ChangesRequested',
      actorUserName: actor.userName,
      reason: reason || null,
      at: now,
      fromStatus,
      toStatus: targetStatus,
    });
    if (ownerId) {
      store.notify({
        userId: ownerId,
        title:
          action === 'approve'
            ? 'Jeu approuvé'
            : action === 'reject'
              ? 'Jeu refusé'
              : 'Modifications demandées',
        message: `${project.title} v${version.versionNumber}${reason ? ` — ${reason}` : ''}`,
        tone: action === 'approve' ? 'success' : action === 'reject' ? 'error' : 'warning',
        link: '/studio',
      });
    }
    store.save();
    store.audit({
      actorUserName: actor.userName,
      action: `publication.${action}`,
      entityType: 'Project',
      entityId: project.id,
      summary: `Décision de publication (${action}) sur « ${project.title} » v${version.versionNumber}.`,
      previousState: { status: fromStatus },
      newState: { status: targetStatus, reason },
      severity: action === 'approve' ? 'warning' : 'info',
      ipAddress: ip,
    });
    return { project, version } as const;
  }

  app.post('/api/admin/publications/:projectId/approve', (req, res) => {
    const auth = requireSuperAdmin(req, res);
    if (!auth) return undefined;
    const result = reviewDecision(
      req.params.projectId,
      'approve',
      auth.user,
      str(req.body?.reason, 2000),
      clientIp(req),
    );
    if ('error' in result) return fail(res, Number(result.error), String(result.message));
    return ok(res, projectManageView(result.project, projectStudio(result.project)), 'Publication approuvée.');
  });

  app.post('/api/admin/publications/:projectId/reject', (req, res) => {
    const auth = requireSuperAdmin(req, res);
    if (!auth) return undefined;
    const reason = str(req.body?.reason, 2000).trim();
    if (reason.length < 5) return fail(res, 400, 'Un motif de refus est requis.');
    const result = reviewDecision(req.params.projectId, 'reject', auth.user, reason, clientIp(req));
    if ('error' in result) return fail(res, Number(result.error), String(result.message));
    return ok(res, projectManageView(result.project, projectStudio(result.project)), 'Publication refusée.');
  });

  app.post('/api/admin/publications/:projectId/request-changes', (req, res) => {
    const auth = requireSuperAdmin(req, res);
    if (!auth) return undefined;
    const reason = str(req.body?.reason, 2000).trim();
    if (reason.length < 5) return fail(res, 400, 'Précisez les modifications attendues.');
    const result = reviewDecision(req.params.projectId, 'request-changes', auth.user, reason, clientIp(req));
    if ('error' in result) return fail(res, Number(result.error), String(result.message));
    return ok(res, projectManageView(result.project, projectStudio(result.project)), 'Modifications demandées.');
  });

  app.post('/api/admin/publications/:projectId/publish', (req, res) => {
    const auth = requireSuperAdmin(req, res);
    if (!auth) return undefined;
    const project = store.projects.find((p) => p.id === req.params.projectId);
    if (!project) return fail(res, 404, 'Projet introuvable.');
    if (project.status !== 'Approved' && project.status !== 'Scheduled') {
      return fail(res, 409, 'Seul un jeu approuvé (ou programmé) peut être publié.', 'INVALID_STATE');
    }
    const version = project.versions.find((v) => v.status === 'Approved');
    if (!version) return fail(res, 409, 'Aucune version approuvée à publier.');
    if (!version.reviewSnapshotHash || version.reviewSnapshotHash !== reviewSnapshotHash(project, version)) {
      return fail(res, 409, 'Le dossier a changé depuis son approbation : une nouvelle vérification est requise.', 'REVIEW_STALE');
    }
    const checklist = projectChecklist(project);
    const missing = checklist.filter((item) => !item.ok);
    if (missing.length > 0) {
      return fail(res, 409, `Dossier incomplet : ${missing.map((item) => item.label).join(', ')}.`, 'INCOMPLETE_PROJECT');
    }
    if (version.files.length === 0 && !project.webLaunchUrl) {
      return fail(res, 409, 'Aucun fichier ni URL de lancement dans la version approuvée.', 'MISSING_BUILD');
    }
    const now = new Date().toISOString();
    const previousPublished = project.publishedVersionId;
    version.status = 'Published';
    project.publishedVersionId = version.id;
    project.publishedSnapshot = {
      title: project.title,
      shortDescription: project.shortDescription,
      description: project.description,
      logoUrl: project.logoUrl,
      coverImageUrl: project.coverImageUrl,
      screenshots: [...project.screenshots],
      trailerUrl: project.trailerUrl,
      genre: project.genre,
      categorySlug: project.categorySlug,
      technologies: [...project.technologies],
      platforms: [...project.platforms],
      minRequirements: project.minRequirements,
      webLaunchUrl: project.webLaunchUrl,
      installInstructions: project.installInstructions,
      dependencies: project.dependencies,
      usefulLinks: [...project.usefulLinks],
    };
    project.status = 'Published';
    project.currentVersionId = version.id;
    project.scheduledFor = null;
    project.updatedAt = now;
    project.reviewHistory.unshift({
      id: newId('rev'),
      action: 'Published',
      actorUserName: auth.user.userName,
      reason: str(req.body?.reason, 1000) || null,
      at: now,
      fromStatus: 'Approved',
      toStatus: 'Published',
    });
    for (const old of project.versions) {
      if (old.id !== version.id && old.status === 'Published') old.status = 'Archived';
    }
    const studio = projectStudio(project);
    if (studio) {
      store.notify({
        userId: studio.ownerUserId,
        title: 'Jeu publié',
        message: `${project.title} v${version.versionNumber} est désormais accessible dans DISCOVER.`,
        tone: 'success',
        link: `/games/${project.slug}`,
      });
    }
    store.save();
    store.audit({
      actorUserName: auth.user.userName,
      action: 'publication.published',
      entityType: 'Project',
      entityId: project.id,
      summary: `« ${project.title} » v${version.versionNumber} publié publiquement.`,
      previousState: { publishedVersionId: previousPublished },
      newState: { publishedVersionId: version.id },
      severity: 'critical',
      ipAddress: clientIp(req),
    });
    return ok(res, projectManageView(project, studio), 'Jeu publié.');
  });

  app.post('/api/admin/publications/:projectId/suspend', (req, res) => {
    const auth = requireSuperAdmin(req, res);
    if (!auth) return undefined;
    const project = store.projects.find((p) => p.id === req.params.projectId);
    if (!project) return fail(res, 404, 'Projet introuvable.');
    if (project.status !== 'Published') return fail(res, 409, 'Ce jeu n’est pas publié.');
    const reason = str(req.body?.reason, 2000).trim() || 'Suspension administrative.';
    const fromStatus = project.status;
    project.status = 'Suspended';
    project.updatedAt = new Date().toISOString();
    project.reviewHistory.unshift({
      id: newId('rev'),
      action: 'Suspended',
      actorUserName: auth.user.userName,
      reason,
      at: project.updatedAt,
      fromStatus,
      toStatus: 'Suspended',
    });
    store.save();
    store.audit({
      actorUserName: auth.user.userName,
      action: 'publication.suspended',
      entityType: 'Project',
      entityId: project.id,
      summary: `« ${project.title} » suspendu : ${reason}`,
      severity: 'critical',
    });
    return ok(res, projectManageView(project, projectStudio(project)), 'Jeu suspendu.');
  });

  app.post('/api/admin/publications/:projectId/archive', (req, res) => {
    const auth = requireSuperAdmin(req, res);
    if (!auth) return undefined;
    const project = store.projects.find((p) => p.id === req.params.projectId);
    if (!project) return fail(res, 404, 'Projet introuvable.');
    if (!canTransition(project.status, 'Archived')) {
      return fail(res, 409, 'Transition non autorisée vers Archivé.');
    }
    const fromStatus = project.status;
    project.status = 'Archived';
    project.updatedAt = new Date().toISOString();
    project.reviewHistory.unshift({
      id: newId('rev'),
      action: 'Archived',
      actorUserName: auth.user.userName,
      reason: str(req.body?.reason, 1000) || null,
      at: project.updatedAt,
      fromStatus,
      toStatus: 'Archived',
    });
    store.save();
    return ok(res, projectManageView(project, projectStudio(project)), 'Jeu archivé.');
  });

  app.get('/api/admin/studios', (req, res) => {
    const auth = requirePermission(req, res, 'studios.manage');
    if (!auth) return undefined;
    return ok(
      res,
      store.studios.map((studio) => {
        const owner = store.findUserById(studio.ownerUserId);
        return {
          ...studioPublic(studio, store),
          status: studio.status,
          ownerUserName: owner?.userName ?? '',
          ownerDisplayName: owner?.displayName ?? '',
          projectsCount: store.projects.filter((p) => p.studioId === studio.id).length,
          pendingCount: store.projects.filter((p) => p.studioId === studio.id && p.pendingVersionId).length,
        };
      }),
    );
  });

  app.put('/api/admin/studios/:id/status', (req, res) => {
    const auth = requireSuperAdmin(req, res);
    if (!auth) return undefined;
    const studio = store.studios.find((s) => s.id === req.params.id);
    if (!studio) return fail(res, 404, 'Studio introuvable.');
    const status = str(req.body?.status, 20) as StudioRecord['status'];
    if (!['Active', 'Suspended', 'Archived'].includes(status)) {
      return fail(res, 400, 'Statut de studio invalide.');
    }
    studio.status = status;
    studio.updatedAt = new Date().toISOString();
    store.save();
    store.audit({
      actorUserName: auth.user.userName,
      action: 'studio.status.updated',
      entityType: 'Studio',
      entityId: studio.id,
      summary: `Statut du studio « ${studio.name} » : ${status}.`,
      severity: 'warning',
    });
    return ok(res, studioPublic(studio, store));
  });

  /* ----------------------------- Admin users ---------------------------- */

  app.get('/api/admin/users', (req, res) => {
    const auth = requirePermission(req, res, 'admin.users');
    if (!auth) return undefined;
    return ok(res, store.users.map((u) => toSafeUser(u)));
  });

  app.put('/api/admin/users/:id/roles', (req, res) => {
    const auth = requireAuth(req, res);
    if (!auth) return undefined;
    if (!hasPermission(auth.user, 'admin.users') && !auth.user.roles.includes(SUPER_ADMIN_ROLE)) {
      return fail(res, 403, 'Permission « admin.users » requise.');
    }
    const target = store.findUserById(req.params.id);
    if (!target) return fail(res, 404, 'Utilisateur introuvable.');
    if (store.isReservedAccount(target)) {
      return fail(res, 403, 'Le Super Admin réservé ne peut pas être modifié.', 'RESERVED_ACCOUNT');
    }
    const requested = arr<string>(req.body?.roles);
    const roles = requested.length > 0 ? requested : ['Member'];
    const privilegedRequested = roles.some((r) =>
      ['SuperAdmin', 'Administrator', 'Moderator', 'Publication Manager'].includes(r),
    );
    if (privilegedRequested && !auth.user.roles.includes(SUPER_ADMIN_ROLE)) {
      return fail(res, 403, 'Seul le Super Admin peut attribuer un rôle administrateur.', 'PRIVILEGED_ROLE');
    }
    if (roles.includes(SUPER_ADMIN_ROLE)) {
      return fail(res, 403, 'Il ne peut exister qu’un seul Super Admin.', 'SECOND_SUPERADMIN_FORBIDDEN');
    }
    const unknown = roles.filter((r) => !store.roles.some((role) => role.name === r));
    if (unknown.length > 0) return fail(res, 400, `Rôle(s) inconnu(s) : ${unknown.join(', ')}.`);
    if (target.id === auth.user.id) {
      return fail(res, 403, 'Vous ne pouvez pas modifier vos propres rôles.', 'SELF_ROLE_CHANGE');
    }
    const rolePermissions = Array.from(
      new Set(
        store.roles
          .filter((r) => roles.includes(r.name))
          .flatMap((r) => r.permissions),
      ),
    );
    target.roles = roles;
    target.permissions = rolePermissions;
    store.revokeAllSessions(target.id);
    store.save();
    store.audit({
      actorUserName: auth.user.userName,
      action: 'admin.user.roles.updated',
      entityType: 'User',
      entityId: target.id,
      summary: `Rôles de ${target.userName} : ${roles.join(', ')}.`,
      newState: { roles },
      severity: 'warning',
    });
    return ok(res, toSafeUser(target));
  });

  app.put('/api/admin/users/:id/status', (req, res) => {
    const auth = requirePermission(req, res, 'admin.users');
    if (!auth) return undefined;
    const target = store.findUserById(req.params.id);
    if (!target) return fail(res, 404, 'Utilisateur introuvable.');
    if (store.isReservedAccount(target)) {
      return fail(res, 403, 'Le compte Super Admin ne peut pas être désactivé.', 'RESERVED_ACCOUNT');
    }
    if (target.id === auth.user.id) return fail(res, 403, 'Auto-suspension interdite.');
    const isActive = Boolean(req.body?.isActive);
    target.isActive = isActive;
    if (!isActive) store.revokeAllSessions(target.id);
    store.save();
    store.audit({
      actorUserName: auth.user.userName,
      action: 'admin.user.status.updated',
      entityType: 'User',
      entityId: target.id,
      summary: `${target.userName} ${isActive ? 'réactivé' : 'désactivé'}.`,
      severity: 'warning',
    });
    return ok(res, toSafeUser(target));
  });

  app.delete('/api/admin/users/:id', (req, res) => {
    const auth = requirePermission(req, res, 'admin.users');
    if (!auth) return undefined;
    const target = store.findUserById(req.params.id);
    if (!target) return fail(res, 404, 'Utilisateur introuvable.');
    if (store.isReservedAccount(target)) {
      return fail(res, 403, 'Le compte Super Admin ne peut pas être supprimé.', 'RESERVED_ACCOUNT');
    }
    if (target.roles.includes(SUPER_ADMIN_ROLE)) {
      return fail(res, 403, 'Un Super Admin ne peut pas être supprimé.', 'RESERVED_ACCOUNT');
    }
    const ownedStudio = store.studios.find((s) => s.ownerUserId === target.id);
    if (ownedStudio) {
      return fail(res, 409, 'Transférez d’abord la propriété du studio.', 'STUDIO_TRANSFER_REQUIRED');
    }
    store.users.splice(store.users.indexOf(target), 1);
    for (const studio of store.studios) {
      studio.members = studio.members.filter((m) => m.userId !== target.id);
    }
    store.revokeAllSessions(target.id);
    store.save();
    store.audit({
      actorUserName: auth.user.userName,
      action: 'admin.user.deleted',
      entityType: 'User',
      entityId: target.id,
      summary: `Suppression du compte ${target.userName}.`,
      severity: 'critical',
    });
    return ok(res, true);
  });

  /* -------------------------------- Audit ------------------------------- */

  app.get('/api/admin/platform-summary', (req, res) => {
    const auth = requirePermission(req, res, 'publication.review');
    if (!auth) return undefined;
    const pending = store.projects.filter((p) => p.pendingVersionId);
    return ok(res, {
      usersCount: store.users.length,
      activeUsersCount: store.users.filter((u) => u.isActive).length,
      studiosCount: store.studios.length,
      publishedGamesCount: store.projects.filter((p) => isPubliclyVisible(p)).length,
      pendingReviews: pending.length,
      pendingReviewsItems: pending.map((p) => ({
        id: p.id,
        title: p.title,
        studioName: projectStudio(p)?.name ?? '',
        submittedAt: p.versions.find((v) => v.id === p.pendingVersionId)?.submittedAt ?? p.updatedAt,
      })),
      draftProjectsCount: store.projects.filter((p) => ['Draft', 'Preparing'].includes(p.status)).length,
      reportsOpenCount: store.reports.filter((r) => r.status === 'Open' || r.status === 'Reviewing').length,
      superAdmin: store.superAdminState,
      recentAudit: store.auditLogs.slice(0, 10),
    });
  });

  /* -------------------------------- Reports ------------------------------ */

  app.post('/api/reports/studio', (req, res) => {
    const auth = requireAuth(req, res);
    if (!auth) return undefined;
    const targetType = str(req.body?.targetType, 20) as 'project' | 'studio' | 'review';
    const targetId = str(req.body?.targetId, 80);
    if (!['project', 'studio', 'review'].includes(targetType) || !targetId) {
      return fail(res, 400, 'Cible de signalement invalide.');
    }
    const report = {
      id: newId('report'),
      targetType,
      targetId,
      reason: str(req.body?.reason, 200),
      details: str(req.body?.details, 2000),
      status: 'Open' as const,
      reportedBy: auth.user.userName,
      createdAt: new Date().toISOString(),
    };
    store.reports.unshift(report);
    store.save();
    store.audit({
      actorUserName: auth.user.userName,
      action: 'report.created',
      entityType: 'Report',
      entityId: report.id,
      summary: `Signalement ${targetType} : ${report.reason}`,
      severity: 'warning',
    });
    return ok(res, report);
  });

  /* ----------------------------- Demo content --------------------------- */

  if (process.env.SEED_DEMO_ACCOUNTS !== 'false' && process.env.NODE_ENV !== 'production') {
    seedDemoStudios(store);
  }
  return store;
}

/**
 * Contenu de démonstration (uniquement si les comptes de démo sont activés).
 * Studio Nova publie un jeu web vérifié ; Atelier Lumen a un brouillon.
 * Aucun jeu n'est publié sans être passé par l'état Published.
 */
function seedDemoStudios(store: PlatformStore): void {
  const demoUser = store.users.find((u) => u.userName === 'studio_nova');
  if (!demoUser || store.studios.length > 0) return;
  const now = new Date().toISOString();
  const studio: StudioRecord = {
    id: 'studio-nova-demo',
    slug: 'studio-nova',
    name: 'Studio Nova',
    description: 'Atelier indépendant de space-opera tactique et de prototypes WebGL.',
    presentation:
      'Studio Nova conçoit des jeux orbitaux nerveux et des expériences web légères. ' +
      'Chaque build publié sur GameLauncher passe une vérification manuelle du Super Admin.',
    logoUrl: '/assets/covers/nebula-vanguard.png',
    bannerUrl: '/assets/covers/hero-banner.png',
    websiteUrl: 'https://example.com/studio-nova',
    links: [{ label: 'Devlog', url: 'https://example.com/studio-nova/devlog' }],
    ownerUserId: demoUser.id,
    members: [{ userId: demoUser.id, role: 'Owner', joinedAt: now, addedBy: demoUser.id }],
    isPublicMembers: true,
    status: 'Active',
    news: [
      {
        id: 'news-nova-1',
        title: 'Nebula Vanguard Ascension passe en 1.2.0',
        body: 'Nouveau tableau orbital, équilibrage des intercepteurs et support manette.',
        createdAt: now,
      },
    ],
    createdAt: now,
    updatedAt: now,
  };
  store.studios.push(studio);

  const versionNumber = '1.2.0';
  const versionId = 'ver-nova-ascension-1';
  const project: StudioProject = {
    id: 'proj-nova-ascension',
    studioId: studio.id,
    slug: 'nebula-vanguard-ascension',
    title: 'Nebula Vanguard: Ascension',
    shortDescription: 'Un shooter orbital nerveux : esquivez, surchargez et survivez à la flotte Vanguard.',
    description:
      'Nebula Vanguard: Ascension est un shooter arcade orbital jouable directement dans le navigateur. ' +
      'Pilotez un interceptor expérimental, gérez la surchauffe de vos lasers et enchaînez les vagues ' +
      'pour débloquer des modules de bouclier. Le jeu tourne en WebGL2 avec un manifeste signé et une ' +
      'empreinte SHA-256 vérifiée à chaque mise à jour.',
    logoUrl: '/assets/covers/nebula-vanguard.png',
    coverImageUrl: '/assets/covers/nebula-vanguard.png',
    screenshots: ['/assets/covers/hero-banner.png', '/assets/covers/cybergrid-protocol.png'],
    trailerUrl: null,
    genre: 'Shoot’em up orbital',
    categorySlug: 'action-arcade',
    technologies: ['TypeScript', 'HTML5 Canvas', 'WebGL2'],
    platforms: ['web'],
    minRequirements: '',
    webLaunchUrl: '/samples/nebula-vanguard/index.html',
    installInstructions: '',
    dependencies: '',
    usefulLinks: [{ label: 'Notes de version', url: 'https://example.com/studio-nova/notes' }],
    status: 'Published',
    versions: [
      {
        id: versionId,
        versionNumber,
        changelog: 'Tableau orbital inédit, équilibrage des intercepteurs et support manette.',
        files: [
          {
            id: 'asset-nova-web',
            name: 'nebula-vanguard-ascension-1.2.0-web.zip',
            sizeBytes: 4_915_200,
            sha256: sha256('nebula-vanguard-ascension-1.2.0'),
            platform: 'web',
            architecture: 'any',
            runtime: 'html5',
            entryPoint: 'index.html',
            kind: 'archive',
            storedName: null,
            uploadedBy: demoUser.userName,
            uploadedAt: now,
            checks: {
              checksum: 'verified',
              magicBytes: 'verified',
              antivirus: 'not_available',
              forbiddenContent: 'clean',
              notes: ['Build de démonstration du catalogue.'],
            },
          },
        ],
        status: 'Published',
        submittedAt: now,
        reviewedAt: now,
        reviewNote: 'Vérification de démonstration approuvée.',
        reviewSnapshotHash: null,
        createdBy: demoUser.userName,
        createdAt: now,
      },
    ],
    currentVersionId: versionId,
    publishedVersionId: versionId,
    pendingVersionId: null,
    publishedSnapshot: null,
    reviewHistory: [
      {
        id: 'rev-nova-1',
        action: 'Published',
        actorUserName: RESERVED_SUPER_ADMIN_USERNAME,
        reason: 'Publication de démonstration validée.',
        at: now,
        fromStatus: 'Approved',
        toStatus: 'Published',
      },
    ],
    createdBy: demoUser.userName,
    createdAt: now,
    updatedAt: now,
  };
  store.projects.push(project);

  const player = store.users.find((u) => u.userName === 'player_one');
  if (player) {
    const lumen: StudioRecord = {
      id: 'studio-lumen-demo',
      slug: 'atelier-lumen',
      name: 'Atelier Lumen',
      description: 'Prototypes narratifs et puzzles de lumière.',
      presentation: 'Atelier Lumen explore la lumière comme langage de jeu.',
      logoUrl: null,
      bannerUrl: null,
      websiteUrl: null,
      links: [],
      ownerUserId: player.id,
      members: [{ userId: player.id, role: 'Owner', joinedAt: now, addedBy: player.id }],
      isPublicMembers: false,
      status: 'Active',
      news: [],
      createdAt: now,
      updatedAt: now,
    };
    store.studios.push(lumen);
    const draftVersion = {
      id: 'ver-lumen-draft',
      versionNumber: '0.1.0',
      changelog: '',
      files: [],
      status: 'Draft' as PublicationStatus,
      submittedAt: null,
      reviewedAt: null,
      reviewNote: null,
      reviewSnapshotHash: null,
      createdBy: player.userName,
      createdAt: now,
    };
    store.projects.push({
      id: 'proj-lumen-prism',
      studioId: lumen.id,
      slug: 'prism-of-lumen',
      title: 'Prism of Lumen',
      shortDescription: 'Un puzzle narratif où la lumière révèle des souvenirs.',
      description: '',
      logoUrl: null,
      coverImageUrl: null,
      screenshots: [],
      trailerUrl: null,
      genre: 'Puzzle narratif',
      categorySlug: 'puzzle-cyber',
      technologies: ['TypeScript', 'WebGL'],
      platforms: ['web'],
      minRequirements: '',
      webLaunchUrl: null,
      installInstructions: '',
      dependencies: '',
      usefulLinks: [],
      status: 'Draft',
      versions: [draftVersion],
      currentVersionId: draftVersion.id,
      publishedVersionId: null,
      pendingVersionId: null,
      publishedSnapshot: null,
      reviewHistory: [],
      createdBy: player.userName,
      createdAt: now,
      updatedAt: now,
    });
  }
  store.save();
}

/** Route utilitaire publique pour vérifier un condensat de fichier. */
/** Catalogue public : uniquement les projets explicitement publiés par décision Super Admin. */
export function listPublishedStudioGames(store: PlatformStore = platformStore): GameSummaryDto[] {
  return store.projects
    .filter((p) => isPubliclyVisible(p))
    .map((p) => toGameSummary(p, store.studios.find((s) => s.id === p.studioId))) as unknown as GameSummaryDto[];
}

/** Détail public d'un jeu de studio publié (aucun brouillon, aucune version en revue). */
export function getPublishedStudioGameDetail(
  identifier: string,
  store: PlatformStore = platformStore,
): GameDetailDto | null {
  const key = identifier.toLowerCase();
  const project = store.projects.find(
    (p) =>
      isPubliclyVisible(p) &&
      (p.id.toLowerCase() === key || p.slug.toLowerCase() === key),
  );
  if (!project) return null;
  return toGameDetail(project, store.studios.find((s) => s.id === project.studioId)) as unknown as GameDetailDto;
}

export function verifyChecksum(filePath: string, expectedSha256: string): boolean {
  try {
    const hash = crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
    return hash === expectedSha256.toLowerCase();
  } catch {
    return false;
  }
}

export { PUBLICATION_STATUSES };
