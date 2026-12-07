import type {
  AdminDashboardStatsDto,
  AuditLogDto,
  AuthResponseDto,
  AuthUserDto,
  CategoryDto,
  DeveloperProfileDto,
  GameBuildDto,
  GameDetailDto,
  GameInstallationDto,
  GameReviewDto,
  GameSummaryDto,
  GameVersionDto,
  IntegrationPluginDto,
  LoginRequestDto,
  NotificationDto,
  PagedResult,
  PublicProfileDto,
  RegisterRequestDto,
  ReportDto,
  ReviewCommentDto,
  UserSessionDto,
} from '@shared/contracts';
import type {
  CpuArchitecture,
  GameManifest,
  RuntimeKind,
  TargetPlatform,
  UserRoleName,
} from '@shared/types';
import { buildApiUrl } from '@/config/env';
import { http } from './httpClient';

// --- Supplemental DTOs for specific endpoints in API_SPEC.md ---

export interface LeaderboardEntryDto {
  rank?: number;
  userId?: string;
  userName: string;
  displayName: string;
  avatarUrl?: string | null;
  roles?: UserRoleName[];
  totalLaunches?: number;
  totalLaunchesCount?: number;
  launchesCount?: number;
  totalPlayTimeMinutes?: number;
  reviewsCount?: number;
  favoritesCount?: number;
  favoriteGamesCount?: number;
  score?: number;
}

export interface RoleDefinitionDto {
  id?: string;
  name: UserRoleName | string;
  description?: string;
  usersCount?: number;
  permissions: string[];
  isSystem?: boolean;
  isSystemRole?: boolean;
  allowedSections?: string[];
  associatedUsers?: Array<{
    id: string;
    userName: string;
    displayName: string;
    email: string;
    isActive: boolean;
  }>;
}

export interface PermissionDefinitionDto {
  id?: string;
  key: string;
  name?: string;
  displayName?: string;
  category?: string;
  description?: string;
}

export interface GamesQueryParams {
  search?: string;
  category?: string;
  platform?: string;
  runtime?: string;
  language?: string;
  sort?: 'popular' | 'newest' | 'rating' | 'title';
  page?: number;
  pageSize?: number;
}

export interface GameUpsertPayload {
  title: string;
  slug?: string;
  shortDescription: string;
  description: string;
  coverImageUrl: string;
  bannerImageUrl?: string | null;
  galleryImages?: string[];
  primaryCategory?: string;
  categories?: string[];
  categorySlugs?: string[];
  programmingLanguage: string;
  engineOrFramework: string;
  supportedPlatforms?: TargetPlatform[];
  supportedRuntimes?: RuntimeKind[];
}

export interface LaunchGamePayload {
  platform: TargetPlatform;
  runtime: RuntimeKind;
  environment: 'web' | 'desktop';
  durationSeconds?: number;
}

export interface LaunchGameResponseDto {
  launchId: string;
  allowed: boolean;
  webLaunchUrl?: string | null;
  buildId?: string | null;
  message?: string | null;
}

export interface UploadedImageDto {
  url: string;
  key: string;
  sha256: string;
  sizeBytes: number;
}

export interface PendingPublicationItemDto {
  versionId?: string;
  id?: string;
  gameId: string;
  gameTitle?: string;
  gameSlug?: string;
  developerName?: string;
  coverImageUrl?: string;
  versionNumber: string;
  changelog: string;
  status: string;
  createdAt?: string;
  submittedAt?: string;
  manifest?: GameManifest | null;
  builds?: GameBuildDto[];
  version?: GameVersionDto;
}

export interface AdminCreateUserPayload {
  userName: string;
  email: string;
  displayName?: string;
  bio?: string;
  temporaryPassword?: string;
  role: UserRoleName | string;
  allowedGameIds?: string[];
  isActive?: boolean;
}

export interface AdminUpdateUserPayload {
  displayName?: string;
  email?: string;
  bio?: string | null;
  isActive?: boolean;
  role?: UserRoleName | string;
  roles?: string[];
  permissions?: string[];
  allowedGameIds?: string[];
}

