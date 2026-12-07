using System.ComponentModel.DataAnnotations;
using System.IO.Compression;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using GameLauncher.Application.DTOs;
using GameLauncher.Application.Interfaces;
using GameLauncher.Domain.Constants;
using GameLauncher.Domain.Entities;
using GameLauncher.Infrastructure.Persistence;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Runtime.Abstractions.Models;
using Runtime.Abstractions.Validation;

namespace GameLauncher.Api.Endpoints;

public sealed record InstallationUpdateCheckDto(
    string GameId,
    string InstalledVersion,
    string LatestVersion,
    bool UpdateAvailable);

public static class CommunityAndAdminEndpoints
{
    private static readonly HashSet<string> ValidReportTargets = new(StringComparer.OrdinalIgnoreCase)
    {
        "Game", "Review", "Comment", "User"
    };

    private static readonly HashSet<string> ValidReportResolutionStatuses = new(StringComparer.OrdinalIgnoreCase)
    {
        "Open", "Investigating", "Resolved", "Dismissed"
    };

    public static IEndpointRouteBuilder MapCommunityAndAdminEndpoints(this IEndpointRouteBuilder app)
    {
        // ==========================================
        // 4.9.1 /api/favorites
        // ==========================================
        var favorites = app.MapGroup("/api/favorites");

        favorites.MapGet("/", async (
            HttpContext httpContext,
            GameLauncherDbContext db,
            CancellationToken ct) =>
        {
            var userId = EndpointHelpers.GetUserId(httpContext.User);
            if (!userId.HasValue) return Results.Unauthorized();

            var favEntries = await db.GameFavorites
                .AsNoTracking()
                .Where(f => f.UserId == userId.Value)
                .OrderByDescending(f => f.CreatedAt)
                .Select(f => f.GameId)
                .ToListAsync(ct);

            if (favEntries.Count == 0)
            {
                return Results.Ok(ApiEnvelope<IReadOnlyList<GameSummaryDto>>.Ok([]));
            }

            var favSet = favEntries.ToHashSet();
            var games = await CatalogAndBuildsEndpoints.IncludeFullGameGraph(db.Games.AsNoTracking())
                .Where(g => favSet.Contains(g.Id) && g.Status == PublicationStatuses.Published)
                .ToListAsync(ct);

            var byId = games.ToDictionary(g => g.Id);
            var ordered = favEntries
                .Where(byId.ContainsKey)
                .Select(id => EndpointHelpers.MapGameSummaryDto(byId[id], favSet))
                .ToList();

            return Results.Ok(ApiEnvelope<IReadOnlyList<GameSummaryDto>>.Ok(ordered));
        }).RequireAuthorization();

        favorites.MapPost("/{gameId:guid}", async (
            Guid gameId,
            HttpContext httpContext,
            GameLauncherDbContext db,
            CancellationToken ct) =>
        {
            var userId = EndpointHelpers.GetUserId(httpContext.User);
            if (!userId.HasValue) return Results.Unauthorized();

            var gameExists = await db.Games.AsNoTracking().AnyAsync(g => g.Id == gameId, ct);
            if (!gameExists)
            {
                return Results.NotFound(ApiEnvelope<bool?>.Fail("Jeu introuvable."));
            }

            var alreadyExists = await db.GameFavorites
                .AnyAsync(f => f.UserId == userId.Value && f.GameId == gameId, ct);

            if (!alreadyExists)
            {
                db.GameFavorites.Add(new GameFavorite
                {
                    UserId = userId.Value,
                    GameId = gameId,
                    CreatedAt = DateTimeOffset.UtcNow
                });
                await db.SaveChangesAsync(ct);
            }

            return Results.Ok(ApiEnvelope<bool>.Ok(true, "Jeu ajouté aux favoris."));
        }).RequirePermission(PermissionKeys.GamesFavorite);

        favorites.MapDelete("/{gameId:guid}", async (
            Guid gameId,
            HttpContext httpContext,
            GameLauncherDbContext db,
            CancellationToken ct) =>
        {
            var userId = EndpointHelpers.GetUserId(httpContext.User);
            if (!userId.HasValue) return Results.Unauthorized();

            var existing = await db.GameFavorites
                .FirstOrDefaultAsync(f => f.UserId == userId.Value && f.GameId == gameId, ct);

            if (existing is not null)
            {
                db.GameFavorites.Remove(existing);
                await db.SaveChangesAsync(ct);
            }

            return Results.Ok(ApiEnvelope<bool>.Ok(true, "Jeu retiré des favoris."));
        }).RequirePermission(PermissionKeys.GamesFavorite);

        // ==========================================
        // 4.9.2 /api/reviews (avis, commentaires & signalements)
        // ==========================================
        var reviews = app.MapGroup("/api/reviews");

        reviews.MapGet("/game/{gameIdOrSlug}", async (
            string gameIdOrSlug,
            GameLauncherDbContext db,
            CancellationToken ct) =>
        {
            Guid resolvedGameId;
            if (!Guid.TryParse(gameIdOrSlug, out resolvedGameId))
            {
                var slugLower = gameIdOrSlug.Trim().ToLowerInvariant();
                var foundId = await db.Games
                    .AsNoTracking()
                    .Where(g => g.Slug.ToLower() == slugLower)
                    .Select(g => (Guid?)g.Id)
                    .FirstOrDefaultAsync(ct);

                if (!foundId.HasValue)
                {
                    return Results.NotFound(ApiEnvelope<IReadOnlyList<GameReviewDto>?>.Fail("Jeu introuvable."));
                }

                resolvedGameId = foundId.Value;
            }

            var entities = await db.GameReviews
                .AsNoTracking()
                .Include(r => r.User).ThenInclude(u => u.Profile)
                .Include(r => r.Comments).ThenInclude(c => c.AuthorUser).ThenInclude(u => u.Profile)
                .Where(r => r.GameId == resolvedGameId)
                .OrderByDescending(r => r.CreatedAt)
                .ToListAsync(ct);

            var dtos = entities.Select(MapReviewDto).ToList();
            return Results.Ok(ApiEnvelope<IReadOnlyList<GameReviewDto>>.Ok(dtos));
        }).AllowAnonymous();

        reviews.MapPost("/game/{gameId:guid}", async (
            Guid gameId,
            CreateReviewRequestDto req,
            HttpContext httpContext,
            GameLauncherDbContext db,
            IAuditService auditService,
            CancellationToken ct) =>
        {
            var userId = EndpointHelpers.GetUserId(httpContext.User);
            if (!userId.HasValue) return Results.Unauthorized();

            if (req.Rating is < 1 or > 5)
            {
                return Results.BadRequest(ApiEnvelope<GameReviewDto?>.Fail("La note doit être comprise entre 1 et 5 étoiles."));
            }

            if (string.IsNullOrWhiteSpace(req.Title) || req.Title.Trim().Length < 2)
            {
                return Results.BadRequest(ApiEnvelope<GameReviewDto?>.Fail("Le titre de l'avis doit contenir au moins 2 caractères."));
            }

            if (string.IsNullOrWhiteSpace(req.Content) || req.Content.Trim().Length < 3)
            {
                return Results.BadRequest(ApiEnvelope<GameReviewDto?>.Fail("Le contenu de l'avis doit contenir au moins 3 caractères."));
            }

            var game = await db.Games.FirstOrDefaultAsync(g => g.Id == gameId, ct);
            if (game is null)
            {
                return Results.NotFound(ApiEnvelope<GameReviewDto?>.Fail("Jeu introuvable."));
            }

            var review = await db.GameReviews
                .FirstOrDefaultAsync(r => r.GameId == gameId && r.UserId == userId.Value, ct);

            if (review is null)
            {
                review = new GameReview
                {
                    Id = Guid.NewGuid(),
                    GameId = gameId,
                    UserId = userId.Value,
                    Rating = req.Rating,
                    Title = req.Title.Trim(),
                    Content = req.Content.Trim(),
                    HelpfulCount = 0,
                    CreatedAt = DateTimeOffset.UtcNow,
                    UpdatedAt = DateTimeOffset.UtcNow
                };
                db.GameReviews.Add(review);
            }
            else
            {
                review.Rating = req.Rating;
                review.Title = req.Title.Trim();
                review.Content = req.Content.Trim();
                review.UpdatedAt = DateTimeOffset.UtcNow;
            }

            await db.SaveChangesAsync(ct);
            await RecalculateGameRatingStatsAsync(db, game, ct);

            await auditService.LogAsync(
                userId,
                EndpointHelpers.GetUserName(httpContext.User),
                "review.published",
                "GameReview",
                review.Id.ToString(),
                $"Publication d'un avis ({review.Rating}/5) sur '{game.Title}'.",
                EndpointHelpers.GetClientIp(httpContext),
                ct);

            var reloaded = await db.GameReviews
                .AsNoTracking()
                .Include(r => r.User).ThenInclude(u => u.Profile)
                .Include(r => r.Comments).ThenInclude(c => c.AuthorUser).ThenInclude(u => u.Profile)
                .FirstAsync(r => r.Id == review.Id, ct);

            return Results.Ok(ApiEnvelope<GameReviewDto>.Ok(MapReviewDto(reloaded), "Avis enregistré."));
        }).RequirePermission(PermissionKeys.ReviewsCreate);

        reviews.MapPost("/{reviewId:guid}/comments", async (
            Guid reviewId,
            CreateReviewCommentRequestDto req,
            HttpContext httpContext,
            GameLauncherDbContext db,
            INotificationBroadcaster broadcaster,
            CancellationToken ct) =>
        {
            var userId = EndpointHelpers.GetUserId(httpContext.User);
            if (!userId.HasValue) return Results.Unauthorized();

            if (string.IsNullOrWhiteSpace(req.Content) || req.Content.Trim().Length < 2)
            {
                return Results.BadRequest(ApiEnvelope<ReviewCommentDto?>.Fail("Le commentaire ne peut pas être vide."));
            }

            var review = await db.GameReviews
                .AsNoTracking()
                .Include(r => r.Game)
                .FirstOrDefaultAsync(r => r.Id == reviewId, ct);

            if (review is null)
            {
                return Results.NotFound(ApiEnvelope<ReviewCommentDto?>.Fail("Avis introuvable."));
            }

            var comment = new ReviewComment
            {
                Id = Guid.NewGuid(),
                ReviewId = reviewId,
                AuthorUserId = userId.Value,
                Content = req.Content.Trim(),
                CreatedAt = DateTimeOffset.UtcNow
            };

            db.ReviewComments.Add(comment);
            await db.SaveChangesAsync(ct);

            var author = await db.Users
                .AsNoTracking()
                .Include(u => u.Profile)
                .FirstAsync(u => u.Id == userId.Value, ct);

            if (review.UserId != userId.Value)
            {
                await broadcaster.NotifyUserAsync(
                    review.UserId,
                    "Community",
                    $"Nouvelle réponse sur votre avis ({review.Game.Title})",
                    $"@{author.UserName} a répondu : « {comment.Content} »",
                    $"/games/{review.Game.Slug}",
                    ct);
            }

            var dto = new ReviewCommentDto(
                Id: comment.Id.ToString(),
                ReviewId: reviewId.ToString(),
                AuthorUserName: author.UserName ?? "joueur",
                AuthorDisplayName: author.Profile?.DisplayName ?? author.UserName ?? "Joueur",
                AuthorAvatarUrl: author.Profile?.AvatarUrl,
                Content: comment.Content,
                CreatedAt: comment.CreatedAt.ToString("O"));

            return Results.Ok(ApiEnvelope<ReviewCommentDto>.Ok(dto, "Commentaire publié."));
        }).RequirePermission(PermissionKeys.ReviewsCreate);

        reviews.MapDelete("/{reviewId:guid}", async (
            Guid reviewId,
            HttpContext httpContext,
            GameLauncherDbContext db,
            ITokenSessionService tokenService,
            IAuditService auditService,
            CancellationToken ct) =>
        {
            var userId = EndpointHelpers.GetUserId(httpContext.User);
            if (!userId.HasValue) return Results.Unauthorized();

            var review = await db.GameReviews
                .Include(r => r.Game)
                .FirstOrDefaultAsync(r => r.Id == reviewId, ct);

            if (review is null)
            {
                return Results.NotFound(ApiEnvelope<bool?>.Fail("Avis introuvable."));
            }

            var isAuthor = review.UserId == userId.Value;
            var canModerate =
                await EndpointHelpers.HasPermissionAsync(httpContext.User, tokenService, PermissionKeys.ModerationDeleteReviews, ct) ||
                await EndpointHelpers.HasPermissionAsync(httpContext.User, tokenService, PermissionKeys.AdminAccess, ct);

            if (!isAuthor && !canModerate)
            {
                return Results.Json(
                    ApiEnvelope<bool?>.Fail("Vous n'êtes pas autorisé à supprimer cet avis."),
                    statusCode: StatusCodes.Status403Forbidden);
            }

            var game = review.Game;
            db.GameReviews.Remove(review);
            await db.SaveChangesAsync(ct);
            await RecalculateGameRatingStatsAsync(db, game, ct);

            await auditService.LogAsync(
                userId,
                EndpointHelpers.GetUserName(httpContext.User),
                "review.deleted",
                "GameReview",
                reviewId.ToString(),
                $"Suppression d'un avis sur '{game.Title}'.",
                EndpointHelpers.GetClientIp(httpContext),
                ct);

            return Results.Ok(ApiEnvelope<bool>.Ok(true, "Avis supprimé."));
        }).RequireAuthorization();

        reviews.MapPost("/reports", async (
            CreateReportRequestDto req,
            HttpContext httpContext,
            GameLauncherDbContext db,
            IAuditService auditService,
            CancellationToken ct) =>
        {
            var userId = EndpointHelpers.GetUserId(httpContext.User);
            if (!userId.HasValue) return Results.Unauthorized();

            if (string.IsNullOrWhiteSpace(req.TargetId) || string.IsNullOrWhiteSpace(req.Reason))
            {
                return Results.BadRequest(ApiEnvelope<ReportDto?>.Fail("La cible et le motif du signalement sont obligatoires."));
            }

            var targetType = ValidReportTargets.FirstOrDefault(t =>
                string.Equals(t, req.TargetType?.Trim(), StringComparison.OrdinalIgnoreCase)) ?? "Game";

            var report = new Report
            {
                Id = Guid.NewGuid(),
                ReporterUserId = userId.Value,
                TargetType = targetType,
                TargetId = req.TargetId.Trim(),
                Reason = req.Reason.Trim(),
                Details = req.Details?.Trim() ?? string.Empty,
                Status = "Open",
                CreatedAt = DateTimeOffset.UtcNow
            };

            db.Reports.Add(report);
            await db.SaveChangesAsync(ct);

            var reporterName = EndpointHelpers.GetUserName(httpContext.User);
            await auditService.LogAsync(
                userId,
                reporterName,
                "report.created",
                targetType,
                report.TargetId,
                $"Signalement ouvert ({report.Reason}).",
                EndpointHelpers.GetClientIp(httpContext),
                ct);

            var dto = new ReportDto(
                Id: report.Id.ToString(),
                ReporterUserName: reporterName,
                TargetType: report.TargetType,
                TargetId: report.TargetId,
                Reason: report.Reason,
                Details: report.Details,
                Status: report.Status,
                ResolutionNotes: null,
                CreatedAt: report.CreatedAt.ToString("O"));

            return Results.Ok(ApiEnvelope<ReportDto>.Ok(dto, "Signalement enregistré et transmis à la modération."));
        }).RequirePermission(PermissionKeys.ReportsCreate);

        // ==========================================
        // 4.9.3 /api/installations
        // ==========================================
        var installations = app.MapGroup("/api/installations").RequireAuthorization();

        installations.MapGet("/", async (
            HttpContext httpContext,
            GameLauncherDbContext db,
            CancellationToken ct) =>
        {
            var userId = EndpointHelpers.GetUserId(httpContext.User);
            if (!userId.HasValue) return Results.Unauthorized();

            var list = await db.GameInstallations
                .AsNoTracking()
                .Include(i => i.Game)
                .Where(i => i.UserId == userId.Value)
                .OrderByDescending(i => i.InstalledAt)
                .ToListAsync(ct);

            var dtos = list.Select(MapInstallationDto).ToList();
            return Results.Ok(ApiEnvelope<IReadOnlyList<GameInstallationDto>>.Ok(dtos));
        });

        async Task<IResult> UpsertInstallationHandler(
            SyncInstallationRequestDto req,
            HttpContext httpContext,
            GameLauncherDbContext db,
            CancellationToken ct)
        {
            var userId = EndpointHelpers.GetUserId(httpContext.User);
            if (!userId.HasValue) return Results.Unauthorized();

            if (!Guid.TryParse(req.GameId, out var gameId))
            {
                return Results.BadRequest(ApiEnvelope<GameInstallationDto?>.Fail("Identifiant de jeu invalide."));
            }

            var game = await db.Games.FirstOrDefaultAsync(g => g.Id == gameId, ct);
            if (game is null)
            {
                return Results.NotFound(ApiEnvelope<GameInstallationDto?>.Fail("Jeu introuvable."));
            }

            var normalizedPlatform = string.IsNullOrWhiteSpace(req.Platform)
                ? "windows"
                : req.Platform.Trim().ToLowerInvariant();

            var entity = await db.GameInstallations
                .FirstOrDefaultAsync(
                    i => i.UserId == userId.Value && i.GameId == gameId && i.Platform.ToLower() == normalizedPlatform,
                    ct);

            var parsedBuildId = Guid.TryParse(req.BuildId, out var bid) ? bid : (Guid?)null;

            if (entity is null)
            {
                entity = new GameInstallation
                {
                    Id = Guid.NewGuid(),
                    UserId = userId.Value,
                    GameId = gameId,
                    BuildId = parsedBuildId,
                    InstalledVersion = string.IsNullOrWhiteSpace(req.InstalledVersion) ? game.CurrentVersion : req.InstalledVersion.Trim(),
                    Platform = normalizedPlatform,
                    Architecture = string.IsNullOrWhiteSpace(req.Architecture) ? "x64" : req.Architecture.Trim().ToLowerInvariant(),
                    Runtime = string.IsNullOrWhiteSpace(req.Runtime) ? "native" : req.Runtime.Trim().ToLowerInvariant(),
                    InstallPath = req.InstallPath?.Trim() ?? string.Empty,
                    EntryPoint = req.EntryPoint?.Trim() ?? string.Empty,
                    SizeBytes = Math.Max(0, req.SizeBytes),
                    Sha256 = req.Sha256?.Trim().ToLowerInvariant() ?? string.Empty,
                    FirstLaunchConfirmed = req.FirstLaunchConfirmed,
                    State = "Installed",
                    InstalledAt = DateTimeOffset.UtcNow
                };
                db.GameInstallations.Add(entity);
                game.DownloadsCount += 1;
            }
            else
            {
                if (parsedBuildId.HasValue) entity.BuildId = parsedBuildId;
                if (!string.IsNullOrWhiteSpace(req.InstalledVersion)) entity.InstalledVersion = req.InstalledVersion.Trim();
                if (!string.IsNullOrWhiteSpace(req.Architecture)) entity.Architecture = req.Architecture.Trim().ToLowerInvariant();
                if (!string.IsNullOrWhiteSpace(req.Runtime)) entity.Runtime = req.Runtime.Trim().ToLowerInvariant();
                if (!string.IsNullOrWhiteSpace(req.InstallPath)) entity.InstallPath = req.InstallPath.Trim();
                if (!string.IsNullOrWhiteSpace(req.EntryPoint)) entity.EntryPoint = req.EntryPoint.Trim();
                if (req.SizeBytes > 0) entity.SizeBytes = req.SizeBytes;
                if (!string.IsNullOrWhiteSpace(req.Sha256)) entity.Sha256 = req.Sha256.Trim().ToLowerInvariant();
                entity.FirstLaunchConfirmed = entity.FirstLaunchConfirmed || req.FirstLaunchConfirmed;
                entity.State = "Installed";
            }

            await db.SaveChangesAsync(ct);
            entity.Game = game;

            return Results.Ok(ApiEnvelope<GameInstallationDto>.Ok(
                MapInstallationDto(entity),
                "État d'installation synchronisé."));
        }

        installations.MapPost("/sync", UpsertInstallationHandler);
        installations.MapPost("/register", UpsertInstallationHandler);

        installations.MapDelete("/{gameId:guid}", async (
            Guid gameId,
            string? platform,
            HttpContext httpContext,
            GameLauncherDbContext db,
            CancellationToken ct) =>
        {
            var userId = EndpointHelpers.GetUserId(httpContext.User);
            if (!userId.HasValue) return Results.Unauthorized();

            var query = db.GameInstallations.Where(i => i.UserId == userId.Value && i.GameId == gameId);
            if (!string.IsNullOrWhiteSpace(platform))
            {
                var platNorm = platform.Trim().ToLowerInvariant();
                query = query.Where(i => i.Platform.ToLower() == platNorm);
            }

            var matches = await query.ToListAsync(ct);
            if (matches.Count > 0)
            {
                db.GameInstallations.RemoveRange(matches);
                await db.SaveChangesAsync(ct);
            }

            return Results.Ok(ApiEnvelope<bool>.Ok(true, "Installation désenregistrée."));
        });

        installations.MapGet("/check-updates", async (
            HttpContext httpContext,
            GameLauncherDbContext db,
            CancellationToken ct) =>
        {
            var userId = EndpointHelpers.GetUserId(httpContext.User);
            if (!userId.HasValue) return Results.Unauthorized();

            var items = await db.GameInstallations
                .AsNoTracking()
                .Include(i => i.Game)
                .Where(i => i.UserId == userId.Value)
                .ToListAsync(ct);

            var checks = items.Select(i =>
            {
                var latest = i.Game.CurrentVersion;
                var updateAvailable = !string.IsNullOrWhiteSpace(latest) &&
                                      !string.Equals(i.InstalledVersion, latest, StringComparison.OrdinalIgnoreCase);
                return new InstallationUpdateCheckDto(
                    GameId: i.GameId.ToString(),
                    InstalledVersion: i.InstalledVersion,
                    LatestVersion: latest,
                    UpdateAvailable: updateAvailable);
            }).ToList();

            return Results.Ok(ApiEnvelope<IReadOnlyList<InstallationUpdateCheckDto>>.Ok(checks));
        });

        // ==========================================
        // 4.9.4 /api/notifications
        // ==========================================
        var notifications = app.MapGroup("/api/notifications").RequireAuthorization();

        notifications.MapGet("/", async (
            HttpContext httpContext,
            GameLauncherDbContext db,
            CancellationToken ct) =>
        {
            var userId = EndpointHelpers.GetUserId(httpContext.User);
            if (!userId.HasValue) return Results.Unauthorized();

            var list = await db.Notifications
                .AsNoTracking()
                .Where(n => n.UserId == userId.Value)
                .OrderByDescending(n => n.CreatedAt)
                .Take(100)
                .Select(n => new NotificationDto(
                    n.Id.ToString(),
                    n.Type,
                    n.Title,
                    n.Message,
                    n.ActionUrl,
                    n.IsRead,
                    n.CreatedAt.ToString("O")))
                .ToListAsync(ct);

            return Results.Ok(ApiEnvelope<IReadOnlyList<NotificationDto>>.Ok(list));
        });

        notifications.MapPut("/{id:guid}/read", async (
            Guid id,
            HttpContext httpContext,
            GameLauncherDbContext db,
            CancellationToken ct) =>
        {
            var userId = EndpointHelpers.GetUserId(httpContext.User);
            if (!userId.HasValue) return Results.Unauthorized();

            var entity = await db.Notifications
                .FirstOrDefaultAsync(n => n.Id == id && n.UserId == userId.Value, ct);

            if (entity is null)
            {
                return Results.NotFound(ApiEnvelope<bool?>.Fail("Notification introuvable."));
            }

            if (!entity.IsRead)
            {
                entity.IsRead = true;
                await db.SaveChangesAsync(ct);
            }

            return Results.Ok(ApiEnvelope<bool>.Ok(true));
        });

        notifications.MapPut("/read-all", async (
            HttpContext httpContext,
            GameLauncherDbContext db,
            CancellationToken ct) =>
        {
            var userId = EndpointHelpers.GetUserId(httpContext.User);
            if (!userId.HasValue) return Results.Unauthorized();

            var unread = await db.Notifications
                .Where(n => n.UserId == userId.Value && !n.IsRead)
                .ToListAsync(ct);

            if (unread.Count > 0)
            {
                foreach (var n in unread)
                {
                    n.IsRead = true;
                }
                await db.SaveChangesAsync(ct);
            }

            return Results.Ok(ApiEnvelope<bool>.Ok(true, "Toutes les notifications ont été marquées comme lues."));
        });

        // ==========================================
        // 4.9.5 /api/integrations
        // ==========================================
        var integrations = app.MapGroup("/api/integrations");

        integrations.MapGet("/", async (
            GameLauncherDbContext db,
            IEnumerable<IIntegrationPlugin> registeredPlugins,
            CancellationToken ct) =>
        {
            await EnsurePluginsSeededAsync(db, registeredPlugins, ct);

            var configs = await db.IntegrationConfigs
                .AsNoTracking()
                .OrderBy(i => i.DisplayName)
                .ToListAsync(ct);

            var dtos = configs.Select(MapIntegrationPluginDto).ToList();
            return Results.Ok(ApiEnvelope<IReadOnlyList<IntegrationPluginDto>>.Ok(dtos));
        }).RequirePermission(PermissionKeys.AdminAccess);

        integrations.MapPut("/{providerKey}/toggle", async (
            string providerKey,
            ToggleIntegrationRequestDto? req,
            HttpContext httpContext,
            GameLauncherDbContext db,
            IEnumerable<IIntegrationPlugin> registeredPlugins,
            IAuditService auditService,
            CancellationToken ct) =>
        {
            await EnsurePluginsSeededAsync(db, registeredPlugins, ct);

            var keyLower = providerKey.Trim().ToLowerInvariant();
            var config = await db.IntegrationConfigs
                .FirstOrDefaultAsync(i => i.ProviderKey.ToLower() == keyLower, ct);

            if (config is null)
            {
                return Results.NotFound(ApiEnvelope<IntegrationPluginDto?>.Fail("Connecteur d'intégration introuvable."));
            }

            config.IsEnabled = req?.IsEnabled ?? !config.IsEnabled;
            config.UpdatedAt = DateTimeOffset.UtcNow;
            await db.SaveChangesAsync(ct);

            await auditService.LogAsync(
                EndpointHelpers.GetUserId(httpContext.User),
                EndpointHelpers.GetUserName(httpContext.User),
                "integration.toggled",
                "IntegrationConfig",
                config.ProviderKey,
                $"Plugin '{config.DisplayName}' {(config.IsEnabled ? "activé" : "désactivé")}.",
                EndpointHelpers.GetClientIp(httpContext),
                ct);

            return Results.Ok(ApiEnvelope<IntegrationPluginDto>.Ok(
                MapIntegrationPluginDto(config),
                $"Connecteur {(config.IsEnabled ? "activé" : "désactivé")}."));
        }).RequirePermission(PermissionKeys.IntegrationsManage);

        integrations.MapPost("/{providerKey}/sync", async (
            string providerKey,
            HttpContext httpContext,
            GameLauncherDbContext db,
            IEnumerable<IIntegrationPlugin> registeredPlugins,
            IAuditService auditService,
            CancellationToken ct) =>
        {
            await EnsurePluginsSeededAsync(db, registeredPlugins, ct);

            var keyLower = providerKey.Trim().ToLowerInvariant();
            var config = await db.IntegrationConfigs
                .FirstOrDefaultAsync(i => i.ProviderKey.ToLower() == keyLower, ct);

            if (config is null)
            {
                return Results.NotFound(ApiEnvelope<IntegrationSyncResultDto?>.Fail("Connecteur d'intégration introuvable."));
            }

            if (!config.IsEnabled)
            {
                return Results.BadRequest(ApiEnvelope<IntegrationSyncResultDto?>.Fail(
                    "Ce connecteur est désactivé. Activez-le avant de lancer une synchronisation."));
            }

            var plugin = registeredPlugins.FirstOrDefault(p =>
                string.Equals(p.ProviderKey, config.ProviderKey, StringComparison.OrdinalIgnoreCase));

            var outcome = plugin is not null
                ? await plugin.SyncAsync(ct)
                : new PluginSyncOutcome(0, "Connecteur synchronisé localement.");

            config.LastSyncedAt = DateTimeOffset.UtcNow;
            config.LastSyncMessage = outcome.Summary;
            config.UpdatedAt = DateTimeOffset.UtcNow;
            await db.SaveChangesAsync(ct);

            await auditService.LogAsync(
                EndpointHelpers.GetUserId(httpContext.User),
                EndpointHelpers.GetUserName(httpContext.User),
                "integration.synced",
                "IntegrationConfig",
                config.ProviderKey,
                $"Synchronisation de '{config.DisplayName}' ({outcome.SyncedItems} élément(s)).",
                EndpointHelpers.GetClientIp(httpContext),
                ct);

            var dto = MapIntegrationPluginDto(config);
            var syncRes = new IntegrationSyncResultDto(
                Plugin: dto,
                Summary: outcome.Summary,
                SyncedItems: outcome.SyncedItems,
                LastSyncedAt: config.LastSyncedAt?.ToString("O"));

            return Results.Ok(ApiEnvelope<IntegrationSyncResultDto>.Ok(syncRes, outcome.Summary));
        }).RequirePermission(PermissionKeys.IntegrationsManage);

        // ==========================================
        // 4.10 /api/admin
        // ==========================================
        var admin = app.MapGroup("/api/admin");

        admin.MapGet("/dashboard", async (
            GameLauncherDbContext db,
            IObjectStorageService storage,
            CancellationToken ct) =>
        {
            var totalUsers = await db.Users.AsNoTracking().CountAsync(ct);
            var activeUsers = await db.Users.AsNoTracking().CountAsync(u => u.IsActive, ct);
            var totalDevelopers = await db.DeveloperProfiles.AsNoTracking().CountAsync(ct);
            var totalGames = await db.Games.AsNoTracking().CountAsync(ct);
            var publishedGames = await db.Games.AsNoTracking().CountAsync(g => g.Status == PublicationStatuses.Published, ct);
            var pendingModerations = await db.GameVersions.AsNoTracking().CountAsync(v => v.Status == PublicationStatuses.PendingReview, ct);
            var openReports = await db.Reports.AsNoTracking().CountAsync(r => r.Status == "Open" || r.Status == "Investigating", ct);
            var totalDownloads = await db.Games.AsNoTracking().SumAsync(g => (int?)g.DownloadsCount, ct) ?? 0;
            var totalLaunches = await db.Games.AsNoTracking().SumAsync(g => (int?)g.LaunchesCount, ct) ?? 0;

            var storageStats = await storage.GetStatsAsync(ct);

            var recentAudit = await db.AuditLogs
                .AsNoTracking()
                .OrderByDescending(a => a.CreatedAt)
                .Take(15)
                .Select(a => new AuditLogDto(
                    a.Id.ToString(),
                    a.ActorUserName,
                    a.Action,
                    a.EntityType,
                    a.EntityId,
                    a.Summary,
                    a.IpAddress,
                    a.CreatedAt.ToString("O")))
                .ToListAsync(ct);

            var stats = new AdminDashboardStatsDto(
                TotalUsers: totalUsers,
                ActiveUsers: activeUsers,
                TotalDevelopers: totalDevelopers,
                TotalGames: totalGames,
                PublishedGames: publishedGames,
                PendingModerations: pendingModerations,
                OpenReports: openReports,
                TotalDownloads: totalDownloads,
                TotalLaunches: totalLaunches,
                StorageUsedBytes: storageStats.TotalBytes,
                StorageObjectsCount: storageStats.ObjectCount,
                RecentAuditLogs: recentAudit);

            return Results.Ok(ApiEnvelope<AdminDashboardStatsDto>.Ok(stats));
        }).RequirePermission(PermissionKeys.AdminAccess);

        admin.MapGet("/users", async (
            GameLauncherDbContext db,
            CancellationToken ct) =>
        {
            var users = await db.Users
                .AsNoTracking()
                .Include(u => u.Profile)
                .Include(u => u.UserRoles).ThenInclude(ur => ur.Role)
                .Include(u => u.UserPermissions).ThenInclude(up => up.Permission)
                .OrderByDescending(u => u.CreatedAt)
                .ToListAsync(ct);

            var rolePermRows = await db.RolePermissions
                .AsNoTracking()
                .Select(rp => new { rp.RoleId, rp.Permission.Key })
                .ToListAsync(ct);

            var permsByRoleId = rolePermRows
                .GroupBy(x => x.RoleId)
                .ToDictionary(g => g.Key, g => g.Select(x => x.Key).ToList());

            var dtos = users.Select(u =>
            {
                var roles = u.UserRoles
                    .Select(ur => ur.Role.Name!)
                    .Where(n => !string.IsNullOrWhiteSpace(n))
                    .Distinct(StringComparer.OrdinalIgnoreCase)
                    .ToList();

                if (roles.Count == 0)
                {
                    roles.Add(RoleNames.Member);
                }

                var effectivePerms = new HashSet<string>(StringComparer.Ordinal);
                foreach (var ur in u.UserRoles)
                {
                    if (permsByRoleId.TryGetValue(ur.RoleId, out var rPerms))
                    {
                        foreach (var pk in rPerms)
                        {
                            effectivePerms.Add(pk);
                        }
                    }
                }
                foreach (var up in u.UserPermissions)
                {
                    effectivePerms.Add(up.Permission.Key);
                }
                if (effectivePerms.Count == 0)
                {
                    effectivePerms.Add(PermissionKeys.CatalogView);
                }

                return new AuthUserDto(
                    Id: u.Id.ToString(),
                    UserName: u.UserName ?? string.Empty,
                    Email: u.Email ?? string.Empty,
                    EmailConfirmed: u.EmailConfirmed,
                    DisplayName: !string.IsNullOrWhiteSpace(u.Profile?.DisplayName) ? u.Profile.DisplayName : (u.UserName ?? "Utilisateur"),
                    AvatarUrl: u.Profile?.AvatarUrl,
                    Bio: u.Profile?.Bio,
                    IsActive: u.IsActive,
                    Roles: roles,
                    Permissions: effectivePerms.OrderBy(k => k, StringComparer.Ordinal).ToList(),
                    CreatedAt: u.CreatedAt.ToString("O"));
            }).ToList();

            return Results.Ok(ApiEnvelope<IReadOnlyList<AuthUserDto>>.Ok(dtos));
        }).RequirePermission(PermissionKeys.AdminAccess);

        admin.MapPost("/users", async (
            AdminCreateUserRequestDto req,
            HttpContext httpContext,
            GameLauncherDbContext db,
            UserManager<ApplicationUser> userManager,
            ITokenSessionService tokenService,
            IAuditService auditService,
            CancellationToken ct) =>
        {
            if (string.IsNullOrWhiteSpace(req.UserName) || req.UserName.Trim().Length < 3)
            {
                return Results.BadRequest(ApiEnvelope<AdminCreateUserResponseDto?>.Fail("Le nom d'utilisateur doit contenir au moins 3 caractères."));
            }

            if (string.IsNullOrWhiteSpace(req.Email) || !new EmailAddressAttribute().IsValid(req.Email))
            {
                return Results.BadRequest(ApiEnvelope<AdminCreateUserResponseDto?>.Fail("Adresse e-mail invalide."));
            }

            var targetRole = RoleNames.All.FirstOrDefault(r =>
                string.Equals(r, req.Role?.Trim(), StringComparison.OrdinalIgnoreCase)) ?? RoleNames.Member;

            if (string.Equals(targetRole, RoleNames.SuperAdmin, StringComparison.OrdinalIgnoreCase))
            {
                var canManageRoles = await EndpointHelpers.HasPermissionAsync(httpContext.User, tokenService, PermissionKeys.RolesManage, ct);
                if (!canManageRoles)
                {
                    return Results.Json(
                        ApiEnvelope<AdminCreateUserResponseDto?>.Fail("Seul un SuperAdmin peut attribuer le rôle SuperAdmin."),
                        statusCode: StatusCodes.Status403Forbidden);
                }
            }

            var tempPassword = string.IsNullOrWhiteSpace(req.TemporaryPassword)
                ? GenerateTemporaryPassword()
                : req.TemporaryPassword.Trim();

            var allowedGameGuids = (req.AllowedGameIds ?? [])
                .Select(raw => Guid.TryParse(raw, out var gid) ? gid : Guid.Empty)
                .Where(gid => gid != Guid.Empty)
                .Distinct()
                .ToList();

            var user = new ApplicationUser
            {
                Id = Guid.NewGuid(),
                UserName = req.UserName.Trim(),
                Email = req.Email.Trim().ToLowerInvariant(),
                EmailConfirmed = true,
                IsActive = req.IsActive,
                RestrictGameAccess = allowedGameGuids.Count > 0,
                CreatedAt = DateTimeOffset.UtcNow
            };

            var createResult = await userManager.CreateAsync(user, tempPassword);
            if (!createResult.Succeeded)
            {
                var errs = createResult.Errors.Select(e => e.Description).ToArray();
                return Results.BadRequest(ApiEnvelope<AdminCreateUserResponseDto?>.Fail(
                    errs.FirstOrDefault() ?? "Impossible de créer l'utilisateur.", errs));
            }

            await userManager.AddToRoleAsync(user, targetRole);

            db.UserProfiles.Add(new UserProfile
            {
                Id = Guid.NewGuid(),
                UserId = user.Id,
                DisplayName = user.UserName,
                UpdatedAt = DateTimeOffset.UtcNow
            });

            if (allowedGameGuids.Count > 0)
            {
                var validGameIds = await db.Games
                    .AsNoTracking()
                    .Where(g => allowedGameGuids.Contains(g.Id))
                    .Select(g => g.Id)
                    .ToListAsync(ct);

                foreach (var gid in validGameIds)
                {
                    db.UserGameAccesses.Add(new UserGameAccess
                    {
                        UserId = user.Id,
                        GameId = gid,
                        GrantedAt = DateTimeOffset.UtcNow
                    });
                }

                user.RestrictGameAccess = validGameIds.Count > 0;
            }

            await db.SaveChangesAsync(ct);

            if (string.Equals(targetRole, RoleNames.Developer, StringComparison.OrdinalIgnoreCase))
            {
                await CatalogAndBuildsEndpoints.EnsureDeveloperProfileAsync(db, user.Id, user.UserName, ct);
            }

            await auditService.LogAsync(
                EndpointHelpers.GetUserId(httpContext.User),
                EndpointHelpers.GetUserName(httpContext.User),
                "admin.user_created",
                "User",
                user.Id.ToString(),
                $"Création administrative du compte '{user.UserName}' (rôle {targetRole}).",
                EndpointHelpers.GetClientIp(httpContext),
                ct);

            var userDto = await tokenService.BuildAuthUserDtoAsync(user, ct);
            return Results.Ok(ApiEnvelope<AdminCreateUserResponseDto>.Ok(
                new AdminCreateUserResponseDto(userDto, tempPassword),
                "Compte utilisateur créé avec succès."));
        }).RequirePermission(PermissionKeys.UsersManage);

        admin.MapPut("/users/{id:guid}/status", async (
            Guid id,
            AdminUpdateUserStatusRequestDto req,
            HttpContext httpContext,
            UserManager<ApplicationUser> userManager,
            ITokenSessionService tokenService,
            IAuditService auditService,
            CancellationToken ct) =>
        {
            var actorId = EndpointHelpers.GetUserId(httpContext.User);
            if (actorId.HasValue && actorId.Value == id && !req.IsActive)
            {
                return Results.BadRequest(ApiEnvelope<AuthUserDto?>.Fail("Vous ne pouvez pas suspendre votre propre compte actif."));
            }

            var user = await userManager.FindByIdAsync(id.ToString());
            if (user is null)
            {
                return Results.NotFound(ApiEnvelope<AuthUserDto?>.Fail("Utilisateur introuvable."));
            }

            if (await userManager.IsInRoleAsync(user, RoleNames.SuperAdmin))
            {
                var canManageRoles = await EndpointHelpers.HasPermissionAsync(httpContext.User, tokenService, PermissionKeys.RolesManage, ct);
                if (!canManageRoles)
                {
                    return Results.Json(
                        ApiEnvelope<AuthUserDto?>.Fail("Seul un SuperAdmin peut modifier le statut d'un SuperAdmin."),
                        statusCode: StatusCodes.Status403Forbidden);
                }
            }

            user.IsActive = req.IsActive;
            await userManager.UpdateAsync(user);

            if (!req.IsActive)
            {
                await tokenService.RevokeAllUserSessionsAsync(user.Id, ct);
            }

            await auditService.LogAsync(
                actorId,
                EndpointHelpers.GetUserName(httpContext.User),
                "admin.user_status_updated",
                "User",
                user.Id.ToString(),
                $"Compte '{user.UserName}' {(req.IsActive ? "réactivé" : "suspendu")}.",
                EndpointHelpers.GetClientIp(httpContext),
                ct);

            var dto = await tokenService.BuildAuthUserDtoAsync(user, ct);
            return Results.Ok(ApiEnvelope<AuthUserDto>.Ok(dto, req.IsActive ? "Compte réactivé." : "Compte suspendu et sessions révoquées."));
        }).RequirePermission(PermissionKeys.UsersManage);

        admin.MapPut("/users/{id:guid}/role", async (
            Guid id,
            AdminUpdateUserRoleRequestDto req,
            HttpContext httpContext,
            GameLauncherDbContext db,
            UserManager<ApplicationUser> userManager,
            ITokenSessionService tokenService,
            IAuditService auditService,
            CancellationToken ct) =>
        {
            var targetRole = RoleNames.All.FirstOrDefault(r =>
                string.Equals(r, req.Role?.Trim(), StringComparison.OrdinalIgnoreCase));

            if (targetRole is null)
            {
                return Results.BadRequest(ApiEnvelope<AuthUserDto?>.Fail($"Rôle '{req.Role}' inconnu."));
            }

            var user = await userManager.FindByIdAsync(id.ToString());
            if (user is null)
            {
                return Results.NotFound(ApiEnvelope<AuthUserDto?>.Fail("Utilisateur introuvable."));
            }

            var canManageRoles = await EndpointHelpers.HasPermissionAsync(httpContext.User, tokenService, PermissionKeys.RolesManage, ct);
            var targetIsCurrentlySuperAdmin = await userManager.IsInRoleAsync(user, RoleNames.SuperAdmin);

            if ((targetIsCurrentlySuperAdmin || string.Equals(targetRole, RoleNames.SuperAdmin, StringComparison.OrdinalIgnoreCase)) &&
                !canManageRoles)
            {
                return Results.Json(
                    ApiEnvelope<AuthUserDto?>.Fail("Privilège SuperAdmin requis pour attribuer ou modifier un rôle SuperAdmin."),
                    statusCode: StatusCodes.Status403Forbidden);
            }

            var currentRoles = await userManager.GetRolesAsync(user);
            if (currentRoles.Count > 0)
            {
                await userManager.RemoveFromRolesAsync(user, currentRoles);
            }

            await userManager.AddToRoleAsync(user, targetRole);

            if (string.Equals(targetRole, RoleNames.Developer, StringComparison.OrdinalIgnoreCase))
            {
                await CatalogAndBuildsEndpoints.EnsureDeveloperProfileAsync(db, user.Id, user.UserName ?? "studio", ct);
            }

            if (req.Permissions is not null && canManageRoles)
            {
                var existingPerms = await db.UserPermissions.Where(up => up.UserId == user.Id).ToListAsync(ct);
                db.UserPermissions.RemoveRange(existingPerms);

                var requestedKeys = req.Permissions.ToHashSet(StringComparer.Ordinal);
                var validPerms = await db.Permissions.Where(p => requestedKeys.Contains(p.Key)).ToListAsync(ct);
                foreach (var p in validPerms)
                {
                    db.UserPermissions.Add(new UserPermission
                    {
                        UserId = user.Id,
                        PermissionId = p.Id,
                        GrantedAt = DateTimeOffset.UtcNow
                    });
                }

                await db.SaveChangesAsync(ct);
            }

            await auditService.LogAsync(
                EndpointHelpers.GetUserId(httpContext.User),
                EndpointHelpers.GetUserName(httpContext.User),
                "admin.user_role_updated",
                "User",
                user.Id.ToString(),
                $"Attribution du rôle '{targetRole}' à '{user.UserName}'.",
                EndpointHelpers.GetClientIp(httpContext),
                ct);

            var dto = await tokenService.BuildAuthUserDtoAsync(user, ct);
            return Results.Ok(ApiEnvelope<AuthUserDto>.Ok(dto, $"Rôle mis à jour ({targetRole})."));
        }).RequirePermission(PermissionKeys.UsersManage);

        admin.MapPost("/users/{id:guid}/reset-access", async (
            Guid id,
            HttpContext httpContext,
            UserManager<ApplicationUser> userManager,
            ITokenSessionService tokenService,
            IAuditService auditService,
            CancellationToken ct) =>
        {
            var user = await userManager.FindByIdAsync(id.ToString());
            if (user is null)
            {
                return Results.NotFound(ApiEnvelope<AdminResetAccessResponseDto?>.Fail("Utilisateur introuvable."));
            }

            if (await userManager.IsInRoleAsync(user, RoleNames.SuperAdmin))
            {
                var canManageRoles = await EndpointHelpers.HasPermissionAsync(httpContext.User, tokenService, PermissionKeys.RolesManage, ct);
                if (!canManageRoles)
                {
                    return Results.Json(
                        ApiEnvelope<AdminResetAccessResponseDto?>.Fail("Seul un SuperAdmin peut réinitialiser l'accès d'un SuperAdmin."),
                        statusCode: StatusCodes.Status403Forbidden);
                }
            }

            var tempPassword = GenerateTemporaryPassword();
            var resetToken = await userManager.GeneratePasswordResetTokenAsync(user);
            var resetResult = await userManager.ResetPasswordAsync(user, resetToken, tempPassword);
            if (!resetResult.Succeeded)
            {
                var errs = resetResult.Errors.Select(e => e.Description).ToArray();
                return Results.BadRequest(ApiEnvelope<AdminResetAccessResponseDto?>.Fail(
                    errs.FirstOrDefault() ?? "Échec de réinitialisation du mot de passe.", errs));
            }

            await userManager.SetLockoutEndDateAsync(user, null);
            await userManager.ResetAccessFailedCountAsync(user);
            await tokenService.RevokeAllUserSessionsAsync(user.Id, ct);

            await auditService.LogAsync(
                EndpointHelpers.GetUserId(httpContext.User),
                EndpointHelpers.GetUserName(httpContext.User),
                "admin.user_access_reset",
                "User",
                user.Id.ToString(),
                $"Réinitialisation d'accès et révocation des sessions pour '{user.UserName}'.",
                EndpointHelpers.GetClientIp(httpContext),
                ct);

            return Results.Ok(ApiEnvelope<AdminResetAccessResponseDto>.Ok(
                new AdminResetAccessResponseDto(tempPassword),
                "Accès réinitialisé et sessions révoquées."));
        }).RequirePermission(PermissionKeys.UsersManage);

        admin.MapGet("/publications/pending", async (
            GameLauncherDbContext db,
            CancellationToken ct) =>
        {
            var pendingVersions = await db.GameVersions
                .AsNoTracking()
                .Include(v => v.Game).ThenInclude(g => g.DeveloperProfile)
                .Include(v => v.ManifestRecord)
                .Include(v => v.Builds)
                .Where(v => v.Status == PublicationStatuses.PendingReview)
                .OrderByDescending(v => v.SubmittedAt ?? v.CreatedAt)
                .ToListAsync(ct);

            var dtos = pendingVersions.Select(v =>
            {
                var versionDto = EndpointHelpers.MapVersionDto(v, v.Game.Slug);
                return new PendingPublicationDto(
                    VersionId: v.Id.ToString(),
                    GameId: v.GameId.ToString(),
                    GameSlug: v.Game.Slug,
                    GameTitle: v.Game.Title,
                    CoverImageUrl: v.Game.CoverImageUrl,
                    DeveloperName: v.Game.DeveloperProfile?.StudioName ?? "Studio Indépendant",
                    VersionNumber: v.VersionNumber,
                    Changelog: v.Changelog,
                    Status: v.Status,
                    SubmittedAt: (v.SubmittedAt ?? v.CreatedAt).ToString("O"),
                    Version: versionDto);
            }).ToList();

            return Results.Ok(ApiEnvelope<IReadOnlyList<PendingPublicationDto>>.Ok(dtos));
        }).RequirePermission(PermissionKeys.ModerationView);

        admin.MapPost("/publications/{versionId:guid}/approve", async (
            Guid versionId,
            ApprovePublicationRequestDto? req,
            HttpContext httpContext,
            GameLauncherDbContext db,
            INotificationBroadcaster broadcaster,
            IAuditService auditService,
            CancellationToken ct) =>
        {
            var actorId = EndpointHelpers.GetUserId(httpContext.User);
            var version = await db.GameVersions
                .Include(v => v.Game).ThenInclude(g => g.DeveloperProfile)
                .Include(v => v.ManifestRecord)
                .Include(v => v.Builds)
                .FirstOrDefaultAsync(v => v.Id == versionId, ct);

            if (version is null)
            {
                return Results.NotFound(ApiEnvelope<GameVersionDto?>.Fail("Version introuvable."));
            }

            if (version.ManifestRecord is not null && !string.IsNullOrWhiteSpace(version.ManifestRecord.RawJson))
            {
                var manifestValidation = ManifestSecurityValidator.ParseAndValidateJson(version.ManifestRecord.RawJson, out _);
                if (!manifestValidation.IsValid)
                {
                    return Results.BadRequest(ApiEnvelope<GameVersionDto?>.Fail(
                        "Approbation bloquée : le manifeste associé échoue aux règles de sécurité.",
                        manifestValidation.Errors.ToArray()));
                }
            }

            var publishImmediately = req?.PublishImmediately ?? true;
            var now = DateTimeOffset.UtcNow;

            version.ReviewedByUserId = actorId;
            version.ReviewedAt = now;
            version.ModerationNotes = string.IsNullOrWhiteSpace(req?.Notes)
                ? "Approuvé après contrôle de conformité et vérification SHA-256."
                : req!.Notes!.Trim();

            if (publishImmediately)
            {
                version.Status = PublicationStatuses.Published;
                version.PublishedAt = now;
                version.Game.Status = PublicationStatuses.Published;
                version.Game.CurrentVersion = version.VersionNumber;
                version.Game.PublishedAt ??= now;
                if (version.Builds.Count > 0)
                {
                    version.Game.TotalSizeBytes = version.Builds.Sum(b => b.SizeBytes);
                }
            }
            else
            {
                version.Status = PublicationStatuses.Approved;
                if (version.Game.Status != PublicationStatuses.Published)
                {
                    version.Game.Status = PublicationStatuses.Approved;
                }
            }

            version.Game.UpdatedAt = now;
            await db.SaveChangesAsync(ct);

            await broadcaster.NotifyUserAsync(
                version.Game.DeveloperProfile.UserId,
                "Moderation",
                $"Version approuvée : {version.Game.Title} v{version.VersionNumber}",
                publishImmediately
                    ? $"Votre version v{version.VersionNumber} est désormais publiée dans le catalogue public."
                    : $"Votre version v{version.VersionNumber} a été approuvée et peut être publiée.",
                "/developer",
                ct);

            await broadcaster.BroadcastPublicationStatusChangedAsync(
                version.GameId,
                version.Id,
                version.Status,
                $"'{version.Game.Title}' v{version.VersionNumber} : {version.Status}",
                ct);

            if (publishImmediately)
            {
                await broadcaster.BroadcastCatalogUpdatedAsync(version.GameId, "published", ct);
            }

            await auditService.LogAsync(
                actorId,
                EndpointHelpers.GetUserName(httpContext.User),
                "moderation.publication_approved",
                "GameVersion",
                version.Id.ToString(),
                $"Approbation de '{version.Game.Title}' v{version.VersionNumber} ({version.Status}).",
                EndpointHelpers.GetClientIp(httpContext),
                ct);

            return Results.Ok(ApiEnvelope<GameVersionDto>.Ok(
                EndpointHelpers.MapVersionDto(version, version.Game.Slug),
                publishImmediately ? "Publication approuvée et mise en ligne." : "Version marquée comme approuvée."));
        }).RequirePermission(PermissionKeys.ModerationReviewPublications);

        admin.MapPost("/publications/{versionId:guid}/reject", async (
            Guid versionId,
            RejectPublicationRequestDto req,
            HttpContext httpContext,
            GameLauncherDbContext db,
            INotificationBroadcaster broadcaster,
            IAuditService auditService,
            CancellationToken ct) =>
        {
            if (string.IsNullOrWhiteSpace(req.Reason) || req.Reason.Trim().Length < 3)
            {
                return Results.BadRequest(ApiEnvelope<GameVersionDto?>.Fail("Un motif précis de rejet est obligatoire."));
            }

            var actorId = EndpointHelpers.GetUserId(httpContext.User);
            var version = await db.GameVersions
                .Include(v => v.Game).ThenInclude(g => g.DeveloperProfile)
                .Include(v => v.ManifestRecord)
                .Include(v => v.Builds)
                .FirstOrDefaultAsync(v => v.Id == versionId, ct);

            if (version is null)
            {
                return Results.NotFound(ApiEnvelope<GameVersionDto?>.Fail("Version introuvable."));
            }

            var now = DateTimeOffset.UtcNow;
            var reason = req.Reason.Trim();

            version.Status = PublicationStatuses.Rejected;
            version.ModerationNotes = reason;
            version.ReviewedByUserId = actorId;
            version.ReviewedAt = now;

            if (version.Game.Status != PublicationStatuses.Published)
            {
                version.Game.Status = PublicationStatuses.Rejected;
            }
            version.Game.UpdatedAt = now;

            await db.SaveChangesAsync(ct);

            await broadcaster.NotifyUserAsync(
                version.Game.DeveloperProfile.UserId,
                "Moderation",
                $"Soumission rejetée : {version.Game.Title} v{version.VersionNumber}",
                $"Motif : {reason}",
                "/developer",
                ct);

            await broadcaster.BroadcastPublicationStatusChangedAsync(
                version.GameId,
                version.Id,
                PublicationStatuses.Rejected,
                $"'{version.Game.Title}' v{version.VersionNumber} rejetée : {reason}",
                ct);

            await auditService.LogAsync(
                actorId,
                EndpointHelpers.GetUserName(httpContext.User),
                "moderation.publication_rejected",
                "GameVersion",
                version.Id.ToString(),
                $"Rejet motivé de '{version.Game.Title}' v{version.VersionNumber} : {reason}",
                EndpointHelpers.GetClientIp(httpContext),
                ct);

            return Results.Ok(ApiEnvelope<GameVersionDto>.Ok(
                EndpointHelpers.MapVersionDto(version, version.Game.Slug),
                "Soumission rejetée avec motif transmis au développeur."));
        }).RequirePermission(PermissionKeys.ModerationReviewPublications);

        admin.MapPost("/games/quick-create", async (
            AdminQuickCreateGameRequestDto req,
            HttpContext httpContext,
            GameLauncherDbContext db,
            IObjectStorageService storage,
            INotificationBroadcaster broadcaster,
            IAuditService auditService,
            CancellationToken ct) =>
        {
            var actorId = EndpointHelpers.GetUserId(httpContext.User);
            if (!actorId.HasValue) return Results.Unauthorized();

            if (string.IsNullOrWhiteSpace(req.Title) || req.Title.Trim().Length < 2)
            {
                return Results.BadRequest(ApiEnvelope<GameDetailDto?>.Fail("Le titre du jeu doit contenir au moins 2 caractères."));
            }

            var actorName = EndpointHelpers.GetUserName(httpContext.User);
            var devProfile = await CatalogAndBuildsEndpoints.EnsureDeveloperProfileAsync(db, actorId.Value, actorName, ct);

            var baseSlug = EndpointHelpers.Slugify(req.Title);
            var uniqueSlug = await CatalogAndBuildsEndpoints.EnsureUniqueGameSlugAsync(db, baseSlug, null, ct);

            var versionNumber = !string.IsNullOrWhiteSpace(req.VersionNumber) &&
                                System.Text.RegularExpressions.Regex.IsMatch(req.VersionNumber.Trim(), @"^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$")
                ? req.VersionNumber.Trim()
                : "1.0.0";

            var now = DateTimeOffset.UtcNow;
            var status = req.PublishImmediately ? PublicationStatuses.Published : PublicationStatuses.Draft;
            var shortDesc = string.IsNullOrWhiteSpace(req.ShortDescription) ? req.Title.Trim() : req.ShortDescription.Trim();
            var fullDesc = string.IsNullOrWhiteSpace(req.Description) ? shortDesc : req.Description.Trim();
            var coverUrl = string.IsNullOrWhiteSpace(req.CoverImageUrl) ? "/assets/covers/nebula-vanguard.png" : req.CoverImageUrl.Trim();

            var game = new Game
            {
                Id = Guid.NewGuid(),
                DeveloperProfileId = devProfile.Id,
                Slug = uniqueSlug,
                Title = req.Title.Trim(),
                ShortDescription = shortDesc,
                Description = fullDesc,
                CoverImageUrl = coverUrl,
                GalleryImagesJson = JsonSerializer.Serialize(new[] { coverUrl }),
                ProgrammingLanguage = string.IsNullOrWhiteSpace(req.ProgrammingLanguage) ? "TypeScript" : req.ProgrammingLanguage.Trim(),
                EngineOrFramework = string.IsNullOrWhiteSpace(req.EngineOrFramework) ? "HTML5 Canvas" : req.EngineOrFramework.Trim(),
                CurrentVersion = versionNumber,
                Status = status,
                IsFeatured = false,
                IsDemoContent = false,
                PublishedAt = req.PublishImmediately ? now : null,
                CreatedAt = now,
                UpdatedAt = now
            };

            db.Games.Add(game);
            var categorySlugs = !string.IsNullOrWhiteSpace(req.CategorySlug) ? new[] { req.CategorySlug.Trim() } : null;
            await CatalogAndBuildsEndpoints.ApplyGameCategoriesAsync(db, game.Id, req.PrimaryCategory, null, categorySlugs, ct);

            // Generate a self-contained playable HTML5 build + SHA-256 verified manifest so quick-created games launch immediately
            var htmlBytes = Encoding.UTF8.GetBytes(BuildQuickPlayableHtml5Page(game.Title, shortDesc));
            var htmlSha256 = Convert.ToHexString(SHA256.HashData(htmlBytes)).ToLowerInvariant();

            var target = new ManifestTarget
            {
                Platform = "web",
                Architecture = "any",
                Runtime = "html5",
                EntryPoint = "index.html",
                Files =
                [
                    new ManifestFileEntry
                    {
                        RelativePath = "index.html",
                        SizeBytes = htmlBytes.LongLength,
                        Sha256 = htmlSha256
                    }
                ]
            };

            var initialManifest = new GameManifest
            {
                ManifestVersion = 1,
                GameId = game.Slug,
                Name = game.Title,
                Version = versionNumber,
                Developer = devProfile.StudioName,
                Description = shortDesc,
                MinLauncherVersion = "1.0.0",
                Targets = [target]
            };

            byte[] zipBytes;
            using (var ms = new MemoryStream())
            {
                using (var zip = new ZipArchive(ms, ZipArchiveMode.Create, leaveOpen: true))
                {
                    var htmlEntry = zip.CreateEntry("index.html", CompressionLevel.Optimal);
                    await using (var es = htmlEntry.Open())
                    {
                        await es.WriteAsync(htmlBytes, ct);
                    }

                    var manifestEntry = zip.CreateEntry("game.manifest.json", CompressionLevel.Optimal);
                    var prelimJsonBytes = Encoding.UTF8.GetBytes(JsonSerializer.Serialize(initialManifest, new JsonSerializerOptions { WriteIndented = true }));
                    await using (var msEntry = manifestEntry.Open())
                    {
                        await msEntry.WriteAsync(prelimJsonBytes, ct);
                    }
                }
                zipBytes = ms.ToArray();
            }

            var zipSha256 = Convert.ToHexString(SHA256.HashData(zipBytes)).ToLowerInvariant();
            var zipFileName = $"{game.Slug}-{versionNumber}-web-any.zip";
            var zipStorageKey = $"builds/{game.Slug}/{versionNumber}/web-any/{zipFileName}";
            var webPlayPrefix = $"web-play/{game.Slug}";

            await using (var zs = new MemoryStream(zipBytes, writable: false))
            {
                await storage.UploadAsync(zipStorageKey, zs, "application/zip", zipSha256, ct);
            }
            await using (var hs1 = new MemoryStream(htmlBytes, writable: false))
            {
                await storage.UploadAsync($"{webPlayPrefix}/index.html", hs1, "text/html; charset=utf-8", htmlSha256, ct);
            }
            await using (var hs2 = new MemoryStream(htmlBytes, writable: false))
            {
                await storage.UploadAsync($"{webPlayPrefix}/{versionNumber}/index.html", hs2, "text/html; charset=utf-8", htmlSha256, ct);
            }

            var version = new GameVersion
            {
                Id = Guid.NewGuid(),
                GameId = game.Id,
                VersionNumber = versionNumber,
                Changelog = "Version initiale créée via l'ajout rapide Administrateur.",
                Status = status,
                ModerationNotes = "Création directe par l'administration.",
                ReviewedByUserId = actorId,
                SubmittedAt = now,
                ReviewedAt = now,
                PublishedAt = req.PublishImmediately ? now : null,
                CreatedAt = now
            };
            db.GameVersions.Add(version);

            var build = new GameBuild
            {
                Id = Guid.NewGuid(),
                VersionId = version.Id,
                Platform = "web",
                Architecture = "any",
                Runtime = "html5",
                EntryPoint = "index.html",
                FileName = zipFileName,
                ObjectStorageKey = zipStorageKey,
                SizeBytes = zipBytes.LongLength,
                Sha256 = zipSha256,
                WebPlayPrefix = webPlayPrefix,
                SecurityScanPassed = true,
                CreatedAt = now
            };
            db.GameBuilds.Add(build);

            db.GameFiles.Add(new GameFile
            {
                Id = Guid.NewGuid(),
                BuildId = build.Id,
                RelativePath = "index.html",
                SizeBytes = htmlBytes.LongLength,
                Sha256 = htmlSha256,
                ContentType = "text/html; charset=utf-8",
                ObjectStorageKey = $"{webPlayPrefix}/index.html"
            });

            var finalManifest = initialManifest with
            {
                Targets =
                [
                    target with
                    {
                        ArchiveSha256 = zipSha256,
                        ArchiveSizeBytes = zipBytes.LongLength
                    }
                ]
            };
            var finalManifestJson = JsonSerializer.Serialize(finalManifest, new JsonSerializerOptions { WriteIndented = true });

            db.GameManifestRecords.Add(new GameManifestRecord
            {
                Id = Guid.NewGuid(),
                VersionId = version.Id,
                ManifestVersion = 1,
                RawJson = finalManifestJson,
                ChecksumSha256 = ManifestSecurityValidator.ComputeUtf8Sha256Hex(finalManifestJson),
                IsValid = true,
                ValidatedAt = now
            });

            game.TotalSizeBytes = zipBytes.LongLength;
            await db.SaveChangesAsync(ct);

            if (req.PublishImmediately)
            {
                await broadcaster.BroadcastCatalogUpdatedAsync(game.Id, "quick-created", ct);
            }

            await auditService.LogAsync(
                actorId,
                actorName,
                "admin.game_quick_created",
                "Game",
                game.Id.ToString(),
                $"Ajout rapide du jeu '{game.Title}' v{versionNumber} ({status}).",
                EndpointHelpers.GetClientIp(httpContext),
                ct);

            var reloaded = await CatalogAndBuildsEndpoints.IncludeFullGameGraph(db.Games.AsNoTracking())
                .FirstAsync(g => g.Id == game.Id, ct);

            return Results.Ok(ApiEnvelope<GameDetailDto>.Ok(
                EndpointHelpers.MapGameDetailDto(reloaded, includeUnpublishedVersions: true),
                req.PublishImmediately ? "Jeu créé et publié immédiatement." : "Jeu créé en brouillon."));
        }).RequirePermission(PermissionKeys.AdminAccess);

        admin.MapGet("/reports", async (
            GameLauncherDbContext db,
            CancellationToken ct) =>
        {
            var reports = await db.Reports
                .AsNoTracking()
                .Include(r => r.ReporterUser)
                .OrderByDescending(r => r.CreatedAt)
                .Take(200)
                .Select(r => new ReportDto(
                    r.Id.ToString(),
                    r.ReporterUser.UserName ?? "membre",
                    r.TargetType,
                    r.TargetId,
                    r.Reason,
                    r.Details,
                    r.Status,
                    r.ResolutionNotes,
                    r.CreatedAt.ToString("O")))
                .ToListAsync(ct);

            return Results.Ok(ApiEnvelope<IReadOnlyList<ReportDto>>.Ok(reports));
        }).RequirePermission(PermissionKeys.ModerationView);

        admin.MapPut("/reports/{id:guid}/resolve", async (
            Guid id,
            ResolveReportRequestDto req,
            HttpContext httpContext,
            GameLauncherDbContext db,
            INotificationBroadcaster broadcaster,
            IAuditService auditService,
            CancellationToken ct) =>
        {
            var report = await db.Reports
                .Include(r => r.ReporterUser)
                .FirstOrDefaultAsync(r => r.Id == id, ct);

            if (report is null)
            {
                return Results.NotFound(ApiEnvelope<ReportDto?>.Fail("Signalement introuvable."));
            }

            var nextStatus = ValidReportResolutionStatuses.FirstOrDefault(s =>
                string.Equals(s, req.Status?.Trim(), StringComparison.OrdinalIgnoreCase)) ?? "Resolved";

            report.Status = nextStatus;
            report.ResolutionNotes = string.IsNullOrWhiteSpace(req.ResolutionNotes)
                ? $"Traité par la modération ({nextStatus})."
                : req.ResolutionNotes.Trim();
            report.ResolvedByUserId = EndpointHelpers.GetUserId(httpContext.User);
            report.ResolvedAt = DateTimeOffset.UtcNow;

            await db.SaveChangesAsync(ct);

            await broadcaster.NotifyUserAsync(
                report.ReporterUserId,
                "Moderation",
                $"Suivi de votre signalement ({report.Status})",
                report.ResolutionNotes,
                "/notifications",
                ct);

            await auditService.LogAsync(
                report.ResolvedByUserId,
                EndpointHelpers.GetUserName(httpContext.User),
                "moderation.report_resolved",
                "Report",
                report.Id.ToString(),
                $"Signalement passé à '{report.Status}' : {report.ResolutionNotes}",
                EndpointHelpers.GetClientIp(httpContext),
                ct);

            var dto = new ReportDto(
                Id: report.Id.ToString(),
                ReporterUserName: report.ReporterUser.UserName ?? "membre",
                TargetType: report.TargetType,
                TargetId: report.TargetId,
                Reason: report.Reason,
                Details: report.Details,
                Status: report.Status,
                ResolutionNotes: report.ResolutionNotes,
                CreatedAt: report.CreatedAt.ToString("O"));

            return Results.Ok(ApiEnvelope<ReportDto>.Ok(dto, "Décision de modération enregistrée."));
        }).RequirePermission(PermissionKeys.ModerationResolveReports);

        admin.MapGet("/comments", async (
            GameLauncherDbContext db,
            CancellationToken ct) =>
        {
            var entities = await db.GameReviews
                .AsNoTracking()
                .Include(r => r.User).ThenInclude(u => u.Profile)
                .Include(r => r.Comments).ThenInclude(c => c.AuthorUser).ThenInclude(u => u.Profile)
                .OrderByDescending(r => r.CreatedAt)
                .Take(100)
                .ToListAsync(ct);

            return Results.Ok(ApiEnvelope<IReadOnlyList<GameReviewDto>>.Ok(entities.Select(MapReviewDto).ToList()));
        }).RequirePermission(PermissionKeys.ModerationView);

        admin.MapGet("/storage", async (
            GameLauncherDbContext db,
            IObjectStorageService storage,
            CancellationToken ct) =>
        {
            var snapshot = await storage.GetStatsAsync(ct);

            var recentBuildEntities = await db.GameBuilds
                .AsNoTracking()
                .Include(b => b.Version).ThenInclude(v => v.Game)
                .OrderByDescending(b => b.CreatedAt)
                .Take(15)
                .ToListAsync(ct);

            var recentBuilds = recentBuildEntities
                .Select(b => EndpointHelpers.MapBuildDto(b, b.Version.Game.Slug))
                .ToList();

            var recentObjects = recentBuildEntities
                .Select(b => new StorageObjectPreviewDto(
                    Key: b.ObjectStorageKey,
                    SizeBytes: b.SizeBytes,
                    LastModified: b.CreatedAt.ToString("O"),
                    ContentType: "application/zip",
                    Sha256: b.Sha256))
                .ToList();

            var buildsCount = await db.GameBuilds.AsNoTracking().CountAsync(ct);
            var filesCount = await db.GameFiles.AsNoTracking().CountAsync(ct);
            var estimatedImagesCount = Math.Max(0, snapshot.ObjectCount - buildsCount - filesCount);

            var overview = new StorageOverviewDto(
                ProviderMode: snapshot.ProviderMode,
                Endpoint: snapshot.Endpoint,
                BucketName: snapshot.BucketName,
                IsHealthy: snapshot.IsHealthy,
                TotalObjects: snapshot.ObjectCount,
                TotalSizeBytes: snapshot.TotalBytes,
                RecentBuilds: recentBuilds,
                BuildsCount: buildsCount,
                ImagesCount: estimatedImagesCount,
                RecentObjects: recentObjects);

            return Results.Ok(ApiEnvelope<StorageOverviewDto>.Ok(overview));
        }).RequirePermission(PermissionKeys.AdminAccess);

        admin.MapGet("/audit-logs", async (
            int? limit,
            GameLauncherDbContext db,
            CancellationToken ct) =>
        {
            var take = Math.Clamp(limit ?? 200, 1, 500);
            var logs = await db.AuditLogs
                .AsNoTracking()
                .OrderByDescending(a => a.CreatedAt)
                .Take(take)
                .Select(a => new AuditLogDto(
                    a.Id.ToString(),
                    a.ActorUserName,
                    a.Action,
                    a.EntityType,
                    a.EntityId,
                    a.Summary,
                    a.IpAddress,
                    a.CreatedAt.ToString("O")))
                .ToListAsync(ct);

            return Results.Ok(ApiEnvelope<IReadOnlyList<AuditLogDto>>.Ok(logs));
        }).RequirePermission(PermissionKeys.AdminAccess);

        admin.MapGet("/settings", async (
            GameLauncherDbContext db,
            CancellationToken ct) =>
        {
            var list = await db.PlatformSettings
                .AsNoTracking()
                .OrderBy(s => s.Category)
                .ThenBy(s => s.Key)
                .Select(s => new PlatformSettingDto(
                    s.Key,
                    s.Value,
                    s.Category,
                    s.Description,
                    s.UpdatedAt.ToString("O")))
                .ToListAsync(ct);

            return Results.Ok(ApiEnvelope<IReadOnlyList<PlatformSettingDto>>.Ok(list));
        }).RequirePermission(PermissionKeys.AdminAccess);

        admin.MapPut("/settings", async (
            JsonElement payload,
            HttpContext httpContext,
            GameLauncherDbContext db,
            IAuditService auditService,
            CancellationToken ct) =>
        {
            if (payload.ValueKind != JsonValueKind.Object)
            {
                return Results.BadRequest(ApiEnvelope<IReadOnlyList<PlatformSettingDto>?>.Fail("Format JSON invalide pour les paramètres."));
            }

            var incoming = new Dictionary<string, string>(StringComparer.Ordinal);

            if (payload.TryGetProperty("settings", out var nested) && nested.ValueKind == JsonValueKind.Object)
            {
                foreach (var prop in nested.EnumerateObject())
                {
                    if (!string.IsNullOrWhiteSpace(prop.Name))
                    {
                        incoming[prop.Name.Trim()] = JsonElementToSettingString(prop.Value);
                    }
                }
            }
            else
            {
                foreach (var prop in payload.EnumerateObject())
                {
                    if (!string.IsNullOrWhiteSpace(prop.Name) &&
                        !string.Equals(prop.Name, "settings", StringComparison.OrdinalIgnoreCase) &&
                        prop.Value.ValueKind is not (JsonValueKind.Object or JsonValueKind.Array))
                    {
                        incoming[prop.Name.Trim()] = JsonElementToSettingString(prop.Value);
                    }
                }
            }

            if (incoming.Count == 0)
            {
                return Results.BadRequest(ApiEnvelope<IReadOnlyList<PlatformSettingDto>?>.Fail("Aucun paramètre fourni."));
            }

            var existing = await db.PlatformSettings.ToDictionaryAsync(s => s.Key, StringComparer.OrdinalIgnoreCase, ct);
            var now = DateTimeOffset.UtcNow;

            foreach (var (key, value) in incoming)
            {
                if (key.Length > 128) continue;
                var safeVal = value.Length > 2000 ? value[..2000] : value;

                if (existing.TryGetValue(key, out var entity))
                {
                    entity.Value = safeVal;
                    entity.UpdatedAt = now;
                }
                else
                {
                    var created = new PlatformSetting
                    {
                        Id = Guid.NewGuid(),
                        Key = key,
                        Value = safeVal,
                        Category = "Custom",
                        Description = "Paramètre personnalisé ajouté depuis l'administration.",
                        UpdatedAt = now
                    };
                    db.PlatformSettings.Add(created);
                    existing[key] = created;
                }
            }

            await db.SaveChangesAsync(ct);

            await auditService.LogAsync(
                EndpointHelpers.GetUserId(httpContext.User),
                EndpointHelpers.GetUserName(httpContext.User),
                "admin.settings_updated",
                "PlatformSetting",
                "global",
                $"Mise à jour de {incoming.Count} paramètre(s) système.",
                EndpointHelpers.GetClientIp(httpContext),
                ct);

            var updatedList = await db.PlatformSettings
                .AsNoTracking()
                .OrderBy(s => s.Category)
                .ThenBy(s => s.Key)
                .Select(s => new PlatformSettingDto(
                    s.Key,
                    s.Value,
                    s.Category,
                    s.Description,
                    s.UpdatedAt.ToString("O")))
                .ToListAsync(ct);

            return Results.Ok(ApiEnvelope<IReadOnlyList<PlatformSettingDto>>.Ok(updatedList, "Paramètres globaux enregistrés."));
        }).RequirePermission(PermissionKeys.SettingsManage);

        return app;
    }

