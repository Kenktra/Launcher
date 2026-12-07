namespace GameLauncher.Domain.Entities;

public class GameReview
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid GameId { get; set; }
    public Guid UserId { get; set; }
    public int Rating { get; set; } = 5;
    public string Title { get; set; } = string.Empty;
    public string Content { get; set; } = string.Empty;
    public int HelpfulCount { get; set; }
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
    public DateTimeOffset UpdatedAt { get; set; } = DateTimeOffset.UtcNow;

    public Game Game { get; set; } = null!;
    public ApplicationUser User { get; set; } = null!;
    public ICollection<ReviewComment> Comments { get; set; } = [];
}

public class ReviewComment
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid ReviewId { get; set; }
    public Guid AuthorUserId { get; set; }
    public string Content { get; set; } = string.Empty;
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;

    public GameReview Review { get; set; } = null!;
    public ApplicationUser AuthorUser { get; set; } = null!;
}

public class GameFavorite
{
    public Guid UserId { get; set; }
    public Guid GameId { get; set; }
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;

    public ApplicationUser User { get; set; } = null!;
    public Game Game { get; set; } = null!;
}

public class GameInstallation
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid UserId { get; set; }
    public Guid GameId { get; set; }
    public Guid? BuildId { get; set; }
    public string InstalledVersion { get; set; } = "1.0.0";
    public string Platform { get; set; } = "windows";
    public string Architecture { get; set; } = "x64";
    public string Runtime { get; set; } = "native";
    public string InstallPath { get; set; } = string.Empty;
    public string EntryPoint { get; set; } = string.Empty;
    public long SizeBytes { get; set; }
    public string Sha256 { get; set; } = string.Empty;
    public bool FirstLaunchConfirmed { get; set; }
    public string State { get; set; } = "Installed";
    public DateTimeOffset InstalledAt { get; set; } = DateTimeOffset.UtcNow;
    public DateTimeOffset? LastLaunchedAt { get; set; }

    public ApplicationUser User { get; set; } = null!;
    public Game Game { get; set; } = null!;
}

public class GameLaunchHistory
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid? UserId { get; set; }
    public Guid GameId { get; set; }
    public Guid? BuildId { get; set; }
    public string Environment { get; set; } = "web";
    public string Platform { get; set; } = "web";
    public string Runtime { get; set; } = "web";
    public bool Allowed { get; set; }
    public int DurationSeconds { get; set; }
    public string? ErrorMessage { get; set; }
    public DateTimeOffset LaunchedAt { get; set; } = DateTimeOffset.UtcNow;

    public ApplicationUser? User { get; set; }
    public Game Game { get; set; } = null!;
}

public class Report
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid ReporterUserId { get; set; }
    public string TargetType { get; set; } = "Game";
    public string TargetId { get; set; } = string.Empty;
    public string Reason { get; set; } = string.Empty;
    public string Details { get; set; } = string.Empty;
    public string Status { get; set; } = "Open";
    public string? ResolutionNotes { get; set; }
    public Guid? ResolvedByUserId { get; set; }
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
    public DateTimeOffset? ResolvedAt { get; set; }

    public ApplicationUser ReporterUser { get; set; } = null!;
}

public class Notification
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid UserId { get; set; }
    public string Type { get; set; } = "System";
    public string Title { get; set; } = string.Empty;
    public string Message { get; set; } = string.Empty;
    public string? ActionUrl { get; set; }
    public bool IsRead { get; set; }
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;

    public ApplicationUser User { get; set; } = null!;
}

public class IntegrationConfig
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string ProviderKey { get; set; } = string.Empty;
    public string DisplayName { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public string Category { get; set; } = "Storefront";
    public bool IsEnabled { get; set; }
    public bool IsConfigured { get; set; } = true;
    public string CapabilitiesJson { get; set; } = "[]";
    public string PublicOptionsJson { get; set; } = "{}";
    public string? SecretKeyReference { get; set; }
    public DateTimeOffset? LastSyncedAt { get; set; }
    public string? LastSyncMessage { get; set; }
    public DateTimeOffset UpdatedAt { get; set; } = DateTimeOffset.UtcNow;
}

public class AuditLog
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid? ActorUserId { get; set; }
    public string ActorUserName { get; set; } = "system";
    public string Action { get; set; } = string.Empty;
    public string EntityType { get; set; } = string.Empty;
    public string EntityId { get; set; } = string.Empty;
    public string Summary { get; set; } = string.Empty;
    public string? IpAddress { get; set; }
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
}

public class PlatformSetting
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string Key { get; set; } = string.Empty;
    public string Value { get; set; } = string.Empty;
    public string Category { get; set; } = "General";
    public string Description { get; set; } = string.Empty;
    public DateTimeOffset UpdatedAt { get; set; } = DateTimeOffset.UtcNow;
}
