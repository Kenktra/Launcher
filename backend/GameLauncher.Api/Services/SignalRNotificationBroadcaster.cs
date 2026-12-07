using GameLauncher.Api.Hubs;
using GameLauncher.Application.DTOs;
using GameLauncher.Application.Interfaces;
using GameLauncher.Domain.Entities;
using GameLauncher.Infrastructure.Persistence;
using Microsoft.AspNetCore.SignalR;

namespace GameLauncher.Api.Services;

public sealed class SignalRNotificationBroadcaster : INotificationBroadcaster
{
    private readonly GameLauncherDbContext _db;
    private readonly IHubContext<LauncherHub, ILauncherHubClient> _hubContext;

    public SignalRNotificationBroadcaster(
        GameLauncherDbContext db,
        IHubContext<LauncherHub, ILauncherHubClient> hubContext)
    {
        _db = db;
        _hubContext = hubContext;
    }

    public async Task NotifyUserAsync(
        Guid userId,
        string type,
        string title,
        string message,
        string? actionUrl = null,
        CancellationToken ct = default)
    {
        var entity = new Notification
        {
            Id = Guid.NewGuid(),
            UserId = userId,
            Type = type,
            Title = title,
            Message = message,
            ActionUrl = actionUrl,
            IsRead = false,
            CreatedAt = DateTimeOffset.UtcNow
        };

        _db.Notifications.Add(entity);
        await _db.SaveChangesAsync(ct);

        var dto = new NotificationDto(
            Id: entity.Id.ToString(),
            Type: entity.Type,
            Title: entity.Title,
            Message: entity.Message,
            ActionUrl: entity.ActionUrl,
            IsRead: entity.IsRead,
            CreatedAt: entity.CreatedAt.ToString("O"));

        await _hubContext.Clients
            .Group(LauncherHub.GetUserGroup(userId))
            .ReceiveNotification(dto);
    }

    public Task BroadcastPublicationStatusChangedAsync(
        Guid gameId,
        Guid versionId,
        string status,
        string message,
        CancellationToken ct = default)
    {
        return _hubContext.Clients.All.PublicationStatusChanged(
            new PublicationStatusEventDto(gameId.ToString(), versionId.ToString(), status, message));
    }

    public Task BroadcastCatalogUpdatedAsync(
        Guid gameId,
        string action,
        CancellationToken ct = default)
    {
        return _hubContext.Clients.All.CatalogUpdated(
            new CatalogUpdatedEventDto(gameId.ToString(), action));
    }
}
