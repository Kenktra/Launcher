using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using GameLauncher.Application.DTOs;
using GameLauncher.Application.Interfaces;
using GameLauncher.Domain.Constants;
using GameLauncher.Domain.Entities;
using GameLauncher.Infrastructure.Options;
using GameLauncher.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;

namespace GameLauncher.Infrastructure.Security;

public sealed class TokenSessionService : ITokenSessionService
{
    public const string SessionIdClaimType = "session_id";
    public const string PermissionClaimType = "permission";

    private readonly GameLauncherDbContext _db;
    private readonly JwtOptions _jwtOptions;

    public TokenSessionService(
        GameLauncherDbContext db,
        IOptions<JwtOptions> jwtOptions)
    {
        _db = db;
        _jwtOptions = jwtOptions.Value;
    }

    public async Task<AuthResponseDto> IssueSessionTokensAsync(
        ApplicationUser user,
        string deviceName,
        string platform,
        string? ipAddress,
        string? emailConfirmationTokenPreview = null,
        CancellationToken ct = default)
    {
        var rawRefreshToken = GenerateSecureRefreshToken();
        var refreshTokenHash = ComputeSha256Hex(rawRefreshToken);
        var now = DateTimeOffset.UtcNow;

        var session = new UserSession
        {
            Id = Guid.NewGuid(),
            UserId = user.Id,
            RefreshTokenHash = refreshTokenHash,
            DeviceName = string.IsNullOrWhiteSpace(deviceName) ? "Navigateur Web" : deviceName.Trim(),
            Platform = string.IsNullOrWhiteSpace(platform) ? "web" : platform.Trim().ToLowerInvariant(),
            IpAddress = ipAddress,
            CreatedAt = now,
            LastSeenAt = now,
            ExpiresAt = now.AddDays(Math.Max(1, _jwtOptions.RefreshTokenExpirationDays)),
            IsRevoked = false
        };

        _db.UserSessions.Add(session);
        await _db.SaveChangesAsync(ct);

        var userDto = await BuildAuthUserDtoAsync(user, ct);
        var (accessToken, accessExpiresAt) = GenerateJwtAccessToken(user, session.Id, userDto.Roles, userDto.Permissions);

        return new AuthResponseDto(
            AccessToken: accessToken,
            RefreshToken: rawRefreshToken,
            ExpiresAt: accessExpiresAt.ToString("O"),
            SessionId: session.Id.ToString(),
            EmailConfirmationTokenPreview: emailConfirmationTokenPreview,
            User: userDto);
    }

    public async Task<AuthResponseDto?> RefreshSessionAsync(
        string refreshToken,
        string? ipAddress,
        CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(refreshToken))
        {
            return null;
        }

        var tokenHash = ComputeSha256Hex(refreshToken.Trim());
        var now = DateTimeOffset.UtcNow;

        var session = await _db.UserSessions
            .Include(s => s.User)
            .FirstOrDefaultAsync(s => s.RefreshTokenHash == tokenHash, ct);

        if (session is null || session.IsRevoked || session.ExpiresAt <= now || !session.User.IsActive)
        {
            return null;
        }

        var newRawRefreshToken = GenerateSecureRefreshToken();
        session.RefreshTokenHash = ComputeSha256Hex(newRawRefreshToken);
        session.LastSeenAt = now;
        session.ExpiresAt = now.AddDays(Math.Max(1, _jwtOptions.RefreshTokenExpirationDays));
        if (!string.IsNullOrWhiteSpace(ipAddress))
        {
            session.IpAddress = ipAddress;
        }

        await _db.SaveChangesAsync(ct);

        var userDto = await BuildAuthUserDtoAsync(session.User, ct);
        var (accessToken, accessExpiresAt) = GenerateJwtAccessToken(session.User, session.Id, userDto.Roles, userDto.Permissions);

