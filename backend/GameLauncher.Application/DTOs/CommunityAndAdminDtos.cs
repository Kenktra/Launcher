namespace GameLauncher.Application.DTOs;

public sealed record ReviewCommentDto(
    string Id,
    string ReviewId,
    string AuthorUserName,
    string AuthorDisplayName,
    string? AuthorAvatarUrl,
    string Content,
    string CreatedAt);

public sealed record GameReviewDto(
    string Id,
    string GameId,
    string UserId,
    string AuthorUserName,
    string AuthorDisplayName,
    string? AuthorAvatarUrl,
    int Rating,
    string Title,
    string Content,
    int HelpfulCount,
    string CreatedAt,
    IReadOnlyList<ReviewCommentDto> Comments);

public sealed record CreateReviewRequestDto(
    int Rating,
    string Title,
    string Content);

public sealed record CreateReviewCommentRequestDto(string Content);

public sealed record NotificationDto(
    string Id,
    string Type,
    string Title,
    string Message,
    string? ActionUrl,
    bool IsRead,
    string CreatedAt);

public sealed record ReportDto(
    string Id,
    string ReporterUserName,
    string TargetType,
    string TargetId,
    string Reason,
    string Details,
    string Status,
    string? ResolutionNotes,
    string CreatedAt);

public sealed record CreateReportRequestDto(
    string TargetType,
    string TargetId,
    string Reason,
    string Details);

public sealed record ResolveReportRequestDto(
    string? Status,
    string ResolutionNotes);

public sealed record GameInstallationDto(
    string Id,
    string GameId,
    string GameTitle,
    string CoverImageUrl,
    string InstalledVersion,
    string LatestVersion,
    bool UpdateAvailable,
    string Platform,
    string Architecture,
    string Runtime,
    string InstallPath,
    string EntryPoint,
    long SizeBytes,
    string Sha256,
    bool FirstLaunchConfirmed,
    string InstalledAt,
    string? LastLaunchedAt);

public sealed record SyncInstallationRequestDto(
    string GameId,
    string? BuildId = null,
    string InstalledVersion = "1.0.0",
    string Platform = "windows",
    string Architecture = "x64",
    string Runtime = "native",
    string InstallPath = "",
    string EntryPoint = "",
    long SizeBytes = 0,
    string Sha256 = "",
    bool FirstLaunchConfirmed = false);

public sealed record IntegrationPluginDto(
    string Id,
    string ProviderKey,
    string DisplayName,
    string Description,
    string Category,
    bool IsEnabled,
    bool IsConfigured,
    string? LastSyncedAt,
    IReadOnlyList<string> Capabilities);

public sealed record ToggleIntegrationRequestDto(bool? IsEnabled = null);

public sealed record IntegrationSyncResultDto(
    IntegrationPluginDto Plugin,
    string Summary,
    int SyncedItems,
    string? LastSyncedAt = null)
{
    public string Message => Summary;
}

public sealed record AuditLogDto(
    string Id,
    string ActorUserName,
    string Action,
    string EntityType,
    string EntityId,
    string Summary,
    string? IpAddress,
    string CreatedAt);

public sealed record AdminDashboardStatsDto(
    int TotalUsers,
    int ActiveUsers,
    int TotalDevelopers,
    int TotalGames,
    int PublishedGames,
    int PendingModerations,
    int OpenReports,
    int TotalDownloads,
    int TotalLaunches,
    long StorageUsedBytes,
    int StorageObjectsCount,
    IReadOnlyList<AuditLogDto> RecentAuditLogs);

public sealed record AdminCreateUserRequestDto(
    string UserName,
    string Email,
    string? TemporaryPassword = null,
    string Role = "Member",
    IReadOnlyList<string>? AllowedGameIds = null,
    bool IsActive = true);

public sealed record AdminCreateUserResponseDto(
    AuthUserDto User,
    string GeneratedTemporaryPassword);

public sealed record AdminUpdateUserStatusRequestDto(bool IsActive);

public sealed record AdminUpdateUserRoleRequestDto(
    string Role,
    IReadOnlyList<string>? Permissions = null);

public sealed record AdminResetAccessResponseDto(string TemporaryPassword);

public sealed record PendingPublicationDto(
    string VersionId,
    string GameId,
    string GameSlug,
    string GameTitle,
    string CoverImageUrl,
    string DeveloperName,
    string VersionNumber,
    string Changelog,
    string Status,
    string SubmittedAt,
    GameVersionDto Version)
{
    public string Id => VersionId;
    public string CreatedAt => SubmittedAt;
    public Runtime.Abstractions.Models.GameManifest? Manifest => Version.Manifest;
    public IReadOnlyList<GameBuildDto> Builds => Version.Builds;
}

public sealed record ApprovePublicationRequestDto(
    string? Notes = null,
    bool PublishImmediately = true);

public sealed record RejectPublicationRequestDto(string Reason);

public sealed record AdminQuickCreateGameRequestDto(
    string Title,
    string ShortDescription,
    string? Description = null,
    string? CoverImageUrl = null,
    string? CategorySlug = null,
    string ProgrammingLanguage = "TypeScript",
    string EngineOrFramework = "HTML5 Canvas",
    string VersionNumber = "1.0.0",
    bool PublishImmediately = true,
    string? PrimaryCategory = null,
    IReadOnlyList<string>? SupportedPlatforms = null,
    IReadOnlyList<string>? SupportedRuntimes = null,
    string? WebLaunchUrl = null);

public sealed record StorageObjectPreviewDto(
    string Key,
    long SizeBytes,
    string? LastModified,
    string ContentType,
    string? Sha256);

public sealed record StorageOverviewDto(
    string ProviderMode,
    string Endpoint,
    string BucketName,
    bool IsHealthy,
    int TotalObjects,
    long TotalSizeBytes,
    IReadOnlyList<GameBuildDto> RecentBuilds,
    int BuildsCount = 0,
    int ImagesCount = 0,
    IReadOnlyList<StorageObjectPreviewDto>? RecentObjects = null)
{
    public string Provider => ProviderMode;
    public long TotalBytes => TotalSizeBytes;
    public long UsedBytes => TotalSizeBytes;
    public int ObjectsCount => TotalObjects;
}

public sealed record PlatformSettingDto(
    string Key,
    string Value,
    string Category,
    string Description,
    string UpdatedAt);

public sealed record UpdatePlatformSettingsRequestDto(
    IDictionary<string, string> Settings);
