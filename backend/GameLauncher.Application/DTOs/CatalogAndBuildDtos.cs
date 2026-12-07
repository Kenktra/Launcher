using Runtime.Abstractions.Models;

namespace GameLauncher.Application.DTOs;

public sealed record CategoryDto(
    string Id,
    string Name,
    string Slug,
    string Description,
    string IconName,
    int GamesCount);

public sealed record UpsertCategoryRequestDto(
    string Name,
    string Description,
    string IconName);

public sealed record DeveloperProfileDto(
    string Id,
    string UserId,
    string StudioName,
    string Slug,
    string Bio,
    string? WebsiteUrl,
    bool IsVerified,
    int PublishedGamesCount,
    int TotalDownloads);

public sealed record BecomeDeveloperRequestDto(
    string StudioName,
    string Bio,
    string? WebsiteUrl = null);

public sealed record DeveloperPageDto(
    DeveloperProfileDto Profile,
    IReadOnlyList<GameSummaryDto> Games);

public sealed record GameBuildDto(
    string Id,
    string VersionId,
    string Platform,
    string Architecture,
    string Runtime,
    string EntryPoint,
    string FileName,
    long SizeBytes,
    string Sha256,
    string DownloadUrl,
    string? WebPlayEntryUrl,
    string CreatedAt);

public sealed record GameVersionDto(
    string Id,
    string GameId,
    string VersionNumber,
    string Changelog,
    string Status,
    string? ModerationNotes,
    string? PublishedAt,
    string CreatedAt,
    GameManifest? Manifest,
    IReadOnlyList<GameBuildDto> Builds);

public record GameSummaryDto(
    string Id,
    string Slug,
    string Title,
    string ShortDescription,
    string CoverImageUrl,
    string? BannerImageUrl,
    string DeveloperName,
    string DeveloperSlug,
    string PrimaryCategory,
    IReadOnlyList<string> Categories,
    string ProgrammingLanguage,
    string EngineOrFramework,
    string CurrentVersion,
    long TotalSizeBytes,
    string? PublishedAt,
    string Status,
    IReadOnlyList<string> SupportedPlatforms,
    IReadOnlyList<string> SupportedRuntimes,
    double AverageRating,
    int ReviewsCount,
    int DownloadsCount,
    int LaunchesCount,
    bool IsDemoContent,
    bool? IsFavorite = null);

public sealed record LaunchTargetDto(
    string BuildId,
    string Platform,
    string Architecture,
    string Runtime,
    string EntryPoint,
    long SizeBytes,
    string Sha256,
    string DownloadUrl);

public sealed record LaunchConfigDto(
    bool CanPlayInWeb,
    string? WebLaunchUrl,
    bool RequiresDesktopForNative,
    IReadOnlyList<LaunchTargetDto> AvailableTargets);

public sealed record GameDetailDto(
    string Id,
    string Slug,
    string Title,
    string ShortDescription,
    string CoverImageUrl,
    string? BannerImageUrl,
    string DeveloperName,
    string DeveloperSlug,
    string PrimaryCategory,
    IReadOnlyList<string> Categories,
    string ProgrammingLanguage,
    string EngineOrFramework,
    string CurrentVersion,
    long TotalSizeBytes,
    string? PublishedAt,
    string Status,
    IReadOnlyList<string> SupportedPlatforms,
    IReadOnlyList<string> SupportedRuntimes,
    double AverageRating,
    int ReviewsCount,
    int DownloadsCount,
    int LaunchesCount,
    bool IsDemoContent,
    bool? IsFavorite,
    string Description,
    IReadOnlyList<string> GalleryImages,
    IReadOnlyList<GameVersionDto> Versions,
    GameManifest? LatestManifest,
    LaunchConfigDto LaunchConfig) : GameSummaryDto(
        Id, Slug, Title, ShortDescription, CoverImageUrl, BannerImageUrl,
        DeveloperName, DeveloperSlug, PrimaryCategory, Categories,
        ProgrammingLanguage, EngineOrFramework, CurrentVersion, TotalSizeBytes,
        PublishedAt, Status, SupportedPlatforms, SupportedRuntimes,
        AverageRating, ReviewsCount, DownloadsCount, LaunchesCount,
        IsDemoContent, IsFavorite);

public sealed record UpsertGameRequestDto(
    string? Title = null,
    string? ShortDescription = null,
    string? Description = null,
    string? CoverImageUrl = null,
    string? BannerImageUrl = null,
    IReadOnlyList<string>? GalleryImages = null,
    IReadOnlyList<string>? CategorySlugs = null,
    string? ProgrammingLanguage = null,
    string? EngineOrFramework = null,
    string? Slug = null,
    string? PrimaryCategory = null,
    IReadOnlyList<string>? Categories = null,
    IReadOnlyList<string>? SupportedPlatforms = null,
    IReadOnlyList<string>? SupportedRuntimes = null);

public sealed record CreateVersionRequestDto(
    string VersionNumber,
    string Changelog,
    string? ManifestJson = null);

public sealed record LaunchGameRequestDto(
    string Platform,
    string Runtime,
    string Environment = "web",
    int? DurationSeconds = null);

public sealed record LaunchGameResponseDto(
    string LaunchId,
    bool Allowed,
    string? WebLaunchUrl = null,
    string? BuildId = null,
    string? Message = null);

public sealed record UploadImageResponseDto(
    string Url,
    string Key,
    string Sha256,
    long SizeBytes);
