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
  studios?: Array<{ slug: string; name: string; logoUrl?: string | null }>;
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

// --- PARTIE 2 & 3 : Sessions, Suivi du Temps de Jeu & Statistiques ---

export type PrivacyVisibilityLevel = 'private' | 'friends' | 'public';

export type ActivePlayCalculationRule = 'strict_focus' | 'balanced_5m_grace' | 'all_open_time';

export type StatisticsPeriodFilter = 'today' | 'week' | 'month' | 'year' | 'all' | 'custom';

export interface PlayerPrivacySettingsDto {
  profileVisibility: PrivacyVisibilityLevel;
  playTimeVisibility: PrivacyVisibilityLevel;
  gamesStatsVisibility: PrivacyVisibilityLevel;
  badgesVisibility: PrivacyVisibilityLevel;
  easterEggsVisibility: PrivacyVisibilityLevel;
  universeVisibility: PrivacyVisibilityLevel;
  activityFeedVisibility: PrivacyVisibilityLevel;
  shareLiveActivity: boolean;
  activityVisibility?: PrivacyVisibilityLevel;
  statisticsVisibility?: PrivacyVisibilityLevel;
  allowFriendRequests?: 'everyone' | 'friends_of_friends' | 'nobody';
  activeTimeRule?: ActivePlayCalculationRule;
}

export type StatDataSourceKind = 'launcher_computed' | 'game_telemetry' | 'external_integration';

export interface TimePointMetricDto {
  label: string;
  dateIso: string;
  playTimeMinutes: number;
  sessionsCount: number;
}

export interface GameAchievementTelemetryDto {
  id: string;
  title: string;
  description: string;
  unlocked: boolean;
  unlockedAt: string | null;
  rarityPercent?: number;
  source?: StatDataSourceKind;
}

export interface GameSessionRecordDto {
  id: string;
  userId: string;
  gameId: string;
  gameSlug: string;
  gameTitle: string;
  coverImageUrl: string;
  categorySlug?: string;
  environment: 'web' | 'desktop';
  platform: TargetPlatform;
  runtime: RuntimeKind;
  processPid?: number | null;
  startedAt: string;
  endedAt?: string | null;
  lastHeartbeatAt?: string;
  totalOpenSeconds?: number;
  activePlaySeconds: number;
  backgroundSeconds: number;
  effectivePlaySeconds: number;
  status:
    | 'active'
    | 'completed'
    | 'interrupted_recovered'
    | 'manually_corrected'
    | 'Active'
    | 'Completed'
    | 'Interrupted'
    | 'Crashed'
    | 'Corrected';
  wasManuallyCorrected?: boolean;
  isCompletedRun?: boolean;
  correctionNote?: string | null;
  source?: StatDataSourceKind;
}

export interface PerGameStatisticsDto {
  gameId: string;
  gameSlug: string;
  gameTitle: string;
  coverImageUrl: string;
  primaryCategory: string;
  isFavorite: boolean;
  isInstalled: boolean;
  launchesCount: number;
  sessionsCount: number;
  totalEffectivePlaySeconds: number;
  totalActivePlaySeconds: number;
  totalBackgroundSeconds: number;
  averageSessionSeconds: number;
  bestSessionSeconds: number;
  firstPlayedAt: string | null;
  lastPlayedAt: string | null;
  playTimeThisWeekSeconds: number;
  playTimeThisMonthSeconds: number;
  playTimeLastMonthSeconds: number;
  reallyPlayed: boolean;
  gameTelemetryAvailable: boolean;
  completionPercent: number | null;
  isCompleted: boolean;
  achievements: GameAchievementTelemetryDto[] | null;
  dailySeries: TimePointMetricDto[];
  weeklySeries: TimePointMetricDto[];
  monthlySeries: TimePointMetricDto[];
  recentSessions: GameSessionRecordDto[];
}

