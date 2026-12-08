/**
 * GameLauncher — Platform Store
 *
 * Source de vérité serveur pour :
 *  - le compte Super Admin unique et réservé (Kenktra_7003) + bootstrap sécurisé
 *  - les comptes et les sessions (mots de passe hachés scrypt, jetons hachés)
 *  - les rôles / permissions globaux configurables
 *  - les studios et leurs rôles internes
 *  - les projets de jeux, versions, fichiers et le workflow de publication
 *  - les notifications, les signalements et le journal d'audit
 *
 * Persistance : fichier JSON atomique (écriture tmp + rename) dans
 * `data/` par défaut. Aucun secret en clair n'y est stocké :
 * les mots de passe sont hachés (scrypt), les jetons de session/bootstrap
 * sont stockés sous forme de condensat SHA-256.
 */
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type {
  AppearanceSettingsDto,
  AppearanceThemeDto,
  ControlModuleDto,
  CreateModulePayloadDto,
  EffectiveModuleDto,
  ModuleScope,
  UpdateModulePayloadDto,
  UserPreferencesDto,
} from '../../shared/contracts/index';
import {
  BUILTIN_THEMES,
  DEFAULT_APPEARANCE,
  DEFAULT_PREFERENCES,
  createDefaultModules,
  sanitizeThemeTokens,
} from './controlPlaneDefaults';

/* -------------------------------------------------------------------------- */
/* Types                                                                       */
/* -------------------------------------------------------------------------- */

export type PlatformRoleName =
  | 'Visitor'
  | 'Member'
  | 'Developer'
  | 'Moderator'
  | 'Administrator'
  | 'SuperAdmin';

export interface StoredUser {
  id: string;
  userName: string;
  email: string;
  /** Hash scrypt — jamais le mot de passe en clair. `null` tant que le Super Admin n'est pas initialisé. */
  passwordHash: string | null;
  emailConfirmed: boolean;
  displayName: string;
  avatarUrl: string | null;
  bio: string | null;
  isActive: boolean;
  roles: string[];
  permissions: string[];
  createdAt: string;
  lastLoginAt?: string | null;
  /** Compte réservé : ne peut être renommé, rétrogradé, désactivé ou supprimé. */
  isReserved?: boolean;
}

export interface RoleDefinition {
  id: string;
  name: string;
  description: string;
  isSystem: boolean;
  isSystemRole: boolean;
  /** Rôle protégé : permissions et identité non modifiables. */
  isProtected?: boolean;
  permissions: string[];
}

export interface PermissionDefinition {
  id: string;
  key: string;
  name: string;
  displayName: string;
  category: string;
  description: string;
}

export type StudioRole = 'Owner' | 'Manager' | 'Developer' | 'Designer' | 'Tester' | 'Contributor';

export const STUDIO_ROLES: StudioRole[] = [
  'Owner',
  'Manager',
  'Developer',
  'Designer',
  'Tester',
  'Contributor',
];

export interface StudioMember {
  userId: string;
  role: StudioRole;
  joinedAt: string;
  addedBy: string;
}

export interface StudioRecord {
  id: string;
  slug: string;
  name: string;
  description: string;
  presentation: string;
  logoUrl: string | null;
  bannerUrl: string | null;
  websiteUrl: string | null;
  links: Array<{ label: string; url: string }>;
  ownerUserId: string;
  members: StudioMember[];
  isPublicMembers: boolean;
  status: 'Active' | 'Suspended' | 'Archived';
  news: Array<{ id: string; title: string; body: string; createdAt: string }>;
  createdAt: string;
  updatedAt: string;
}

export type PublicationStatus =
  | 'Draft'
  | 'Preparing'
  | 'Submitted'
  | 'PendingReview'
  | 'ChangesRequested'
  | 'Rejected'
  | 'Approved'
  | 'Scheduled'
  | 'Published'
  | 'Suspended'
  | 'Archived';

export const PUBLICATION_STATUSES: PublicationStatus[] = [
  'Draft',
  'Preparing',
  'Submitted',
  'PendingReview',
  'ChangesRequested',
  'Rejected',
  'Approved',
  'Scheduled',
  'Published',
  'Suspended',
  'Archived',
];

/** Transitions autorisées côté serveur. Toute autre transition est refusée. */
export const PUBLICATION_TRANSITIONS: Record<PublicationStatus, PublicationStatus[]> = {
  Draft: ['Preparing', 'Submitted', 'Archived'],
  Preparing: ['Draft', 'Submitted', 'Archived'],
  Submitted: ['PendingReview', 'Draft', 'Archived'],
  PendingReview: ['Approved', 'Rejected', 'ChangesRequested', 'Archived'],
  ChangesRequested: ['Preparing', 'Submitted', 'Draft', 'Archived'],
  Rejected: ['Preparing', 'Submitted', 'Draft', 'Archived'],
  Approved: ['Published', 'Scheduled', 'Archived'],
  Scheduled: ['Published', 'Approved', 'Archived'],
  Published: ['Suspended', 'Archived'],
  Suspended: ['Published', 'Archived'],
  Archived: [],
};

export type ProjectFileKind = 'archive' | 'web-bundle' | 'executable' | 'installer' | 'image' | 'other';

export interface ProjectFile {
  id: string;
  name: string;
  sizeBytes: number;
  sha256: string;
  platform: 'windows' | 'linux' | 'macos' | 'web';
  architecture: 'x64' | 'arm64' | 'any';
  runtime: string;
  entryPoint: string;
  kind: ProjectFileKind;
  storedName: string | null;
  uploadedBy: string;
  uploadedAt: string;
  checks: {
    checksum: 'verified' | 'missing';
    magicBytes: 'verified' | 'unrecognized';
    antivirus: 'not_available';
    forbiddenContent: 'clean' | 'flagged';
    notes: string[];
  };
}

export interface ReviewEvent {
  id: string;
  action: 'Submitted' | 'Approved' | 'Rejected' | 'ChangesRequested' | 'Published' | 'Suspended' | 'Archived';
  actorUserName: string;
  reason: string | null;
  at: string;
  fromStatus: PublicationStatus;
  toStatus: PublicationStatus;
}

export interface ProjectVersion {
  id: string;
  versionNumber: string;
  changelog: string;
  files: ProjectFile[];
  status: PublicationStatus;
  submittedAt: string | null;
  reviewedAt: string | null;
  reviewNote: string | null;
  /** Empreinte du dossier examiné, figée à l'approbation (anti-modification). */
  reviewSnapshotHash: string | null;
  createdBy: string;
  createdAt: string;
}

export interface PublishedProjectSnapshot {
  title: string;
  shortDescription: string;
  description: string;
  logoUrl: string | null;
  coverImageUrl: string | null;
  screenshots: string[];
  trailerUrl: string | null;
  genre: string;
  categorySlug: string;
  technologies: string[];
  platforms: StudioProject['platforms'];
  minRequirements: string;
  webLaunchUrl: string | null;
  installInstructions: string;
  dependencies: string;
  usefulLinks: Array<{ label: string; url: string }>;
}

