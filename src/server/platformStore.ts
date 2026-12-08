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
    this.normalizeSystemRolePermissions();
    this.backfillPublishedSnapshots();
    this.persist();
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
