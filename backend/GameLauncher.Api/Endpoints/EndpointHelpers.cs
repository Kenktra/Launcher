using System.Globalization;
using System.Security.Claims;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using GameLauncher.Application.DTOs;
using GameLauncher.Application.Interfaces;
using GameLauncher.Domain.Constants;
using GameLauncher.Domain.Entities;
using GameLauncher.Infrastructure.Security;
using Runtime.Abstractions.Models;

namespace GameLauncher.Api.Endpoints;

public static partial class EndpointHelpers
{
    [GeneratedRegex(@"[^a-z0-9]+", RegexOptions.CultureInvariant)]
    private static partial Regex NonSlugCharsRegex();

    public static RouteHandlerBuilder RequirePermission(this RouteHandlerBuilder builder, string permissionKey) =>
        builder.RequireAuthorization($"{PermissionRequirement.PolicyPrefix}{permissionKey}");

    public static RouteGroupBuilder RequirePermission(this RouteGroupBuilder builder, string permissionKey) =>
        builder.RequireAuthorization($"{PermissionRequirement.PolicyPrefix}{permissionKey}");

    public static Guid? GetUserId(ClaimsPrincipal user)
    {
        var raw = user.FindFirstValue(ClaimTypes.NameIdentifier) ?? user.FindFirstValue("sub");
        return Guid.TryParse(raw, out var id) ? id : null;
    }

    public static string GetUserName(ClaimsPrincipal user) =>
        user.FindFirstValue(ClaimTypes.Name) ??
        user.FindFirstValue("unique_name") ??
        "anonymous";

    public static Guid? GetSessionId(ClaimsPrincipal user)
    {
        var raw = user.FindFirstValue(TokenSessionService.SessionIdClaimType);
        return Guid.TryParse(raw, out var id) ? id : null;
    }

    public static string? GetClientIp(HttpContext ctx) =>
        ctx.Connection.RemoteIpAddress?.ToString();

    public static async Task<bool> HasPermissionAsync(
        ClaimsPrincipal principal,
        ITokenSessionService tokenSessionService,
        string permissionKey,
        CancellationToken ct = default)
    {
        var userId = GetUserId(principal);
        if (!userId.HasValue)
        {
            return false;
        }

        var perms = await tokenSessionService.GetEffectivePermissionsAsync(userId.Value, ct);
        return perms.Contains(permissionKey, StringComparer.Ordinal);
    }

    public static string Slugify(string value)
    {
        if (string.IsNullOrWhiteSpace(value))
        {
            return $"item-{Guid.NewGuid():N}"[..12];
        }

        var normalized = value.Normalize(NormalizationForm.FormD);
        var sb = new StringBuilder(normalized.Length);
        foreach (var ch in normalized)
        {
            if (CharUnicodeInfo.GetUnicodeCategory(ch) != UnicodeCategory.NonSpacingMark)
            {
                sb.Append(char.ToLowerInvariant(ch));
            }
        }

        var slug = NonSlugCharsRegex().Replace(sb.ToString().Normalize(NormalizationForm.FormC), "-").Trim('-');
        return slug.Length >= 3 ? slug : $"{slug}-{Guid.NewGuid():N}"[..10].Trim('-');
    }

    public static bool TryDetectImageMagicBytes(
        ReadOnlySpan<byte> header,
        out string contentType,
        out string extension)
    {
        // PNG: 89 50 4E 47 0D 0A 1A 0A
        if (header.Length >= 8 &&
            header[0] == 0x89 && header[1] == 0x50 && header[2] == 0x4E && header[3] == 0x47 &&
            header[4] == 0x0D && header[5] == 0x0A && header[6] == 0x1A && header[7] == 0x0A)
        {
            contentType = "image/png";
            extension = ".png";
            return true;
        }

        // JPEG: FF D8 FF
        if (header.Length >= 3 &&
            header[0] == 0xFF && header[1] == 0xD8 && header[2] == 0xFF)
        {
            contentType = "image/jpeg";
            extension = ".jpg";
            return true;
        }

        // WEBP: RIFF .... WEBP
        if (header.Length >= 12 &&
            header[0] == (byte)'R' && header[1] == (byte)'I' && header[2] == (byte)'F' && header[3] == (byte)'F' &&
            header[8] == (byte)'W' && header[9] == (byte)'E' && header[10] == (byte)'B' && header[11] == (byte)'P')
        {
            contentType = "image/webp";
            extension = ".webp";
            return true;
        }

        contentType = string.Empty;
        extension = string.Empty;
        return false;
    }