    private static GameReviewDto MapReviewDto(GameReview r)
    {
        var comments = r.Comments
            .OrderBy(c => c.CreatedAt)
            .Select(c => new ReviewCommentDto(
                Id: c.Id.ToString(),
                ReviewId: r.Id.ToString(),
                AuthorUserName: c.AuthorUser?.UserName ?? "joueur",
                AuthorDisplayName: c.AuthorUser?.Profile?.DisplayName ?? c.AuthorUser?.UserName ?? "Joueur",
                AuthorAvatarUrl: c.AuthorUser?.Profile?.AvatarUrl,
                Content: c.Content,
                CreatedAt: c.CreatedAt.ToString("O")))
            .ToList();

        return new GameReviewDto(
            Id: r.Id.ToString(),
            GameId: r.GameId.ToString(),
            UserId: r.UserId.ToString(),
            AuthorUserName: r.User?.UserName ?? "joueur",
            AuthorDisplayName: r.User?.Profile?.DisplayName ?? r.User?.UserName ?? "Joueur",
            AuthorAvatarUrl: r.User?.Profile?.AvatarUrl,
            Rating: r.Rating,
            Title: r.Title,
            Content: r.Content,
            HelpfulCount: r.HelpfulCount,
            CreatedAt: r.CreatedAt.ToString("O"),
            Comments: comments);
    }

