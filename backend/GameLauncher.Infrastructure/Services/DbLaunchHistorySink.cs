using GameLauncher.Domain.Entities;
using GameLauncher.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Runtime.Abstractions.Interfaces;
using Runtime.Abstractions.Models;

namespace GameLauncher.Infrastructure.Services;

public sealed class DbLaunchHistorySink : IGameLaunchHistorySink
{
    private readonly GameLauncherDbContext _db;

    public DbLaunchHistorySink(GameLauncherDbContext db)
    {
        _db = db;
    }

    public async Task RecordAsync(
        GameLaunchRequest request,
        GameLaunchExecutionResult result,
        CancellationToken ct = default)
    {
        if (request.GameEntityId == Guid.Empty)
        {
            return;
        }

        var exists = await _db.Games.AsNoTracking().AnyAsync(g => g.Id == request.GameEntityId, ct);
        if (!exists)
        {
            return;
        }

        _db.GameLaunchHistories.Add(new GameLaunchHistory
        {
            Id = result.LaunchId != Guid.Empty ? result.LaunchId : Guid.NewGuid(),
            UserId = request.UserId,
            GameId = request.GameEntityId,
            BuildId = request.BuildId,
            Environment = request.Environment,
            Platform = string.IsNullOrWhiteSpace(request.RequestedPlatform) ? "web" : request.RequestedPlatform,
            Runtime = string.IsNullOrWhiteSpace(request.RequestedRuntime) ? "web" : request.RequestedRuntime,
            Allowed = result.Allowed,
            DurationSeconds = (int)Math.Max(0, Math.Round(result.DurationSeconds)),
            ErrorMessage = result.Allowed ? null : result.Message,
            LaunchedAt = DateTimeOffset.UtcNow
        });

        await _db.SaveChangesAsync(ct);
    }
}