    public static GameBuildDto MapBuildDto(GameBuild build, string gameSlug)
    {
        var isWeb = string.Equals(build.Platform, "web", StringComparison.OrdinalIgnoreCase);
        var webPlayEntryUrl = isWeb
            ? $"/api/builds/web-play/{gameSlug}/{build.EntryPoint.TrimStart('/')}"
            : null;

        return new GameBuildDto(
            Id: build.Id.ToString(),
            VersionId: build.VersionId.ToString(),
            Platform: build.Platform,
            Architecture: build.Architecture,
            Runtime: build.Runtime,
            EntryPoint: build.EntryPoint,
            FileName: build.FileName,
            SizeBytes: build.SizeBytes,
            Sha256: build.Sha256,
            DownloadUrl: $"/api/builds/{build.Id}/download",
            WebPlayEntryUrl: webPlayEntryUrl,
            CreatedAt: build.CreatedAt.ToString("O"));
    }

    public static GameVersionDto MapVersionDto(GameVersion version, string gameSlug)
    {
        GameManifest? manifest = null;
        if (version.ManifestRecord is not null && !string.IsNullOrWhiteSpace(version.ManifestRecord.RawJson))
        {
            try
            {
                manifest = JsonSerializer.Deserialize<GameManifest>(version.ManifestRecord.RawJson);
            }
            catch
            {
                manifest = null;
            }
        }

        var builds = version.Builds
            .OrderBy(b => b.Platform, StringComparer.Ordinal)
            .Select(b => MapBuildDto(b, gameSlug))
            .ToList();

        return new GameVersionDto(
            Id: version.Id.ToString(),
            GameId: version.GameId.ToString(),
            VersionNumber: version.VersionNumber,
            Changelog: version.Changelog,
            Status: version.Status,
            ModerationNotes: version.ModerationNotes,
            PublishedAt: version.PublishedAt?.ToString("O"),
            CreatedAt: version.CreatedAt.ToString("O"),
            Manifest: manifest,
            Builds: builds);
    }

    public static GameSummaryDto MapGameSummaryDto(Game game, ISet<Guid>? favoriteGameIds = null)
    {
        var orderedCategories = game.CategoryLinks
            .OrderByDescending(l => l.IsPrimary)
            .Select(l => l.Category?.Name ?? string.Empty)
            .Where(n => !string.IsNullOrWhiteSpace(n))
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToList();

        var primaryCategory = orderedCategories.FirstOrDefault() ?? "Action & Arcade";

        var relevantVersions = game.Versions
            .Where(v => v.Status == PublicationStatuses.Published)
            .ToList();

        if (relevantVersions.Count == 0)
        {
            relevantVersions = game.Versions.ToList();
        }

        var allBuilds = relevantVersions.SelectMany(v => v.Builds).ToList();
        var platforms = allBuilds
            .Select(b => b.Platform)
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToList();
        var runtimes = allBuilds
            .Select(b => b.Runtime)
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToList();

        if (platforms.Count == 0) platforms.Add("web");
        if (runtimes.Count == 0) runtimes.Add("web");

        return new GameSummaryDto(
            Id: game.Id.ToString(),
            Slug: game.Slug,
            Title: game.Title,
            ShortDescription: game.ShortDescription,
            CoverImageUrl: game.CoverImageUrl,
            BannerImageUrl: game.BannerImageUrl,
            DeveloperName: game.DeveloperProfile?.StudioName ?? "Studio Indépendant",
            DeveloperSlug: game.DeveloperProfile?.Slug ?? "indie",
            PrimaryCategory: primaryCategory,
            Categories: orderedCategories,
            ProgrammingLanguage: game.ProgrammingLanguage,
            EngineOrFramework: game.EngineOrFramework,
            CurrentVersion: game.CurrentVersion,
            TotalSizeBytes: game.TotalSizeBytes,
            PublishedAt: game.PublishedAt?.ToString("O"),
            Status: game.Status,
            SupportedPlatforms: platforms,
            SupportedRuntimes: runtimes,
            AverageRating: Math.Round(game.AverageRating, 2),
            ReviewsCount: game.ReviewsCount,
            DownloadsCount: game.DownloadsCount,
            LaunchesCount: game.LaunchesCount,
            IsDemoContent: game.IsDemoContent,
            IsFavorite: favoriteGameIds?.Contains(game.Id));
    }