    private static GameInstallationDto MapInstallationDto(GameInstallation i)
    {
        var latestVersion = i.Game?.CurrentVersion ?? i.InstalledVersion;
        var updateAvailable = !string.IsNullOrWhiteSpace(latestVersion) &&
                              !string.Equals(i.InstalledVersion, latestVersion, StringComparison.OrdinalIgnoreCase);

        return new GameInstallationDto(
            Id: i.Id.ToString(),
            GameId: i.GameId.ToString(),
            GameTitle: i.Game?.Title ?? "Jeu installé",
            CoverImageUrl: i.Game?.CoverImageUrl ?? "/assets/covers/nebula-vanguard.png",
            InstalledVersion: i.InstalledVersion,
            LatestVersion: latestVersion,
            UpdateAvailable: updateAvailable,
            Platform: i.Platform,
            Architecture: i.Architecture,
            Runtime: i.Runtime,
            InstallPath: i.InstallPath,
            EntryPoint: i.EntryPoint,
            SizeBytes: i.SizeBytes,
            Sha256: i.Sha256,
            FirstLaunchConfirmed: i.FirstLaunchConfirmed,
            InstalledAt: i.InstalledAt.ToString("O"),
            LastLaunchedAt: i.LastLaunchedAt?.ToString("O"));
    }