export interface PlayerGlobalStatisticsDto {
  userId: string;
  userName: string;
  displayName: string;
  avatarUrl: string | null;
  accountCreatedAt: string;
  accountAgeDays: number;
  level: number;
  levelTitle: string;
  totalXp: number;
  currentLevelXp: number;
  nextLevelXp: number;
  levelProgressPercent: number;
  totalCatalogGamesCount: number;
  ownedOrAccessibleGamesCount: number;
  launchedGamesCount: number;
  reallyPlayedGamesCount: number;
  completedGamesCount: number;
  installedGamesCount: number;
  favoriteGamesCount: number;
  totalEffectivePlaySeconds: number;
  totalActivePlaySeconds: number;
  totalBackgroundSeconds: number;
  totalSessionsCount: number;
  averageSessionSeconds: number;
  bestSessionSeconds: number;
  firstSessionAt: string | null;
  lastActivityAt: string | null;
  favoriteGame: {
    gameId: string;
    slug: string;
    title: string;
    coverImageUrl: string;
    playTimeSeconds: number;
  } | null;
  mostPlayedGame: {
    gameId: string;
    slug: string;
    title: string;
    coverImageUrl: string;
    playTimeSeconds: number;
  } | null;
  activePlayCalcRule: ActivePlayCalculationRule;
  gameDistribution: Array<{
    gameId: string;
    gameSlug: string;
    gameTitle: string;
    coverImageUrl: string;
    playTimeSeconds: number;
    sharePercent: number;
    sessionsCount: number;
  }>;
  dailyPlayTimeSeries: TimePointMetricDto[];
  weeklyPlayTimeSeries: TimePointMetricDto[];
  monthlyPlayTimeSeries: TimePointMetricDto[];
  perGameStats: PerGameStatisticsDto[];
  recentSessions: GameSessionRecordDto[];
}

// --- PARTIE 4 : métriques de progression et paliers ---

export type UniverseNodeKind =
  | 'floating_island'
  | 'crystal_spire'
  | 'stargate_portal'
  | 'fluid_wave_ridge'
  | 'geometric_monolith'
  | 'secret_artifact'
  | 'particle_constellation';

export interface UniverseThresholdsConfigDto {
  hoursPerWaveLayer: number;
  sessionsPerParticleCluster: number;
  maxFloatingIslands: number;
  maxCrystalSpires: number;
  maxOrbitalParticles: number;
  enable3DWebGLByDefault: boolean;
  gamesPerIslandStructure?: number;
  hoursPerWorldDepthTier?: number;
  sessionsPerParticleWave?: number;
  completedGamesPerPortal?: number;
  achievementsPerCrystal?: number;
  maxVisibleStructures?: number;
  enable3DByDefault?: boolean;
}

// --- PARTIE 5 : Easter Eggs & Secrets (DISCOVERIES) ---

export type RarityTier = 'common' | 'rare' | 'epic' | 'legendary' | 'secret';
export type BadgeRarity = RarityTier;

export type EasterEggMetricType =
  | 'really_played_games'
  | 'launched_games'
  | 'total_play_hours'
  | 'total_sessions'
  | 'completed_games'
  | 'achievements_unlocked'
  | 'unlocked_badges'
  | 'genres_explored'
  | 'categories_played'
  | 'long_sessions'
  | 'account_age_days'
  | 'account_days'
  | 'universe_zones_explored'
  | 'night_session'
  | 'player_level';

export interface EasterEggConditionRuleDto {
  metric: EasterEggMetricType;
  operator: 'gte' | '>=';
  threshold?: number;
  targetValue?: number;
}

export interface EasterEggDefinitionDto {
  id: string;
  code: string;
  title: string;
  mysteriousHint: string;
  unlockedDescription: string;
  revealedDescription?: string;
  originStory: string;
  category?: 'Paysage' | 'Cristal' | 'Portail' | 'Constellation' | 'Relique Combinée';
  rarity: RarityTier;
  isCombinedSecret?: boolean;
  keepConditionHiddenUntilUnlocked: boolean;
  conditions: EasterEggConditionRuleDto[];
  rewardXp: number;
  visualEffectKey: string;
  rewardUniverseNodeKind?: UniverseNodeKind;
  rewardVisualEffect?: string;
  isActive: boolean;
  isEnabled?: boolean;
  globalUnlockCount?: number;
}

export interface PlayerEasterEggDiscoveryDto {
  id: string;
  eggId?: string;
  code: string;
  title: string;
  rarity: RarityTier;
  isDiscovered: boolean;
  discoveredAt: string | null;
  mysteriousHint: string;
  unlockedDescription: string;
  originStory: string;
  rewardXp: number;
  visualEffectKey: string;
  keepConditionHiddenUntilUnlocked: boolean;
  progressPercent: number | null;
  conditionSummary: string | null;
  conditionsSummary: string | null;
}