        return new AuthResponseDto(
            AccessToken: accessToken,
            RefreshToken: newRawRefreshToken,
            ExpiresAt: accessExpiresAt.ToString("O"),
            SessionId: session.Id.ToString(),
            EmailConfirmationTokenPreview: null,
            User: userDto);
    }

    public async Task<bool> RevokeSessionAsync(
        Guid userId,
        Guid? sessionId,
        bool isAdminOverride = false,
        CancellationToken ct = default)
    {
        UserSession? session;
        if (sessionId.HasValue)
        {
            session = await _db.UserSessions
                .FirstOrDefaultAsync(s => s.Id == sessionId.Value && (isAdminOverride || s.UserId == userId), ct);
        }
        else
        {
            session = await _db.UserSessions
                .Where(s => s.UserId == userId && !s.IsRevoked)
                .OrderByDescending(s => s.LastSeenAt)
                .FirstOrDefaultAsync(ct);
        }

        if (session is null)
        {
            return false;
        }

        session.IsRevoked = true;
        session.RevokedAt = DateTimeOffset.UtcNow;
        await _db.SaveChangesAsync(ct);
        return true;
    }

    public async Task RevokeAllUserSessionsAsync(Guid userId, CancellationToken ct = default)
    {
        var activeSessions = await _db.UserSessions
            .Where(s => s.UserId == userId && !s.IsRevoked)
            .ToListAsync(ct);

        if (activeSessions.Count == 0)
        {
            return;
        }

        var now = DateTimeOffset.UtcNow;
        foreach (var session in activeSessions)
        {
            session.IsRevoked = true;
            session.RevokedAt = now;
        }

        await _db.SaveChangesAsync(ct);
    }

    public async Task<AuthUserDto> BuildAuthUserDtoAsync(ApplicationUser user, CancellationToken ct = default)
    {
        var profile = await _db.UserProfiles
            .AsNoTracking()
            .FirstOrDefaultAsync(p => p.UserId == user.Id, ct);

        var roles = await _db.UserRoles
            .AsNoTracking()
            .Where(ur => ur.UserId == user.Id)
            .Join(_db.Roles.AsNoTracking(), ur => ur.RoleId, r => r.Id, (_, r) => r.Name!)
            .ToListAsync(ct);

        if (roles.Count == 0)
        {
            roles.Add(RoleNames.Member);
        }

        var permissions = await GetEffectivePermissionsAsync(user.Id, ct);

        return new AuthUserDto(
            Id: user.Id.ToString(),
            UserName: user.UserName ?? string.Empty,
            Email: user.Email ?? string.Empty,
            EmailConfirmed: user.EmailConfirmed,
            DisplayName: !string.IsNullOrWhiteSpace(profile?.DisplayName) ? profile.DisplayName : (user.UserName ?? "Joueur"),
            AvatarUrl: profile?.AvatarUrl,
            Bio: profile?.Bio,
            IsActive: user.IsActive,
            Roles: roles,
            Permissions: permissions,
            CreatedAt: user.CreatedAt.ToString("O"));
    }

    public async Task<IReadOnlyList<string>> GetEffectivePermissionsAsync(Guid userId, CancellationToken ct = default)
    {
        var roleIds = await _db.UserRoles
            .AsNoTracking()
            .Where(ur => ur.UserId == userId)
            .Select(ur => ur.RoleId)
            .ToListAsync(ct);

        var rolePermissions = roleIds.Count > 0
            ? await _db.RolePermissions
                .AsNoTracking()
                .Where(rp => roleIds.Contains(rp.RoleId))
                .Join(_db.Permissions.AsNoTracking(), rp => rp.PermissionId, p => p.Id, (_, p) => p.Key)
                .ToListAsync(ct)
            : [];

        var directPermissions = await _db.UserPermissions
            .AsNoTracking()
            .Where(up => up.UserId == userId)
            .Join(_db.Permissions.AsNoTracking(), up => up.PermissionId, p => p.Id, (_, p) => p.Key)
            .ToListAsync(ct);

        var combined = new HashSet<string>(rolePermissions, StringComparer.Ordinal);
        foreach (var dp in directPermissions)
        {
            combined.Add(dp);
        }

        if (combined.Count == 0)
        {
            combined.Add(PermissionKeys.CatalogView);
        }

        return combined.OrderBy(k => k, StringComparer.Ordinal).ToList();
    }

    private (string Token, DateTimeOffset ExpiresAt) GenerateJwtAccessToken(
        ApplicationUser user,
        Guid sessionId,
        IReadOnlyList<string> roles,
        IReadOnlyList<string> permissions)
    {
        var now = DateTimeOffset.UtcNow;
        var expiresAt = now.AddMinutes(Math.Max(5, _jwtOptions.AccessTokenExpirationMinutes));

        var keyBytes = Encoding.UTF8.GetBytes(_jwtOptions.SecretKey);
        var signingKey = new SymmetricSecurityKey(keyBytes);
        var creds = new SigningCredentials(signingKey, SecurityAlgorithms.HmacSha256);

        var claims = new List<Claim>
        {
            new(JwtRegisteredClaimNames.Sub, user.Id.ToString()),
            new(ClaimTypes.NameIdentifier, user.Id.ToString()),
            new(ClaimTypes.Name, user.UserName ?? string.Empty),
            new(JwtRegisteredClaimNames.UniqueName, user.UserName ?? string.Empty),
            new(ClaimTypes.Email, user.Email ?? string.Empty),
            new(SessionIdClaimType, sessionId.ToString()),
            new(JwtRegisteredClaimNames.Jti, Guid.NewGuid().ToString())
        };

        foreach (var role in roles)
        {
            claims.Add(new Claim(ClaimTypes.Role, role));
        }

        foreach (var perm in permissions)
        {
            claims.Add(new Claim(PermissionClaimType, perm));
        }

        var jwt = new JwtSecurityToken(
            issuer: _jwtOptions.Issuer,
            audience: _jwtOptions.Audience,
            claims: claims,
            notBefore: now.UtcDateTime,
            expires: expiresAt.UtcDateTime,
            signingCredentials: creds);

        return (new JwtSecurityTokenHandler().WriteToken(jwt), expiresAt);
    }

    public static string GenerateSecureRefreshToken()
    {
        var bytes = RandomNumberGenerator.GetBytes(48);
        return Convert.ToBase64String(bytes)
            .TrimEnd('=')
            .Replace('+', '-')
            .Replace('/', '_');
    }

    public static string ComputeSha256Hex(string input)
    {
        var hash = SHA256.HashData(Encoding.UTF8.GetBytes(input));
        return Convert.ToHexString(hash).ToLowerInvariant();
    }
}