export interface AdminQuickCreateGamePayload {
  title: string;
  shortDescription: string;
  description?: string;
  primaryCategory?: string;
  categorySlug?: string;
  programmingLanguage?: string;
  engineOrFramework?: string;
  coverImageUrl?: string;
  supportedPlatforms?: TargetPlatform[];
  supportedRuntimes?: RuntimeKind[];
  versionNumber?: string;
  webLaunchUrl?: string;
  publishImmediately?: boolean;
}

export interface AdminStorageStatsDto {
  provider?: string;
  providerMode?: string;
  endpoint?: string;
  bucketName?: string;
  isHealthy?: boolean;
  totalBytes?: number;
  totalSizeBytes?: number;
  usedBytes?: number;
  objectsCount?: number;
  totalObjects?: number;
  buildsCount?: number;
  imagesCount?: number;
  recentBuilds?: GameBuildDto[];
  recentObjects?: Array<{
    key: string;
    sizeBytes: number;
    lastModified?: string;
    contentType?: string;
    sha256?: string;
  }>;
}

export interface PlatformSettingItemDto {
  key: string;
  value: string;
  category?: string;
  description?: string;
  updatedAt?: string;
}

export interface AdminPlatformSettingsDto {
  platformName?: string;
  maintenanceMode?: boolean;
  allowPublicRegistration?: boolean;
  requireModerationBeforePublish?: boolean;
  requireEmailConfirmation?: boolean;
  maxUploadSizeMb?: number;
  defaultInstallDirectory?: string;
  announcementBanner?: string;
  [key: string]: unknown;
}

function toQueryString(params: Record<string, string | number | boolean | undefined | null>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && String(v).length > 0) {
      sp.set(k, String(v));
    }
  }
  const str = sp.toString();
  return str ? `?${str}` : '';
}

// 4.1 /api/auth
export const authApi = {
  register: (payload: RegisterRequestDto) =>
    http.post<AuthResponseDto>('/api/auth/register', payload, { skipAuth: true }),
  login: (payload: LoginRequestDto) =>
    http.post<AuthResponseDto>('/api/auth/login', payload, { skipAuth: true }),
  refresh: (refreshToken: string) =>
    http.post<AuthResponseDto>('/api/auth/refresh', { refreshToken }, { skipAuth: true }),
  logout: (sessionId?: string) =>
    http.post<boolean>('/api/auth/logout', sessionId ? { sessionId } : {}),
  me: () => http.get<AuthUserDto>('/api/auth/me'),
  confirmEmail: (payload: { userId: string; token: string }) =>
    http.post<boolean>('/api/auth/confirm-email', payload, { skipAuth: true }),
  forgotPassword: (email: string) =>
    http.post<{ resetTokenPreview?: string }>('/api/auth/forgot-password', { email }, { skipAuth: true }),
  resetPassword: (payload: { email: string; token: string; newPassword: string }) =>
    http.post<boolean>('/api/auth/reset-password', payload, { skipAuth: true }),
  changePassword: (payload: { currentPassword: string; newPassword: string }) =>
    http.post<boolean>('/api/auth/change-password', payload),
  getSessions: () => http.get<UserSessionDto[]>('/api/auth/sessions'),
  revokeSession: (sessionId: string) => http.del<boolean>(`/api/auth/sessions/${encodeURIComponent(sessionId)}`),
};

// 4.2 /api/users
export const usersApi = {
  getPublicProfile: (userName: string) =>
    http.get<PublicProfileDto>(`/api/users/profile/${encodeURIComponent(userName)}`),
  updateMyProfile: (payload: { displayName: string; bio?: string | null; avatarUrl?: string | null }) =>
    http.put<AuthUserDto>('/api/users/me/profile', payload),
  getLeaderboard: () => http.get<LeaderboardEntryDto[]>('/api/users/leaderboard'),
};