    private static IntegrationPluginDto MapIntegrationPluginDto(IntegrationConfig c)
    {
        IReadOnlyList<string> capabilities = [];
        if (!string.IsNullOrWhiteSpace(c.CapabilitiesJson))
        {
            try
            {
                capabilities = JsonSerializer.Deserialize<List<string>>(c.CapabilitiesJson) ?? [];
            }
            catch
            {
                capabilities = [];
            }
        }

        return new IntegrationPluginDto(
            Id: c.Id.ToString(),
            ProviderKey: c.ProviderKey,
            DisplayName: c.DisplayName,
            Description: c.Description,
            Category: c.Category,
            IsEnabled: c.IsEnabled,
            IsConfigured: c.IsConfigured,
            LastSyncedAt: c.LastSyncedAt?.ToString("O"),
            Capabilities: capabilities);
    }

    private static async Task EnsurePluginsSeededAsync(
        GameLauncherDbContext db,
        IEnumerable<IIntegrationPlugin> registeredPlugins,
        CancellationToken ct)
    {
        var existingKeys = await db.IntegrationConfigs
            .AsNoTracking()
            .Select(i => i.ProviderKey)
            .ToListAsync(ct);

        var set = existingKeys.ToHashSet(StringComparer.OrdinalIgnoreCase);
        var added = false;

        foreach (var plugin in registeredPlugins)
        {
            if (!set.Contains(plugin.ProviderKey))
            {
                db.IntegrationConfigs.Add(new IntegrationConfig
                {
                    Id = Guid.NewGuid(),
                    ProviderKey = plugin.ProviderKey,
                    DisplayName = plugin.DisplayName,
                    Description = plugin.Description,
                    Category = plugin.Category,
                    IsEnabled = true,
                    IsConfigured = true,
                    CapabilitiesJson = JsonSerializer.Serialize(plugin.Capabilities),
                    PublicOptionsJson = "{\"mode\":\"safe-public-only\"}",
                    LastSyncedAt = DateTimeOffset.UtcNow,
                    UpdatedAt = DateTimeOffset.UtcNow
                });
                added = true;
            }
        }

        if (added)
        {
            await db.SaveChangesAsync(ct);
        }
    }