// --- PARTIE 6 : Badges, XP & Progression (MY COLLECTION) ---

export type BadgeCategoryKind =
  | 'Exploration'
  | 'Expérience'
  | 'Progression'
  | 'Collection'
  | 'Secrets';

export type BadgeCategory = BadgeCategoryKind;

export interface BadgeDefinitionDto {
  id: string;
  code: string;
  title: string;
  description: string;
  category: BadgeCategoryKind;
  rarity: RarityTier;
  iconName: string;
  xpReward: number;
  rewardXp?: number;
  isSecret: boolean;
  isActive: boolean;
  isEnabled?: boolean;
  conditionMetric: EasterEggMetricType;
  metric?: EasterEggMetricType;
  conditionThreshold: number;
  targetValue?: number;
}

export interface PlayerBadgeStatusDto {
  id: string;
  badgeId?: string;
  code: string;
  title: string;
  description: string;
  category: BadgeCategoryKind;
  rarity: RarityTier;
  iconName: string;
  xpReward: number;
  rewardXp?: number;
  isSecret: boolean;
  isUnlocked: boolean;
  unlockedAt: string | null;
  currentValue: number;
  conditionThreshold: number;
  targetValue?: number;
  progressPercent: number;
}

export interface LevelMilestoneDto {
  level: number;
  title: string;
  titleRank?: string;
  minXp: number;
  requiredXp?: number;
  rewardDescription: string;
  reachedAt?: string | null;
}

// --- PARTIE 7 : Bibliothèque Intelligente & Collections Personnelles ---

export type LibrarySmartCategory =
  | 'all'
  | 'installed'
  | 'not_installed'
  | 'web'
  | 'desktop'
  | 'recently_played'
  | 'favorites'
  | 'completed'
  | 'in_progress'
  | 'recommended'
  | 'downloaded'
  | 'recently_updated';

export type LibraryViewMode = 'grid' | 'list' | 'compact' | 'detailed';

export interface PersonalGameCollectionDto {
  id: string;
  userId?: string;
  name: string;
  description: string;
  iconName: string;
  gameIds: string[];
  isSystemSmartCategory: boolean;
  createdAt: string;
  updatedAt: string;
}

// --- PARTIE 8 : Download Center ---

export interface ManagedDownloadItemDto {
  taskId: string;
  gameId: string;
  gameSlug: string;
  gameTitle: string;
  coverImageUrl: string;
  versionNumber: string;
  platform: TargetPlatform;
  architecture: CpuArchitecture;
  runtime: RuntimeKind;
  state: InstallationState;
  bytesDownloaded: number;
  totalBytes: number;
  progressPercent: number;
  speedBytesPerSec: number;
  etaSeconds: number | null;
  destinationPath: string;
  sha256Expected: string;
  sha256Verified: boolean;
  isOfficialSourceVerified: boolean;
  startedAt: string;
  completedAt: string | null;
  errorMessage: string | null;
}

// --- PARTIE 9 : Activité des Amis & Social (FRIENDS ACTIVITY) ---

export interface FriendProfileSummaryDto {
  userId: string;
  userName: string;
  displayName: string;
  avatarUrl: string | null;
  status: 'accepted' | 'pending_incoming' | 'pending_outgoing' | 'blocked';
  isOnline: boolean;
  currentActivity: string | null;
  level: number | null;
  totalPlayTimeHours: number | null;
  reallyPlayedGamesCount: number | null;
  badgesUnlockedCount: number | null;
  easterEggsDiscoveredCount: number | null;
  favoriteGameTitle: string | null;
  privacyRedacted: boolean;
}

export interface SocialActivityEventDto {
  id: string;
  actorUserId: string;
  actorUserName: string;
  actorDisplayName: string;
  actorAvatarUrl: string | null;
  eventType:
    | 'game_discovered'
    | 'game_playing'
    | 'game_completed'
    | 'badge_unlocked'
    | 'easter_egg_discovered'
    | 'level_reached';
  title: string;
  description: string;
  targetId: string | null;
  targetName: string | null;
  createdAt: string;
}