// 4.3 /api/roles & /api/permissions
export const rbacApi = {
  getRoles: () => http.get<RoleDefinitionDto[]>('/api/roles'),
  createRole: (payload: {
    name: string;
    description: string;
    permissions: string[];
    allowedSections?: string[];
  }) => http.post<RoleDefinitionDto>('/api/roles', payload),
  updateRole: (
    roleName: string,
    payload: {
      description?: string;
      permissions?: string[];
      allowedSections?: string[];
    },
  ) => http.put<RoleDefinitionDto>(`/api/roles/${encodeURIComponent(roleName)}`, payload),
  updateRolePermissions: (roleName: string, permissions: string[]) =>
    http.put<RoleDefinitionDto | boolean>(`/api/roles/${encodeURIComponent(roleName)}/permissions`, {
      permissions,
    }),
  deleteRole: (roleName: string) =>
    http.del<boolean>(`/api/roles/${encodeURIComponent(roleName)}`),
  getPermissions: () => http.get<Array<PermissionDefinitionDto | string>>('/api/permissions'),
  assignUserPermissions: (userId: string, permissions: string[]) =>
    http.post<boolean>('/api/permissions/assign-user', { userId, permissions }),
};

// 4.4 /api/categories
export const categoriesApi = {
  list: () => http.get<CategoryDto[]>('/api/categories'),
  create: (payload: { name: string; description: string; iconName: string }) =>
    http.post<CategoryDto>('/api/categories', payload),
  update: (id: string, payload: { name: string; description: string; iconName: string }) =>
    http.put<CategoryDto>(`/api/categories/${encodeURIComponent(id)}`, payload),
  remove: (id: string) => http.del<boolean>(`/api/categories/${encodeURIComponent(id)}`),
};

// 4.5 /api/games
export const gamesApi = {
  list: (params: GamesQueryParams = {}) =>
    http.get<PagedResult<GameSummaryDto>>(
      `/api/games${toQueryString({
        search: params.search,
        category: params.category,
        platform: params.platform,
        runtime: params.runtime,
        language: params.language,
        sort: params.sort ?? 'popular',
        page: params.page ?? 1,
        pageSize: params.pageSize ?? 12,
      })}`,
    ),
  getFeatured: () => http.get<GameSummaryDto[]>('/api/games/featured'),
  getRecommended: () => http.get<GameSummaryDto[]>('/api/games/recommended'),
  getRecentlyLaunched: () => http.get<GameSummaryDto[]>('/api/games/recently-launched'),
  getByIdOrSlug: (idOrSlug: string) =>
    http.get<GameDetailDto>(`/api/games/${encodeURIComponent(idOrSlug)}`),
  create: (payload: GameUpsertPayload) => http.post<GameDetailDto>('/api/games', payload),
  update: (id: string, payload: Partial<GameUpsertPayload>) =>
    http.put<GameDetailDto>(`/api/games/${encodeURIComponent(id)}`, payload),
  remove: (id: string) => http.del<boolean>(`/api/games/${encodeURIComponent(id)}`),
  recordLaunch: (id: string, payload: LaunchGamePayload) =>
    http.post<LaunchGameResponseDto>(`/api/games/${encodeURIComponent(id)}/launch`, payload),
};

// 4.6 /api/versions & /api/builds
export const versionsApi = {
  listByGame: (gameId: string) =>
    http.get<GameVersionDto[]>(`/api/versions/game/${encodeURIComponent(gameId)}`),
  create: (
    gameId: string,
    payload: { versionNumber: string; changelog: string; manifestJson?: string },
  ) => http.post<GameVersionDto>(`/api/versions/game/${encodeURIComponent(gameId)}`, payload),
  submit: (versionId: string) =>
    http.post<GameVersionDto>(`/api/versions/${encodeURIComponent(versionId)}/submit`),
  publish: (versionId: string) =>
    http.post<GameVersionDto>(`/api/versions/${encodeURIComponent(versionId)}/publish`),
};