    private static async Task RecalculateGameRatingStatsAsync(
        GameLauncherDbContext db,
        Game game,
        CancellationToken ct)
    {
        var ratings = await db.GameReviews
            .AsNoTracking()
            .Where(r => r.GameId == game.Id)
            .Select(r => r.Rating)
            .ToListAsync(ct);

        game.ReviewsCount = ratings.Count;
        game.AverageRating = ratings.Count > 0 ? Math.Round(ratings.Average(), 2) : 0.0;
        game.UpdatedAt = DateTimeOffset.UtcNow;
        await db.SaveChangesAsync(ct);
    }

    private static string GenerateTemporaryPassword()
    {
        const string upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
        const string lower = "abcdefghijkmnopqrstuvwxyz";
        const string digits = "23456789";
        const string all = upper + lower + digits;

        Span<char> chars = stackalloc char[14];
        chars[0] = upper[RandomNumberGenerator.GetInt32(upper.Length)];
        chars[1] = lower[RandomNumberGenerator.GetInt32(lower.Length)];
        chars[2] = '!';
        chars[3] = digits[RandomNumberGenerator.GetInt32(digits.Length)];

        for (var i = 4; i < chars.Length; i++)
        {
            chars[i] = all[RandomNumberGenerator.GetInt32(all.Length)];
        }

        return new string(chars);
    }