export interface FriendComparisonDto {
  friendUserName: string;
  friendDisplayName: string;
  friendAvatarUrl: string | null;
  friendPlayTimeAllowed: boolean;
  friendStatsAllowed: boolean;
  metrics: {
    myLevel: number;
    friendLevel: number | null;
    myTotalPlayTimeHours: number;
    friendTotalPlayTimeHours: number | null;
    myReallyPlayedGames: number;
    friendReallyPlayedGames: number | null;
    myCompletedGames: number;
    friendCompletedGames: number | null;
    myBadgesCount: number;
    friendBadgesCount: number | null;
    myEasterEggsCount: number;
    friendEasterEggsCount: number | null;
  };
  sharedGamesComparison: Array<{
    gameId: string;
    gameTitle: string;
    coverImageUrl: string;
    myPlayTimeHours: number;
    friendPlayTimeHours: number | null;
  }>;
}

export interface PlayerEcosystemBundleDto {
  statistics: PlayerGlobalStatisticsDto;
  /** MY UNIVERSE 3D a été retiré : plus aucun état de monde 3D n'est exposé. */
  universe?: never;
  easterEggs: PlayerEasterEggDiscoveryDto[];
  badges: PlayerBadgeStatusDto[];
  privacy: PlayerPrivacySettingsDto;
  collections: PersonalGameCollectionDto[];
  downloads: ManagedDownloadItemDto[];
  /** Jeux réellement présents dans la bibliothèque de ce compte. */
  libraryGameIds: string[];
  friends: FriendProfileSummaryDto[];
  activityFeed: SocialActivityEventDto[];
}

// --- Accès au launcher (web ou client de bureau) ---

export type LauncherPlatform = 'windows' | 'macos' | 'linux';
export type LauncherArchitecture = 'x64' | 'arm64' | 'universal';

export interface LauncherInstallerDto {
  fileName: string;
  version: string;
  platform: LauncherPlatform;
  architecture: LauncherArchitecture;
  format: string;
  sizeBytes: number;
  sha256: string;
  downloadUrl: string;
  publishedAt: string;
}

export interface LauncherAccessDto {
  /** Version la plus récente réellement publiée dans `public/releases`, sinon null. */
  latestVersion: string | null;
  installers: LauncherInstallerDto[];
  webEntry: { available: boolean; path: string };
  desktopClient: {
    sourceAvailable: boolean;
    sourcePath: string;
    buildGuide: string;
  };
  generatedAt: string;
}




// --- Centre de contrôle : modules, thèmes et préférences ---------------------

export type ModuleScope = 'public' | 'private' | 'selected-users' | 'roles' | 'beta';
export type ModuleCategory = 'Catalogue' | 'Progression' | 'Social' | 'Création' | 'Système' | 'Personnalisation';

export interface ModuleHistoryEntryDto {
  at: string;
  actorUserName: string;
  action: string;
  summary: string;
}

export interface ControlModuleDto {
  id: string;
  name: string;
  description: string;
  version: string;
  category: ModuleCategory;
  route: string | null;
  icon: string;
  implemented: boolean;
  enabled: boolean;
  scope: ModuleScope;
  hidden: boolean;
  roles: string[];
  userIds: string[];
  permissions: string[];
  dependencies: string[];
  config: Record<string, string | number | boolean>;
  history: ModuleHistoryEntryDto[];
  createdAt: string;
  updatedAt: string;
}

export interface EffectiveModuleDto {
  id: string;
  name: string;
  version: string;
  route: string | null;
  enabled: boolean;
  visible: boolean;
  reason: 'enabled' | 'disabled' | 'not-implemented' | 'scope' | 'permission' | 'dependency' | 'hidden';
}

export interface ThemeTokensDto {
  canvas: string;
  base: string;
  surface: string;
  elevated: string;
  hover: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  accentPrimary: string;
  accentHover: string;
  accentSoft: string;
  accentSecondary: string;
  accentContrast: string;
  borderSubtle: string;
  borderStrong: string;
  rimTop: string;
  rimSide: string;
  rimBottom: string;
  specularGlow: string;
  causticHighlight: string;
  ambientShadow: string;
  elevatedShadow: string;
  waveDeepStart: string;
  waveDeepMid: string;
  waveDeepEnd: string;
  waveMidStart: string;
  waveMidCenter: string;
  waveMidEnd: string;
  waveCrestPrimary: string;
  waveCrestSecondary: string;
  orbPrimary: string;
  orbSecondary: string;
  orbTertiary: string;
  chartPrimary: string;
  chartSecondary: string;
  chartTertiary: string;
  fontSans: string;
  fontMono: string;
  radiusCard: number;
  radiusControl: number;
  spacingUnit: number;
  shadowSoft: string;
  shadowStrong: string;
  transitionMs: number;
}

