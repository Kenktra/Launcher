using System.IO.Compression;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using GameLauncher.Application.DTOs;
using GameLauncher.Application.Interfaces;
using GameLauncher.Domain.Constants;
using GameLauncher.Domain.Entities;
using GameLauncher.Infrastructure.Persistence;
using GameLauncher.Infrastructure.Seeding;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Runtime.Abstractions.Execution;
using Runtime.Abstractions.Models;
using Runtime.Abstractions.Validation;

namespace GameLauncher.Api.Endpoints;

public static class CatalogAndBuildsEndpoints
{
    private const long MaxImageSizeBytes = 10L * 1024 * 1024; // 10 MB
    private const long MaxBuildArchiveBytes = 512L * 1024 * 1024; // 512 MB
    private const long MaxUncompressedArchiveBytes = 1024L * 1024 * 1024; // 1 GB anti-zip-bomb

    public static IEndpointRouteBuilder MapCatalogBuildsAndDevelopersEndpoints(this IEndpointRouteBuilder app)
    {
        // ==========================================
        // 4.4 /api/categories
        // ==========================================
        var categories = app.MapGroup("/api/categories");

        categories.MapGet("/", async (
            GameLauncherDbContext db,
            CancellationToken ct) =>
        {
            var list = await db.Categories
                .AsNoTracking()
                .OrderBy(c => c.DisplayOrder)
                .ThenBy(c => c.Name)
                .Select(c => new CategoryDto(
                    c.Id.ToString(),
                    c.Name,
                    c.Slug,
                    c.Description,
                    c.IconName,
                    c.GameLinks.Count(l => l.Game.Status == PublicationStatuses.Published)))
                .ToListAsync(ct);

            return Results.Ok(ApiEnvelope<IReadOnlyList<CategoryDto>>.Ok(list));
        }).AllowAnonymous();

        categories.MapPost("/", async (
            UpsertCategoryRequestDto req,
            HttpContext httpContext,
            GameLauncherDbContext db,
            IAuditService auditService,
            CancellationToken ct) =>
        {
            if (string.IsNullOrWhiteSpace(req.Name))
            {
                return Results.BadRequest(ApiEnvelope<CategoryDto?>.Fail("Le nom de la catégorie est requis."));
            }

            var slug = EndpointHelpers.Slugify(req.Name);
            if (await db.Categories.AnyAsync(c => c.Slug == slug || c.Name.ToLower() == req.Name.Trim().ToLower(), ct))
            {
                return Results.Conflict(ApiEnvelope<CategoryDto?>.Fail("Une catégorie portant ce nom existe déjà."));
            }

            var maxOrder = await db.Categories.MaxAsync(c => (int?)c.DisplayOrder, ct) ?? 0;
            var entity = new GameCategory
            {
                Id = Guid.NewGuid(),
                Name = req.Name.Trim(),
                Slug = slug,
                Description = req.Description?.Trim() ?? string.Empty,
                IconName = string.IsNullOrWhiteSpace(req.IconName) ? "Gamepad2" : req.IconName.Trim(),
                DisplayOrder = maxOrder + 1,
                CreatedAt = DateTimeOffset.UtcNow
            };

            db.Categories.Add(entity);
            await db.SaveChangesAsync(ct);

            await auditService.LogAsync(
                EndpointHelpers.GetUserId(httpContext.User),
                EndpointHelpers.GetUserName(httpContext.User),
                "category.created",
                "Category",
                entity.Id.ToString(),
                $"Création de la catégorie '{entity.Name}'.",
                EndpointHelpers.GetClientIp(httpContext),
                ct);

            var dto = new CategoryDto(entity.Id.ToString(), entity.Name, entity.Slug, entity.Description, entity.IconName, 0);
            return Results.Ok(ApiEnvelope<CategoryDto>.Ok(dto, "Catégorie créée."));
        }).RequirePermission(PermissionKeys.CategoriesManage);

        categories.MapPut("/{id:guid}", async (
            Guid id,
            UpsertCategoryRequestDto req,
            HttpContext httpContext,
            GameLauncherDbContext db,
            IAuditService auditService,
            CancellationToken ct) =>
        {
            var entity = await db.Categories
                .Include(c => c.GameLinks).ThenInclude(l => l.Game)
                .FirstOrDefaultAsync(c => c.Id == id, ct);

            if (entity is null)
            {
                return Results.NotFound(ApiEnvelope<CategoryDto?>.Fail("Catégorie introuvable."));
            }

            if (!string.IsNullOrWhiteSpace(req.Name))
            {
                entity.Name = req.Name.Trim();
            }
            entity.Description = req.Description?.Trim() ?? entity.Description;
            if (!string.IsNullOrWhiteSpace(req.IconName))
            {
                entity.IconName = req.IconName.Trim();
            }

            await db.SaveChangesAsync(ct);

            await auditService.LogAsync(
                EndpointHelpers.GetUserId(httpContext.User),
                EndpointHelpers.GetUserName(httpContext.User),
                "category.updated",
                "Category",
                entity.Id.ToString(),
                $"Modification de la catégorie '{entity.Name}'.",
                EndpointHelpers.GetClientIp(httpContext),
                ct);

            var count = entity.GameLinks.Count(l => l.Game.Status == PublicationStatuses.Published);
            return Results.Ok(ApiEnvelope<CategoryDto>.Ok(
                new CategoryDto(entity.Id.ToString(), entity.Name, entity.Slug, entity.Description, entity.IconName, count)));
        }).RequirePermission(PermissionKeys.CategoriesManage);

        categories.MapDelete("/{id:guid}", async (
            Guid id,
            HttpContext httpContext,
            GameLauncherDbContext db,
            IAuditService auditService,
            CancellationToken ct) =>
        {
            var entity = await db.Categories.FirstOrDefaultAsync(c => c.Id == id, ct);
            if (entity is null)
            {
                return Results.NotFound(ApiEnvelope<bool?>.Fail("Catégorie introuvable."));
            }

            db.Categories.Remove(entity);
            await db.SaveChangesAsync(ct);

            await auditService.LogAsync(
                EndpointHelpers.GetUserId(httpContext.User),
                EndpointHelpers.GetUserName(httpContext.User),
                "category.deleted",
                "Category",
                id.ToString(),
                $"Suppression de la catégorie '{entity.Name}'.",
                EndpointHelpers.GetClientIp(httpContext),
                ct);

            return Results.Ok(ApiEnvelope<bool>.Ok(true, "Catégorie supprimée."));
        }).RequirePermission(PermissionKeys.CategoriesManage);

        // ==========================================
        // 4.5 /api/games
        // ==========================================
        var games = app.MapGroup("/api/games");

        games.MapGet("/", async (
            string? search,
            string? category,
            string? platform,
            string? runtime,
            string? language,
            string? sort,
            int? page,
            int? pageSize,
            HttpContext httpContext,
            GameLauncherDbContext db,
            CancellationToken ct) =>
        {
            var currentPage = Math.Max(1, page ?? 1);
            var currentPageSize = Math.Clamp(pageSize ?? 12, 1, 100);

            var (favoriteIds, restrictedIds) = await LoadUserCatalogContextAsync(httpContext, db, ct);

            var query = BuildPublishedGamesQuery(db, restrictedIds);

            if (!string.IsNullOrWhiteSpace(search))
            {
                var term = search.Trim().ToLowerInvariant();
                query = query.Where(g =>
                    g.Title.ToLower().Contains(term) ||
                    g.ShortDescription.ToLower().Contains(term) ||
                    g.ProgrammingLanguage.ToLower().Contains(term) ||
                    g.EngineOrFramework.ToLower().Contains(term));
            }

            if (!string.IsNullOrWhiteSpace(category))
            {
                var catNorm = category.Trim().ToLowerInvariant();
                query = query.Where(g => g.CategoryLinks.Any(l =>
                    l.Category.Slug.ToLower() == catNorm ||
                    l.Category.Name.ToLower() == catNorm));
            }

            if (!string.IsNullOrWhiteSpace(language))
            {
                var langNorm = language.Trim().ToLowerInvariant();
                query = query.Where(g => g.ProgrammingLanguage.ToLower().Contains(langNorm));
            }

            if (!string.IsNullOrWhiteSpace(platform))
            {
                var platNorm = platform.Trim().ToLowerInvariant();
                query = query.Where(g => g.Versions.Any(v =>
                    v.Status == PublicationStatuses.Published &&
                    v.Builds.Any(b => b.Platform.ToLower() == platNorm)));
            }

            if (!string.IsNullOrWhiteSpace(runtime))
            {
                var rtNorm = runtime.Trim().ToLowerInvariant();
                query = query.Where(g => g.Versions.Any(v =>
                    v.Status == PublicationStatuses.Published &&
                    v.Builds.Any(b => b.Runtime.ToLower() == rtNorm ||
                                      (rtNorm == "web" && b.Runtime.ToLower() == "html5") ||
                                      (rtNorm == "html5" && b.Runtime.ToLower() == "web"))));
            }

            query = (sort?.ToLowerInvariant()) switch
            {
                "newest" => query.OrderByDescending(g => g.PublishedAt ?? g.CreatedAt),
                "rating" => query.OrderByDescending(g => g.AverageRating).ThenByDescending(g => g.ReviewsCount),
                "title" => query.OrderBy(g => g.Title),
                _ => query.OrderByDescending(g => g.DownloadsCount + g.LaunchesCount).ThenByDescending(g => g.AverageRating)
            };

            var totalCount = await query.CountAsync(ct);
            var items = await query
                .Skip((currentPage - 1) * currentPageSize)
                .Take(currentPageSize)
                .ToListAsync(ct);

            var totalPages = Math.Max(1, (int)Math.Ceiling(totalCount / (double)currentPageSize));
            var result = new PagedResult<GameSummaryDto>(
                Items: items.Select(g => EndpointHelpers.MapGameSummaryDto(g, favoriteIds)).ToList(),
                TotalCount: totalCount,
                Page: currentPage,
                PageSize: currentPageSize,
                TotalPages: totalPages);

            return Results.Ok(ApiEnvelope<PagedResult<GameSummaryDto>>.Ok(result));
        }).AllowAnonymous();

        games.MapGet("/featured", async (
            HttpContext httpContext,
            GameLauncherDbContext db,
            CancellationToken ct) =>
        {
            var (favoriteIds, restrictedIds) = await LoadUserCatalogContextAsync(httpContext, db, ct);
            var list = await BuildPublishedGamesQuery(db, restrictedIds)
                .OrderByDescending(g => g.IsFeatured)
                .ThenByDescending(g => g.DownloadsCount + g.LaunchesCount)
                .Take(6)
                .ToListAsync(ct);

            return Results.Ok(ApiEnvelope<IReadOnlyList<GameSummaryDto>>.Ok(
                list.Select(g => EndpointHelpers.MapGameSummaryDto(g, favoriteIds)).ToList()));
        }).AllowAnonymous();

        games.MapGet("/recommended", async (
            HttpContext httpContext,
            GameLauncherDbContext db,
            CancellationToken ct) =>
        {
            var (favoriteIds, restrictedIds) = await LoadUserCatalogContextAsync(httpContext, db, ct);
            var list = await BuildPublishedGamesQuery(db, restrictedIds)
                .OrderByDescending(g => g.AverageRating)
                .ThenByDescending(g => g.LaunchesCount)
                .Take(8)
                .ToListAsync(ct);

            return Results.Ok(ApiEnvelope<IReadOnlyList<GameSummaryDto>>.Ok(
                list.Select(g => EndpointHelpers.MapGameSummaryDto(g, favoriteIds)).ToList()));
        }).AllowAnonymous();

        games.MapGet("/recently-launched", async (
            HttpContext httpContext,
            GameLauncherDbContext db,
            CancellationToken ct) =>
        {
            var userId = EndpointHelpers.GetUserId(httpContext.User);
            if (!userId.HasValue)
            {
                return Results.Ok(ApiEnvelope<IReadOnlyList<GameSummaryDto>>.Ok([]));
            }

            var (favoriteIds, restrictedIds) = await LoadUserCatalogContextAsync(httpContext, db, ct);

            var recentGameIds = await db.GameLaunchHistories
                .AsNoTracking()
                .Where(h => h.UserId == userId.Value && h.Allowed)
                .OrderByDescending(h => h.LaunchedAt)
                .Select(h => h.GameId)
                .Distinct()
                .Take(8)
                .ToListAsync(ct);

            if (recentGameIds.Count == 0)
            {
                return Results.Ok(ApiEnvelope<IReadOnlyList<GameSummaryDto>>.Ok([]));
            }

            var entities = await BuildPublishedGamesQuery(db, restrictedIds)
                .Where(g => recentGameIds.Contains(g.Id))
                .ToListAsync(ct);

            var ordered = recentGameIds
                .Select(id => entities.FirstOrDefault(e => e.Id == id))
                .Where(e => e is not null)
                .Select(e => EndpointHelpers.MapGameSummaryDto(e!, favoriteIds))
                .ToList();

            return Results.Ok(ApiEnvelope<IReadOnlyList<GameSummaryDto>>.Ok(ordered));
        }).AllowAnonymous();

        games.MapGet("/{idOrSlug}", async (
            string idOrSlug,
            HttpContext httpContext,
            GameLauncherDbContext db,
            ITokenSessionService tokenService,
            CancellationToken ct) =>
        {
            var isGuid = Guid.TryParse(idOrSlug, out var parsedId);
            var game = await IncludeFullGameGraph(db.Games.AsNoTracking())
                .FirstOrDefaultAsync(g => isGuid ? g.Id == parsedId : g.Slug.ToLower() == idOrSlug.ToLower(), ct);

            if (game is null)
            {
                return Results.NotFound(ApiEnvelope<GameDetailDto?>.Fail("Jeu introuvable."));
            }

            var userId = EndpointHelpers.GetUserId(httpContext.User);
            var isOwner = userId.HasValue && game.DeveloperProfile.UserId == userId.Value;
            var canModerate = await EndpointHelpers.HasPermissionAsync(httpContext.User, tokenService, PermissionKeys.ModerationView, ct) ||
                              await EndpointHelpers.HasPermissionAsync(httpContext.User, tokenService, PermissionKeys.AdminAccess, ct);

            if (game.Status != PublicationStatuses.Published && !isOwner && !canModerate)
            {
                return Results.NotFound(ApiEnvelope<GameDetailDto?>.Fail("Ce jeu n'est pas encore publié."));
            }

            var (favoriteIds, restrictedIds) = await LoadUserCatalogContextAsync(httpContext, db, ct);
            if (restrictedIds is not null && !restrictedIds.Contains(game.Id) && !isOwner && !canModerate)
            {
                return Results.Json(
                    ApiEnvelope<GameDetailDto?>.Fail("Accès à ce jeu restreint pour votre compte."),
                    statusCode: StatusCodes.Status403Forbidden);
            }

            var dto = EndpointHelpers.MapGameDetailDto(game, includeUnpublishedVersions: isOwner || canModerate, favoriteIds);
            return Results.Ok(ApiEnvelope<GameDetailDto>.Ok(dto));
        }).AllowAnonymous();

        games.MapPost("/", async (
            UpsertGameRequestDto req,
            HttpContext httpContext,
            GameLauncherDbContext db,
            IAuditService auditService,
            CancellationToken ct) =>
        {
            var userId = EndpointHelpers.GetUserId(httpContext.User);
            if (!userId.HasValue) return Results.Unauthorized();

            if (string.IsNullOrWhiteSpace(req.Title) || req.Title.Trim().Length < 2)
            {
                return Results.BadRequest(ApiEnvelope<GameDetailDto?>.Fail("Le titre du jeu est obligatoire (minimum 2 caractères)."));
            }

            var devProfile = await EnsureDeveloperProfileAsync(db, userId.Value, EndpointHelpers.GetUserName(httpContext.User), ct);

            var baseSlug = EndpointHelpers.Slugify(!string.IsNullOrWhiteSpace(req.Slug) ? req.Slug! : req.Title);
            var uniqueSlug = await EnsureUniqueGameSlugAsync(db, baseSlug, null, ct);

            var game = new Game
            {
                Id = Guid.NewGuid(),
                DeveloperProfileId = devProfile.Id,
                Slug = uniqueSlug,
                Title = req.Title.Trim(),
                ShortDescription = string.IsNullOrWhiteSpace(req.ShortDescription) ? req.Title.Trim() : req.ShortDescription.Trim(),
                Description = string.IsNullOrWhiteSpace(req.Description) ? (req.ShortDescription?.Trim() ?? req.Title.Trim()) : req.Description.Trim(),
                CoverImageUrl = string.IsNullOrWhiteSpace(req.CoverImageUrl) ? "/assets/covers/nebula-vanguard.png" : req.CoverImageUrl.Trim(),
                BannerImageUrl = req.BannerImageUrl?.Trim(),
                GalleryImagesJson = JsonSerializer.Serialize(req.GalleryImages ?? []),
                ProgrammingLanguage = string.IsNullOrWhiteSpace(req.ProgrammingLanguage) ? "TypeScript" : req.ProgrammingLanguage.Trim(),
                EngineOrFramework = string.IsNullOrWhiteSpace(req.EngineOrFramework) ? "HTML5 Canvas" : req.EngineOrFramework.Trim(),
                CurrentVersion = "0.1.0",
                // Règle stricte : une fiche créée par un développeur démarre TOUJOURS en Draft (jamais publique automatiquement)
                Status = PublicationStatuses.Draft,
                IsDemoContent = false,
                CreatedAt = DateTimeOffset.UtcNow,
                UpdatedAt = DateTimeOffset.UtcNow
            };

            db.Games.Add(game);
            await ApplyGameCategoriesAsync(db, game.Id, req.PrimaryCategory, req.Categories, req.CategorySlugs, ct);
            await db.SaveChangesAsync(ct);

            await auditService.LogAsync(userId, EndpointHelpers.GetUserName(httpContext.User),
                "game.created", "Game", game.Id.ToString(),
                $"Création de la fiche projet '{game.Title}' (statut Draft).",
                EndpointHelpers.GetClientIp(httpContext), ct);

            var reloaded = await IncludeFullGameGraph(db.Games.AsNoTracking()).FirstAsync(g => g.Id == game.Id, ct);
            return Results.Ok(ApiEnvelope<GameDetailDto>.Ok(
                EndpointHelpers.MapGameDetailDto(reloaded, includeUnpublishedVersions: true),
                "Fiche de jeu créée en brouillon."));
        }).RequirePermission(PermissionKeys.GamesCreate);

        games.MapPut("/{id:guid}", async (
            Guid id,
            UpsertGameRequestDto req,
            HttpContext httpContext,
            GameLauncherDbContext db,
            ITokenSessionService tokenService,
            IAuditService auditService,
            CancellationToken ct) =>
        {
            var userId = EndpointHelpers.GetUserId(httpContext.User);
            if (!userId.HasValue) return Results.Unauthorized();

            var game = await db.Games
                .Include(g => g.DeveloperProfile)
                .Include(g => g.CategoryLinks)
                .FirstOrDefaultAsync(g => g.Id == id, ct);

            if (game is null)
            {
                return Results.NotFound(ApiEnvelope<GameDetailDto?>.Fail("Jeu introuvable."));
            }

            var isOwner = game.DeveloperProfile.UserId == userId.Value &&
                          await EndpointHelpers.HasPermissionAsync(httpContext.User, tokenService, PermissionKeys.GamesManageOwn, ct);
            var isAdmin = await EndpointHelpers.HasPermissionAsync(httpContext.User, tokenService, PermissionKeys.AdminAccess, ct);

            if (!isOwner && !isAdmin)
            {
                return Results.Json(
                    ApiEnvelope<GameDetailDto?>.Fail("Vous n'êtes pas autorisé à modifier ce jeu."),
                    statusCode: StatusCodes.Status403Forbidden);
            }

            if (!string.IsNullOrWhiteSpace(req.Title)) game.Title = req.Title.Trim();
            if (!string.IsNullOrWhiteSpace(req.ShortDescription)) game.ShortDescription = req.ShortDescription.Trim();
            if (!string.IsNullOrWhiteSpace(req.Description)) game.Description = req.Description.Trim();
            if (!string.IsNullOrWhiteSpace(req.CoverImageUrl)) game.CoverImageUrl = req.CoverImageUrl.Trim();
            if (req.BannerImageUrl is not null) game.BannerImageUrl = req.BannerImageUrl.Trim();
            if (req.GalleryImages is not null) game.GalleryImagesJson = JsonSerializer.Serialize(req.GalleryImages);
            if (!string.IsNullOrWhiteSpace(req.ProgrammingLanguage)) game.ProgrammingLanguage = req.ProgrammingLanguage.Trim();
            if (!string.IsNullOrWhiteSpace(req.EngineOrFramework)) game.EngineOrFramework = req.EngineOrFramework.Trim();
            game.UpdatedAt = DateTimeOffset.UtcNow;

            if (req.PrimaryCategory is not null || req.Categories is not null || req.CategorySlugs is not null)
            {
                db.GameCategoryLinks.RemoveRange(game.CategoryLinks);
                await ApplyGameCategoriesAsync(db, game.Id, req.PrimaryCategory, req.Categories, req.CategorySlugs, ct);
            }

            await db.SaveChangesAsync(ct);

            await auditService.LogAsync(userId, EndpointHelpers.GetUserName(httpContext.User),
                "game.updated", "Game", game.Id.ToString(),
                $"Mise à jour des métadonnées de '{game.Title}'.",
                EndpointHelpers.GetClientIp(httpContext), ct);

            var reloaded = await IncludeFullGameGraph(db.Games.AsNoTracking()).FirstAsync(g => g.Id == game.Id, ct);
            return Results.Ok(ApiEnvelope<GameDetailDto>.Ok(
                EndpointHelpers.MapGameDetailDto(reloaded, includeUnpublishedVersions: true)));
        }).RequireAuthorization();

        games.MapDelete("/{id:guid}", async (
            Guid id,
            HttpContext httpContext,
            GameLauncherDbContext db,
            ITokenSessionService tokenService,
            INotificationBroadcaster broadcaster,
            IAuditService auditService,
            CancellationToken ct) =>
        {
            var userId = EndpointHelpers.GetUserId(httpContext.User);
            if (!userId.HasValue) return Results.Unauthorized();

            var game = await db.Games
                .Include(g => g.DeveloperProfile)
                .FirstOrDefaultAsync(g => g.Id == id, ct);

            if (game is null)
            {
                return Results.NotFound(ApiEnvelope<bool?>.Fail("Jeu introuvable."));
            }

            var isOwner = game.DeveloperProfile.UserId == userId.Value &&
                          await EndpointHelpers.HasPermissionAsync(httpContext.User, tokenService, PermissionKeys.GamesManageOwn, ct);
            var isAdmin = await EndpointHelpers.HasPermissionAsync(httpContext.User, tokenService, PermissionKeys.AdminAccess, ct);

            if (!isOwner && !isAdmin)
            {
                return Results.Json(
                    ApiEnvelope<bool?>.Fail("Suppression non autorisée."),
                    statusCode: StatusCodes.Status403Forbidden);
            }

            var title = game.Title;
            db.Games.Remove(game);
            await db.SaveChangesAsync(ct);

            await broadcaster.BroadcastCatalogUpdatedAsync(id, "deleted", ct);
            await auditService.LogAsync(userId, EndpointHelpers.GetUserName(httpContext.User),
                "game.deleted", "Game", id.ToString(),
                $"Suppression du jeu '{title}'.",
                EndpointHelpers.GetClientIp(httpContext), ct);

            return Results.Ok(ApiEnvelope<bool>.Ok(true, "Jeu supprimé."));
        }).RequireAuthorization();

        games.MapPost("/{id:guid}/launch", async (
            Guid id,
            LaunchGameRequestDto req,
            HttpContext httpContext,
            GameLauncherDbContext db,
            UniversalGameRuntimeManager runtimeManager,
            CancellationToken ct) =>
        {
            var userId = EndpointHelpers.GetUserId(httpContext.User);
            var game = await IncludeFullGameGraph(db.Games)
                .FirstOrDefaultAsync(g => g.Id == id, ct);

            if (game is null)
            {
                return Results.NotFound(ApiEnvelope<LaunchGameResponseDto?>.Fail("Jeu introuvable."));
            }

            var (_, restrictedIds) = await LoadUserCatalogContextAsync(httpContext, db, ct);
            if (restrictedIds is not null && !restrictedIds.Contains(game.Id))
            {
                return Results.Ok(ApiEnvelope<LaunchGameResponseDto>.Ok(
                    new LaunchGameResponseDto(
                        LaunchId: Guid.NewGuid().ToString(),
                        Allowed: false,
                        Message: "Accès à ce jeu non autorisé pour votre profil.")));
            }

            // If durationSeconds is supplied, record session playtime update
            if (req.DurationSeconds is > 0)
            {
                var history = new GameLaunchHistory
                {
                    Id = Guid.NewGuid(),
                    UserId = userId,
                    GameId = game.Id,
                    Environment = req.Environment,
                    Platform = req.Platform,
                    Runtime = req.Runtime,
                    Allowed = true,
                    DurationSeconds = req.DurationSeconds.Value,
                    LaunchedAt = DateTimeOffset.UtcNow
                };
                db.GameLaunchHistories.Add(history);
                await db.SaveChangesAsync(ct);

                return Results.Ok(ApiEnvelope<LaunchGameResponseDto>.Ok(
                    new LaunchGameResponseDto(history.Id.ToString(), true, Message: "Durée de session enregistrée.")));
            }

            var latestPublished = game.Versions
                .Where(v => v.Status == PublicationStatuses.Published)
                .OrderByDescending(v => v.PublishedAt ?? v.CreatedAt)
                .FirstOrDefault();

            GameManifest? manifest = null;
            if (latestPublished?.ManifestRecord is not null)
            {
                ManifestSecurityValidator.ParseAndValidateJson(latestPublished.ManifestRecord.RawJson, out manifest);
            }

            var matchingBuild = latestPublished?.Builds.FirstOrDefault(b =>
                string.Equals(b.Platform, req.Platform, StringComparison.OrdinalIgnoreCase));

            var launchReq = new GameLaunchRequest
            {
                GameEntityId = game.Id,
                UserId = userId,
                BuildId = matchingBuild?.Id,
                GameSlug = game.Slug,
                IsGameAvailable = game.Status == PublicationStatuses.Published,
                Environment = string.IsNullOrWhiteSpace(req.Environment) ? "web" : req.Environment,
                RequestedPlatform = req.Platform,
                RequestedRuntime = req.Runtime,
                HostPlatform = string.Equals(req.Environment, "desktop", StringComparison.OrdinalIgnoreCase)
                    ? req.Platform
                    : "web",
                HostArchitecture = matchingBuild?.Architecture ?? "any",
                WebPlayBaseUrl = $"/api/builds/web-play/{game.Slug}",
                ExecuteProcess = false // Server validates & plans; native execution only occurs inside Tauri Desktop client
            };

            var execResult = await runtimeManager.ExecuteLifecycleAsync(manifest, launchReq, null, ct);

            if (execResult.Allowed)
            {
                game.LaunchesCount += 1;
                await db.SaveChangesAsync(ct);
            }

            var response = new LaunchGameResponseDto(
                LaunchId: execResult.LaunchId.ToString(),
                Allowed: execResult.Allowed,
                WebLaunchUrl: execResult.Plan?.WebLaunchUrl,
                BuildId: matchingBuild?.Id.ToString(),
                Message: execResult.Message);

            return Results.Ok(ApiEnvelope<LaunchGameResponseDto>.Ok(response));
        }).RequirePermission(PermissionKeys.GamesPlay);

        // ==========================================
        // 4.6 /api/versions & /api/builds
        // ==========================================
        var versions = app.MapGroup("/api/versions");

        versions.MapGet("/game/{gameId:guid}", async (
            Guid gameId,
            HttpContext httpContext,
            GameLauncherDbContext db,
            ITokenSessionService tokenService,
            CancellationToken ct) =>
        {
            var game = await db.Games
                .AsNoTracking()
                .Include(g => g.DeveloperProfile)
                .Include(g => g.Versions).ThenInclude(v => v.ManifestRecord)
                .Include(g => g.Versions).ThenInclude(v => v.Builds)
                .FirstOrDefaultAsync(g => g.Id == gameId, ct);

            if (game is null)
            {
                return Results.NotFound(ApiEnvelope<IReadOnlyList<GameVersionDto>?>.Fail("Jeu introuvable."));
            }

            var userId = EndpointHelpers.GetUserId(httpContext.User);
            var isOwner = userId.HasValue && game.DeveloperProfile.UserId == userId.Value;
            var canModerate = await EndpointHelpers.HasPermissionAsync(httpContext.User, tokenService, PermissionKeys.ModerationView, ct) ||
                              await EndpointHelpers.HasPermissionAsync(httpContext.User, tokenService, PermissionKeys.AdminAccess, ct);

            var list = game.Versions
                .Where(v => isOwner || canModerate || v.Status == PublicationStatuses.Published)
                .OrderByDescending(v => v.CreatedAt)
                .Select(v => EndpointHelpers.MapVersionDto(v, game.Slug))
                .ToList();

            return Results.Ok(ApiEnvelope<IReadOnlyList<GameVersionDto>>.Ok(list));
        }).AllowAnonymous();

        versions.MapPost("/game/{gameId:guid}", async (
            Guid gameId,
            CreateVersionRequestDto req,
            HttpContext httpContext,
            GameLauncherDbContext db,
            ITokenSessionService tokenService,
            IAuditService auditService,
            CancellationToken ct) =>
        {
            var userId = EndpointHelpers.GetUserId(httpContext.User);
            if (!userId.HasValue) return Results.Unauthorized();

            var game = await db.Games
                .Include(g => g.DeveloperProfile)
                .FirstOrDefaultAsync(g => g.Id == gameId, ct);

            if (game is null)
            {
                return Results.NotFound(ApiEnvelope<GameVersionDto?>.Fail("Jeu introuvable."));
            }

            var isOwner = game.DeveloperProfile.UserId == userId.Value &&
                          await EndpointHelpers.HasPermissionAsync(httpContext.User, tokenService, PermissionKeys.GamesManageOwn, ct);
            var isAdmin = await EndpointHelpers.HasPermissionAsync(httpContext.User, tokenService, PermissionKeys.AdminAccess, ct);
            if (!isOwner && !isAdmin)
            {
                return Results.Json(
                    ApiEnvelope<GameVersionDto?>.Fail("Vous n'êtes pas autorisé à créer une version pour ce jeu."),
                    statusCode: StatusCodes.Status403Forbidden);
            }

            if (string.IsNullOrWhiteSpace(req.VersionNumber))
            {
                return Results.BadRequest(ApiEnvelope<GameVersionDto?>.Fail("Le numéro de version SemVer est requis (ex: 1.0.0)."));
            }

            var versionNumber = req.VersionNumber.Trim();
            if (await db.GameVersions.AnyAsync(v => v.GameId == gameId && v.VersionNumber == versionNumber, ct))
            {
                return Results.Conflict(ApiEnvelope<GameVersionDto?>.Fail($"La version '{versionNumber}' existe déjà pour ce jeu."));
            }

            GameManifestRecord? manifestRecord = null;
            if (!string.IsNullOrWhiteSpace(req.ManifestJson))
            {
                var check = ManifestSecurityValidator.ParseAndValidateJson(req.ManifestJson, out _);
                if (!check.IsValid)
                {
                    return Results.BadRequest(ApiEnvelope<GameVersionDto?>.Fail(
                        "Manifeste game.manifest.json rejeté par le validateur de sécurité.",
                        check.Errors.ToArray()));
                }

                manifestRecord = new GameManifestRecord
                {
                    Id = Guid.NewGuid(),
                    ManifestVersion = 1,
                    RawJson = req.ManifestJson,
                    ChecksumSha256 = ManifestSecurityValidator.ComputeUtf8Sha256Hex(req.ManifestJson),
                    IsValid = true,
                    ValidatedAt = DateTimeOffset.UtcNow
                };
            }

            var version = new GameVersion
            {
                Id = Guid.NewGuid(),
                GameId = game.Id,
                VersionNumber = versionNumber,
                Changelog = req.Changelog?.Trim() ?? string.Empty,
                Status = PublicationStatuses.Draft,
                CreatedAt = DateTimeOffset.UtcNow
            };

            db.GameVersions.Add(version);
            if (manifestRecord is not null)
            {
                manifestRecord.VersionId = version.Id;
                db.GameManifestRecords.Add(manifestRecord);
                version.ManifestRecord = manifestRecord;
            }

            await db.SaveChangesAsync(ct);

            await auditService.LogAsync(userId, EndpointHelpers.GetUserName(httpContext.User),
                "version.created", "GameVersion", version.Id.ToString(),
                $"Création de la version v{version.VersionNumber} pour '{game.Title}' (Draft).",
                EndpointHelpers.GetClientIp(httpContext), ct);

            return Results.Ok(ApiEnvelope<GameVersionDto>.Ok(
                EndpointHelpers.MapVersionDto(version, game.Slug),
                "Version créée en brouillon."));
        }).RequireAuthorization();

        versions.MapPost("/{versionId:guid}/submit", async (
            Guid versionId,
            HttpContext httpContext,
            GameLauncherDbContext db,
            ITokenSessionService tokenService,
            INotificationBroadcaster broadcaster,
            IAuditService auditService,
            CancellationToken ct) =>
        {
            var userId = EndpointHelpers.GetUserId(httpContext.User);
            if (!userId.HasValue) return Results.Unauthorized();

            var version = await db.GameVersions
                .Include(v => v.Game).ThenInclude(g => g.DeveloperProfile)
                .Include(v => v.ManifestRecord)
                .Include(v => v.Builds).ThenInclude(b => b.Files)
                .FirstOrDefaultAsync(v => v.Id == versionId, ct);

            if (version is null)
            {
                return Results.NotFound(ApiEnvelope<GameVersionDto?>.Fail("Version introuvable."));
            }

            var isOwner = version.Game.DeveloperProfile.UserId == userId.Value &&
                          await EndpointHelpers.HasPermissionAsync(httpContext.User, tokenService, PermissionKeys.GamesManageOwn, ct);
            var isAdmin = await EndpointHelpers.HasPermissionAsync(httpContext.User, tokenService, PermissionKeys.AdminAccess, ct);
            if (!isOwner && !isAdmin)
            {
                return Results.Json(
                    ApiEnvelope<GameVersionDto?>.Fail("Soumission non autorisée."),
                    statusCode: StatusCodes.Status403Forbidden);
            }

            // Auto-build manifest from uploaded builds if none was explicitly supplied yet
            if (version.ManifestRecord is null)
            {
                if (version.Builds.Count == 0)
                {
                    return Results.BadRequest(ApiEnvelope<GameVersionDto?>.Fail(
                        "Veuillez téléverser au moins une archive de build (.zip) ou fournir un game.manifest.json valide avant soumission."));
                }

                var generatedManifest = SynthesizeManifestFromVersion(version.Game, version);
                var rawJson = JsonSerializer.Serialize(generatedManifest, new JsonSerializerOptions { WriteIndented = true });
                var check = ManifestSecurityValidator.ParseAndValidateJson(rawJson, out _);
                if (!check.IsValid)
                {
                    return Results.BadRequest(ApiEnvelope<GameVersionDto?>.Fail(
                        "Validation de sécurité du manifeste échouée.",
                        check.Errors.ToArray()));
                }

                var rec = new GameManifestRecord
                {
                    Id = Guid.NewGuid(),
                    VersionId = version.Id,
                    ManifestVersion = 1,
                    RawJson = rawJson,
                    ChecksumSha256 = ManifestSecurityValidator.ComputeUtf8Sha256Hex(rawJson),
                    IsValid = true,
                    ValidatedAt = DateTimeOffset.UtcNow
                };
                db.GameManifestRecords.Add(rec);
                version.ManifestRecord = rec;
            }
            else
            {
                var check = ManifestSecurityValidator.ParseAndValidateJson(version.ManifestRecord.RawJson, out _);
                if (!check.IsValid)
                {
                    return Results.BadRequest(ApiEnvelope<GameVersionDto?>.Fail(
                        "Le manifeste contient des violations de sécurité.",
                        check.Errors.ToArray()));
                }
            }

            // Règle stricte : passe à PendingReview, JAMAIS à Published automatiquement !
            version.Status = PublicationStatuses.PendingReview;
            version.SubmittedAt = DateTimeOffset.UtcNow;
            if (version.Game.Status != PublicationStatuses.Published)
            {
                version.Game.Status = PublicationStatuses.PendingReview;
            }
            version.Game.UpdatedAt = DateTimeOffset.UtcNow;

            await db.SaveChangesAsync(ct);

            await broadcaster.BroadcastPublicationStatusChangedAsync(
                version.GameId, version.Id, version.Status,
                $"La version v{version.VersionNumber} de '{version.Game.Title}' est en attente de revue modérateur.", ct);

            await auditService.LogAsync(userId, EndpointHelpers.GetUserName(httpContext.User),
                "version.submitted", "GameVersion", version.Id.ToString(),
                $"Soumission à la modération de '{version.Game.Title}' v{version.VersionNumber} (PendingReview).",
                EndpointHelpers.GetClientIp(httpContext), ct);

            return Results.Ok(ApiEnvelope<GameVersionDto>.Ok(
                EndpointHelpers.MapVersionDto(version, version.Game.Slug),
                "Version soumise à l'équipe de modération (PendingReview)."));
        }).RequireAuthorization();

        versions.MapPost("/{versionId:guid}/publish", async (
            Guid versionId,
            HttpContext httpContext,
            GameLauncherDbContext db,
            ITokenSessionService tokenService,
            INotificationBroadcaster broadcaster,
            IAuditService auditService,
            CancellationToken ct) =>
        {
            var userId = EndpointHelpers.GetUserId(httpContext.User);
            if (!userId.HasValue) return Results.Unauthorized();

            var version = await db.GameVersions
                .Include(v => v.Game).ThenInclude(g => g.DeveloperProfile)
                .Include(v => v.ManifestRecord)
                .Include(v => v.Builds)
                .FirstOrDefaultAsync(v => v.Id == versionId, ct);

            if (version is null)
            {
                return Results.NotFound(ApiEnvelope<GameVersionDto?>.Fail("Version introuvable."));
            }

            var canApprove = await EndpointHelpers.HasPermissionAsync(httpContext.User, tokenService, PermissionKeys.ModerationReviewPublications, ct) ||
                             await EndpointHelpers.HasPermissionAsync(httpContext.User, tokenService, PermissionKeys.AdminAccess, ct);
            var isOwnerWithApprovedVersion = version.Game.DeveloperProfile.UserId == userId.Value &&
                                             version.Status == PublicationStatuses.Approved;

            if (!canApprove && !isOwnerWithApprovedVersion)
            {
                return Results.Json(
                    ApiEnvelope<GameVersionDto?>.Fail("Publication refusée : toute version développeur doit d'abord être approuvée par un modérateur ou administrateur."),
                    statusCode: StatusCodes.Status403Forbidden);
            }

            var now = DateTimeOffset.UtcNow;
            version.Status = PublicationStatuses.Published;
            version.PublishedAt = now;
            version.Game.Status = PublicationStatuses.Published;
            version.Game.CurrentVersion = version.VersionNumber;
            version.Game.PublishedAt ??= now;
            version.Game.TotalSizeBytes = version.Builds.Sum(b => b.SizeBytes);
            version.Game.UpdatedAt = now;

            await db.SaveChangesAsync(ct);

            await broadcaster.BroadcastPublicationStatusChangedAsync(
                version.GameId, version.Id, PublicationStatuses.Published,
                $"'{version.Game.Title}' v{version.VersionNumber} est désormais publié !", ct);
            await broadcaster.BroadcastCatalogUpdatedAsync(version.GameId, "published", ct);

            await auditService.LogAsync(userId, EndpointHelpers.GetUserName(httpContext.User),
                "version.published", "GameVersion", version.Id.ToString(),
                $"Publication officielle de '{version.Game.Title}' v{version.VersionNumber}.",
                EndpointHelpers.GetClientIp(httpContext), ct);

            return Results.Ok(ApiEnvelope<GameVersionDto>.Ok(
                EndpointHelpers.MapVersionDto(version, version.Game.Slug),
                "Version publiée dans le catalogue."));
        }).RequireAuthorization();

        var builds = app.MapGroup("/api/builds");

        builds.MapGet("/version/{versionId:guid}", async (
            Guid versionId,
            GameLauncherDbContext db,
            CancellationToken ct) =>
        {
            var version = await db.GameVersions
                .AsNoTracking()
                .Include(v => v.Game)
                .Include(v => v.Builds)
                .FirstOrDefaultAsync(v => v.Id == versionId, ct);

            if (version is null)
            {
                return Results.NotFound(ApiEnvelope<IReadOnlyList<GameBuildDto>?>.Fail("Version introuvable."));
            }

            var list = version.Builds
                .OrderBy(b => b.Platform)
                .Select(b => EndpointHelpers.MapBuildDto(b, version.Game.Slug))
                .ToList();

            return Results.Ok(ApiEnvelope<IReadOnlyList<GameBuildDto>>.Ok(list));
        }).AllowAnonymous();

        builds.MapPost("/version/{versionId:guid}/upload", async (
            Guid versionId,
            HttpRequest request,
            HttpContext httpContext,
            GameLauncherDbContext db,
            ITokenSessionService tokenService,
            IObjectStorageService storage,
            IAuditService auditService,
            CancellationToken ct) =>
        {
            var userId = EndpointHelpers.GetUserId(httpContext.User);
            if (!userId.HasValue) return Results.Unauthorized();

            var version = await db.GameVersions
                .Include(v => v.Game).ThenInclude(g => g.DeveloperProfile)
                .Include(v => v.ManifestRecord)
                .Include(v => v.Builds).ThenInclude(b => b.Files)
                .FirstOrDefaultAsync(v => v.Id == versionId, ct);

            if (version is null)
            {
                return Results.NotFound(ApiEnvelope<GameBuildDto?>.Fail("Version introuvable."));
            }

            var isOwner = version.Game.DeveloperProfile.UserId == userId.Value;
            var isAdmin = await EndpointHelpers.HasPermissionAsync(httpContext.User, tokenService, PermissionKeys.AdminAccess, ct);
            if (!isOwner && !isAdmin)
            {
                return Results.Json(
                    ApiEnvelope<GameBuildDto?>.Fail("Vous n'êtes pas propriétaire de ce jeu."),
                    statusCode: StatusCodes.Status403Forbidden);
            }

            if (!request.HasFormContentType)
            {
                return Results.BadRequest(ApiEnvelope<GameBuildDto?>.Fail("Contenu multipart/form-data attendu."));
            }

            var form = await request.ReadFormAsync(ct);
            var file = form.Files.GetFile("file");
            if (file is null || file.Length <= 0)
            {
                return Results.BadRequest(ApiEnvelope<GameBuildDto?>.Fail("Archive .zip manquante ou vide."));
            }

            if (file.Length > MaxBuildArchiveBytes)
            {
                return Results.BadRequest(ApiEnvelope<GameBuildDto?>.Fail("Archive trop volumineuse (maximum 512 Mo)."));
            }

            var platform = (form["platform"].FirstOrDefault() ?? "web").Trim().ToLowerInvariant();
            var architecture = (form["architecture"].FirstOrDefault() ?? "any").Trim().ToLowerInvariant();
            var runtime = (form["runtime"].FirstOrDefault() ?? "web").Trim().ToLowerInvariant();
            var entryPoint = (form["entryPoint"].FirstOrDefault() ?? "index.html").Trim();

            if (!RuntimeConstants.SupportedPlatforms.Contains(platform))
            {
                return Results.BadRequest(ApiEnvelope<GameBuildDto?>.Fail($"Plateforme '{platform}' non supportée."));
            }

            if (!RuntimeConstants.SupportedArchitectures.Contains(architecture))
            {
                return Results.BadRequest(ApiEnvelope<GameBuildDto?>.Fail($"Architecture '{architecture}' non supportée."));
            }

            if (!RuntimeConstants.SupportedRuntimes.Contains(runtime))
            {
                return Results.BadRequest(ApiEnvelope<GameBuildDto?>.Fail($"Runtime '{runtime}' non supporté."));
            }

            if (ManifestSecurityValidator.ContainsShellMetacharacters(entryPoint))
            {
                return Results.BadRequest(ApiEnvelope<GameBuildDto?>.Fail("Point d'entrée refusé : métacaractères shell interdits."));
            }

            if (!ManifestSecurityValidator.IsSafeRelativePath(entryPoint, allowSpaces: true, out var entryReason))
            {
                return Results.BadRequest(ApiEnvelope<GameBuildDto?>.Fail($"Point d'entrée refusé : {entryReason}"));
            }

            using var archiveBuffer = new MemoryStream();
            await file.CopyToAsync(archiveBuffer, ct);
            var archiveBytes = archiveBuffer.ToArray();

            if (archiveBytes.Length < 4 || archiveBytes[0] != 0x50 || archiveBytes[1] != 0x4B)
            {
                return Results.BadRequest(ApiEnvelope<GameBuildDto?>.Fail("Format invalide : seule une archive .zip authentique (signature PK) est acceptée."));
            }

            var extractedEntries = new List<(string RelativePath, byte[] Bytes, string Sha256, string ContentType)>();
            string? embeddedManifestJson = null;

            try
            {
                using var zipStream = new MemoryStream(archiveBytes, writable: false);
                using var zip = new ZipArchive(zipStream, ZipArchiveMode.Read, leaveOpen: true);

                long totalUncompressed = 0;
                foreach (var entry in zip.Entries)
                {
                    if (string.IsNullOrEmpty(entry.Name) && entry.FullName.EndsWith('/'))
                    {
                        continue; // directory entry
                    }

                    // Anti-Zip-Slip strict check BEFORE any extraction
                    var rawEntryName = entry.FullName;
                    var slipReason = "chemin non confiné ou métacaractère interdit";
                    if (rawEntryName.Contains('\\') ||
                        rawEntryName.Contains(':') ||
                        rawEntryName.StartsWith('/') ||
                        ManifestSecurityValidator.ContainsShellMetacharacters(rawEntryName) ||
                        !ManifestSecurityValidator.IsSafeRelativePath(rawEntryName, allowSpaces: true, out slipReason))
                    {
                        return Results.BadRequest(ApiEnvelope<GameBuildDto?>.Fail(
                            $"Sécurité Anti-Zip-Slip : entrée d'archive dangereuse bloquée ('{rawEntryName}' — {slipReason})."));
                    }

                    totalUncompressed += entry.Length;
                    if (totalUncompressed > MaxUncompressedArchiveBytes)
                    {
                        return Results.BadRequest(ApiEnvelope<GameBuildDto?>.Fail(
                            "Sécurité : taille décompressée excessive détectée (protection anti-Zip-Bomb)."));
                    }

                    using var entryMs = new MemoryStream();
                    await using (var es = entry.Open())
                    {
                        await es.CopyToAsync(entryMs, ct);
                    }

                    var entryBytes = entryMs.ToArray();
                    var entrySha = Convert.ToHexString(SHA256.HashData(entryBytes)).ToLowerInvariant();

                    if (string.Equals(rawEntryName, "game.manifest.json", StringComparison.OrdinalIgnoreCase))
                    {
                        embeddedManifestJson = Encoding.UTF8.GetString(entryBytes);
                    }
                    else
                    {
                        extractedEntries.Add((
                            rawEntryName,
                            entryBytes,
                            entrySha,
                            WorkspacePathResolver.ResolveMimeType(rawEntryName)));
                    }
                }
            }
            catch (InvalidDataException)
            {
                return Results.BadRequest(ApiEnvelope<GameBuildDto?>.Fail("Archive .zip corrompue ou illisible."));
            }

            if (!extractedEntries.Any(e => string.Equals(e.RelativePath, entryPoint, StringComparison.OrdinalIgnoreCase)))
            {
                return Results.BadRequest(ApiEnvelope<GameBuildDto?>.Fail(
                    $"Le fichier point d'entrée '{entryPoint}' est introuvable à la racine/chemin déclaré de l'archive .zip."));
            }

            if (embeddedManifestJson is not null)
            {
                var manifestCheck = ManifestSecurityValidator.ParseAndValidateJson(embeddedManifestJson, out _);
                if (!manifestCheck.IsValid)
                {
                    return Results.BadRequest(ApiEnvelope<GameBuildDto?>.Fail(
                        "Le fichier game.manifest.json inclus dans l'archive est invalide.",
                        manifestCheck.Errors.ToArray()));
                }
            }

            var archiveSha256 = Convert.ToHexString(SHA256.HashData(archiveBytes)).ToLowerInvariant();
            var safeFileName = $"{version.Game.Slug}-{version.VersionNumber}-{platform}-{architecture}.zip";
            var storageKey = $"builds/{version.Game.Slug}/{version.VersionNumber}/{platform}-{architecture}/{safeFileName}";

            await using (var uploadStream = new MemoryStream(archiveBytes, writable: false))
            {
                await storage.UploadAsync(storageKey, uploadStream, "application/zip", archiveSha256, ct);
            }

            string? webPlayPrefix = null;
            if (platform == "web")
            {
                webPlayPrefix = $"web-play/{version.Game.Slug}";
                foreach (var item in extractedEntries)
                {
                    await using var verMs = new MemoryStream(item.Bytes, writable: false);
                    await storage.UploadAsync($"{webPlayPrefix}/{version.VersionNumber}/{item.RelativePath}", verMs, item.ContentType, item.Sha256, ct);

                    if (version.Status == PublicationStatuses.Published || version.Game.Versions.All(v => v.Status != PublicationStatuses.Published))
                    {
                        await using var latestMs = new MemoryStream(item.Bytes, writable: false);
                        await storage.UploadAsync($"{webPlayPrefix}/{item.RelativePath}", latestMs, item.ContentType, item.Sha256, ct);
                    }
                }
            }

            var existingBuild = version.Builds.FirstOrDefault(b =>
                b.Platform == platform && b.Architecture == architecture && b.Runtime == runtime);
            if (existingBuild is not null)
            {
                db.GameBuilds.Remove(existingBuild);
                version.Builds.Remove(existingBuild);
            }

            var newBuild = new GameBuild
            {
                Id = Guid.NewGuid(),
                VersionId = version.Id,
                Platform = platform,
                Architecture = architecture,
                Runtime = runtime,
                EntryPoint = entryPoint,
                FileName = safeFileName,
                ObjectStorageKey = storageKey,
                SizeBytes = archiveBytes.LongLength,
                Sha256 = archiveSha256,
                WebPlayPrefix = webPlayPrefix,
                SecurityScanPassed = true,
                CreatedAt = DateTimeOffset.UtcNow
            };

            foreach (var item in extractedEntries)
            {
                newBuild.Files.Add(new GameFile
                {
                    Id = Guid.NewGuid(),
                    BuildId = newBuild.Id,
                    RelativePath = item.RelativePath,
                    SizeBytes = item.Bytes.LongLength,
                    Sha256 = item.Sha256,
                    ContentType = item.ContentType,
                    ObjectStorageKey = webPlayPrefix is not null ? $"{webPlayPrefix}/{version.VersionNumber}/{item.RelativePath}" : null
                });
            }

            db.GameBuilds.Add(newBuild);
            version.Builds.Add(newBuild);

            var updatedManifest = SynthesizeManifestFromVersion(version.Game, version);
            var updatedRawJson = embeddedManifestJson ?? JsonSerializer.Serialize(updatedManifest, new JsonSerializerOptions { WriteIndented = true });

            if (version.ManifestRecord is null)
            {
                var rec = new GameManifestRecord
                {
                    Id = Guid.NewGuid(),
                    VersionId = version.Id,
                    ManifestVersion = 1,
                    RawJson = updatedRawJson,
                    ChecksumSha256 = ManifestSecurityValidator.ComputeUtf8Sha256Hex(updatedRawJson),
                    IsValid = true,
                    ValidatedAt = DateTimeOffset.UtcNow
                };
                db.GameManifestRecords.Add(rec);
            }
            else
            {
                version.ManifestRecord.RawJson = updatedRawJson;
                version.ManifestRecord.ChecksumSha256 = ManifestSecurityValidator.ComputeUtf8Sha256Hex(updatedRawJson);
                version.ManifestRecord.IsValid = true;
                version.ManifestRecord.ValidatedAt = DateTimeOffset.UtcNow;
            }

            await db.SaveChangesAsync(ct);

            await auditService.LogAsync(userId, EndpointHelpers.GetUserName(httpContext.User),
                "build.uploaded", "GameBuild", newBuild.Id.ToString(),
                $"Upload vérifié SHA-256 ({archiveSha256[..12]}…) pour '{version.Game.Title}' v{version.VersionNumber} [{platform}/{runtime}].",
                EndpointHelpers.GetClientIp(httpContext), ct);

            return Results.Ok(ApiEnvelope<GameBuildDto>.Ok(
                EndpointHelpers.MapBuildDto(newBuild, version.Game.Slug),
                "Archive de build vérifiée et stockée avec succès."));
        }).RequirePermission(PermissionKeys.BuildsUpload).DisableAntiforgery();

        // Binary streaming endpoint with HTTP Range + X-Checksum-Sha256
        builds.MapGet("/{buildId:guid}/download", async (
            Guid buildId,
            HttpContext httpContext,
            GameLauncherDbContext db,
            IObjectStorageService storage,
            CancellationToken ct) =>
        {
            var build = await db.GameBuilds
                .Include(b => b.Version).ThenInclude(v => v.Game)
                .FirstOrDefaultAsync(b => b.Id == buildId, ct);

            if (build is null)
            {
                return Results.NotFound(ApiEnvelope<object?>.Fail("Build introuvable."));
            }

            var stream = await storage.OpenSeekableReadAsync(build.ObjectStorageKey, ct);
            if (stream is null)
            {
                return Results.NotFound(ApiEnvelope<object?>.Fail("Archive introuvable dans le stockage objet."));
            }

            var rangeHeader = httpContext.Request.Headers.Range.ToString();
            if (string.IsNullOrEmpty(rangeHeader) || rangeHeader.StartsWith("bytes=0-", StringComparison.OrdinalIgnoreCase))
            {
                build.Version.Game.DownloadsCount += 1;
                await db.SaveChangesAsync(ct);
            }

            httpContext.Response.Headers["X-Checksum-Sha256"] = build.Sha256;
            httpContext.Response.Headers["Access-Control-Expose-Headers"] =
                "X-Checksum-Sha256, Content-Range, Accept-Ranges, Content-Length, Content-Disposition";

            return Results.File(
                fileStream: stream,
                contentType: "application/zip",
                fileDownloadName: build.FileName,
                enableRangeProcessing: true);
        }).AllowAnonymous();

        builds.MapGet("/{buildId:guid}/manifest", async (
            Guid buildId,
            GameLauncherDbContext db,
            CancellationToken ct) =>
        {
            var build = await db.GameBuilds
                .AsNoTracking()
                .Include(b => b.Version).ThenInclude(v => v.ManifestRecord)
                .Include(b => b.Version).ThenInclude(v => v.Game)
                .Include(b => b.Files)
                .FirstOrDefaultAsync(b => b.Id == buildId, ct);

            if (build is null)
            {
                return Results.NotFound(ApiEnvelope<GameManifest?>.Fail("Build introuvable."));
            }

            GameManifest? manifest = null;
            if (build.Version.ManifestRecord is not null)
            {
                ManifestSecurityValidator.ParseAndValidateJson(build.Version.ManifestRecord.RawJson, out manifest);
            }

            manifest ??= SynthesizeManifestFromVersion(build.Version.Game, build.Version);
            return Results.Ok(ApiEnvelope<GameManifest>.Ok(manifest));
        }).AllowAnonymous();

        // Isolated WebRuntime asset server
        builds.MapGet("/web-play/{gameSlug}/{*filePath}", async (
            string gameSlug,
            string? filePath,
            HttpContext httpContext,
            IObjectStorageService storage,
            CancellationToken ct) =>
        {
            var effectivePath = string.IsNullOrWhiteSpace(filePath) ? "index.html" : filePath.TrimStart('/');
            if (!ManifestSecurityValidator.IsSafeRelativePath(effectivePath, allowSpaces: true, out _))
            {
                return Results.BadRequest("Chemin de ressource WebRuntime refusé.");
            }

            if (!ManifestSecurityValidator.IsSafeRelativePath(gameSlug, allowSpaces: false, out _))
            {
                return Results.BadRequest("Identifiant de jeu invalide.");
            }

            var contentType = WorkspacePathResolver.ResolveMimeType(effectivePath);
            httpContext.Response.Headers["X-Content-Type-Options"] = "nosniff";

            var storageKey = $"web-play/{gameSlug}/{effectivePath}";
            var stream = await storage.OpenSeekableReadAsync(storageKey, ct);
            if (stream is not null)
            {
                return Results.File(stream, contentType, enableRangeProcessing: true);
            }

            // Fallback to sample directory if present locally
            var samplesRoot = WorkspacePathResolver.ResolveSamplesRootDirectory();
            if (samplesRoot is not null)
            {
                var gameDir = Path.Combine(samplesRoot, gameSlug);
                if (Directory.Exists(gameDir))
                {
                    var diskFile = ManifestSecurityValidator.ResolveConfinedPath(gameDir, effectivePath);
                    if (File.Exists(diskFile))
                    {
                        var fs = new FileStream(diskFile, FileMode.Open, FileAccess.Read, FileShare.Read, 65536, useAsync: true);
                        return Results.File(fs, contentType, enableRangeProcessing: true);
                    }
                }
            }

            return Results.NotFound("Ressource WebRuntime introuvable.");
        }).AllowAnonymous();

        // ==========================================
        // 4.7 /api/uploads
        // ==========================================
        var uploads = app.MapGroup("/api/uploads");

        uploads.MapPost("/image", async (
            HttpRequest request,
            HttpContext httpContext,
            IObjectStorageService storage,
            IAuditService auditService,
            CancellationToken ct) =>
        {
            if (!request.HasFormContentType)
            {
                return Results.BadRequest(ApiEnvelope<UploadImageResponseDto?>.Fail("Formulaire multipart/form-data requis."));
            }

            var form = await request.ReadFormAsync(ct);
            var file = form.Files.GetFile("file");
            if (file is null || file.Length <= 0)
            {
                return Results.BadRequest(ApiEnvelope<UploadImageResponseDto?>.Fail("Aucun fichier image fourni."));
            }

            if (file.Length > MaxImageSizeBytes)
            {
                return Results.BadRequest(ApiEnvelope<UploadImageResponseDto?>.Fail("Image trop volumineuse (taille maximale : 10 Mo)."));
            }

            var rawFolder = form["folder"].FirstOrDefault() ?? "covers";
            var safeFolder = EndpointHelpers.Slugify(rawFolder);

            using var ms = new MemoryStream();
            await file.CopyToAsync(ms, ct);
            var bytes = ms.ToArray();

            if (!EndpointHelpers.TryDetectImageMagicBytes(bytes, out var detectedMime, out var ext))
            {
                return Results.BadRequest(ApiEnvelope<UploadImageResponseDto?>.Fail(
                    "Signature binaire (magic bytes) refusée : seuls les formats PNG, JPEG et WEBP authentiques sont acceptés."));
            }

            var sha256 = Convert.ToHexString(SHA256.HashData(bytes)).ToLowerInvariant();
            var key = $"uploads/{safeFolder}/{DateTimeOffset.UtcNow:yyyyMM}/{Guid.NewGuid():N}{ext}";

            await using (var uploadStream = new MemoryStream(bytes, writable: false))
            {
                await storage.UploadAsync(key, uploadStream, detectedMime, sha256, ct);
            }

            await auditService.LogAsync(
                EndpointHelpers.GetUserId(httpContext.User),
                EndpointHelpers.GetUserName(httpContext.User),
                "upload.image",
                "Media",
                key,
                $"Upload image vérifiée ({detectedMime}, {bytes.Length} octets).",
                EndpointHelpers.GetClientIp(httpContext),
                ct);

            var dto = new UploadImageResponseDto(
                Url: $"/api/uploads/files/{key}",
                Key: key,
                Sha256: sha256,
                SizeBytes: bytes.LongLength);

            return Results.Ok(ApiEnvelope<UploadImageResponseDto>.Ok(dto, "Image téléversée avec succès."));
        }).RequireAuthorization().DisableAntiforgery();

        uploads.MapGet("/files/{*key}", async (
            string key,
            HttpContext httpContext,
            IObjectStorageService storage,
            CancellationToken ct) =>
        {
            if (!ManifestSecurityValidator.IsSafeRelativePath(key, allowSpaces: false, out _))
            {
                return Results.BadRequest("Clé de fichier invalide.");
            }

            var stream = await storage.OpenSeekableReadAsync(key, ct);
            if (stream is null)
            {
                return Results.NotFound();
            }

            httpContext.Response.Headers["X-Content-Type-Options"] = "nosniff";
            var mime = WorkspacePathResolver.ResolveMimeType(key);
            return Results.File(stream, mime, enableRangeProcessing: true);
        }).AllowAnonymous();

        // ==========================================
        // 4.8 /api/developers
        // ==========================================
        var developers = app.MapGroup("/api/developers");

        developers.MapGet("/", async (
            GameLauncherDbContext db,
            CancellationToken ct) =>
        {
            var devs = await db.DeveloperProfiles
                .AsNoTracking()
                .Include(d => d.Games)
                .OrderByDescending(d => d.IsVerified)
                .ThenBy(d => d.StudioName)
                .ToListAsync(ct);

            return Results.Ok(ApiEnvelope<IReadOnlyList<DeveloperProfileDto>>.Ok(
                devs.Select(EndpointHelpers.MapDeveloperProfileDto).ToList()));
        }).AllowAnonymous();

        developers.MapGet("/{slug}", async (
            string slug,
            HttpContext httpContext,
            GameLauncherDbContext db,
            CancellationToken ct) =>
        {
            var dev = await db.DeveloperProfiles
                .AsNoTracking()
                .Include(d => d.Games)
                .FirstOrDefaultAsync(d => d.Slug.ToLower() == slug.ToLower(), ct);

            if (dev is null)
            {
                return Results.NotFound(ApiEnvelope<DeveloperPageDto?>.Fail("Studio développeur introuvable."));
            }

            var (favoriteIds, restrictedIds) = await LoadUserCatalogContextAsync(httpContext, db, ct);
            var publishedGames = await BuildPublishedGamesQuery(db, restrictedIds)
                .Where(g => g.DeveloperProfileId == dev.Id)
                .OrderByDescending(g => g.PublishedAt ?? g.CreatedAt)
                .ToListAsync(ct);

            var page = new DeveloperPageDto(
                Profile: EndpointHelpers.MapDeveloperProfileDto(dev),
                Games: publishedGames.Select(g => EndpointHelpers.MapGameSummaryDto(g, favoriteIds)).ToList());

            return Results.Ok(ApiEnvelope<DeveloperPageDto>.Ok(page));
        }).AllowAnonymous();

        developers.MapPost("/become-developer", async (
            BecomeDeveloperRequestDto req,
            HttpContext httpContext,
            GameLauncherDbContext db,
            UserManager<ApplicationUser> userManager,
            INotificationBroadcaster broadcaster,
            IAuditService auditService,
            CancellationToken ct) =>
        {
            var userId = EndpointHelpers.GetUserId(httpContext.User);
            if (!userId.HasValue) return Results.Unauthorized();

            if (string.IsNullOrWhiteSpace(req.StudioName) || req.StudioName.Trim().Length < 2)
            {
                return Results.BadRequest(ApiEnvelope<DeveloperProfileDto?>.Fail("Le nom du studio doit contenir au moins 2 caractères."));
            }

            var user = await userManager.FindByIdAsync(userId.Value.ToString());
            if (user is null) return Results.Unauthorized();

            var devProfile = await db.DeveloperProfiles
                .Include(d => d.Games)
                .FirstOrDefaultAsync(d => d.UserId == user.Id, ct);

            if (devProfile is null)
            {
                var baseSlug = EndpointHelpers.Slugify(req.StudioName);
                var slug = baseSlug;
                var suffix = 1;
                while (await db.DeveloperProfiles.AnyAsync(d => d.Slug == slug, ct))
                {
                    slug = $"{baseSlug}-{++suffix}";
                }

                devProfile = new DeveloperProfile
                {
                    Id = Guid.NewGuid(),
                    UserId = user.Id,
                    StudioName = req.StudioName.Trim(),
                    Slug = slug,
                    Bio = req.Bio?.Trim() ?? string.Empty,
                    WebsiteUrl = req.WebsiteUrl?.Trim(),
                    IsVerified = false,
                    CreatedAt = DateTimeOffset.UtcNow
                };
                db.DeveloperProfiles.Add(devProfile);
            }
            else
            {
                devProfile.StudioName = req.StudioName.Trim();
                devProfile.Bio = req.Bio?.Trim() ?? devProfile.Bio;
                devProfile.WebsiteUrl = req.WebsiteUrl?.Trim();
            }

            if (!await userManager.IsInRoleAsync(user, RoleNames.Developer))
            {
                await userManager.AddToRoleAsync(user, RoleNames.Developer);
            }

            await db.SaveChangesAsync(ct);

            await broadcaster.NotifyUserAsync(user.Id, "System", "Portail Développeur activé",
                $"Votre studio '{devProfile.StudioName}' est actif. Vos jeux soumis passeront par la revue de modération avant publication.",
                "/developer", ct);

            await auditService.LogAsync(user.Id, user.UserName ?? "dev",
                "developer.enrolled", "DeveloperProfile", devProfile.Id.ToString(),
                $"Activation du profil studio '{devProfile.StudioName}'.",
                EndpointHelpers.GetClientIp(httpContext), ct);

            return Results.Ok(ApiEnvelope<DeveloperProfileDto>.Ok(
                EndpointHelpers.MapDeveloperProfileDto(devProfile),
                "Profil Développeur activé."));
        }).RequireAuthorization();

        developers.MapGet("/me/games", async (
            HttpContext httpContext,
            GameLauncherDbContext db,
            CancellationToken ct) =>
        {
            var userId = EndpointHelpers.GetUserId(httpContext.User);
            if (!userId.HasValue) return Results.Unauthorized();

            var devProfile = await db.DeveloperProfiles
                .AsNoTracking()
                .FirstOrDefaultAsync(d => d.UserId == userId.Value, ct);

            if (devProfile is null)
            {
                return Results.Ok(ApiEnvelope<IReadOnlyList<GameDetailDto>>.Ok([]));
            }

            var myGames = await IncludeFullGameGraph(db.Games.AsNoTracking())
                .Where(g => g.DeveloperProfileId == devProfile.Id)
                .OrderByDescending(g => g.UpdatedAt)
                .ToListAsync(ct);

            var dtos = myGames
                .Select(g => EndpointHelpers.MapGameDetailDto(g, includeUnpublishedVersions: true))
                .ToList();

            return Results.Ok(ApiEnvelope<IReadOnlyList<GameDetailDto>>.Ok(dtos));
        }).RequirePermission(PermissionKeys.DeveloperPortal);

        return app;
    }