export const buildsApi = {
  listByVersion: (versionId: string) =>
    http.get<GameBuildDto[]>(`/api/builds/version/${encodeURIComponent(versionId)}`),
  uploadBuild: (
    versionId: string,
    payload: {
      file: File;
      platform: TargetPlatform;
      architecture: CpuArchitecture;
      runtime: RuntimeKind;
      entryPoint: string;
    },
  ) => {
    const form = new FormData();
    form.append('file', payload.file);
    form.append('platform', payload.platform);
    form.append('architecture', payload.architecture);
    form.append('runtime', payload.runtime);
    form.append('entryPoint', payload.entryPoint);
    return http.post<GameBuildDto>(`/api/builds/version/${encodeURIComponent(versionId)}/upload`, form);
  },
  getDownloadUrl: (buildId: string) => buildApiUrl(`/api/builds/${encodeURIComponent(buildId)}/download`),
  getManifest: (buildId: string) =>
    http.get<GameManifest>(`/api/builds/${encodeURIComponent(buildId)}/manifest`),
};

// 4.7 /api/uploads
export const uploadsApi = {
  uploadImage: (file: File, folder = 'covers') => {
    const form = new FormData();
    form.append('file', file);
    form.append('folder', folder);
    return http.post<UploadedImageDto>('/api/uploads/image', form);
  },
};

// 4.8 /api/developers
export const developersApi = {
  list: () => http.get<DeveloperProfileDto[]>('/api/developers'),
  getBySlug: (slug: string) =>
    http.get<{ profile: DeveloperProfileDto; games: GameSummaryDto[] }>(
      `/api/developers/${encodeURIComponent(slug)}`,
    ),
  becomeDeveloper: (payload: { studioName: string; bio: string; websiteUrl?: string }) =>
    http.post<DeveloperProfileDto>('/api/developers/become-developer', payload),
  getMyGames: () => http.get<GameDetailDto[]>('/api/developers/me/games'),
};

// 4.9 Favorites, Reviews, Installations, Notifications, Integrations
export const favoritesApi = {
  list: () => http.get<GameSummaryDto[]>('/api/favorites'),
  add: (gameId: string) => http.post<boolean>(`/api/favorites/${encodeURIComponent(gameId)}`),
  remove: (gameId: string) => http.del<boolean>(`/api/favorites/${encodeURIComponent(gameId)}`),
};

export const reviewsApi = {
  listByGame: (gameId: string) =>
    http.get<GameReviewDto[]>(`/api/reviews/game/${encodeURIComponent(gameId)}`),
  create: (gameId: string, payload: { rating: number; title: string; content: string }) =>
    http.post<GameReviewDto>(`/api/reviews/game/${encodeURIComponent(gameId)}`, payload),
  addComment: (reviewId: string, content: string) =>
    http.post<ReviewCommentDto>(`/api/reviews/${encodeURIComponent(reviewId)}/comments`, { content }),
  remove: (reviewId: string) => http.del<boolean>(`/api/reviews/${encodeURIComponent(reviewId)}`),
  report: (payload: {
    targetType: 'Game' | 'Review' | 'Comment' | 'User';
    targetId: string;
    reason: string;
    details: string;
  }) => http.post<ReportDto>('/api/reviews/reports', payload),
};

export const installationsApi = {
  list: () => http.get<GameInstallationDto[]>('/api/installations'),
  sync: (payload: Partial<GameInstallationDto> & { gameId: string }) =>
    http.post<GameInstallationDto>('/api/installations/sync', payload),
  remove: (gameId: string) => http.del<boolean>(`/api/installations/${encodeURIComponent(gameId)}`),
  checkUpdates: () =>
    http.get<Array<{ gameId: string; installedVersion: string; latestVersion: string; updateAvailable: boolean }>>(
      '/api/installations/check-updates',
    ),
};

export const notificationsApi = {
  list: () => http.get<NotificationDto[]>('/api/notifications'),
  markRead: (id: string) => http.put<boolean>(`/api/notifications/${encodeURIComponent(id)}/read`),
  markAllRead: () => http.put<boolean>('/api/notifications/read-all'),
};

