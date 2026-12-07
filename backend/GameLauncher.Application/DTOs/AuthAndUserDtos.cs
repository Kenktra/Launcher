namespace GameLauncher.Application.DTOs;

public sealed record AuthUserDto(
    string Id,
    string UserName,
    string Email,
    bool EmailConfirmed,
    string DisplayName,
    string? AvatarUrl,
    string? Bio,
    bool IsActive,
    IReadOnlyList<string> Roles,
    IReadOnlyList<string> Permissions,
    string CreatedAt);

public sealed record AuthResponseDto(
    string AccessToken,
    string RefreshToken,
    string ExpiresAt,
    string SessionId,
    string? EmailConfirmationTokenPreview,
    AuthUserDto User);

public sealed record RegisterRequestDto(
    string UserName,
    string Email,
    string Password,
    string? DisplayName = null);

public sealed record LoginRequestDto(
    string Identifier,
    string Password,
    string? DeviceName = null,
    string? Platform = null);

public sealed record RefreshTokenRequestDto(string RefreshToken);

public sealed record LogoutRequestDto(string? SessionId = null);

public sealed record ConfirmEmailRequestDto(string UserId, string Token);

public sealed record ForgotPasswordRequestDto(string Email);

public sealed record ForgotPasswordResponseDto(string? ResetTokenPreview = null);

public sealed record ResetPasswordRequestDto(string Email, string Token, string NewPassword);

public sealed record ChangePasswordRequestDto(string CurrentPassword, string NewPassword);

public sealed record UserSessionDto(
    string Id,
    string DeviceName,
    string Platform,
    string? IpAddress,
    string CreatedAt,
    string LastSeenAt,
    string ExpiresAt,
    bool IsCurrent,
    bool IsRevoked);

public sealed record UpdateProfileRequestDto(
    string DisplayName,
    string? Bio = null,
    string? AvatarUrl = null);

public sealed record PublicProfileDto(
    string Id,
    string UserName,
    string DisplayName,
    string? AvatarUrl,
    string? Bio,
    IReadOnlyList<string> Roles,
    string JoinedAt,
    int FavoriteGamesCount,
    int ReviewsCount,
    int TotalLaunchesCount,
    int TotalPlayTimeMinutes,
    IReadOnlyList<GameSummaryDto> FavoriteGames,
    DeveloperProfileDto? DeveloperStudio);

public sealed record LeaderboardEntryDto(
    int Rank,
    string UserId,
    string UserName,
    string DisplayName,
    string? AvatarUrl,
    IReadOnlyList<string> Roles,
    int TotalLaunches,
    int TotalPlayTimeMinutes,
    int ReviewsCount,
    int FavoritesCount,
    int Score)
{
    public int TotalLaunchesCount => TotalLaunches;
    public int LaunchesCount => TotalLaunches;
    public int FavoriteGamesCount => FavoritesCount;
}

public sealed record RoleDto(
    string Id,
    string Name,
    string Description,
    bool IsSystemRole,
    int UsersCount,
    IReadOnlyList<string> Permissions)
{
    public bool IsSystem => IsSystemRole;
}

public sealed record PermissionDto(
    string Id,
    string Key,
    string DisplayName,
    string Category,
    string Description)
{
    public string Name => DisplayName;
}

public sealed record UpdateRolePermissionsRequestDto(IReadOnlyList<string> Permissions);

public sealed record AssignUserPermissionsRequestDto(string UserId, IReadOnlyList<string> Permissions);