    internal static IQueryable<Game> IncludeFullGameGraph(IQueryable<Game> source) =>
        source
            .Include(g => g.DeveloperProfile)
            .Include(g => g.CategoryLinks).ThenInclude(l => l.Category)
            .Include(g => g.Versions).ThenInclude(v => v.ManifestRecord)
            .Include(g => g.Versions).ThenInclude(v => v.Builds);

    internal static IQueryable<Game> BuildPublishedGamesQuery(
        GameLauncherDbContext db,
        ISet<Guid>? restrictedAllowedGameIds)
    {
        var q = IncludeFullGameGraph(db.Games.AsNoTracking())
            .Where(g => g.Status == PublicationStatuses.Published);

        if (restrictedAllowedGameIds is not null)
        {
            q = q.Where(g => restrictedAllowedGameIds.Contains(g.Id));
        }

        return q;
    }

    internal static async Task<(ISet<Guid>? FavoriteIds, ISet<Guid>? RestrictedAllowedIds)> LoadUserCatalogContextAsync(
        HttpContext httpContext,
        GameLauncherDbContext db,
        CancellationToken ct)
    {
        var userId = EndpointHelpers.GetUserId(httpContext.User);
        if (!userId.HasValue)
        {
            return (null, null);
        }

        var favs = await db.GameFavorites
            .AsNoTracking()
            .Where(f => f.UserId == userId.Value)
            .Select(f => f.GameId)
            .ToHashSetAsync(ct);

        var user = await db.Users
            .AsNoTracking()
            .FirstOrDefaultAsync(u => u.Id == userId.Value, ct);

        if (user?.RestrictGameAccess != true)
        {
            return (favs, null);
        }

        var allowed = await db.UserGameAccesses
            .AsNoTracking()
            .Where(a => a.UserId == userId.Value)
            .Select(a => a.GameId)
            .ToHashSetAsync(ct);

        return (favs, allowed);
    }

