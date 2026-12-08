import type {
  AuthResponseDto,
  GameDetailDto,
  GameSummaryDto,
  LauncherAccessDto,
} from '@shared/contracts';
import { apiDownload, http } from '@/api/httpClient';

export interface LandingPayload {
  platform: { name: string; tagline: string; version: string };
  counts: { publishedGames: number; studios: number; players: number };
  featuredGames: GameSummaryDto[];
  studios: Array<{ slug: string; name: string; logoUrl: string | null; description: string; gamesCount: number }>;
  superAdminInitialized: boolean;
}

export type StudioRoleName = 'Owner' | 'Manager' | 'Developer' | 'Designer' | 'Tester' | 'Contributor';

export interface StudioMemberDto {
  userId: string;
  userName: string;
  displayName: string;
  email?: string;
  avatarUrl: string | null;
  role: StudioRoleName;
  joinedAt: string;
}

export interface StudioPublicDto {
  id: string;
  slug: string;
  name: string;
  description: string;
  presentation: string;
  logoUrl: string | null;
  bannerUrl: string | null;
  websiteUrl: string | null;
  links: Array<{ label: string; url: string }>;
  news: Array<{ id: string; title: string; body: string; createdAt: string }>;
  isPublicMembers: boolean;
  members: StudioMemberDto[];
  membersCount: number;
  projects: GameSummaryDto[];
  createdAt: string;
}

export interface StudioWorkspaceDto extends StudioPublicDto {
  myRole: StudioRoleName;
  privateProjects: Array<{
    id: string;
    slug: string;
    title: string;
    status: PublicationStatusName;
    updatedAt: string;
    coverImageUrl: string | null;
    missingCount: number;
  }>;
  membersDetailed: StudioMemberDto[];
}

export type PublicationStatusName =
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

export interface ProjectFileDto {
  id: string;
  name: string;
  sizeBytes: number;
  sha256: string;
  platform: 'windows' | 'linux' | 'macos' | 'web';
  architecture: 'x64' | 'arm64' | 'any';
  runtime: string;
  entryPoint: string;
  kind: string;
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

export interface ReviewEventDto {
  id: string;
  action: string;
  actorUserName: string;
  reason: string | null;
  at: string;
  fromStatus: PublicationStatusName;
  toStatus: PublicationStatusName;
}

export interface ProjectVersionDto {
  id: string;
  versionNumber: string;
  changelog: string;
  files: ProjectFileDto[];
  status: PublicationStatusName;
  submittedAt: string | null;
  reviewedAt: string | null;
  reviewNote: string | null;
  createdBy: string;
  createdAt: string;
}

export interface ChecklistItemDto {
  key: string;
  label: string;
  ok: boolean;
  hint: string;
}

export interface StudioProjectDto {
  id: string;
  studioId: string;
  studioName: string;
  studioSlug: string;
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
  status: PublicationStatusName;
  versions: ProjectVersionDto[];
  currentVersionId: string;
  publishedVersionId: string | null;
  pendingVersionId: string | null;
  reviewHistory: ReviewEventDto[];
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  checklist: ChecklistItemDto[];
  missingCount: number;
}

export interface PublicationQueueItemDto {
  projectId: string;
  versionId: string | null;
  title: string;
  slug: string;
  studioName: string;
  studioSlug: string;
  ownerUserName: string;
  versionNumber: string;
  changelog: string;
  description: string;
  shortDescription: string;
  coverImageUrl: string | null;
  logoUrl: string | null;
  screenshots: string[];
  platforms: string[];
  technologies: string[];
  categorySlug: string;
  genre: string;
  files: ProjectFileDto[];
  totalSizeBytes: number;
  submittedAt: string;
  status: PublicationStatusName;
  reviewHistory: ReviewEventDto[];
  isUpdate: boolean;
}

export interface PlatformNotificationDto {
  id: string;
  userId: string;
  title: string;
  message: string;
  tone: 'info' | 'success' | 'warning' | 'error';
  link: string | null;
  read: boolean;
  createdAt: string;
}

export const platformApi = {
  landing: () => http.get<LandingPayload>('/api/public/landing', { skipAuth: true }),
  launcherAccess: () =>
    http.get<LauncherAccessDto>('/api/public/launcher', { skipAuth: true }),
  bootstrapStatus: () =>
    http.get<{ userName: string; initialized: boolean; initializedAt: string | null; bootstrapRequired: boolean }>(
      '/api/auth/superadmin/bootstrap-status',
      { skipAuth: true },
    ),
  bootstrapSuperAdmin: (payload: {
    bootstrapToken: string;
    password: string;
    confirmPassword: string;
  }) => http.post<AuthResponseDto>('/api/auth/superadmin/bootstrap', payload, { skipAuth: true }),

  publicGames: (params: { search?: string; category?: string; platform?: string; sort?: string } = {}) => {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if (value) query.set(key, value);
    }
    const suffix = query.toString() ? `?${query.toString()}` : '';
    return http.get<{ items: GameSummaryDto[]; totalCount: number }>(`/api/public/games${suffix}`, {
      skipAuth: true,
    });
  },
  publicGame: (slug: string) =>
    http.get<GameDetailDto>(`/api/public/games/${encodeURIComponent(slug)}`, { skipAuth: true }),

