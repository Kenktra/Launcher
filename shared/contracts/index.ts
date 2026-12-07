import type {
  CpuArchitecture,
  GameManifest,
  InstallationState,
  PublicationStatus,
  RuntimeKind,
  TargetPlatform,
  UserRoleName,
} from '../types';

export interface ApiEnvelope<T> {
  success: boolean;
  data: T;
  message?: string;
  errors?: string[];
}

export interface PagedResult<T> {
  items: T[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

// --- Auth & Users ---
export interface AuthUserDto {
  id: string;
  userName: string;
  email: string;
  emailConfirmed: boolean;
  displayName: string;
  avatarUrl?: string | null;
  bio?: string | null;
  isActive: boolean;
  roles: UserRoleName[];
  permissions: string[];
  createdAt: string;
}

export interface AuthResponseDto {
  accessToken: string;
  refreshToken: string;
  expiresAt: string;
  sessionId: string;
  emailConfirmationTokenPreview?: string;
  user: AuthUserDto;
}

export interface RegisterRequestDto {
  userName: string;
  email: string;
  password: string;
  displayName?: string;
}

export interface LoginRequestDto {
  identifier: string; // username or email
  password: string;
  deviceName?: string;
  platform?: string;
}

export interface UserSessionDto {
  id: string;
  deviceName: string;
  platform: string;
  ipAddress?: string;
  createdAt: string;
  lastSeenAt: string;
  expiresAt: string;
  isCurrent: boolean;
  isRevoked: boolean;
}

export interface PublicProfileDto {
  id: string;
  userName: string;
  displayName: string;
  avatarUrl?: string | null;
  bio?: string | null;
  roles: UserRoleName[];
  joinedAt: string;
  favoriteGamesCount: number;
  reviewsCount: number;
  totalLaunchesCount: number;
  totalPlayTimeMinutes: number;
  favoriteGames: GameSummaryDto[];
  developerStudio?: DeveloperProfileDto | null;
}

// --- Games, Categories, Versions & Builds ---
export interface CategoryDto {
  id: string;
  name: string;
  slug: string;
  description: string;
  iconName: string;
  gamesCount: number;
}

export interface DeveloperProfileDto {
  id: string;
  userId: string;
  studioName: string;
  slug: string;
  bio: string;
  websiteUrl?: string | null;
  isVerified: boolean;
  publishedGamesCount: number;
  totalDownloads: number;
}

export interface GameBuildDto {
  id: string;
  versionId: string;
  platform: TargetPlatform;
  architecture: CpuArchitecture;
  runtime: RuntimeKind;
  entryPoint: string;
  fileName: string;
  sizeBytes: number;
  sha256: string;
  downloadUrl: string;
  webPlayEntryUrl?: string | null;
  createdAt: string;
}

export interface GameVersionDto {
  id: string;
  gameId: string;
  versionNumber: string;
  changelog: string;
  status: PublicationStatus;
  moderationNotes?: string | null;
  publishedAt?: string | null;
  createdAt: string;
  manifest?: GameManifest | null;
  builds: GameBuildDto[];
}

export interface GameSummaryDto {
  id: string;
  slug: string;
  title: string;
  shortDescription: string;
  coverImageUrl: string;
  bannerImageUrl?: string | null;
  developerName: string;
  developerSlug: string;
  primaryCategory: string;
  categories: string[];
  programmingLanguage: string;
  engineOrFramework: string;
  currentVersion: string;
  totalSizeBytes: number;
  publishedAt?: string | null;
  status: PublicationStatus;
  supportedPlatforms: TargetPlatform[];
  supportedRuntimes: RuntimeKind[];
  averageRating: number;
  reviewsCount: number;
  downloadsCount: number;
  launchesCount: number;
  isDemoContent: boolean;
  isFavorite?: boolean;
}

export interface GameDetailDto extends GameSummaryDto {
  description: string;
  galleryImages: string[];
  versions: GameVersionDto[];
  latestManifest?: GameManifest | null;
  launchConfig: {
    canPlayInWeb: boolean;
    webLaunchUrl?: string | null;
    requiresDesktopForNative: boolean;
    availableTargets: Array<{
      buildId: string;
      platform: TargetPlatform;
      architecture: CpuArchitecture;
      runtime: RuntimeKind;
      entryPoint: string;
      sizeBytes: number;
      sha256: string;
      downloadUrl: string;
    }>;
  };
}

// --- Reviews, Comments, Reports & Notifications ---
export interface ReviewCommentDto {
  id: string;
  reviewId: string;
  authorUserName: string;
  authorDisplayName: string;
  authorAvatarUrl?: string | null;
  content: string;
  createdAt: string;
}

export interface GameReviewDto {
  id: string;
  gameId: string;
  userId: string;
  authorUserName: string;
  authorDisplayName: string;
  authorAvatarUrl?: string | null;
  rating: number;
  title: string;
  content: string;
  helpfulCount: number;
  createdAt: string;
  comments: ReviewCommentDto[];
}

export interface NotificationDto {
  id: string;
  type: 'System' | 'Moderation' | 'Release' | 'Community' | 'Security';
  title: string;
  message: string;
  actionUrl?: string | null;
  isRead: boolean;
  createdAt: string;
}

export interface ReportDto {
  id: string;
  reporterUserName: string;
  targetType: 'Game' | 'Review' | 'Comment' | 'User';
  targetId: string;
  reason: string;
  details: string;
  status: 'Open' | 'Investigating' | 'Resolved' | 'Dismissed';
  resolutionNotes?: string | null;
  createdAt: string;
}

// --- Installations & Desktop Tauri IPC ---
export interface GameInstallationDto {
  id: string;
  gameId: string;
  gameTitle: string;
  coverImageUrl: string;
  installedVersion: string;
  latestVersion: string;
  updateAvailable: boolean;
  platform: TargetPlatform;
  architecture: CpuArchitecture;
  runtime: RuntimeKind;
  installPath: string;
  entryPoint: string;
  sizeBytes: number;
  sha256: string;
  firstLaunchConfirmed: boolean;
  installedAt: string;
  lastLaunchedAt?: string | null;
}

export interface DesktopDownloadTaskDto {
  taskId: string;
  gameId: string;
  buildId: string;
  versionNumber: string;
  gameTitle: string;
  coverImageUrl: string;
  downloadUrl: string;
  expectedSha256: string;
  totalBytes: number;
  downloadedBytes: number;
  speedBytesPerSec: number;
  state: InstallationState;
  errorMessage?: string | null;
}

// --- Integrations & Admin ---
export interface IntegrationPluginDto {
  id: string;
  providerKey: string;
  displayName: string;
  description: string;
  category: 'Storefront' | 'Social' | 'Analytics' | 'Engine';
  isEnabled: boolean;
  isConfigured: boolean;
  lastSyncedAt?: string | null;
  capabilities: string[];
}

export interface AuditLogDto {
  id: string;
  actorUserName: string;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  ipAddress?: string | null;
  createdAt: string;
  previousState?: string | null;
  newState?: string | null;
  severity?: 'info' | 'warning' | 'critical';
}

export interface SystemServiceStatusDto {
  key: string;
  name: string;
  category: 'Core' | 'Database' | 'Storage' | 'Realtime' | 'Security';
  status: 'Operational' | 'Degraded' | 'Maintenance';
  latencyMs: number;
  uptimePercent: number;
  details: string;
  lastCheckedAt: string;
}

export interface SystemTaskItemDto {
  id: string;
  name: string;
  category: string;
  status: 'Running' | 'Completed' | 'Scheduled';
  progressPercent: number;
  lastRunAt: string;
  durationMs: number;
}

export interface SystemIncidentDto {
  id: string;
  severity: 'info' | 'warning' | 'critical';
  service: string;
  title: string;
  description: string;
  status: 'Resolved' | 'Monitoring' | 'Investigating';
  occurredAt: string;
}

export interface SystemBackupDto {
  id: string;
  label: string;
  createdBy: string;
  sizeBytes: number;
  tablesIncluded: string[];
  sha256: string;
  status: 'Verified' | 'Completed';
  createdAt: string;
}

export interface SystemHealthOverviewDto {
  overallStatus: 'Operational' | 'Degraded' | 'Maintenance';
  uptimeSeconds: number;
  cpuUsagePercent: number;
  memoryUsedMb: number;
  memoryTotalMb: number;
  storageUsedBytes: number;
  storageQuotaBytes: number;
  activeConnectionsCount: number;
  activeTasksCount: number;
  errorCount24h: number;
  services: SystemServiceStatusDto[];
  activeTasks: SystemTaskItemDto[];
  recentIncidents: SystemIncidentDto[];
  backups: SystemBackupDto[];
}

export interface UserActivityInspectorDto {
  userId: string;
  userName: string;
  displayName: string;
  lastLoginAt: string;
  totalConnectionsCount: number;
  activeSessions: UserSessionDto[];
  recentAuditEvents: AuditLogDto[];
}

export interface AdminDashboardStatsDto {
  totalUsers: number;
  activeUsers: number;
  newUsersCount?: number;
  suspendedUsersCount?: number;
  activeSessionsCount?: number;
  totalConnectionsCount?: number;
  totalDevelopers: number;
  totalGames: number;
  publishedGames: number;
  pendingModerations: number;
  openReports: number;
  totalDownloads: number;
  totalLaunches: number;
  storageUsedBytes: number;
  storageObjectsCount: number;
  recentAuditLogs: AuditLogDto[];
  systemHealth?: SystemHealthOverviewDto;
  activitySeries?: Array<{
    label: string;
    launches: number;
    downloads: number;
    activeUsers: number;
  }>;
}