    internal static async Task<DeveloperProfile> EnsureDeveloperProfileAsync(
        GameLauncherDbContext db,
        Guid userId,
        string userName,
        CancellationToken ct)
    {
        var existing = await db.DeveloperProfiles.FirstOrDefaultAsync(d => d.UserId == userId, ct);
        if (existing is not null)
        {
            return existing;
        }

        var baseSlug = EndpointHelpers.Slugify($"{userName}-studio");
        var slug = baseSlug;
        var i = 1;
        while (await db.DeveloperProfiles.AnyAsync(d => d.Slug == slug, ct))
        {
            slug = $"{baseSlug}-{++i}";
        }

        var created = new DeveloperProfile
        {
            Id = Guid.NewGuid(),
            UserId = userId,
            StudioName = $"{userName} Studio",
            Slug = slug,
            Bio = "Studio créateur enregistré sur GameLauncher.",
            IsVerified = false,
            CreatedAt = DateTimeOffset.UtcNow
        };

        db.DeveloperProfiles.Add(created);
        await db.SaveChangesAsync(ct);
        return created;
    }

    internal static async Task<string> EnsureUniqueGameSlugAsync(
        GameLauncherDbContext db,
        string baseSlug,
        Guid? excludeId,
        CancellationToken ct)
    {
        var candidate = baseSlug;
        var suffix = 1;
        while (await db.Games.AnyAsync(g => g.Slug == candidate && (!excludeId.HasValue || g.Id != excludeId.Value), ct))
        {
            candidate = $"{baseSlug}-{++suffix}";
        }
        return candidate;
    }

