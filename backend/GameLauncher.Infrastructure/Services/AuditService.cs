using GameLauncher.Application.Interfaces;
using GameLauncher.Domain.Entities;
using GameLauncher.Infrastructure.Persistence;

namespace GameLauncher.Infrastructure.Services;

public sealed class AuditService : IAuditService
{
    private readonly GameLauncherDbContext _db;

    public AuditService(GameLauncherDbContext db)
    {
        _db = db;
    }

    public async Task LogAsync(
        Guid? actorUserId,
        string actorUserName,
        string action,
        string entityType,
        string entityId,
        string summary,
        string? ipAddress = null,
        CancellationToken ct = default)
    {
        _db.AuditLogs.Add(new AuditLog
        {
            ActorUserId = actorUserId,
            ActorUserName = string.IsNullOrWhiteSpace(actorUserName) ? "system" : actorUserName,
            Action = action,
            EntityType = entityType,
            EntityId = entityId,
            Summary = summary,
            IpAddress = ipAddress,
            CreatedAt = DateTimeOffset.UtcNow
        });

        await _db.SaveChangesAsync(ct);
    }
}