export interface StudioProject {
  id: string;
  studioId: string;
  slug: string;
  title: string;
  shortDescription: string;
  description: string;
  logoUrl: string | null;
  coverImageUrl: string | null;
  screenshots: string[];
  trailerUrl: string | null;
  genre: string;
  categorySlug: string;
  technologies: string[];
  platforms: Array<'windows' | 'linux' | 'macos' | 'web'>;
  minRequirements: string;
  webLaunchUrl: string | null;
  installInstructions: string;
  dependencies: string;
  usefulLinks: Array<{ label: string; url: string }>;
  status: PublicationStatus;
  versions: ProjectVersion[];
  currentVersionId: string;
  publishedVersionId: string | null;
  pendingVersionId: string | null;
  /** Copie publique figée à la publication : les modifications de brouillon ne fuient pas. */
  publishedSnapshot: PublishedProjectSnapshot | null;
  reviewHistory: ReviewEvent[];
  scheduledFor?: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface PlatformNotification {
  id: string;
  userId: string;
  title: string;
  message: string;
  tone: 'info' | 'success' | 'warning' | 'error';
  link: string | null;
  read: boolean;
  createdAt: string;
}

export interface AuditEntry {
  id: string;
  actorUserName: string;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  previousState: string | null;
  newState: string | null;
  severity: 'info' | 'warning' | 'critical';
  ipAddress: string;
  createdAt: string;
}

export interface StudioReport {
  id: string;
  targetType: 'project' | 'studio' | 'review';
  targetId: string;
  reason: string;
  details: string;
  status: 'Open' | 'Reviewing' | 'Resolved' | 'Dismissed';
  reportedBy: string;
  createdAt: string;
  resolutionNote?: string | null;
}

interface PlatformDataFile {
  version: 1;
  users: StoredUser[];
  roles: RoleDefinition[];
  permissions: PermissionDefinition[];
  studios: StudioRecord[];
  projects: StudioProject[];
  notifications: PlatformNotification[];
  auditLogs: AuditEntry[];
  reports: StudioReport[];
  modules: ControlModuleDto[];
  themes: AppearanceThemeDto[];
  appearance: AppearanceSettingsDto;
  preferences: Record<string, UserPreferencesDto>;
  favorites: Record<string, string[]>;
  libraryOverrides: Record<
    string,
    {
      added: Array<{ gameId: string; version: string | null; addedAt: string; addedBy: string }>;
      hidden: string[];
    }
  >;
  superAdmin: {
    userName: string;
    initialized: boolean;
    bootstrapTokenHash: string | null;
    bootstrapTokenIssuedAt: string | null;
    initializedAt: string | null;
  };
  seededDemoAccounts: boolean;
}

/* -------------------------------------------------------------------------- */
/* Constantes                                                                  */
/* -------------------------------------------------------------------------- */

export const RESERVED_SUPER_ADMIN_USERNAME = 'Kenktra_7003';
export const SUPER_ADMIN_ROLE = 'SuperAdmin';
export const MAX_LOGIN_ATTEMPTS = 5;
export const LOGIN_WINDOW_MS = 15 * 60 * 1000;
export const ACCESS_TOKEN_TTL_MS = 8 * 60 * 60 * 1000;
export const REFRESH_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;
export const MAX_FILE_BYTES = 250 * 1024 * 1024;

const SCRYPT = { N: 16384, r: 8, p: 1, keylen: 64 } as const;

/* -------------------------------------------------------------------------- */
/* Permissions & rôles initiaux                                                */
/* -------------------------------------------------------------------------- */

export const INITIAL_PERMISSIONS: PermissionDefinition[] = [
  ['catalog.read', 'Lecture du catalogue', 'Catalogue', 'Consulter les jeux publiés et leurs métadonnées publiques.'],
  ['games.launch', 'Lancement de jeux', 'Exécution', 'Lancer et enregistrer des sessions WebRuntime ou Desktop.'],
  ['games.download', 'Téléchargement de builds', 'Exécution', 'Télécharger des archives vérifiées SHA-256.'],
  ['reviews.write', 'Publication d’avis', 'Communauté', 'Publier des avis, commentaires et signalements.'],
  ['developer.publish', 'Soumission développeur', 'Studio', 'Créer des fiches de jeux, versions et soumettre des builds.'],
  ['moderation.review', 'Modération des versions', 'Modération', 'Examiner, approuver ou rejeter les versions soumises.'],
  ['admin.users', 'Gestion des utilisateurs', 'Administration', 'Créer, suspendre ou attribuer des rôles aux comptes.'],
  ['admin.catalog', 'Gouvernance catalogue', 'Administration', 'Superviser le catalogue global, les catégories et le stockage.'],
  ['rbac.manage', 'Gouvernance RBAC', 'Sécurité', 'Modifier la matrice des permissions par rôle et par utilisateur.'],
  ['studios.manage', 'Gouvernance des studios', 'Studio', 'Suspendre, vérifier et administrer les studios de la plateforme.'],
  ['publication.review', 'Revue des publications', 'Publication', 'Traiter la file de vérification des jeux soumis.'],
  ['publication.publish', 'Publication des jeux', 'Publication', 'Rendre un jeu approuvé publiquement disponible.'],
  ['platform.settings', 'Paramètres plateforme', 'Administration', 'Modifier les paramètres globaux de la plateforme.'],
].map(([key, displayName, category, description], idx) => ({
  id: `perm-${idx + 1}`,
  key,
  name: displayName,
  displayName,
  category,
  description,
}));

const ALL_PERMISSION_KEYS = INITIAL_PERMISSIONS.map((p) => p.key);

const MEMBER_PERMISSIONS = ['catalog.read', 'games.launch', 'games.download', 'reviews.write'];
const DEVELOPER_PERMISSIONS = [...MEMBER_PERMISSIONS, 'developer.publish'];
const MODERATOR_PERMISSIONS = [...MEMBER_PERMISSIONS, 'moderation.review'];
const ADMIN_PERMISSIONS = [
  ...MEMBER_PERMISSIONS,
  'developer.publish',
  'moderation.review',
  'admin.users',
  'admin.catalog',
  'studios.manage',
  'publication.review',
];
const PUBLICATION_MANAGER_PERMISSIONS = [
  'catalog.read',
  'moderation.review',
  'publication.review',
];

export const INITIAL_ROLES: RoleDefinition[] = [
  {
    id: 'role-visitor',
    name: 'Visitor',
    description: 'Visiteur non authentifié ou en lecture seule du catalogue public.',
    isSystem: true,
    isSystemRole: true,
    permissions: ['catalog.read'],
  },
  {
    id: 'role-member',
    name: 'Member',
    description: 'Joueur inscrit : téléchargement, lancement, favoris, avis et signalements.',
    isSystem: true,
    isSystemRole: true,
    permissions: MEMBER_PERMISSIONS,
  },
  {
    id: 'role-developer',
    name: 'Developer',
    description: 'Créateur : soumission de jeux, versions et archives de builds vérifiées.',
    isSystem: true,
    isSystemRole: true,
    permissions: DEVELOPER_PERMISSIONS,
  },
  {
    id: 'role-moderator',
    name: 'Moderator',
    description: 'Modération : revue des publications soumises et traitement des signalements.',
    isSystem: true,
    isSystemRole: true,
    permissions: MODERATOR_PERMISSIONS,
  },
  {
    id: 'role-publication',
    name: 'Publication Manager',
    description: 'Gestionnaire de publication : vérifie les dossiers et prépare les mises en ligne.',
    isSystem: true,
    isSystemRole: true,
    permissions: PUBLICATION_MANAGER_PERMISSIONS,
  },
  {
    id: 'role-admin',
    name: 'Administrator',
    description: 'Administrateur plateforme : gestion utilisateurs, catalogues, studios et paramètres.',
    isSystem: true,
    isSystemRole: true,
    permissions: ADMIN_PERMISSIONS,
  },
  {
    id: 'role-superadmin',
    name: 'SuperAdmin',
    description: 'Propriétaire unique de la plateforme : accès total et attribution des rôles privilégiés.',
    isSystem: true,
    isSystemRole: true,
    isProtected: true,
    permissions: ALL_PERMISSION_KEYS,
  },
];

/* -------------------------------------------------------------------------- */
/* Helpers                                                                     */
/* -------------------------------------------------------------------------- */

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, SCRYPT.keylen, {
    N: SCRYPT.N,
    r: SCRYPT.r,
    p: SCRYPT.p,
    maxmem: 64 * 1024 * 1024,
  });
  return `scrypt$${SCRYPT.N}$${SCRYPT.r}$${SCRYPT.p}$${salt}$${derived.toString('hex')}`;
}