    internal static async Task ApplyGameCategoriesAsync(
        GameLauncherDbContext db,
        Guid gameId,
        string? primaryCategory,
        IReadOnlyList<string>? categories,
        IReadOnlyList<string>? categorySlugs,
        CancellationToken ct)
    {
        var allCategories = await db.Categories.ToListAsync(ct);
        if (allCategories.Count == 0) return;

        var requested = new List<string>();
        if (!string.IsNullOrWhiteSpace(primaryCategory)) requested.Add(primaryCategory.Trim());
        if (categories is not null) requested.AddRange(categories.Where(c => !string.IsNullOrWhiteSpace(c)).Select(c => c.Trim()));
        if (categorySlugs is not null) requested.AddRange(categorySlugs.Where(c => !string.IsNullOrWhiteSpace(c)).Select(c => c.Trim()));

        var matched = new List<GameCategory>();
        foreach (var token in requested)
        {
            var found = allCategories.FirstOrDefault(c =>
                string.Equals(c.Slug, token, StringComparison.OrdinalIgnoreCase) ||
                string.Equals(c.Name, token, StringComparison.OrdinalIgnoreCase) ||
                string.Equals(c.Id.ToString(), token, StringComparison.OrdinalIgnoreCase));

            if (found is not null && matched.All(m => m.Id != found.Id))
            {
                matched.Add(found);
            }
        }

        if (matched.Count == 0)
        {
            matched.Add(allCategories[0]);
        }

        for (var idx = 0; idx < matched.Count; idx++)
        {
            db.GameCategoryLinks.Add(new GameCategoryLink
            {
                GameId = gameId,
                CategoryId = matched[idx].Id,
                IsPrimary = idx == 0
            });
        }
    }

    internal static GameManifest SynthesizeManifestFromVersion(Game game, GameVersion version)
    {
        var targets = version.Builds.Select(b => new ManifestTarget
        {
            Platform = b.Platform,
            Architecture = b.Architecture,
            Runtime = b.Runtime,
            EntryPoint = b.EntryPoint,
            ArchiveSha256 = b.Sha256,
            ArchiveSizeBytes = b.SizeBytes > 0 ? b.SizeBytes : null,
            Files = b.Files.Count > 0
                ? b.Files.Select(f => new ManifestFileEntry
                {
                    RelativePath = f.RelativePath,
                    SizeBytes = f.SizeBytes,
                    Sha256 = f.Sha256
                }).ToList()
                : null
        }).ToList();

        return new GameManifest
        {
            ManifestVersion = 1,
            GameId = game.Slug,
            Name = game.Title,
            Version = version.VersionNumber,
            Developer = game.DeveloperProfile?.StudioName ?? "Studio Indépendant",
            Description = game.ShortDescription,
            MinLauncherVersion = "1.0.0",
            Targets = targets
        };
    }
}