  studios: () => http.get<StudioPublicDto[]>('/api/public/studios', { skipAuth: true }),
  studio: (slug: string) =>
    http.get<StudioPublicDto>(`/api/public/studios/${encodeURIComponent(slug)}`, { skipAuth: true }),
  myStudios: () => http.get<StudioWorkspaceDto[]>('/api/studios/mine'),
  createStudio: (payload: {
    name: string;
    slug?: string;
    description: string;
    presentation?: string;
    logoUrl?: string | null;
    bannerUrl?: string | null;
    websiteUrl?: string | null;
    links?: Array<{ label: string; url: string }>;
    isPublicMembers?: boolean;
  }) => http.post<StudioPublicDto>('/api/studios', payload),
  updateStudio: (id: string, payload: Record<string, unknown>) =>
    http.put<StudioPublicDto>(`/api/studios/${encodeURIComponent(id)}`, payload),
  addStudioMember: (studioId: string, payload: { identifier: string; role: StudioRoleName }) =>
    http.post<StudioPublicDto>(`/api/studios/${encodeURIComponent(studioId)}/members`, payload),
  updateStudioMember: (studioId: string, userId: string, role: StudioRoleName) =>
    http.put<StudioPublicDto>(
      `/api/studios/${encodeURIComponent(studioId)}/members/${encodeURIComponent(userId)}`,
      { role },
    ),
  removeStudioMember: (studioId: string, userId: string) =>
    http.del<StudioPublicDto>(
      `/api/studios/${encodeURIComponent(studioId)}/members/${encodeURIComponent(userId)}`,
    ),

  myProjects: () => http.get<StudioProjectDto[]>('/api/studio/projects'),
  project: (id: string) =>
    http.get<StudioProjectDto>(`/api/studio/projects/${encodeURIComponent(id)}`),
  createProject: (studioId: string, payload: Record<string, unknown>) =>
    http.post<StudioProjectDto>(`/api/studios/${encodeURIComponent(studioId)}/projects`, payload),
  updateProject: (id: string, payload: Record<string, unknown>) =>
    http.put<StudioProjectDto>(`/api/studio/projects/${encodeURIComponent(id)}`, payload),
  deleteProject: (id: string) =>
    http.del<boolean>(`/api/studio/projects/${encodeURIComponent(id)}`),
  createVersion: (id: string, payload: { versionNumber: string; changelog: string }) =>
    http.post<StudioProjectDto>(`/api/studio/projects/${encodeURIComponent(id)}/versions`, payload),
  validateProject: (id: string) =>
    http.post<{ valid: boolean; checklist: ChecklistItemDto[]; missingCount: number }>(
      `/api/studio/projects/${encodeURIComponent(id)}/validate`,
    ),
  submitProject: (id: string, note?: string) =>
    http.post<StudioProjectDto>(`/api/studio/projects/${encodeURIComponent(id)}/submit`, { note }),
  deleteProjectFile: (projectId: string, fileId: string) =>
    http.del<boolean>(
      `/api/studio/projects/${encodeURIComponent(projectId)}/files/${encodeURIComponent(fileId)}`,
    ),