export const integrationsApi = {
  list: () => http.get<IntegrationPluginDto[]>('/api/integrations'),
  toggle: (providerKey: string, isEnabled?: boolean) =>
    http.put<IntegrationPluginDto>(
      `/api/integrations/${encodeURIComponent(providerKey)}/toggle`,
      isEnabled !== undefined ? { isEnabled } : {},
    ),
  sync: (providerKey: string) =>
    http.post<{
      syncedItems?: number;
      message?: string;
      summary?: string;
      lastSyncedAt?: string;
      plugin?: IntegrationPluginDto;
    }>(`/api/integrations/${encodeURIComponent(providerKey)}/sync`),
};

// 4.10 /api/admin
export const adminApi = {
  getDashboard: () => http.get<AdminDashboardStatsDto>('/api/admin/dashboard'),
  listUsers: () => http.get<AuthUserDto[]>('/api/admin/users'),
  createUser: (payload: AdminCreateUserPayload) =>
    http.post<{ user: AuthUserDto; generatedTemporaryPassword?: string }>('/api/admin/users', payload),
  updateUser: (id: string, payload: AdminUpdateUserPayload) =>
    http.put<AuthUserDto>(`/api/admin/users/${encodeURIComponent(id)}`, payload),
  deleteUser: (id: string) =>
    http.del<boolean>(`/api/admin/users/${encodeURIComponent(id)}`),
  getUserActivity: (id: string) =>
    http.get<import('@shared/contracts').UserActivityInspectorDto>(
      `/api/admin/users/${encodeURIComponent(id)}/activity`,
    ),
  setUserStatus: (id: string, isActive: boolean) =>
    http.put<AuthUserDto | boolean>(`/api/admin/users/${encodeURIComponent(id)}/status`, { isActive }),
  setUserRole: (id: string, role: UserRoleName | string, permissions?: string[]) =>
    http.put<AuthUserDto | boolean>(`/api/admin/users/${encodeURIComponent(id)}/role`, {
      role,
      permissions,
    }),
  resetUserAccess: (id: string) =>
    http.post<{ temporaryPassword: string }>(`/api/admin/users/${encodeURIComponent(id)}/reset-access`),
  listPendingPublications: () =>
    http.get<PendingPublicationItemDto[]>('/api/admin/publications/pending'),
  approvePublication: (
    versionId: string,
    payload: { notes?: string; publishImmediately?: boolean } = { publishImmediately: true },
  ) => http.post<GameVersionDto>(`/api/admin/publications/${encodeURIComponent(versionId)}/approve`, payload),
  rejectPublication: (versionId: string, reason: string) =>
    http.post<GameVersionDto>(`/api/admin/publications/${encodeURIComponent(versionId)}/reject`, {
      reason,
    }),
  quickCreateGame: (payload: AdminQuickCreateGamePayload) =>
    http.post<GameDetailDto>('/api/admin/games/quick-create', payload),
  listReports: () => http.get<ReportDto[]>('/api/admin/reports'),
  resolveReport: (
    id: string,
    payload: { status: 'Investigating' | 'Resolved' | 'Dismissed'; resolutionNotes: string },
  ) => http.put<ReportDto>(`/api/admin/reports/${encodeURIComponent(id)}/resolve`, payload),
  getStorage: () => http.get<AdminStorageStatsDto>('/api/admin/storage'),
  listAuditLogs: () => http.get<AuditLogDto[]>('/api/admin/audit-logs'),
  getSettings: () =>
    http.get<PlatformSettingItemDto[] | AdminPlatformSettingsDto>('/api/admin/settings'),
  updateSettings: (settings: Record<string, string>) =>
    http.put<PlatformSettingItemDto[] | AdminPlatformSettingsDto>('/api/admin/settings', {
      settings,
      ...settings,
    }),
  getSystemHealth: () =>
    http.get<import('@shared/contracts').SystemHealthOverviewDto>('/api/admin/system-health'),
  createSystemBackup: (label?: string) =>
    http.post<import('@shared/contracts').SystemBackupDto>('/api/admin/system/backups', { label }),
  runSystemTask: (taskId: string) =>
    http.post<import('@shared/contracts').SystemTaskItemDto>(
      `/api/admin/system/tasks/${encodeURIComponent(taskId)}/run`,
      {},
    ),
};