    public static GameDetailDto MapGameDetailDto(
        Game game,
        bool includeUnpublishedVersions,
        ISet<Guid>? favoriteGameIds = null)
    {
        var summary = MapGameSummaryDto(game, favoriteGameIds);

        IReadOnlyList<string> gallery = [];
        if (!string.IsNullOrWhiteSpace(game.GalleryImagesJson))
        {
            try
            {
                gallery = JsonSerializer.Deserialize<List<string>>(game.GalleryImagesJson) ?? [];
            }
            catch
            {
                gallery = [];
            }
        }

        var versions = game.Versions
            .Where(v => includeUnpublishedVersions || v.Status == PublicationStatuses.Published)
            .OrderByDescending(v => v.CreatedAt)
            .Select(v => MapVersionDto(v, game.Slug))
            .ToList();

        var latestPublishedVersion = versions.FirstOrDefault(v => v.Status == PublicationStatuses.Published)
                                     ?? versions.FirstOrDefault();

        var availableTargets = (latestPublishedVersion?.Builds ?? [])
            .Select(b => new LaunchTargetDto(
                BuildId: b.Id,
                Platform: b.Platform,
                Architecture: b.Architecture,
                Runtime: b.Runtime,
                EntryPoint: b.EntryPoint,
                SizeBytes: b.SizeBytes,
                Sha256: b.Sha256,
                DownloadUrl: b.DownloadUrl))
            .ToList();

        var webBuild = (latestPublishedVersion?.Builds ?? [])
            .FirstOrDefault(b => string.Equals(b.Platform, "web", StringComparison.OrdinalIgnoreCase));

        var hasNativeTarget = availableTargets.Any(t =>
            !string.Equals(t.Platform, "web", StringComparison.OrdinalIgnoreCase));

        var launchConfig = new LaunchConfigDto(
            CanPlayInWeb: webBuild is not null,
            WebLaunchUrl: webBuild?.WebPlayEntryUrl,
            RequiresDesktopForNative: hasNativeTarget,
            AvailableTargets: availableTargets);

        return new GameDetailDto(
            Id: summary.Id,
            Slug: summary.Slug,
            Title: summary.Title,
            ShortDescription: summary.ShortDescription,
            CoverImageUrl: summary.CoverImageUrl,
            BannerImageUrl: summary.BannerImageUrl,
            DeveloperName: summary.DeveloperName,
            DeveloperSlug: summary.DeveloperSlug,
            PrimaryCategory: summary.PrimaryCategory,
            Categories: summary.Categories,
            ProgrammingLanguage: summary.ProgrammingLanguage,
            EngineOrFramework: summary.EngineOrFramework,
            CurrentVersion: summary.CurrentVersion,
            TotalSizeBytes: summary.TotalSizeBytes,
            PublishedAt: summary.PublishedAt,
            Status: summary.Status,
            SupportedPlatforms: summary.SupportedPlatforms,
            SupportedRuntimes: summary.SupportedRuntimes,
            AverageRating: summary.AverageRating,
            ReviewsCount: summary.ReviewsCount,
            DownloadsCount: summary.DownloadsCount,
            LaunchesCount: summary.LaunchesCount,
            IsDemoContent: summary.IsDemoContent,
            IsFavorite: summary.IsFavorite,
            Description: game.Description,
            GalleryImages: gallery,
            Versions: versions,
            LatestManifest: latestPublishedVersion?.Manifest,
            LaunchConfig: launchConfig);
    }

    public static DeveloperProfileDto MapDeveloperProfileDto(DeveloperProfile dev)
    {
        var publishedGames = dev.Games.Where(g => g.Status == PublicationStatuses.Published).ToList();
        return new DeveloperProfileDto(
            Id: dev.Id.ToString(),
            UserId: dev.UserId.ToString(),
            StudioName: dev.StudioName,
            Slug: dev.Slug,
            Bio: dev.Bio,
            WebsiteUrl: dev.WebsiteUrl,
            IsVerified: dev.IsVerified,
            PublishedGamesCount: publishedGames.Count,
            TotalDownloads: publishedGames.Sum(g => g.DownloadsCount));
    }
}
