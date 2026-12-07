using System.Security.Claims;
using GameLauncher.Application.DTOs;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.SignalR;

namespace GameLauncher.Api.Hubs;

public interface ILauncherHubClient
{
    Task ReceiveNotification(NotificationDto notification);
    Task PublicationStatusChanged(PublicationStatusEventDto evt);
    Task CatalogUpdated(CatalogUpdatedEventDto evt);
}

public sealed record PublicationStatusEventDto(
    string GameId,
    string VersionId,
    string Status,
    string Message);

public sealed record CatalogUpdatedEventDto(
    string GameId,
    string Action);

[Authorize]
public sealed class LauncherHub : Hub<ILauncherHubClient>
{
    public static string GetUserGroup(Guid userId) => $"user:{userId}";

    public override async Task OnConnectedAsync()
    {
        var userIdStr = Context.User?.FindFirstValue(ClaimTypes.NameIdentifier) ??
                        Context.User?.FindFirstValue("sub");

        if (Guid.TryParse(userIdStr, out var userId))
        {
            await Groups.AddToGroupAsync(Context.ConnectionId, GetUserGroup(userId));
        }

        await base.OnConnectedAsync();
    }
}
