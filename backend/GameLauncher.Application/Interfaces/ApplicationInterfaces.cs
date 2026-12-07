using GameLauncher.Application.DTOs;
using GameLauncher.Domain.Entities;

namespace GameLauncher.Application.Interfaces;

public sealed record StoredObjectMetadata(
    string Key,
    long SizeBytes,
    string ContentType,
    string? Sha256 = null);

public sealed record StorageStatsSnapshot(
    string ProviderMode,
    string Endpoint,
    string BucketName,
    bool IsHealthy,
    int ObjectCount,
    long TotalBytes);

public interface IObjectStorageService
{
    Task EnsureInitializedAsync(CancellationToken ct = default);

    Task<StoredObjectMetadata> UploadAsync(
        string key,
        Stream content,
        string contentType,
        string? sha256 = null,
        CancellationToken ct = default);

    Task<Stream?> OpenSeekableReadAsync(string key, CancellationToken ct = default);

    Task<bool> ExistsAsync(string key, CancellationToken ct = default);

    Task DeleteAsync(string key, CancellationToken ct = default);

    Task<StorageStatsSnapshot> GetStatsAsync(CancellationToken ct = default);
}

public interface ITokenSessionService
{
    Task<AuthResponseDto> IssueSessionTokensAsync(
        ApplicationUser user,
        string deviceName,
        string platform,
        string? ipAddress,
        string? emailConfirmationTokenPreview = null,
        CancellationToken ct = default);

    Task<AuthResponseDto?> RefreshSessionAsync(
        string refreshToken,
        string? ipAddress,
        CancellationToken ct = default);

    Task<bool> RevokeSessionAsync(
        Guid userId,
        Guid? sessionId,
        bool isAdminOverride = false,
        CancellationToken ct = default);

    Task RevokeAllUserSessionsAsync(Guid userId, CancellationToken ct = default);

    Task<AuthUserDto> BuildAuthUserDtoAsync(ApplicationUser user, CancellationToken ct = default);

    Task<IReadOnlyList<string>> GetEffectivePermissionsAsync(Guid userId, CancellationToken ct = default);
}

public interface IAuditService
{
    Task LogAsync(
        Guid? actorUserId,
        string actorUserName,
        string action,
        string entityType,
        string entityId,
        string summary,
        string? ipAddress = null,
        CancellationToken ct = default);
}

public interface INotificationBroadcaster
{
    Task NotifyUserAsync(
        Guid userId,
        string type,
        string title,
        string message,
        string? actionUrl = null,
        CancellationToken ct = default);

    Task BroadcastPublicationStatusChangedAsync(
        Guid gameId,
        Guid versionId,
        string status,
        string message,
        CancellationToken ct = default);

    Task BroadcastCatalogUpdatedAsync(
        Guid gameId,
        string action,
        CancellationToken ct = default);
}

public sealed record PluginSyncOutcome(int SyncedItems, string Summary);

public interface IIntegrationPlugin
{
    string ProviderKey { get; }
    string DisplayName { get; }
    string Description { get; }
    string Category { get; }
    IReadOnlyList<string> Capabilities { get; }

    Task<PluginSyncOutcome> SyncAsync(CancellationToken ct = default);
}
