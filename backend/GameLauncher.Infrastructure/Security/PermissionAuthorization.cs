using System.Security.Claims;
using GameLauncher.Application.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.Extensions.Options;

namespace GameLauncher.Infrastructure.Security;

public sealed class PermissionRequirement : IAuthorizationRequirement
{
    public const string PolicyPrefix = "Permission:";

    public string PermissionKey { get; }

    public PermissionRequirement(string permissionKey)
    {
        PermissionKey = permissionKey;
    }
}

public sealed class PermissionAuthorizationHandler : AuthorizationHandler<PermissionRequirement>
{
    private readonly ITokenSessionService _tokenSessionService;

    public PermissionAuthorizationHandler(ITokenSessionService tokenSessionService)
    {
        _tokenSessionService = tokenSessionService;
    }

    protected override async Task HandleRequirementAsync(
        AuthorizationHandlerContext context,
        PermissionRequirement requirement)
    {
        if (context.User.Identity?.IsAuthenticated != true)
        {
            return;
        }

        var userIdStr = context.User.FindFirstValue(ClaimTypes.NameIdentifier) ??
                        context.User.FindFirstValue("sub");

        if (!Guid.TryParse(userIdStr, out var userId))
        {
            return;
        }

        var effectivePermissions = await _tokenSessionService.GetEffectivePermissionsAsync(userId);
        if (effectivePermissions.Contains(requirement.PermissionKey, StringComparer.Ordinal))
        {
            context.Succeed(requirement);
        }
    }
}

public sealed class PermissionPolicyProvider : DefaultAuthorizationPolicyProvider
{
    public PermissionPolicyProvider(IOptions<AuthorizationOptions> options)
        : base(options)
    {
    }

    public override async Task<AuthorizationPolicy?> GetPolicyAsync(string policyName)
    {
        if (policyName.StartsWith(PermissionRequirement.PolicyPrefix, StringComparison.Ordinal))
        {
            var permissionKey = policyName[PermissionRequirement.PolicyPrefix.Length..];
            var policy = new AuthorizationPolicyBuilder()
                .RequireAuthenticatedUser()
                .AddRequirements(new PermissionRequirement(permissionKey))
                .Build();
            return policy;
        }

        return await base.GetPolicyAsync(policyName);
    }
}