  notifications: () => http.get<PlatformNotificationDto[]>('/api/me/notifications'),
  markNotificationRead: (id: string) =>
    http.post<boolean>(`/api/me/notifications/${encodeURIComponent(id)}/read`),

  publicationQueue: () => http.get<PublicationQueueItemDto[]>('/api/admin/publication-queue'),
  adminProjects: () => http.get<StudioProjectDto[]>('/api/admin/projects'),
  downloadProjectFile: (fileId: string) =>
    apiDownload(`/api/builds/project-file/${encodeURIComponent(fileId)}/download`),
  approvePublication: (projectId: string, reason?: string) =>
    http.post<StudioProjectDto>(
      `/api/admin/publications/${encodeURIComponent(projectId)}/approve`,
      { reason },
    ),
  rejectPublication: (projectId: string, reason: string) =>
    http.post<StudioProjectDto>(
      `/api/admin/publications/${encodeURIComponent(projectId)}/reject`,
      { reason },
    ),
  requestPublicationChanges: (projectId: string, reason: string) =>
    http.post<StudioProjectDto>(
      `/api/admin/publications/${encodeURIComponent(projectId)}/request-changes`,
      { reason },
    ),
  publishProject: (projectId: string) =>
    http.post<StudioProjectDto>(`/api/admin/publications/${encodeURIComponent(projectId)}/publish`, {}),
  suspendProject: (projectId: string, reason: string) =>
    http.post<StudioProjectDto>(
      `/api/admin/publications/${encodeURIComponent(projectId)}/suspend`,
      { reason },
    ),
  platformSummary: () =>
    http.get<{
      usersCount: number;
      activeUsersCount: number;
      studiosCount: number;
      publishedGamesCount: number;
      pendingReviews: number;
      pendingReviewsItems: Array<{ id: string; title: string; studioName: string; submittedAt: string }>;
      draftProjectsCount: number;
      reportsOpenCount: number;
      superAdmin: { userName: string; initialized: boolean; initializedAt: string | null };
    }>('/api/admin/platform-summary'),
  adminStudios: () => http.get<Array<StudioPublicDto & { ownerUserName: string; projectsCount: number; pendingCount: number }>>('/api/admin/studios'),
};

/** Téléversement binaire (stream direct, empreinte SHA-256 calculée côté serveur). */
export async function uploadProjectFile(
  projectId: string,
  file: File,
  meta: { platform: string; runtime: string; entryPoint?: string; architecture?: string },
  accessToken: string | null,
): Promise<ProjectFileDto> {
  const query = new URLSearchParams({
    filename: file.name,
    platform: meta.platform,
    runtime: meta.runtime,
    entryPoint: meta.entryPoint || 'index.html',
    architecture: meta.architecture || 'any',
  });
  const response = await fetch(`/api/studio/projects/${encodeURIComponent(projectId)}/files?${query.toString()}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/octet-stream',
      Accept: 'application/json',
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    },
    body: file,
  });
  const payload = (await response.json()) as {
    success: boolean;
    data?: ProjectFileDto;
    message?: string;
  };
  if (!response.ok || !payload.success || !payload.data) {
    throw new Error(payload.message || `Téléversement refusé (HTTP ${response.status})`);
  }
  return payload.data;
}
