using System.ComponentModel.DataAnnotations;
using GameLauncher.Application.DTOs;
using GameLauncher.Application.Interfaces;
using GameLauncher.Domain.Constants;
using GameLauncher.Domain.Entities;
using GameLauncher.Infrastructure.Persistence;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace GameLauncher.Api.Endpoints;

public static class AuthAndUsersEndpoints
{
    public const string AuthRateLimiterPolicy = "auth-policy";

    public static IEndpointRouteBuilder MapAuthUsersAndRbacEndpoints(this IEndpointRouteBuilder app)
    {
        // ==========================================
        // 4.1 /api/auth (Rate Limited)
        // ==========================================
        var auth = app.MapGroup("/api/auth").RequireRateLimiting(AuthRateLimiterPolicy);

        auth.MapPost("/register", async (
            RegisterRequestDto req,
            HttpContext httpContext,
            GameLauncherDbContext db,
            UserManager<ApplicationUser> userManager,
            ITokenSessionService tokenService,
            IAuditService auditService,
            CancellationToken ct) =>
        {
            if (string.IsNullOrWhiteSpace(req.UserName) || req.UserName.Trim().Length < 3)
            {
                return Results.BadRequest(ApiEnvelope<AuthResponseDto?>.Fail("Le nom d'utilisateur doit contenir au moins 3 caractères."));
            }

            if (string.IsNullOrWhiteSpace(req.Email) || !new EmailAddressAttribute().IsValid(req.Email))
            {
                return Results.BadRequest(ApiEnvelope<AuthResponseDto?>.Fail("L'adresse e-mail fournie est invalide."));
            }

            if (string.IsNullOrWhiteSpace(req.Password) || req.Password.Length < 8)
            {
                return Results.BadRequest(ApiEnvelope<AuthResponseDto?>.Fail("Le mot de passe doit contenir au moins 8 caractères."));
            }

            var allowRegSetting = await db.PlatformSettings.AsNoTracking()
                .FirstOrDefaultAsync(s => s.Key == "allowPublicRegistration", ct);
            if (allowRegSetting is not null && string.Equals(allowRegSetting.Value, "false", StringComparison.OrdinalIgnoreCase))
            {
                return Results.Json(
                    ApiEnvelope<AuthResponseDto?>.Fail("Les inscriptions publiques sont temporairement fermées par l'administrateur."),
                    statusCode: StatusCodes.Status403Forbidden);
            }

            var user = new ApplicationUser
            {
                Id = Guid.NewGuid(),
                UserName = req.UserName.Trim(),
                Email = req.Email.Trim().ToLowerInvariant(),
                EmailConfirmed = false,
                IsActive = true,
                CreatedAt = DateTimeOffset.UtcNow,
                LastLoginAt = DateTimeOffset.UtcNow
            };

            var createResult = await userManager.CreateAsync(user, req.Password);
            if (!createResult.Succeeded)
            {
                var errors = createResult.Errors.Select(e => e.Description).ToArray();
                return Results.BadRequest(ApiEnvelope<AuthResponseDto?>.Fail(errors.FirstOrDefault() ?? "Échec de création du compte.", errors));
            }

            await userManager.AddToRoleAsync(user, RoleNames.Member);

            db.UserProfiles.Add(new UserProfile
            {
                Id = Guid.NewGuid(),
                UserId = user.Id,
                DisplayName = !string.IsNullOrWhiteSpace(req.DisplayName) ? req.DisplayName.Trim() : user.UserName,
                UpdatedAt = DateTimeOffset.UtcNow
            });
            await db.SaveChangesAsync(ct);

            var emailToken = await userManager.GenerateEmailConfirmationTokenAsync(user);
            var ip = EndpointHelpers.GetClientIp(httpContext);
            var response = await tokenService.IssueSessionTokensAsync(
                user,
                deviceName: "Navigateur Web",
                platform: "web",
                ipAddress: ip,
                emailConfirmationTokenPreview: emailToken,
                ct: ct);

            await auditService.LogAsync(user.Id, user.UserName, "auth.register", "User", user.Id.ToString(),
                $"Inscription d'un nouveau membre '{user.UserName}'.", ip, ct);

            return Results.Ok(ApiEnvelope<AuthResponseDto>.Ok(response, "Compte créé avec succès."));
        }).AllowAnonymous();

        auth.MapPost("/login", async (
            LoginRequestDto req,
            HttpContext httpContext,
            UserManager<ApplicationUser> userManager,
            SignInManager<ApplicationUser> signInManager,
            ITokenSessionService tokenService,
            IAuditService auditService,
            CancellationToken ct) =>
        {
            if (string.IsNullOrWhiteSpace(req.Identifier) || string.IsNullOrWhiteSpace(req.Password))
            {
                return Results.BadRequest(ApiEnvelope<AuthResponseDto?>.Fail("Identifiant et mot de passe requis."));
            }

            var identifier = req.Identifier.Trim();
            var user = identifier.Contains('@')
                ? await userManager.FindByEmailAsync(identifier)
                : await userManager.FindByNameAsync(identifier);

            user ??= await userManager.Users.FirstOrDefaultAsync(
                u => u.UserName == identifier || u.Email == identifier.ToLowerInvariant(), ct);

            if (user is null)
            {
                return Results.Json(
                    ApiEnvelope<AuthResponseDto?>.Fail("Identifiants invalides."),
                    statusCode: StatusCodes.Status401Unauthorized);
            }

            if (!user.IsActive)
            {
                return Results.Json(
                    ApiEnvelope<AuthResponseDto?>.Fail("Ce compte a été désactivé par l'administration."),
                    statusCode: StatusCodes.Status403Forbidden);
            }

            var signInResult = await signInManager.CheckPasswordSignInAsync(user, req.Password, lockoutOnFailure: true);
            if (signInResult.IsLockedOut)
            {
                return Results.Json(
                    ApiEnvelope<AuthResponseDto?>.Fail("Compte temporairement verrouillé suite à 5 tentatives infructueuses."),
                    statusCode: StatusCodes.Status423Locked);
            }

            if (!signInResult.Succeeded)
            {
                return Results.Json(
                    ApiEnvelope<AuthResponseDto?>.Fail("Identifiants invalides."),
                    statusCode: StatusCodes.Status401Unauthorized);
            }

            user.LastLoginAt = DateTimeOffset.UtcNow;
            await userManager.UpdateAsync(user);

            var ip = EndpointHelpers.GetClientIp(httpContext);
            var response = await tokenService.IssueSessionTokensAsync(
                user,
                deviceName: req.DeviceName ?? "Navigateur Web",
                platform: req.Platform ?? "web",
                ipAddress: ip,
                ct: ct);

            await auditService.LogAsync(user.Id, user.UserName ?? identifier, "auth.login", "UserSession", response.SessionId,
                $"Connexion réussie ({req.Platform ?? "web"}).", ip, ct);

            return Results.Ok(ApiEnvelope<AuthResponseDto>.Ok(response));
        }).AllowAnonymous();

        auth.MapPost("/refresh", async (
            RefreshTokenRequestDto req,
            HttpContext httpContext,
            ITokenSessionService tokenService,
            CancellationToken ct) =>
        {
            var refreshed = await tokenService.RefreshSessionAsync(
                req.RefreshToken,
                EndpointHelpers.GetClientIp(httpContext),
                ct);

            if (refreshed is null)
            {
                return Results.Json(
                    ApiEnvelope<AuthResponseDto?>.Fail("Jeton de rafraîchissement invalide, expiré ou révoqué."),
                    statusCode: StatusCodes.Status401Unauthorized);
            }

            return Results.Ok(ApiEnvelope<AuthResponseDto>.Ok(refreshed));
        }).AllowAnonymous();

        auth.MapPost("/logout", async (
            LogoutRequestDto? req,
            HttpContext httpContext,
            ITokenSessionService tokenService,
            CancellationToken ct) =>
        {
            var userId = EndpointHelpers.GetUserId(httpContext.User);
            if (!userId.HasValue)
            {
                return Results.Unauthorized();
            }

            Guid? targetSessionId = Guid.TryParse(req?.SessionId, out var parsed)
                ? parsed
                : EndpointHelpers.GetSessionId(httpContext.User);

            var revoked = await tokenService.RevokeSessionAsync(userId.Value, targetSessionId, false, ct);
            return Results.Ok(ApiEnvelope<bool>.Ok(revoked));
        }).RequireAuthorization();

        auth.MapGet("/me", async (
            HttpContext httpContext,
            UserManager<ApplicationUser> userManager,
            ITokenSessionService tokenService,
            CancellationToken ct) =>
        {
            var userId = EndpointHelpers.GetUserId(httpContext.User);
            if (!userId.HasValue)
            {
                return Results.Unauthorized();
            }

            var user = await userManager.FindByIdAsync(userId.Value.ToString());
            if (user is null || !user.IsActive)
            {
                return Results.Unauthorized();
            }

            var dto = await tokenService.BuildAuthUserDtoAsync(user, ct);
            return Results.Ok(ApiEnvelope<AuthUserDto>.Ok(dto));
        }).RequireAuthorization();

        auth.MapPost("/confirm-email", async (
            ConfirmEmailRequestDto req,
            UserManager<ApplicationUser> userManager) =>
        {
            var user = await userManager.FindByIdAsync(req.UserId);
            if (user is null)
            {
                return Results.NotFound(ApiEnvelope<bool?>.Fail("Utilisateur introuvable."));
            }

            var result = await userManager.ConfirmEmailAsync(user, req.Token);
            if (!result.Succeeded)
            {
                return Results.BadRequest(ApiEnvelope<bool?>.Fail("Jeton de confirmation invalide ou expiré."));
            }

            return Results.Ok(ApiEnvelope<bool>.Ok(true, "Adresse e-mail confirmée."));
        }).AllowAnonymous();

        auth.MapPost("/forgot-password", async (
            ForgotPasswordRequestDto req,
            UserManager<ApplicationUser> userManager,
            IWebHostEnvironment env) =>
        {
            if (string.IsNullOrWhiteSpace(req.Email))
            {
                return Results.BadRequest(ApiEnvelope<ForgotPasswordResponseDto?>.Fail("Adresse e-mail requise."));
            }

            var user = await userManager.FindByEmailAsync(req.Email.Trim().ToLowerInvariant());
            string? preview = null;
            if (user is not null && user.IsActive)
            {
                var token = await userManager.GeneratePasswordResetTokenAsync(user);
                if (env.IsDevelopment())
                {
                    preview = token;
                }
            }

            return Results.Ok(ApiEnvelope<ForgotPasswordResponseDto>.Ok(
                new ForgotPasswordResponseDto(preview),
                "Si un compte actif correspond à cette adresse, les instructions ont été générées."));
        }).AllowAnonymous();

        auth.MapPost("/reset-password", async (
            ResetPasswordRequestDto req,
            UserManager<ApplicationUser> userManager,
            ITokenSessionService tokenService,
            CancellationToken ct) =>
        {
            var user = await userManager.FindByEmailAsync(req.Email.Trim().ToLowerInvariant());
            if (user is null)
            {
                return Results.BadRequest(ApiEnvelope<bool?>.Fail("Impossible de réinitialiser ce mot de passe."));
            }

            var res = await userManager.ResetPasswordAsync(user, req.Token, req.NewPassword);
            if (!res.Succeeded)
            {
                var errs = res.Errors.Select(e => e.Description).ToArray();
                return Results.BadRequest(ApiEnvelope<bool?>.Fail(errs.FirstOrDefault() ?? "Jeton ou mot de passe invalide.", errs));
            }

            await tokenService.RevokeAllUserSessionsAsync(user.Id, ct);
            return Results.Ok(ApiEnvelope<bool>.Ok(true, "Mot de passe réinitialisé avec succès."));
        }).AllowAnonymous();

        auth.MapPost("/change-password", async (
            ChangePasswordRequestDto req,
            HttpContext httpContext,
            UserManager<ApplicationUser> userManager) =>
        {
            var userId = EndpointHelpers.GetUserId(httpContext.User);
            if (!userId.HasValue) return Results.Unauthorized();

            var user = await userManager.FindByIdAsync(userId.Value.ToString());
            if (user is null) return Results.Unauthorized();

            var res = await userManager.ChangePasswordAsync(user, req.CurrentPassword, req.NewPassword);
            if (!res.Succeeded)
            {
                var errs = res.Errors.Select(e => e.Description).ToArray();
                return Results.BadRequest(ApiEnvelope<bool?>.Fail(errs.FirstOrDefault() ?? "Changement de mot de passe refusé.", errs));
            }

            return Results.Ok(ApiEnvelope<bool>.Ok(true, "Mot de passe mis à jour."));
        }).RequireAuthorization();

        auth.MapGet("/sessions", async (
            HttpContext httpContext,
            GameLauncherDbContext db,
            CancellationToken ct) =>
        {
            var userId = EndpointHelpers.GetUserId(httpContext.User);
            if (!userId.HasValue) return Results.Unauthorized();

            var currentSessionId = EndpointHelpers.GetSessionId(httpContext.User);
            var sessions = await db.UserSessions
                .AsNoTracking()
                .Where(s => s.UserId == userId.Value)
                .OrderByDescending(s => s.LastSeenAt)
                .Select(s => new UserSessionDto(
                    s.Id.ToString(),
                    s.DeviceName,
                    s.Platform,
                    s.IpAddress,
                    s.CreatedAt.ToString("O"),
                    s.LastSeenAt.ToString("O"),
                    s.ExpiresAt.ToString("O"),
                    currentSessionId.HasValue && s.Id == currentSessionId.Value,
                    s.IsRevoked))
                .ToListAsync(ct);

            return Results.Ok(ApiEnvelope<IReadOnlyList<UserSessionDto>>.Ok(sessions));
        }).RequireAuthorization();

        auth.MapDelete("/sessions/{sessionId:guid}", async (
            Guid sessionId,
            HttpContext httpContext,
            ITokenSessionService tokenService,
            IAuditService auditService,
            CancellationToken ct) =>
        {
            var userId = EndpointHelpers.GetUserId(httpContext.User);
            if (!userId.HasValue) return Results.Unauthorized();

            var revoked = await tokenService.RevokeSessionAsync(userId.Value, sessionId, false, ct);
            if (!revoked)
            {
                return Results.NotFound(ApiEnvelope<bool?>.Fail("Session introuvable."));
            }

            await auditService.LogAsync(userId, EndpointHelpers.GetUserName(httpContext.User),
                "auth.session_revoked", "UserSession", sessionId.ToString(),
                "Session utilisateur révoquée.", EndpointHelpers.GetClientIp(httpContext), ct);

            return Results.Ok(ApiEnvelope<bool>.Ok(true, "Session révoquée."));
        }).RequireAuthorization();

        // ==========================================
        // 4.2 /api/users
        // ==========================================
        var users = app.MapGroup("/api/users");

        users.MapGet("/profile/{userName}", async (
            string userName,
            GameLauncherDbContext db,
            CancellationToken ct) =>
        {
            var user = await db.Users
                .AsNoTracking()
                .Include(u => u.Profile)
                .Include(u => u.DeveloperProfile)
                .ThenInclude(dp => dp!.Games)
                .Include(u => u.UserRoles)
                .ThenInclude(ur => ur.Role)
                .FirstOrDefaultAsync(u => u.UserName != null && u.UserName.ToLower() == userName.ToLower(), ct);

            if (user is null)
            {
                return Results.NotFound(ApiEnvelope<PublicProfileDto?>.Fail("Profil utilisateur introuvable."));
            }

            var favIds = await db.GameFavorites
                .AsNoTracking()
                .Where(f => f.UserId == user.Id)
                .Select(f => f.GameId)
                .ToListAsync(ct);

            var favGamesEntities = favIds.Count > 0
                ? await db.Games
                    .AsNoTracking()
                    .Include(g => g.DeveloperProfile)
                    .Include(g => g.CategoryLinks).ThenInclude(l => l.Category)
                    .Include(g => g.Versions).ThenInclude(v => v.Builds)
                    .Where(g => favIds.Contains(g.Id) && g.Status == PublicationStatuses.Published)
                    .ToListAsync(ct)
                : [];

            var reviewsCount = await db.GameReviews.AsNoTracking().CountAsync(r => r.UserId == user.Id, ct);
            var launchesStats = await db.GameLaunchHistories
                .AsNoTracking()
                .Where(h => h.UserId == user.Id && h.Allowed)
                .GroupBy(_ => 1)
                .Select(g => new
                {
                    Count = g.Count(),
                    TotalSeconds = g.Sum(x => x.DurationSeconds)
                })
                .FirstOrDefaultAsync(ct);

            var roles = user.UserRoles.Select(ur => ur.Role.Name!).ToList();
            if (roles.Count == 0) roles.Add(RoleNames.Member);

            var dto = new PublicProfileDto(
                Id: user.Id.ToString(),
                UserName: user.UserName ?? userName,
                DisplayName: user.Profile?.DisplayName ?? user.UserName ?? userName,
                AvatarUrl: user.Profile?.AvatarUrl,
                Bio: user.Profile?.Bio,
                Roles: roles,
                JoinedAt: user.CreatedAt.ToString("O"),
                FavoriteGamesCount: favGamesEntities.Count,
                ReviewsCount: reviewsCount,
                TotalLaunchesCount: launchesStats?.Count ?? 0,
                TotalPlayTimeMinutes: Math.Max(0, (launchesStats?.TotalSeconds ?? 0) / 60),
                FavoriteGames: favGamesEntities.Select(g => EndpointHelpers.MapGameSummaryDto(g)).ToList(),
                DeveloperStudio: user.DeveloperProfile is not null
                    ? EndpointHelpers.MapDeveloperProfileDto(user.DeveloperProfile)
                    : null);

            return Results.Ok(ApiEnvelope<PublicProfileDto>.Ok(dto));
        }).AllowAnonymous();

        users.MapPut("/me/profile", async (
            UpdateProfileRequestDto req,
            HttpContext httpContext,
            GameLauncherDbContext db,
            ITokenSessionService tokenService,
            CancellationToken ct) =>
        {
            var userId = EndpointHelpers.GetUserId(httpContext.User);
            if (!userId.HasValue) return Results.Unauthorized();

            var user = await db.Users.FirstOrDefaultAsync(u => u.Id == userId.Value, ct);
            if (user is null) return Results.Unauthorized();

            var profile = await db.UserProfiles.FirstOrDefaultAsync(p => p.UserId == user.Id, ct);
            if (profile is null)
            {
                profile = new UserProfile
                {
                    Id = Guid.NewGuid(),
                    UserId = user.Id
                };
                db.UserProfiles.Add(profile);
            }

            if (!string.IsNullOrWhiteSpace(req.DisplayName))
            {
                profile.DisplayName = req.DisplayName.Trim();
            }
            profile.Bio = req.Bio?.Trim();
            profile.AvatarUrl = req.AvatarUrl?.Trim();
            profile.UpdatedAt = DateTimeOffset.UtcNow;

            await db.SaveChangesAsync(ct);

            var dto = await tokenService.BuildAuthUserDtoAsync(user, ct);
            return Results.Ok(ApiEnvelope<AuthUserDto>.Ok(dto, "Profil mis à jour."));
        }).RequireAuthorization();

        users.MapGet("/leaderboard", async (
            GameLauncherDbContext db,
            CancellationToken ct) =>
        {
            var activeUsers = await db.Users
                .AsNoTracking()
                .Where(u => u.IsActive)
                .Include(u => u.Profile)
                .Include(u => u.UserRoles).ThenInclude(ur => ur.Role)
                .ToListAsync(ct);

            var launchByUser = await db.GameLaunchHistories
                .AsNoTracking()
                .Where(h => h.UserId != null && h.Allowed)
                .GroupBy(h => h.UserId!.Value)
                .Select(g => new { UserId = g.Key, Launches = g.Count(), Seconds = g.Sum(x => x.DurationSeconds) })
                .ToDictionaryAsync(x => x.UserId, ct);

            var reviewsByUser = await db.GameReviews
                .AsNoTracking()
                .GroupBy(r => r.UserId)
                .Select(g => new { UserId = g.Key, Count = g.Count() })
                .ToDictionaryAsync(x => x.UserId, x => x.Count, ct);

            var favsByUser = await db.GameFavorites
                .AsNoTracking()
                .GroupBy(f => f.UserId)
                .Select(g => new { UserId = g.Key, Count = g.Count() })
                .ToDictionaryAsync(x => x.UserId, x => x.Count, ct);

            var rawEntries = activeUsers.Select(u =>
            {
                var launches = launchByUser.TryGetValue(u.Id, out var l) ? l.Launches : 0;
                var minutes = launchByUser.TryGetValue(u.Id, out var l2) ? l2.Seconds / 60 : 0;
                var revs = reviewsByUser.GetValueOrDefault(u.Id, 0);
                var favs = favsByUser.GetValueOrDefault(u.Id, 0);
                var score = (launches * 25) + (minutes * 2) + (revs * 40) + (favs * 10);
                var roles = u.UserRoles.Select(ur => ur.Role.Name!).ToList();
                if (roles.Count == 0) roles.Add(RoleNames.Member);

                return new
                {
                    u.Id,
                    UserName = u.UserName ?? "joueur",
                    DisplayName = u.Profile?.DisplayName ?? u.UserName ?? "Joueur",
                    u.Profile?.AvatarUrl,
                    Roles = roles,
                    Launches = launches,
                    Minutes = minutes,
                    Reviews = revs,
                    Favorites = favs,
                    Score = score
                };
            })
            .OrderByDescending(x => x.Score)
            .ThenBy(x => x.UserName)
            .Take(50)
            .ToList();

            var leaderboard = rawEntries.Select((item, idx) => new LeaderboardEntryDto(
                Rank: idx + 1,
                UserId: item.Id.ToString(),
                UserName: item.UserName,
                DisplayName: item.DisplayName,
                AvatarUrl: item.AvatarUrl,
                Roles: item.Roles,
                TotalLaunches: item.Launches,
                TotalPlayTimeMinutes: item.Minutes,
                ReviewsCount: item.Reviews,
                FavoritesCount: item.Favorites,
                Score: item.Score)).ToList();

            return Results.Ok(ApiEnvelope<IReadOnlyList<LeaderboardEntryDto>>.Ok(leaderboard));
        }).AllowAnonymous();

        // ==========================================
        // 4.3 /api/roles & /api/permissions
        // ==========================================
        var rolesGroup = app.MapGroup("/api/roles");

        rolesGroup.MapGet("/", async (
            GameLauncherDbContext db,
            CancellationToken ct) =>
        {
            var roles = await db.Roles
                .AsNoTracking()
                .Include(r => r.UserRoles)
                .Include(r => r.RolePermissions).ThenInclude(rp => rp.Permission)
                .OrderBy(r => r.Name)
                .ToListAsync(ct);

            var dtos = roles.Select(r => new RoleDto(
                Id: r.Id.ToString(),
                Name: r.Name ?? string.Empty,
                Description: r.Description,
                IsSystemRole: r.IsSystemRole,
                UsersCount: r.UserRoles.Count,
                Permissions: r.RolePermissions.Select(rp => rp.Permission.Key).OrderBy(k => k).ToList()))
                .ToList();

            return Results.Ok(ApiEnvelope<IReadOnlyList<RoleDto>>.Ok(dtos));
        }).RequirePermission(PermissionKeys.AdminAccess);

        rolesGroup.MapPut("/{roleName}/permissions", async (
            string roleName,
            UpdateRolePermissionsRequestDto req,
            HttpContext httpContext,
            GameLauncherDbContext db,
            IAuditService auditService,
            CancellationToken ct) =>
        {
            var role = await db.Roles
                .Include(r => r.RolePermissions)
                .Include(r => r.UserRoles)
                .FirstOrDefaultAsync(r => r.Name != null && r.Name.ToLower() == roleName.ToLower(), ct);

            if (role is null)
            {
                return Results.NotFound(ApiEnvelope<RoleDto?>.Fail("Rôle introuvable."));
            }

            var requestedKeys = (req.Permissions ?? []).ToHashSet(StringComparer.Ordinal);
            if (string.Equals(role.Name, RoleNames.SuperAdmin, StringComparison.OrdinalIgnoreCase))
            {
                requestedKeys.Add(PermissionKeys.RolesManage);
                requestedKeys.Add(PermissionKeys.AdminAccess);
            }

            var validPermissions = await db.Permissions
                .Where(p => requestedKeys.Contains(p.Key))
                .ToListAsync(ct);

            db.RolePermissions.RemoveRange(role.RolePermissions);
            foreach (var p in validPermissions)
            {
                db.RolePermissions.Add(new RolePermission
                {
                    RoleId = role.Id,
                    PermissionId = p.Id,
                    GrantedAt = DateTimeOffset.UtcNow
                });
            }

            await db.SaveChangesAsync(ct);

            await auditService.LogAsync(
                EndpointHelpers.GetUserId(httpContext.User),
                EndpointHelpers.GetUserName(httpContext.User),
                "rbac.role_permissions_updated",
                "Role",
                role.Name ?? roleName,
                $"Mise à jour des permissions du rôle '{role.Name}' ({validPermissions.Count} permissions).",
                EndpointHelpers.GetClientIp(httpContext),
                ct);

            var dto = new RoleDto(
                Id: role.Id.ToString(),
                Name: role.Name ?? roleName,
                Description: role.Description,
                IsSystemRole: role.IsSystemRole,
                UsersCount: role.UserRoles.Count,
                Permissions: validPermissions.Select(p => p.Key).OrderBy(k => k).ToList());

            return Results.Ok(ApiEnvelope<RoleDto>.Ok(dto, "Permissions du rôle mises à jour."));
        }).RequirePermission(PermissionKeys.RolesManage);

        var permsGroup = app.MapGroup("/api/permissions");

        permsGroup.MapGet("/", async (
            GameLauncherDbContext db,
            CancellationToken ct) =>
        {
            var perms = await db.Permissions
                .AsNoTracking()
                .OrderBy(p => p.Category)
                .ThenBy(p => p.Key)
                .Select(p => new PermissionDto(
                    p.Id.ToString(),
                    p.Key,
                    p.DisplayName,
                    p.Category,
                    p.Description))
                .ToListAsync(ct);

            return Results.Ok(ApiEnvelope<IReadOnlyList<PermissionDto>>.Ok(perms));
        }).RequirePermission(PermissionKeys.AdminAccess);

        permsGroup.MapPost("/assign-user", async (
            AssignUserPermissionsRequestDto req,
            HttpContext httpContext,
            GameLauncherDbContext db,
            IAuditService auditService,
            CancellationToken ct) =>
        {
            if (!Guid.TryParse(req.UserId, out var targetUserId))
            {
                return Results.BadRequest(ApiEnvelope<bool?>.Fail("Identifiant utilisateur invalide."));
            }

            var user = await db.Users.FirstOrDefaultAsync(u => u.Id == targetUserId, ct);
            if (user is null)
            {
                return Results.NotFound(ApiEnvelope<bool?>.Fail("Utilisateur introuvable."));
            }

            var existing = await db.UserPermissions.Where(up => up.UserId == targetUserId).ToListAsync(ct);
            db.UserPermissions.RemoveRange(existing);

            var keys = (req.Permissions ?? []).ToHashSet(StringComparer.Ordinal);
            var perms = await db.Permissions.Where(p => keys.Contains(p.Key)).ToListAsync(ct);
            foreach (var p in perms)
            {
                db.UserPermissions.Add(new UserPermission
                {
                    UserId = targetUserId,
                    PermissionId = p.Id,
                    GrantedAt = DateTimeOffset.UtcNow
                });
            }

            await db.SaveChangesAsync(ct);

            await auditService.LogAsync(
                EndpointHelpers.GetUserId(httpContext.User),
                EndpointHelpers.GetUserName(httpContext.User),
                "rbac.user_permissions_assigned",
                "User",
                targetUserId.ToString(),
                $"Attribution de {perms.Count} permissions individuelles à '{user.UserName}'.",
                EndpointHelpers.GetClientIp(httpContext),
                ct);

            return Results.Ok(ApiEnvelope<bool>.Ok(true, "Permissions utilisateur enregistrées."));
        }).RequirePermission(PermissionKeys.RolesManage);

        return app;
    }
}