export function verifyPassword(password: string, stored: string | null): boolean {
  if (!stored) return false;
  const parts = stored.split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
  const [, n, r, p, salt, hash] = parts;
  try {
    const derived = crypto.scryptSync(password, salt, hash.length / 2, {
      N: Number(n),
      r: Number(r),
      p: Number(p),
      maxmem: 64 * 1024 * 1024,
    });
    const expected = Buffer.from(hash, 'hex');
    return derived.length === expected.length && crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function sha256(value: string | Buffer): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export function newId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${crypto.randomBytes(4).toString('hex')}`;
}

export function slugify(value: string): string {
  return String(value)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

export function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

export function toSafeUser(user: StoredUser) {
  const { passwordHash: _passwordHash, ...safe } = user;
  return safe;
}

export function publicUser(user: StoredUser) {
  return {
    id: user.id,
    userName: user.userName,
    displayName: user.displayName,
    avatarUrl: user.avatarUrl,
    bio: user.bio,
    roles: user.roles,
    isActive: user.isActive,
    createdAt: user.createdAt,
  };
}

export function canTransition(from: PublicationStatus, to: PublicationStatus): boolean {
  return PUBLICATION_TRANSITIONS[from]?.includes(to) ?? false;
}

/* -------------------------------------------------------------------------- */
/* Rate limiter (fenêtre glissante en mémoire)                                 */
/* -------------------------------------------------------------------------- */

interface AttemptBucket {
  timestamps: number[];
}

export class SlidingWindowLimiter {
  private buckets = new Map<string, AttemptBucket>();

  constructor(
    private readonly max: number,
    private readonly windowMs: number,
  ) {}

  /** Enregistre une tentative. Retourne les informations de blocage. */
  hit(key: string): { blocked: boolean; retryAfterSeconds: number; remaining: number } {
    const now = Date.now();
    const bucket = this.buckets.get(key) ?? { timestamps: [] };
    bucket.timestamps = bucket.timestamps.filter((t) => now - t < this.windowMs);
    bucket.timestamps.push(now);
    this.buckets.set(key, bucket);

    if (bucket.timestamps.length > this.max) {
      const oldest = bucket.timestamps[0];
      return {
        blocked: true,
        retryAfterSeconds: Math.max(1, Math.ceil((oldest + this.windowMs - now) / 1000)),
        remaining: 0,
      };
    }
    return { blocked: false, retryAfterSeconds: 0, remaining: this.max - bucket.timestamps.length };
  }

  isBlocked(key: string): { blocked: boolean; retryAfterSeconds: number } {
    const now = Date.now();
    const bucket = this.buckets.get(key);
    if (!bucket) return { blocked: false, retryAfterSeconds: 0 };
    bucket.timestamps = bucket.timestamps.filter((t) => now - t < this.windowMs);
    if (bucket.timestamps.length > this.max) {
      return {
        blocked: true,
        retryAfterSeconds: Math.max(1, Math.ceil((bucket.timestamps[0] + this.windowMs - now) / 1000)),
      };
    }
    return { blocked: false, retryAfterSeconds: 0 };
  }

  reset(key: string): void {
    this.buckets.delete(key);
  }
}

/* -------------------------------------------------------------------------- */
/* Store                                                                       */
/* -------------------------------------------------------------------------- */

export interface SessionRecord {
  id: string;
  token: string;
  refreshToken: string;
  userId: string;
  createdAt: string;
  expiresAt: string;
  refreshExpiresAt: string;
  lastSeenAt: string;
  deviceName: string;
  platform: string;
  ipAddress: string;
  revoked: boolean;
}

export class PlatformStore {
  readonly dataDir: string;
  readonly dataFile: string;
  readonly uploadsDir: string;
  private data: PlatformDataFile;
  /** Sessions actives en mémoire : un redémarrage force la ré-authentification (le refresh reste possible). */
  readonly sessions = new Map<string, SessionRecord>();
  /** Compatibilité avec le reste du serveur legacy : token -> userId. */
  readonly activeTokens = new Map<string, string>();
  readonly loginLimiter = new SlidingWindowLimiter(MAX_LOGIN_ATTEMPTS, LOGIN_WINDOW_MS);
  readonly bootstrapLimiter = new SlidingWindowLimiter(5, LOGIN_WINDOW_MS);
  private saveScheduled = false;

  constructor(dataDir?: string) {
    this.dataDir = dataDir ?? process.env.PLATFORM_DATA_DIR ?? path.join(process.cwd(), 'data');
    this.dataFile = path.join(this.dataDir, 'platform-store.json');
    this.uploadsDir = path.join(this.dataDir, 'uploads');
    this.data = this.load();
    this.seedIfNeeded();
    this.ensureReservedSuperAdmin();
    this.ensureControlPlane();
    this.normalizeSystemRolePermissions();
    this.backfillPublishedSnapshots();
    this.persist();
  }

  /** Initialise ou répare le plan de contrôle (modules, thèmes, préférences). */
  private ensureControlPlane(): void {
    if (!Array.isArray(this.data.modules) || this.data.modules.length === 0) {
      this.data.modules = createDefaultModules();
    } else {
      for (const seeded of createDefaultModules()) {
        if (!this.data.modules.some((module) => module.id === seeded.id)) {
          this.data.modules.push(seeded);
        }
      }
    }

    if (!Array.isArray(this.data.themes)) this.data.themes = [];
    for (const builtin of BUILTIN_THEMES) {
      if (!this.data.themes.some((theme) => theme.id === builtin.id)) {
        this.data.themes.push(structuredClone(builtin));
      }
    }
    this.data.themes = this.data.themes.map((theme) => ({
      ...theme,
      tokens: sanitizeThemeTokens(theme.tokens),
    }));

    if (!this.data.appearance || typeof this.data.appearance !== 'object') {
      this.data.appearance = structuredClone(DEFAULT_APPEARANCE);
    }
    const defaultTheme = this.data.themes.find(
      (theme) => theme.id === this.data.appearance.defaultThemeId && theme.status !== 'archived',
    );
    if (!defaultTheme) {
      this.data.appearance.defaultThemeId = 'neutral-gray';
    }
    if (!this.data.preferences || typeof this.data.preferences !== 'object') {
      this.data.preferences = {};
    }
  }

  /* ----------------------------- Persistence ----------------------------- */

  private load(): PlatformDataFile {
    try {
      const raw = fs.readFileSync(this.dataFile, 'utf8');
      const parsed = JSON.parse(raw) as PlatformDataFile;
      if (parsed?.version === 1 && Array.isArray(parsed.users)) {
        return {
          ...parsed,
          roles: Array.isArray(parsed.roles) ? parsed.roles : structuredClone(INITIAL_ROLES),
          permissions: Array.isArray(parsed.permissions)
            ? parsed.permissions
            : structuredClone(INITIAL_PERMISSIONS),
          studios: Array.isArray(parsed.studios) ? parsed.studios : [],
          projects: Array.isArray(parsed.projects) ? parsed.projects : [],
          notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
          auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
          reports: Array.isArray(parsed.reports) ? parsed.reports : [],
          modules: Array.isArray(parsed.modules) ? parsed.modules : createDefaultModules(),
          themes: Array.isArray(parsed.themes) ? parsed.themes : structuredClone(BUILTIN_THEMES),
          appearance:
            parsed.appearance && typeof parsed.appearance === 'object'
              ? { ...structuredClone(DEFAULT_APPEARANCE), ...parsed.appearance }
              : structuredClone(DEFAULT_APPEARANCE),
          preferences:
            parsed.preferences && typeof parsed.preferences === 'object'
              ? parsed.preferences
              : {},
          favorites:
            parsed.favorites && typeof parsed.favorites === 'object' ? parsed.favorites : {},
          libraryOverrides:
            parsed.libraryOverrides && typeof parsed.libraryOverrides === 'object'
              ? parsed.libraryOverrides
              : {},
        };
      }
    } catch {
      /* premier démarrage ou fichier corrompu : on repart d'un état vide */
    }
    return {
      version: 1,
      users: [],
      roles: structuredClone(INITIAL_ROLES),
      permissions: structuredClone(INITIAL_PERMISSIONS),
      studios: [],
      projects: [],
      notifications: [],
      auditLogs: [],
      reports: [],
      modules: createDefaultModules(),
      themes: structuredClone(BUILTIN_THEMES),
      appearance: structuredClone(DEFAULT_APPEARANCE),
      preferences: {},
      favorites: {},
      libraryOverrides: {},
      superAdmin: {
        userName: RESERVED_SUPER_ADMIN_USERNAME,
        initialized: false,
        bootstrapTokenHash: null,
        bootstrapTokenIssuedAt: null,
        initializedAt: null,
      },
      seededDemoAccounts: false,
    };
  }

  /** Le Gestionnaire de publication consulte la revue, il n'administre pas les studios. */
  private normalizeSystemRolePermissions(): void {
    const publicationManager = this.data.roles.find((role) => role.name === 'Publication Manager');
    if (publicationManager) {
      publicationManager.permissions = publicationManager.permissions.filter(
        (permission) => permission !== 'studios.manage',
      );
      if (!publicationManager.permissions.includes('publication.review')) {
        publicationManager.permissions.push('publication.review');
      }
    }
    for (const user of this.data.users) {
      if (!user.roles.includes('Publication Manager')) continue;
      user.permissions = user.permissions.filter((permission) => permission !== 'studios.manage');
      if (!user.permissions.includes('publication.review')) {
        user.permissions.push('publication.review');
      }
    }
  }

  countActiveSessions(): number {
    const now = Date.now();
    return Array.from(this.sessions.values()).filter(
      (session) => !session.revoked && new Date(session.expiresAt).getTime() > now,
    ).length;
  }

  /** Migre les jeux déjà publiés avant l'introduction du snapshot public figé. */
  private backfillPublishedSnapshots(): void {
    for (const project of this.data.projects) {
      if (!project.publishedVersionId || project.publishedSnapshot) continue;
      if (project.currentVersionId !== project.publishedVersionId) continue;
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
    }
  }

  private seedIfNeeded(): void {
    if (this.data.users.length === 0) {
      const now = new Date().toISOString();
      const demoEnabled =
        process.env.SEED_DEMO_ACCOUNTS === 'true' ||
        (process.env.SEED_DEMO_ACCOUNTS !== 'false' && process.env.NODE_ENV !== 'production');
      if (demoEnabled) {
        const demoPassword = process.env.DEMO_SEED_PASSWORD || 'Admin!Game2026#';
        const demo = [
          ['user-admin', 'admin', 'admin@gamelauncher.local', 'Administrateur Système [DÉMO]', 'Administrator', demoPassword],
          ['user-mod', 'moderator', 'mod@gamelauncher.local', 'Modérateur Communauté [DÉMO]', 'Moderator', 'Mod!Game2026#'],
          ['user-pub', 'publication', 'publication@gamelauncher.local', 'Gestionnaire de Publication [DÉMO]', 'Publication Manager', 'Pub!Game2026#'],
          ['user-dev', 'studio_nova', 'dev@gamelauncher.local', 'Studio Nova [DÉMO]', 'Developer', 'Dev!Game2026#'],
          ['user-player', 'player_one', 'player@gamelauncher.local', 'Player One [DÉMO]', 'Member', 'Player!Game2026#'],
        ] as const;
        for (const [id, userName, email, displayName, roleName, password] of demo) {
          const role = this.data.roles.find((r) => r.name === roleName);
          this.data.users.push({
            id,
            userName,
            email,
            passwordHash: hashPassword(password),
            emailConfirmed: true,
            displayName,
            avatarUrl: null,
            bio: `Compte de démonstration — ${roleName}.`,
            isActive: true,
            roles: [roleName],
            permissions: role?.permissions ?? MEMBER_PERMISSIONS,
            createdAt: now,
          });
        }
        this.data.seededDemoAccounts = true;
      }
    }
    // Garantit la présence de tous les rôles système, sans écraser les rôles personnalisés.
    for (const role of INITIAL_ROLES) {
      if (!this.data.roles.some((r) => r.name.toLowerCase() === role.name.toLowerCase())) {
        this.data.roles.push(structuredClone(role));
      }
    }
  }

  private ensureReservedSuperAdmin(): void {
    const existing = this.data.users.find(
      (u) => u.userName.toLowerCase() === RESERVED_SUPER_ADMIN_USERNAME.toLowerCase(),
    );
    const superRole = this.data.roles.find((r) => r.name === SUPER_ADMIN_ROLE);
    if (existing) {
      // Le compte réservé est unique : corrige toute dérive de rôle ou d'état.
      existing.roles = [SUPER_ADMIN_ROLE];
      existing.permissions = superRole?.permissions ?? ALL_PERMISSION_KEYS;
      existing.isReserved = true;
      existing.emailConfirmed = true;
      this.data.superAdmin.userName = RESERVED_SUPER_ADMIN_USERNAME;
      this.data.superAdmin.initialized = Boolean(existing.passwordHash);
      // Interdit tout autre Super Admin.
      for (const user of this.data.users) {
        if (user.id !== existing.id && user.roles.includes(SUPER_ADMIN_ROLE)) {
          user.roles = ['Member'];
          user.permissions = MEMBER_PERMISSIONS;
        }
      }
      return;
    }

    // Si un ancien compte SuperAdmin de démo subsiste, il est rétrogradé.
    for (const user of this.data.users) {
      if (user.roles.includes(SUPER_ADMIN_ROLE)) {
        user.roles = ['Administrator'];
        user.permissions = ADMIN_PERMISSIONS;
      }
    }

    const bootstrapToken = this.resolveBootstrapToken();
    this.data.users.unshift({
      id: 'user-kenktra-7003',
      userName: RESERVED_SUPER_ADMIN_USERNAME,
      email: 'kenktra7003@gamelauncher.local',
      passwordHash: null,
      emailConfirmed: true,
      displayName: 'Kenktra_7003 — Propriétaire',
      avatarUrl: null,
      bio: 'Propriétaire unique de la plateforme GameLauncher.',
      isActive: true,
      roles: [SUPER_ADMIN_ROLE],
      permissions: superRole?.permissions ?? ALL_PERMISSION_KEYS,
      createdAt: new Date().toISOString(),
      isReserved: true,
    });
    this.data.superAdmin = {
      userName: RESERVED_SUPER_ADMIN_USERNAME,
      initialized: false,
      bootstrapTokenHash: sha256(bootstrapToken),
      bootstrapTokenIssuedAt: new Date().toISOString(),
      initializedAt: null,
    };
  }

  /**
   * Jeton d'initialisation à usage unique :
   *  - `SUPER_ADMIN_BOOTSTRAP_TOKEN` s'il est fourni par le déploiement ;
   *  - sinon un jeton aléatoire généré une seule fois, journalisé et écrit
   *    dans `data/superadmin-bootstrap-token.txt` (0600, non versionné).
   */
  private resolveBootstrapToken(): string {
    const fromEnv = String(process.env.SUPER_ADMIN_BOOTSTRAP_TOKEN || '').trim();
    if (fromEnv.length >= 24) return fromEnv;

    const generated = `gl-bootstrap-${crypto.randomBytes(24).toString('hex')}`;
    try {
      fs.mkdirSync(this.dataDir, { recursive: true });
      const tokenFile = path.join(this.dataDir, 'superadmin-bootstrap-token.txt');
      fs.writeFileSync(tokenFile, `${generated}\n`, { mode: 0o600, flag: 'wx' });
    } catch {
      /* le jeton reste disponible dans les logs serveur */
    }
    console.log(
      '\n============================================================\n' +
        ' GAMELAUNCHER — INITIALISATION DU SUPER ADMIN\n' +
        ` Compte réservé : ${RESERVED_SUPER_ADMIN_USERNAME}\n` +
        ` Jeton à usage unique : ${generated}\n` +
        ' Rendez-vous sur /superadmin-bootstrap pour définir le mot de passe.\n' +
        '============================================================\n',
    );
    return generated;
  }

  private schedulePersist(): void {
    if (this.saveScheduled) return;
    this.saveScheduled = true;
    setTimeout(() => {
      this.saveScheduled = false;
      this.persist();
    }, 25).unref?.();
  }

  persist(): void {
    try {
      fs.mkdirSync(this.dataDir, { recursive: true });
      const tmp = `${this.dataFile}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2), { mode: 0o600 });
      fs.renameSync(tmp, this.dataFile);
    } catch (err) {
      console.error('[platform-store] Échec de persistance :', (err as Error).message);
    }
  }

  save(): void {
    this.schedulePersist();
  }

  /** Écrit immédiatement le store sur disque (utilisé avant une sauvegarde manuelle). */
  flushNow(): void {
    this.persist();
  }

  /* ------------------------------- Users -------------------------------- */

  get users(): StoredUser[] {
    return this.data.users;
  }

  get roles(): RoleDefinition[] {
    return this.data.roles;
  }

  get permissions(): PermissionDefinition[] {
    return this.data.permissions;
  }

  get studios(): StudioRecord[] {
    return this.data.studios;
  }

  get projects(): StudioProject[] {
    return this.data.projects;
  }

  /** Supprime tous les projets d'un studio (appelé à la suppression du studio). */
  removeProjectsForStudio(studioId: string): void {
    this.data.projects = this.data.projects.filter((p) => p.studioId !== studioId);
    this.save();
  }

  get notifications(): PlatformNotification[] {
    return this.data.notifications;
  }

  get auditLogs(): AuditEntry[] {
    return this.data.auditLogs;
  }

  get reports(): StudioReport[] {
    return this.data.reports;
  }

  get modules(): ControlModuleDto[] {
    return this.data.modules;
  }

  get themes(): AppearanceThemeDto[] {
    return this.data.themes;
  }

  get appearance(): AppearanceSettingsDto {
    return this.data.appearance;
  }

  getThemeById(id: string): AppearanceThemeDto | undefined {
    return this.data.themes.find((theme) => theme.id === id);
  }

  getModuleById(id: string): ControlModuleDto | undefined {
    return this.data.modules.find((module) => module.id === id);
  }

  getUserPreferences(userId: string): UserPreferencesDto {
    const stored = this.data.preferences[userId];
    if (!stored) return { ...structuredClone(DEFAULT_PREFERENCES) };
    return {
      ...structuredClone(DEFAULT_PREFERENCES),
      ...stored,
      notifications: {
        ...DEFAULT_PREFERENCES.notifications,
        ...(stored.notifications ?? {}),
      },
    };
  }

  /** Vérifie qu’un thème est sélectionnable par cet utilisateur (hors brouillons admin). */
  isThemeAvailable(theme: AppearanceThemeDto, user: StoredUser | null): boolean {
    if (theme.status !== 'published') return false;
    if (!user) return theme.availability === 'public';
    if (user.roles.includes(SUPER_ADMIN_ROLE)) return true;
    switch (theme.availability) {
      case 'public':
        return true;
      case 'admins':
        return user.roles.includes('Administrator');
      case 'group':
        return (
          theme.userIds.includes(user.id) ||
          theme.roles.some((role) => user.roles.includes(role))
        );
      case 'private':
      default:
        return false;
    }
  }

  /** Thèmes visibles dans le sélecteur de l’utilisateur (ou du visiteur). */
  listAvailableThemes(user: StoredUser | null): AppearanceThemeDto[] {
    return this.data.themes.filter(
      (theme) => theme.status === 'published' && this.isThemeAvailable(theme, user),
    );
  }

  /**
   * Résolution de l’apparence :
   * thème imposé > thème de rôle > préférence personnelle > thème global.
   * Les paramètres de sécurité et le thème imposé restent prioritaires.
   */
  resolveThemeForUser(user: StoredUser | null): AppearanceThemeDto {
    const appearance = this.data.appearance;
    const findPublished = (id: string | null | undefined) => {
      if (!id) return null;
      const theme = this.getThemeById(id);
      return theme && theme.status === 'published' ? theme : null;
    };

    const mandatory = findPublished(appearance.mandatoryThemeId);
    if (mandatory) return mandatory;

    if (user) {
      for (const role of user.roles) {
        const roleTheme = findPublished(appearance.roleThemes[role]);
        // Un thème privé/groupe ne doit jamais fuiter via une affectation de rôle.
        if (roleTheme && this.isThemeAvailable(roleTheme, user)) return roleTheme;
      }
      if (appearance.allowUserThemeSelection) {
        const preference = this.data.preferences[user.id]?.themeId;
        const preferred = findPublished(preference);
        if (preferred && this.isThemeAvailable(preferred, user)) return preferred;
      }
    }

    const fallback = findPublished(appearance.defaultThemeId);
    if (fallback && this.isThemeAvailable(fallback, user)) return fallback;
    return (
      this.data.themes.find((theme) => theme.id === 'neutral-gray') ??
      structuredClone(BUILTIN_THEMES[0])
    );
  }

  /** Met à jour les préférences personnelles sans jamais contourner un thème imposé. */
  updateUserPreferences(
    user: StoredUser,
    payload: Partial<UserPreferencesDto>,
  ): { ok: true; preferences: UserPreferencesDto } | { ok: false; code: string; error: string } {
    const appearance = this.data.appearance;
    const current = this.getUserPreferences(user.id);
    const roleLocked = user.roles.some((role) => {
      const theme = this.getThemeById(appearance.roleThemes[role]);
      return Boolean(theme && theme.status === 'published');
    });
    if (payload.themeId !== undefined) {
      if (!appearance.allowUserThemeSelection) {
        return {
          ok: false,
          code: 'THEME_SELECTION_DISABLED',
          error: 'La sélection de thème est désactivée par le Super Admin.',
        };
      }
      if (appearance.mandatoryThemeId || roleLocked) {
        return {
          ok: false,
          code: 'THEME_LOCKED',
          error: 'Un thème obligatoire est imposé à votre compte.',
        };
      }
      if (payload.themeId !== null) {
        const theme = this.getThemeById(payload.themeId);
        if (!theme || !this.isThemeAvailable(theme, user)) {
          return { ok: false, code: 'THEME_NOT_AVAILABLE', error: 'Ce thème n’est pas disponible.' };
        }
      }
    }
    const next: UserPreferencesDto = {
      ...current,
      ...(payload.themeId !== undefined ? { themeId: payload.themeId } : {}),
      ...(payload.compactNavigation !== undefined
        ? { compactNavigation: Boolean(payload.compactNavigation) }
        : {}),
      ...(payload.reducedMotion !== undefined
        ? { reducedMotion: Boolean(payload.reducedMotion) }
        : {}),
      ...(payload.notifications !== undefined
        ? {
            notifications: {
              inApp: Boolean(payload.notifications?.inApp ?? true),
            },
          }
        : {}),
      updatedAt: new Date().toISOString(),
    };
    this.data.preferences[user.id] = next;
    this.save();
    return { ok: true, preferences: next };
  }

  /** Calcule l’état effectif d’un module pour un utilisateur (ou un visiteur). */
  getEffectiveModule(
    moduleId: string,
    user: Pick<StoredUser, 'id' | 'roles' | 'permissions'> | null,
  ): EffectiveModuleDto | null {
    const seen = new Set<string>();
    const evaluate = (id: string): EffectiveModuleDto | null => {
      const module = this.getModuleById(id);
      if (!module) return null;
      const base: EffectiveModuleDto = {
        id: module.id,
        name: module.name,
        version: module.version,
        route: module.route,
        enabled: false,
        visible: false,
        reason: 'disabled',
      };
      if (!module.implemented) return { ...base, reason: 'not-implemented' };
      if (!module.enabled) return { ...base, reason: 'disabled' };
      if (seen.has(id)) return { ...base, reason: 'dependency' };
      seen.add(id);
      for (const dependency of module.dependencies) {
        const parent = evaluate(dependency);
        if (!parent?.enabled) return { ...base, reason: 'dependency' };
      }
      if (!user) {
        if (module.scope !== 'public') return { ...base, reason: 'scope' };
        if (module.permissions.length > 0) return { ...base, reason: 'permission' };
        return { ...base, enabled: true, visible: !module.hidden, reason: module.hidden ? 'hidden' : 'enabled' };
      }
      const isSuper = user.roles.includes(SUPER_ADMIN_ROLE);
      if (!isSuper) {
        const permissionOk = module.permissions.every((permission) =>
          user.permissions.includes(permission),
        );
        if (!permissionOk) return { ...base, reason: 'permission' };
        const scopeOk =
          module.scope === 'public' ||
          (module.scope === 'private' && false) ||
          ((module.scope === 'selected-users' || module.scope === 'beta') &&
            (module.userIds.includes(user.id) ||
              module.roles.some((role) => user.roles.includes(role)))) ||
          (module.scope === 'roles' && module.roles.some((role) => user.roles.includes(role)));
        if (!scopeOk) return { ...base, reason: 'scope' };
      }
      const visible = !module.hidden || isSuper;
      return {
        ...base,
        enabled: true,
        visible,
        reason: visible ? 'enabled' : 'hidden',
      };
    };
    return evaluate(moduleId);
  }

  getEffectiveModules(
    user: Pick<StoredUser, 'id' | 'roles' | 'permissions'> | null,
  ): EffectiveModuleDto[] {
    return this.data.modules
      .map((module) => this.getEffectiveModule(module.id, user))
      .filter((module): module is EffectiveModuleDto => Boolean(module));
  }

  /** Vérification backend : un module désactivé ou hors portée est refusé. */
  isModuleEnabled(
    moduleId: string,
    user: Pick<StoredUser, 'id' | 'roles' | 'permissions'> | null,
  ): boolean {
    return Boolean(this.getEffectiveModule(moduleId, user)?.enabled);
  }

  updateModule(
    id: string,
    payload: UpdateModulePayloadDto,
    actorUserName: string,
  ): { ok: true; module: ControlModuleDto } | { ok: false; error: string } {
    const module = this.getModuleById(id);
    if (!module) return { ok: false, error: 'Module introuvable.' };
    if (payload.enabled === true && !module.implemented) {
      return { ok: false, error: 'Ce module doit d’abord être implémenté et validé.' };
    }
    const previous = { ...module, history: [...module.history] };
    if (payload.enabled !== undefined) module.enabled = Boolean(payload.enabled);
    if (payload.scope !== undefined) module.scope = payload.scope as ModuleScope;
    if (payload.hidden !== undefined) module.hidden = Boolean(payload.hidden);
    if (payload.roles !== undefined) module.roles = payload.roles.slice(0, 80);
    if (payload.userIds !== undefined) module.userIds = payload.userIds.slice(0, 500);
    if (payload.permissions !== undefined) module.permissions = payload.permissions.slice(0, 80);
    if (payload.config !== undefined) {
      module.config = Object.fromEntries(
        Object.entries(payload.config)
          .filter(([key]) => /^[a-zA-Z0-9_.-]{1,60}$/.test(key))
          .slice(0, 60),
      );
    }
    module.updatedAt = new Date().toISOString();
    module.history.unshift({
      at: module.updatedAt,
      actorUserName,
      action: payload.enabled === false ? 'module.disabled' : 'module.updated',
      summary: `Configuration du module « ${module.name} » mise à jour.`,
    });
    module.history = module.history.slice(0, 50);
    this.audit({
      actorUserName,
      action: payload.enabled === false ? 'module.disabled' : 'module.updated',
      entityType: 'Module',
      entityId: module.id,
      summary: `Module « ${module.name} » : portée ${module.scope}, ${module.enabled ? 'actif' : 'inactif'}.`,
      previousState: previous,
      newState: module,
    });
    this.save();
    return { ok: true, module };
  }

  createModule(
    payload: CreateModulePayloadDto,
    actorUserName: string,
  ): { ok: true; module: ControlModuleDto } | { ok: false; error: string } {
    const id = String(payload.id || '').trim().toLowerCase();
    if (!/^[a-z0-9][a-z0-9-]{1,48}$/.test(id)) {
      return { ok: false, error: 'Identifiant de module invalide (minuscules, chiffres et tirets).' };
    }
    if (this.getModuleById(id)) return { ok: false, error: 'Ce module existe déjà.' };
    const timestamp = new Date().toISOString();
    const module: ControlModuleDto = {
      id,
      name: String(payload.name || id).slice(0, 100),
      description: String(payload.description || '').slice(0, 500),
      version: String(payload.version || '0.1.0').slice(0, 24),
      category: payload.category ?? 'Système',
      route: payload.route ? String(payload.route).slice(0, 120) : null,
      icon: 'Boxes',
      implemented: false,
      enabled: false,
      scope: 'private',
      hidden: true,
      roles: [],
      userIds: [],
      permissions: Array.isArray(payload.permissions) ? payload.permissions.slice(0, 40) : [],
      dependencies: Array.isArray(payload.dependencies) ? payload.dependencies.slice(0, 40) : [],
      config: {},
      history: [
        {
          at: timestamp,
          actorUserName,
          action: 'module.registered',
          summary: 'Définition enregistrée. Implémentation et validation requises avant activation.',
        },
      ],
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    this.data.modules.push(module);
    this.audit({
      actorUserName,
      action: 'module.registered',
      entityType: 'Module',
      entityId: module.id,
      summary: `Nouveau module « ${module.name} » enregistré (non implémenté, désactivé).`,
      newState: module,
    });
    this.save();
    return { ok: true, module };
  }

  createTheme(
    payload: {
      name: string;
      description?: string;
      style: AppearanceThemeDto['style'];
      availability?: AppearanceThemeDto['availability'];
      roles?: string[];
      userIds?: string[];
      recommended?: boolean;
      tokens: AppearanceThemeDto['tokens'];
    },
    actorUserName: string,
  ): { ok: true; theme: AppearanceThemeDto } | { ok: false; error: string } {
    const name = String(payload.name || '').trim().slice(0, 80);
    if (name.length < 2) return { ok: false, error: 'Le nom du thème est requis.' };
    const baseId = slugify(name) || 'theme';
    let id = baseId;
    let index = 2;
    while (this.getThemeById(id) || BUILTIN_THEMES.some((theme) => theme.id === id)) {
      id = `${baseId}-${index++}`;
    }
    const timestamp = new Date().toISOString();
    const theme: AppearanceThemeDto = {
      id,
      name,
      description: String(payload.description || '').slice(0, 500),
      style: payload.style === 'glass' ? 'glass' : 'neutral',
      status: 'draft',
      availability: payload.availability ?? 'private',
      roles: Array.isArray(payload.roles) ? payload.roles.slice(0, 40) : [],
      userIds: Array.isArray(payload.userIds) ? payload.userIds.slice(0, 200) : [],
      recommended: Boolean(payload.recommended),
      version: 1,
      tokens: sanitizeThemeTokens(payload.tokens),
      createdBy: actorUserName,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    this.data.themes.push(theme);
    this.audit({
      actorUserName,
      action: 'theme.created',
      entityType: 'Theme',
      entityId: theme.id,
      summary: `Création du thème « ${theme.name} » (${theme.style}).`,
      newState: theme,
    });
    this.save();
    return { ok: true, theme };
  }

  updateTheme(
    id: string,
    payload: {
      name?: string;
      description?: string;
      style?: AppearanceThemeDto['style'];
      status?: AppearanceThemeDto['status'];
      availability?: AppearanceThemeDto['availability'];
      roles?: string[];
      userIds?: string[];
      recommended?: boolean;
      tokens?: Partial<AppearanceThemeDto['tokens']>;
    },
    actorUserName: string,
  ): { ok: true; theme: AppearanceThemeDto } | { ok: false; error: string } {
    const theme = this.getThemeById(id);
    if (!theme) return { ok: false, error: 'Thème introuvable.' };
    const previous = JSON.parse(JSON.stringify(theme)) as AppearanceThemeDto;
    if (theme.createdBy === 'system' && theme.id === 'neutral-gray' && payload.status === 'archived') {
      return { ok: false, error: 'Le thème neutre par défaut ne peut pas être archivé.' };
    }
    if (theme.id === 'liquid-glass' && payload.status === 'archived') {
      return { ok: false, error: 'Le thème Liquid Glass est conservé comme thème système.' };
    }
    if (payload.name !== undefined) theme.name = String(payload.name).trim().slice(0, 80) || theme.name;
    if (payload.description !== undefined) theme.description = String(payload.description).slice(0, 500);
    if (payload.style !== undefined) theme.style = payload.style === 'glass' ? 'glass' : 'neutral';
    if (payload.availability !== undefined) theme.availability = payload.availability;
    if (payload.roles !== undefined) theme.roles = payload.roles.slice(0, 40);
    if (payload.userIds !== undefined) theme.userIds = payload.userIds.slice(0, 200);
    if (payload.recommended !== undefined) theme.recommended = Boolean(payload.recommended);
    if (payload.tokens !== undefined) theme.tokens = sanitizeThemeTokens(payload.tokens, theme.tokens);
    if (payload.status !== undefined) theme.status = payload.status;
    theme.version += 1;
    theme.updatedAt = new Date().toISOString();
    this.audit({
      actorUserName,
      action: 'theme.updated',
      entityType: 'Theme',
      entityId: theme.id,
      summary: `Mise à jour du thème « ${theme.name} » (v${theme.version}).`,
      previousState: previous,
      newState: theme,
    });
    this.save();
    return { ok: true, theme };
  }

  duplicateTheme(
    id: string,
    actorUserName: string,
  ): { ok: true; theme: AppearanceThemeDto } | { ok: false; error: string } {
    const source = this.getThemeById(id);
    if (!source) return { ok: false, error: 'Thème introuvable.' };
    return this.createTheme(
      {
        name: `${source.name} — copie`,
        description: source.description,
        style: source.style,
        availability: 'private',
        recommended: false,
        tokens: source.tokens,
      },
      actorUserName,
    );
  }

  setDefaultTheme(
    id: string,
    actorUserName: string,
  ): { ok: true; theme: AppearanceThemeDto } | { ok: false; error: string } {
    const theme = this.getThemeById(id);
    if (!theme) return { ok: false, error: 'Thème introuvable.' };
    if (theme.status !== 'published') {
      return { ok: false, error: 'Publiez le thème avant de le définir par défaut.' };
    }
    const previous = { ...this.data.appearance };
    this.data.appearance.defaultThemeId = theme.id;
    this.data.appearance.updatedAt = new Date().toISOString();
    this.data.appearance.updatedBy = actorUserName;
    this.audit({
      actorUserName,
      action: 'appearance.default-theme.updated',
      entityType: 'Appearance',
      entityId: 'global',
      summary: `Thème global par défaut : « ${theme.name} ».`,
      previousState: previous,
      newState: this.data.appearance,
    });
    this.save();
    return { ok: true, theme };
  }

  updateAppearance(
    payload: Partial<AppearanceSettingsDto>,
    actorUserName: string,
  ): { ok: true; appearance: AppearanceSettingsDto } | { ok: false; error: string } {
    const previous = { ...this.data.appearance };
    const next = { ...this.data.appearance };
    const validTheme = (id: string | null | undefined) => {
      if (id === null || id === undefined) return true;
      return Boolean(this.getThemeById(id));
    };
    if (payload.defaultThemeId !== undefined) {
      if (!validTheme(payload.defaultThemeId)) return { ok: false, error: 'Thème par défaut introuvable.' };
      const defaultTheme = payload.defaultThemeId
        ? this.getThemeById(payload.defaultThemeId)
        : null;
      if (defaultTheme && defaultTheme.status !== 'published') {
        return { ok: false, error: 'Le thème par défaut doit être publié.' };
      }
      next.defaultThemeId = payload.defaultThemeId;
    }
    if (payload.mandatoryThemeId !== undefined) {
      if (!validTheme(payload.mandatoryThemeId)) return { ok: false, error: 'Thème obligatoire introuvable.' };
      if (payload.mandatoryThemeId) {
        const theme = this.getThemeById(payload.mandatoryThemeId);
        if (!theme || theme.status !== 'published') {
          return { ok: false, error: 'Le thème obligatoire doit être publié.' };
        }
      }
      next.mandatoryThemeId = payload.mandatoryThemeId;
    }
    if (payload.roleThemes !== undefined) {
      const entries = Object.entries(payload.roleThemes).filter(([, themeId]) => {
        const theme = this.getThemeById(themeId);
        return Boolean(theme && theme.status === 'published');
      });
      next.roleThemes = Object.fromEntries(entries);
    }
    if (payload.allowUserThemeSelection !== undefined) {
      next.allowUserThemeSelection = Boolean(payload.allowUserThemeSelection);
    }
    if (payload.allowUserLayoutCustomization !== undefined) {
      next.allowUserLayoutCustomization = Boolean(payload.allowUserLayoutCustomization);
    }
    next.updatedAt = new Date().toISOString();
    next.updatedBy = actorUserName;
    this.data.appearance = next;
    this.audit({
      actorUserName,
      action: 'appearance.updated',
      entityType: 'Appearance',
      entityId: 'global',
      summary: 'Paramètres globaux d’apparence mis à jour.',
      previousState: previous,
      newState: next,
    });
    this.save();
    return { ok: true, appearance: next };
  }

  /** Restaure uniquement l’apparence globale ; les thèmes personnalisés restent intacts. */
  resetAppearance(
    actorUserName: string,
  ): { ok: true; appearance: AppearanceSettingsDto } | { ok: false; error: string } {
    const previous = { ...this.data.appearance };
    const next: AppearanceSettingsDto = {
      ...structuredClone(DEFAULT_APPEARANCE),
      updatedAt: new Date().toISOString(),
      updatedBy: actorUserName,
    };
    this.data.appearance = next;
    this.audit({
      actorUserName,
      action: 'appearance.reset',
      entityType: 'Appearance',
      entityId: 'global',
      summary: 'Restauration de l’apparence globale par défaut (neutre gris).',
      previousState: previous,
      newState: next,
      severity: 'warning',
    });
    this.save();
    return { ok: true, appearance: next };
  }

  /** Restaure les réglages des modules sans supprimer les données des joueurs. */
  resetModules(actorUserName: string): { ok: true; modules: ControlModuleDto[] } {
    const previous = structuredClone(this.data.modules);
    this.data.modules = createDefaultModules().map((module) => ({
      ...module,
      history: [
        {
          at: new Date().toISOString(),
          actorUserName,
          action: 'module.reset',
          summary: 'Réinitialisation de la configuration du module.',
        },
      ],
    }));
    this.audit({
      actorUserName,
      action: 'module.reset-all',
      entityType: 'Module',
      entityId: 'all',
      summary: 'Restauration de la configuration par défaut de tous les modules.',
      previousState: previous,
      newState: this.data.modules,
      severity: 'warning',
    });
    this.save();
    return { ok: true, modules: this.data.modules };
  }

  get superAdminState() {
    return {
      userName: this.data.superAdmin.userName,
      initialized: this.data.superAdmin.initialized,
      initializedAt: this.data.superAdmin.initializedAt,
    };
  }

  findUserById(id: string): StoredUser | undefined {
    return this.data.users.find((u) => u.id === id);
  }

  findUserByIdentifier(identifier: string): StoredUser | undefined {
    const clean = String(identifier || '').trim().toLowerCase();
    return this.data.users.find(
      (u) => u.userName.toLowerCase() === clean || u.email.toLowerCase() === clean,
    );
  }

  getSuperAdmin(): StoredUser {
    const user = this.data.users.find(
      (u) => u.userName.toLowerCase() === RESERVED_SUPER_ADMIN_USERNAME.toLowerCase(),
    );
    if (!user) throw new Error('Compte Super Admin réservé introuvable.');
    return user;
  }

  isReservedAccount(user: StoredUser): boolean {
    return user.userName.toLowerCase() === RESERVED_SUPER_ADMIN_USERNAME.toLowerCase();
  }

  syncRolePermissions(): void {
    const superRole = this.data.roles.find((r) => r.name === SUPER_ADMIN_ROLE);
    for (const user of this.data.users) {
      if (user.roles.includes(SUPER_ADMIN_ROLE)) {
        user.permissions = superRole?.permissions ?? ALL_PERMISSION_KEYS;
      }
    }
    this.save();
  }

  /** Initialise le Super Admin avec le jeton de bootstrap à usage unique. */
  bootstrapSuperAdmin(
    bootstrapToken: string,
    password: string,
  ): { ok: true; user: StoredUser } | { ok: false; error: string; code: string } {
    if (this.data.superAdmin.initialized) {
      return {
        ok: false,
        code: 'SUPERADMIN_ALREADY_INITIALIZED',
        error: 'Le Super Admin est déjà initialisé. Utilisez la procédure de changement de mot de passe.',
      };
    }
    const expected = this.data.superAdmin.bootstrapTokenHash;
    if (!expected || !bootstrapToken || sha256(bootstrapToken) !== expected) {
      return { ok: false, code: 'INVALID_BOOTSTRAP_TOKEN', error: "Jeton d'initialisation invalide." };
    }
    if (typeof password !== 'string' || password.length < 12) {
      return {
        ok: false,
        code: 'WEAK_PASSWORD',
        error: 'Le mot de passe doit contenir au moins 12 caractères.',
      };
    }
    if (!/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/[0-9]/.test(password)) {
      return {
        ok: false,
        code: 'WEAK_PASSWORD',
        error: 'Le mot de passe doit contenir minuscules, majuscules et chiffres.',
      };
    }
    const user = this.getSuperAdmin();
    user.passwordHash = hashPassword(password);
    user.createdAt = new Date().toISOString();
    this.data.superAdmin.initialized = true;
    this.data.superAdmin.initializedAt = new Date().toISOString();
    this.data.superAdmin.bootstrapTokenHash = null;
    this.data.superAdmin.bootstrapTokenIssuedAt = null;
    this.audit({
      actorUserName: RESERVED_SUPER_ADMIN_USERNAME,
      action: 'superadmin.bootstrap.completed',
      entityType: 'User',
      entityId: user.id,
      summary: 'Initialisation du compte Super Admin réservé (mot de passe défini).',
      severity: 'critical',
    });
    this.persist();
    return { ok: true, user };
  }

  /* ------------------------------ Sessions ------------------------------ */

  createSession(
    user: StoredUser,
    meta: { deviceName?: string; platform?: string; ipAddress?: string },
  ): SessionRecord {
    const now = Date.now();
    const token = `gl_${crypto.randomBytes(32).toString('hex')}`;
    const refreshToken = `glr_${crypto.randomBytes(32).toString('hex')}`;
    const session: SessionRecord = {
      id: newId('sess'),
      token,
      refreshToken,
      userId: user.id,
      createdAt: new Date(now).toISOString(),
      expiresAt: new Date(now + ACCESS_TOKEN_TTL_MS).toISOString(),
      refreshExpiresAt: new Date(now + REFRESH_TOKEN_TTL_MS).toISOString(),
      lastSeenAt: new Date(now).toISOString(),
      deviceName: meta.deviceName?.slice(0, 120) || 'Client GameLauncher',
      platform: meta.platform?.slice(0, 60) || 'web',
      ipAddress: meta.ipAddress || '127.0.0.1',
      revoked: false,
    };
    this.sessions.set(session.id, session);
    this.activeTokens.set(token, user.id);
    user.lastLoginAt = session.createdAt;
    this.save();
    return session;
  }

  getSessionByToken(token: string): SessionRecord | null {
    if (!token) return null;
    for (const session of this.sessions.values()) {
      if (session.token === token) {
        if (session.revoked || new Date(session.expiresAt).getTime() < Date.now()) return null;
        return session;
      }
    }
    return null;
  }

  getSessionByRefreshToken(refreshToken: string): SessionRecord | null {
    for (const session of this.sessions.values()) {
      if (
        session.refreshToken === refreshToken &&
        !session.revoked &&
        new Date(session.refreshExpiresAt).getTime() > Date.now()
      ) {
        return session;
      }
    }
    return null;
  }

  rotateSession(session: SessionRecord): SessionRecord {
    session.token = `gl_${crypto.randomBytes(32).toString('hex')}`;
    session.refreshToken = `glr_${crypto.randomBytes(32).toString('hex')}`;
    session.expiresAt = new Date(Date.now() + ACCESS_TOKEN_TTL_MS).toISOString();
    session.refreshExpiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_MS).toISOString();
    session.lastSeenAt = new Date().toISOString();
    this.activeTokens.set(session.token, session.userId);
    return session;
  }

  revokeSession(sessionId: string): boolean {
    const session = this.sessions.get(sessionId);
    if (!session) return false;
    session.revoked = true;
    this.activeTokens.delete(session.token);
    return true;
  }

  revokeAllSessions(userId: string, exceptSessionId?: string): number {
    let count = 0;
    for (const session of this.sessions.values()) {
      if (session.userId === userId && session.id !== exceptSessionId) {
        session.revoked = true;
        this.activeTokens.delete(session.token);
        count += 1;
      }
    }
    return count;
  }

  listUserSessions(userId: string, currentSessionId?: string) {
    return Array.from(this.sessions.values())
      .filter((s) => s.userId === userId && !s.revoked)
      .map((s) => ({
        id: s.id,
        deviceName: s.deviceName,
        platform: s.platform,
        ipAddress: s.ipAddress,
        createdAt: s.createdAt,
        lastSeenAt: s.lastSeenAt,
        expiresAt: s.expiresAt,
        isCurrent: s.id === currentSessionId,
        isRevoked: s.revoked,
      }));
  }

  /* ------------------------------ Favoris -------------------------------- */

  getUserFavoriteIds(userId: string): string[] {
    const list = this.data.favorites[userId];
    return Array.isArray(list) ? list.filter((id) => typeof id === 'string') : [];
  }

  setUserFavorite(userId: string, gameId: string, favorite: boolean): string[] {
    const current = this.getUserFavoriteIds(userId);
    const next = favorite
      ? Array.from(new Set([...current, gameId]))
      : current.filter((id) => id !== gameId);
    this.data.favorites[userId] = next.slice(0, 1000);
    this.save();
    return this.data.favorites[userId];
  }

  /* ------------------------- Bibliothèques admin ------------------------- */

  getLibraryOverride(userId: string): {
    added: Array<{ gameId: string; version: string | null; addedAt: string; addedBy: string }>;
    hidden: string[];
  } {
    const current = this.data.libraryOverrides[userId];
    return {
      added: Array.isArray(current?.added) ? current.added : [],
      hidden: Array.isArray(current?.hidden) ? current.hidden : [],
    };
  }

  setLibraryOverride(
    userId: string,
    override: {
      added: Array<{ gameId: string; version: string | null; addedAt: string; addedBy: string }>;
      hidden: string[];
    },
  ): void {
    this.data.libraryOverrides[userId] = {
      added: override.added.slice(0, 500),
      hidden: Array.from(new Set(override.hidden)).slice(0, 500),
    };
    this.save();
  }

  /* ------------------------------ Password ------------------------------ */

  resetPasswordToken(user: StoredUser): { token: string; expiresAt: string } {
    const token = crypto.randomBytes(24).toString('hex');
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString();
    // Le jeton est stocké haché avec expiration dans le champ dédié aux jetons de récupération.
    this.data.notifications.push({
      id: newId('pwd'),
      userId: user.id,
      title: '__password_reset__',
      message: `${sha256(token)}|${expiresAt}`,
      tone: 'info',
      link: null,
      read: false,
      createdAt: new Date().toISOString(),
    });
    this.save();
    return { token, expiresAt };
  }

  consumePasswordResetToken(user: StoredUser, token: string): boolean {
    const entry = this.data.notifications.find(
      (n) => n.userId === user.id && n.title === '__password_reset__' && !n.read,
    );
    if (!entry) return false;
    const [hash, expiresAt] = entry.message.split('|');
    if (!expiresAt || new Date(expiresAt).getTime() < Date.now()) return false;
    if (sha256(token) !== hash) return false;
    entry.read = true;
    this.save();
    return true;
  }

  /* -------------------------------- Audit -------------------------------- */

  audit(params: {
    actorUserName: string;
    action: string;
    entityType: string;
    entityId: string;
    summary: string;
    previousState?: unknown;
    newState?: unknown;
    severity?: 'info' | 'warning' | 'critical';
    ipAddress?: string;
  }): AuditEntry {
    const entry: AuditEntry = {
      id: newId('audit'),
      actorUserName: params.actorUserName || 'system',
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId,
      summary: params.summary,
      previousState: params.previousState === undefined ? null : JSON.stringify(params.previousState),
      newState: params.newState === undefined ? null : JSON.stringify(params.newState),
      severity: params.severity ?? 'info',
      ipAddress: params.ipAddress || '127.0.0.1',
      createdAt: new Date().toISOString(),
    };
    this.data.auditLogs.unshift(entry);
    if (this.data.auditLogs.length > 2000) this.data.auditLogs.length = 2000;
    this.save();
    return entry;
  }

  notify(params: {
    userId: string;
    title: string;
    message: string;
    tone?: PlatformNotification['tone'];
    link?: string | null;
  }): PlatformNotification {
    const notification: PlatformNotification = {
      id: newId('notif'),
      userId: params.userId,
      title: params.title,
      message: params.message,
      tone: params.tone ?? 'info',
      link: params.link ?? null,
      read: false,
      createdAt: new Date().toISOString(),
    };
    this.data.notifications.unshift(notification);
    if (this.data.notifications.length > 1000) this.data.notifications.length = 1000;
    this.save();
    return notification;
  }
}

export const platformStore = new PlatformStore();

/** Vues mutables partagées avec les routes historiques du serveur. */
export const USERS = platformStore.users;
export const ROLES = platformStore.roles;
export const PERMISSIONS = platformStore.permissions;
export const activeTokens = platformStore.activeTokens;
