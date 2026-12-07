using GameLauncher.Domain.Constants;

namespace GameLauncher.Domain.Entities;

public class Game
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid DeveloperProfileId { get; set; }
    public string Slug { get; set; } = string.Empty;
    public string Title { get; set; } = string.Empty;
    public string ShortDescription { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public string CoverImageUrl { get; set; } = string.Empty;
    public string? BannerImageUrl { get; set; }
    public string GalleryImagesJson { get; set; } = "[]";
    public string ProgrammingLanguage { get; set; } = "TypeScript";
    public string EngineOrFramework { get; set; } = "HTML5 Canvas";
    public string CurrentVersion { get; set; } = "0.1.0";
    public long TotalSizeBytes { get; set; }
    public string Status { get; set; } = PublicationStatuses.Draft;
    public bool IsFeatured { get; set; }
    public bool IsDemoContent { get; set; }
    public double AverageRating { get; set; }
    public int ReviewsCount { get; set; }
    public int DownloadsCount { get; set; }
    public int LaunchesCount { get; set; }
    public DateTimeOffset? PublishedAt { get; set; }
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
    public DateTimeOffset UpdatedAt { get; set; } = DateTimeOffset.UtcNow;

    public DeveloperProfile DeveloperProfile { get; set; } = null!;
    public ICollection<GameCategoryLink> CategoryLinks { get; set; } = [];
    public ICollection<GameVersion> Versions { get; set; } = [];
    public ICollection<GameReview> Reviews { get; set; } = [];
    public ICollection<GameFavorite> Favorites { get; set; } = [];
    public ICollection<GameInstallation> Installations { get; set; } = [];
    public ICollection<GameLaunchHistory> LaunchHistory { get; set; } = [];
    public ICollection<UserGameAccess> RestrictedUsers { get; set; } = [];
}

public class GameCategory
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string Name { get; set; } = string.Empty;
    public string Slug { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public string IconName { get; set; } = "Gamepad2";
    public int DisplayOrder { get; set; }
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;

    public ICollection<GameCategoryLink> GameLinks { get; set; } = [];
}

public class GameCategoryLink
{
    public Guid GameId { get; set; }
    public Guid CategoryId { get; set; }
    public bool IsPrimary { get; set; }

    public Game Game { get; set; } = null!;
    public GameCategory Category { get; set; } = null!;
}

public class GameVersion
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid GameId { get; set; }
    public string VersionNumber { get; set; } = "1.0.0";
    public string Changelog { get; set; } = string.Empty;
    public string Status { get; set; } = PublicationStatuses.Draft;
    public string? ModerationNotes { get; set; }
    public Guid? ReviewedByUserId { get; set; }
    public DateTimeOffset? SubmittedAt { get; set; }
    public DateTimeOffset? ReviewedAt { get; set; }
    public DateTimeOffset? PublishedAt { get; set; }
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;

    public Game Game { get; set; } = null!;
    public GameManifestRecord? ManifestRecord { get; set; }
    public ICollection<GameBuild> Builds { get; set; } = [];
}

public class GameBuild
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid VersionId { get; set; }
    public string Platform { get; set; } = "web";
    public string Architecture { get; set; } = "any";
    public string Runtime { get; set; } = "web";
    public string EntryPoint { get; set; } = "index.html";
    public string FileName { get; set; } = string.Empty;
    public string ObjectStorageKey { get; set; } = string.Empty;
    public long SizeBytes { get; set; }
    public string Sha256 { get; set; } = string.Empty;
    public string? WebPlayPrefix { get; set; }
    public bool SecurityScanPassed { get; set; } = true;
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;

    public GameVersion Version { get; set; } = null!;
    public ICollection<GameFile> Files { get; set; } = [];
}

public class GameFile
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid BuildId { get; set; }
    public string RelativePath { get; set; } = string.Empty;
    public long SizeBytes { get; set; }
    public string Sha256 { get; set; } = string.Empty;
    public string ContentType { get; set; } = "application/octet-stream";
    public string? ObjectStorageKey { get; set; }

    public GameBuild Build { get; set; } = null!;
}

public class GameManifestRecord
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid VersionId { get; set; }
    public int ManifestVersion { get; set; } = 1;
    public string RawJson { get; set; } = "{}";
    public string ChecksumSha256 { get; set; } = string.Empty;
    public bool IsValid { get; set; }
    public string? ValidationErrorsJson { get; set; }
    public DateTimeOffset ValidatedAt { get; set; } = DateTimeOffset.UtcNow;

    public GameVersion Version { get; set; } = null!;
}
