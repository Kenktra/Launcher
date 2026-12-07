using System.Security.Claims;
using System.Text;
using GameLauncher.Application.Interfaces;
using GameLauncher.Application.Plugins;
using GameLauncher.Domain.Entities;
using GameLauncher.Infrastructure.Options;
using GameLauncher.Infrastructure.Persistence;
using GameLauncher.Infrastructure.Security;
using GameLauncher.Infrastructure.Services;
using GameLauncher.Infrastructure.Storage;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.IdentityModel.Tokens;
using Runtime.Abstractions.Interfaces;

namespace GameLauncher.Infrastructure;

public static class DependencyInjection
{
    public static IServiceCollection AddGameLauncherInfrastructure(
        this IServiceCollection services,
        IConfiguration configuration)
    {
        services.Configure<JwtOptions>(configuration.GetSection(JwtOptions.SectionName));
        services.Configure<S3Options>(configuration.GetSection(S3Options.SectionName));
        services.Configure<RateLimitingOptions>(configuration.GetSection(RateLimitingOptions.SectionName));
        services.Configure<SeedingOptions>(configuration.GetSection(SeedingOptions.SectionName));

        var connectionString =
            configuration.GetConnectionString("DefaultConnection") ??
            configuration.GetConnectionString("Postgres") ??
            "Host=127.0.0.1;Port=5432;Database=gamelauncher_db;Username=gamelauncher;Password=gamelauncher_dev_local";

        services.AddDbContext<GameLauncherDbContext>(options =>
        {
            options.UseNpgsql(connectionString, npgsql =>
            {
                npgsql.MigrationsAssembly(typeof(GameLauncherDbContext).Assembly.FullName);
                npgsql.EnableRetryOnFailure(maxRetryCount: 3);
            });
        });

        services
            .AddIdentityCore<ApplicationUser>(options =>
            {
                options.User.RequireUniqueEmail = true;
                options.Password.RequiredLength = 8;
                options.Password.RequireDigit = true;
                options.Password.RequireLowercase = true;
                options.Password.RequireUppercase = true;
                options.Password.RequireNonAlphanumeric = false;

                options.Lockout.AllowedForNewUsers = true;
                options.Lockout.MaxFailedAccessAttempts = 5;
                options.Lockout.DefaultLockoutTimeSpan = TimeSpan.FromMinutes(15);
            })
            .AddRoles<ApplicationRole>()
            .AddSignInManager<SignInManager<ApplicationUser>>()
            .AddEntityFrameworkStores<GameLauncherDbContext>()
            .AddDefaultTokenProviders();

        var jwtOptions = configuration.GetSection(JwtOptions.SectionName).Get<JwtOptions>() ?? new JwtOptions();
        if (string.IsNullOrWhiteSpace(jwtOptions.SecretKey) || jwtOptions.SecretKey.Length < 32)
        {
            jwtOptions.SecretKey = "CHANGE_ME_LOCAL_DEV_ONLY_JWT_SIGNING_KEY_MIN_32_CHARS_2026";
            services.PostConfigure<JwtOptions>(o =>
            {
                if (string.IsNullOrWhiteSpace(o.SecretKey) || o.SecretKey.Length < 32)
                {
                    o.SecretKey = jwtOptions.SecretKey;
                }
            });
        }

        services
            .AddAuthentication(options =>
            {
                options.DefaultAuthenticateScheme = JwtBearerDefaults.AuthenticationScheme;
                options.DefaultChallengeScheme = JwtBearerDefaults.AuthenticationScheme;
                options.DefaultScheme = JwtBearerDefaults.AuthenticationScheme;
            })
            .AddJwtBearer(options =>
            {
                options.MapInboundClaims = false;
                options.TokenValidationParameters = new TokenValidationParameters
                {
                    ValidateIssuer = true,
                    ValidIssuer = jwtOptions.Issuer,
                    ValidateAudience = true,
                    ValidAudience = jwtOptions.Audience,
                    ValidateIssuerSigningKey = true,
                    IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtOptions.SecretKey)),
                    ValidateLifetime = true,
                    ClockSkew = TimeSpan.FromSeconds(30),
                    NameClaimType = ClaimTypes.Name,
                    RoleClaimType = ClaimTypes.Role
                };

                options.Events = new JwtBearerEvents
                {
                    OnMessageReceived = context =>
                    {
                        var accessToken = context.Request.Query["access_token"];
                        var path = context.HttpContext.Request.Path;
                        if (!string.IsNullOrEmpty(accessToken) && path.StartsWithSegments("/hubs"))
                        {
                            context.Token = accessToken;
                        }
                        return Task.CompletedTask;
                    },
                    OnTokenValidated = async context =>
                    {
                        var db = context.HttpContext.RequestServices.GetRequiredService<GameLauncherDbContext>();
                        var userIdStr = context.Principal?.FindFirstValue(ClaimTypes.NameIdentifier) ??
                                        context.Principal?.FindFirstValue("sub");

                        if (!Guid.TryParse(userIdStr, out var userId))
                        {
                            context.Fail("Identifiant utilisateur absent du jeton.");
                            return;
                        }

                        var user = await db.Users
                            .AsNoTracking()
                            .FirstOrDefaultAsync(u => u.Id == userId, context.HttpContext.RequestAborted);

                        if (user is null || !user.IsActive)
                        {
                            context.Fail("Compte utilisateur introuvable ou suspendu.");
                            return;
                        }

                        var sessionIdStr = context.Principal?.FindFirstValue(TokenSessionService.SessionIdClaimType);
                        if (Guid.TryParse(sessionIdStr, out var sessionId))
                        {
                            var session = await db.UserSessions
                                .AsNoTracking()
                                .FirstOrDefaultAsync(s => s.Id == sessionId && s.UserId == userId, context.HttpContext.RequestAborted);

                            if (session is null || session.IsRevoked || session.ExpiresAt <= DateTimeOffset.UtcNow)
                            {
                                context.Fail("Session révoquée ou expirée.");
                            }
                        }
                    }
                };
            });

        services.AddSingleton<IAuthorizationPolicyProvider, PermissionPolicyProvider>();
        services.AddScoped<IAuthorizationHandler, PermissionAuthorizationHandler>();
        services.AddAuthorization();

        services.AddSingleton<IObjectStorageService, S3ObjectStorageService>();
        services.AddScoped<ITokenSessionService, TokenSessionService>();
        services.AddScoped<IAuditService, AuditService>();
        services.AddScoped<IGameLaunchHistorySink, DbLaunchHistorySink>();

        services.AddSingleton<IIntegrationPlugin, SteamIntegrationPlugin>();
        services.AddSingleton<IIntegrationPlugin, DiscordIntegrationPlugin>();
        services.AddSingleton<IIntegrationPlugin, TelemetryStatsPlugin>();
        services.AddSingleton<IIntegrationPlugin, EngineRegistryPlugin>();

        return services;
    }
}