    private static string JsonElementToSettingString(JsonElement el) => el.ValueKind switch
    {
        JsonValueKind.String => el.GetString() ?? string.Empty,
        JsonValueKind.True => "true",
        JsonValueKind.False => "false",
        JsonValueKind.Null or JsonValueKind.Undefined => string.Empty,
        _ => el.GetRawText()
    };

    private static string BuildQuickPlayableHtml5Page(string title, string subtitle)
    {
        var safeTitle = System.Net.WebUtility.HtmlEncode(title);
        var safeSub = System.Net.WebUtility.HtmlEncode(subtitle);
        return $$"""
            <!DOCTYPE html>
            <html lang="fr">
            <head>
              <meta charset="utf-8" />
              <meta name="viewport" content="width=device-width, initial-scale=1" />
              <title>{{safeTitle}}</title>
              <style>
                html, body { margin: 0; height: 100%; background: #090d16; color: #f1f5f9; font-family: system-ui, sans-serif; overflow: hidden; }
                .hud { position: fixed; top: 16px; left: 20px; z-index: 2; pointer-events: none; }
                h1 { margin: 0; font-size: 18px; letter-spacing: 0.02em; }
                p { margin: 4px 0 0; font-size: 12px; color: #94a3b8; }
                .score { margin-top: 8px; font-family: monospace; font-size: 14px; color: #38bdf8; }
                canvas { display: block; width: 100vw; height: 100vh; cursor: crosshair; }
              </style>
            </head>
            <body>
              <div class="hud">
                <h1>{{safeTitle}}</h1>
                <p>{{safeSub}} — Cliquez ou appuyez sur Espace pour interagir</p>
                <div class="score" id="score">Score : 0</div>
              </div>
              <canvas id="stage"></canvas>
              <script>
                const canvas = document.getElementById('stage');
                const ctx = canvas.getContext('2d');
                const scoreEl = document.getElementById('score');
                let w = canvas.width = window.innerWidth;
                let h = canvas.height = window.innerHeight;
                window.addEventListener('resize', () => { w = canvas.width = window.innerWidth; h = canvas.height = window.innerHeight; });
                let score = 0;
                const orb = { x: w / 2, y: h / 2, vx: 3.2, vy: 2.4, r: 26 };
                function pulse() {
                  score += 10;
                  orb.vx = -orb.vx * 1.04;
                  orb.vy = (Math.random() - 0.5) * 8;
                  scoreEl.textContent = 'Score : ' + score;
                }
                canvas.addEventListener('pointerdown', pulse);
                window.addEventListener('keydown', (e) => { if (e.code === 'Space') pulse(); });
                function loop() {
                  ctx.fillStyle = 'rgba(9, 13, 22, 0.28)';
                  ctx.fillRect(0, 0, w, h);
                  orb.x += orb.vx; orb.y += orb.vy;
                  if (orb.x < orb.r || orb.x > w - orb.r) orb.vx *= -1;
                  if (orb.y < orb.r || orb.y > h - orb.r) orb.vy *= -1;
                  ctx.beginPath();
                  ctx.arc(orb.x, orb.y, orb.r, 0, Math.PI * 2);
                  ctx.fillStyle = '#38bdf8';
                  ctx.fill();
                  requestAnimationFrame(loop);
                }
                loop();
              </script>
            </body>
            </html>
            """;
    }
}