export type ThemeStyle = 'neutral' | 'glass';
export type ThemeStatus = 'draft' | 'published' | 'archived';
export type ThemeAvailability = 'private' | 'admins' | 'group' | 'public';

export interface AppearanceThemeDto {
  id: string;
  name: string;
  description: string;
  style: ThemeStyle;
  status: ThemeStatus;
  availability: ThemeAvailability;
  roles: string[];
  userIds: string[];
  recommended: boolean;
  version: number;
  tokens: ThemeTokensDto;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface AppearanceSettingsDto {
  defaultThemeId: string;
  mandatoryThemeId: string | null;
  roleThemes: Record<string, string>;
  allowUserThemeSelection: boolean;
  allowUserLayoutCustomization: boolean;
  updatedAt: string;
  updatedBy: string;
}

export interface UserPreferencesDto {
  themeId: string | null;
  compactNavigation: boolean;
  reducedMotion: boolean;
  notifications: {
    /** Affichage des notifications dans le launcher. */
    inApp: boolean;
  };
  updatedAt: string;
}

export interface AppearancePayloadDto {
  activeTheme: AppearanceThemeDto;
  availableThemes: AppearanceThemeDto[];
  modules: EffectiveModuleDto[];
  preferences: UserPreferencesDto | null;
  themeLocked: boolean;
  themeLockReason: string | null;
  appearance: AppearanceSettingsDto;
  site: {
    platformName: string;
    announcementBanner: string;
    maintenanceMode: boolean;
    allowPublicRegistration: boolean;
  };
}

export interface UpdateModulePayloadDto {
  enabled?: boolean;
  scope?: ModuleScope;
  hidden?: boolean;
  roles?: string[];
  userIds?: string[];
  permissions?: string[];
  config?: Record<string, string | number | boolean>;
}

export interface CreateModulePayloadDto {
  id: string;
  name: string;
  description: string;
  version?: string;
  category?: ModuleCategory;
  route?: string | null;
  dependencies?: string[];
  permissions?: string[];
}

export interface CreateThemePayloadDto {
  name: string;
  description?: string;
  style: ThemeStyle;
  availability?: ThemeAvailability;
  roles?: string[];
  userIds?: string[];
  recommended?: boolean;
  tokens: ThemeTokensDto;
}

export interface UpdateThemePayloadDto extends Partial<CreateThemePayloadDto> {
  status?: ThemeStatus;
}

export interface AdminUserLibraryItemDto {
  gameId: string;
  slug: string;
  title: string;
  coverImageUrl: string | null;
  inLibrary: boolean;
  installed: boolean;
  installedVersion: string | null;
  downloadedBuild?: boolean;
  downloadedVersion?: string | null;
  playtimeMinutes: number;
  lastPlayedAt: string | null;
  isFavorite: boolean;
  collectionIds: string[];
  manuallyAdded?: boolean;
  addedAt?: string | null;
  addedBy?: string | null;
}

export interface AdminUserInspectorDto {
  user: AuthUserDto;
  lastLoginAt: string | null;
  activeSessions: UserSessionDto[];
  recentAuditEvents: AuditLogDto[];
  studios: Array<{ id: string; name: string; role: string; status: string }>;
  projects: Array<{ id: string; title: string; slug: string; status: string; updatedAt: string }>;
  reports: Array<{ id: string; targetType: string; targetId: string; status: string; reason: string; createdAt: string }>;
  library: AdminUserLibraryItemDto[];
  collections: Array<{ id: string; name: string; gameIds: string[] }>;
  downloads: ManagedDownloadItemDto[];
  badges: PlayerBadgeStatusDto[];
  stats: {
    totalPlaytimeMinutes: number;
    gamesInLibrary: number;
    installedGames: number;
    downloadedBuilds: number;
    favorites: number;
    collections: number;
    level: number;
    xp: number;
    badges: number;
  };
  effectiveAccess: {
    roles: string[];
    permissions: string[];
    themeId: string;
    theme: AppearanceThemeDto;
    modules: EffectiveModuleDto[];
  };
}
