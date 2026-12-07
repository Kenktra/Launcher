using System.Text.Json;
using System.Threading.RateLimiting;
using GameLauncher.Api.Endpoints;
using GameLauncher.Api.Hubs;
using GameLauncher.Api.Middleware;
using GameLauncher.Api.Services;
using GameLauncher.Application.DTOs;
using GameLauncher.Application.Interfaces;
using GameLauncher.Infrastructure;
using GameLauncher.Infrastructure.Options;
using GameLauncher.Infrastructure.Seeding;
using Microsoft.AspNetCore.Http.Features;
using Microsoft.EntityFrameworkCore;
using Runtime.Abstractions.Execution;
using Runtime.Abstractions.Interfaces;
using Runtime.DotNet;
using Runtime.Godot;
using Runtime.Java;
using Runtime.Native;
using Runtime.Python;
using Runtime.Unity;
using Runtime.Web;

var builder = WebApplication.CreateBuilder(args);

const string LauncherCorsPolicy = "LauncherCorsPolicy";
const long MaxMultipartBodyBytes = 520L * 1024 * 1024; // 520 MB (> 512 MB max build archive)

if (string.IsNullOrWhiteSpace(Environment.GetEnvironmentVariable("ASPNETCORE_URLS")) &&
    string.IsNullOrWhiteSpace(builder.Configuration["urls"]))
{
    builder.WebHost.UseUrls("http://localhost:5080");
}

builder.WebHost.ConfigureKestrel(options =>
{
    options.Limits.MaxRequestBodySize = MaxMultipartBodyBytes;
});

builder.Services.Configure<FormOptions>(options =>
{
    options.MultipartBodyLengthLimit = MaxMultipartBodyBytes;
});

builder.Services.ConfigureHttpJsonOptions(options =>
{
    options.SerializerOptions.PropertyNamingPolicy = JsonNamingPolicy.CamelCase;
    options.SerializerOptions.DictionaryKeyPolicy = JsonNamingPolicy.CamelCase;
});

builder.Services
    .AddSignalR(options =>
    {
        options.EnableDetailedErrors = builder.Environment.IsDevelopment();
    })
    .AddJsonProtocol(options =>
    {
        options.PayloadSerializerOptions.PropertyNamingPolicy = JsonNamingPolicy.CamelCase;
        options.PayloadSerializerOptions.DictionaryKeyPolicy = JsonNamingPolicy.CamelCase;
    });

builder.Services.AddOpenApi();

// Infrastructure (EF Core PostgreSQL, Identity, JWT + Session Validation, RBAC Policies, S3 Storage, Audit, Plugins)
builder.Services.AddGameLauncherInfrastructure(builder.Configuration);
builder.Services.AddScoped<INotificationBroadcaster, SignalRNotificationBroadcaster>();

// 7 Universal Game Runtimes + Lifecycle Orchestrator
builder.Services.AddSingleton<IGameRuntime, WebGameRuntime>();
builder.Services.AddSingleton<IGameRuntime, NativeGameRuntime>();
builder.Services.AddSingleton<IGameRuntime, DotNetGameRuntime>();
builder.Services.AddSingleton<IGameRuntime, JavaGameRuntime>();
builder.Services.AddSingleton<IGameRuntime, PythonGameRuntime>();
builder.Services.AddSingleton<IGameRuntime, UnityGameRuntime>();
builder.Services.AddSingleton<IGameRuntime, GodotGameRuntime>();
builder.Services.AddScoped<UniversalGameRuntimeManager>();

// Rate Limiting (protects /api/auth against brute-force & credential stuffing)
var rateOptions = builder.Configuration.GetSection(RateLimitingOptions.SectionName).Get<RateLimitingOptions>()
                  ?? new RateLimitingOptions();

builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    options.OnRejected = async (context, token) =>
    {
        context.HttpContext.Response.StatusCode = StatusCodes.Status429TooManyRequests;
        context.HttpContext.Response.ContentType = "application/json; charset=utf-8";
        var payload = ApiEnvelope<object?>.Fail(
            "Limite de requêtes atteinte. Veuillez patienter quelques instants avant de réessayer.",
            "RATE_LIMIT_EXCEEDED");
        await context.HttpContext.Response.WriteAsJsonAsync(payload, cancellationToken: token);
    };

    options.AddPolicy(AuthAndUsersEndpoints.AuthRateLimiterPolicy, httpContext =>
    {
        var partitionKey = httpContext.Connection.RemoteIpAddress?.ToString() ?? "local-client";
        return RateLimitPartition.GetFixedWindowLimiter(
            partitionKey,
            _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = Math.Max(10, rateOptions.AuthPermitLimit),
                Window = TimeSpan.FromSeconds(Math.Max(1, rateOptions.AuthWindowSeconds)),
                QueueProcessingOrder = QueueProcessingOrder.OldestFirst,
                QueueLimit = 0,
                AutoReplenishment = true
            });
    });
});

// Explicit CORS for Web (Vite dev/preview) & Desktop (Tauri 2 WebView)
var configuredOrigins = builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>() ?? [];
var requiredOrigins = new[]
{
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:4173",
    "http://localhost:1420",
    "tauri://localhost",
    "http://tauri.localhost",
    "https://tauri.localhost"
};
var allowedOrigins = configuredOrigins
    .Concat(requiredOrigins)
    .Where(o => !string.IsNullOrWhiteSpace(o))
    .Select(o => o.Trim().TrimEnd('/'))
    .Distinct(StringComparer.OrdinalIgnoreCase)
    .ToArray();

builder.Services.AddCors(options =>
{
    options.AddPolicy(LauncherCorsPolicy, policy =>
    {
        policy
            .WithOrigins(allowedOrigins)
            .AllowAnyHeader()
            .AllowAnyMethod()
            .AllowCredentials()
            .WithExposedHeaders(
                "X-Checksum-Sha256",
                "Content-Disposition",
                "Accept-Ranges",
                "Content-Range");
    });
});

var app = builder.Build();

app.UseMiddleware<GlobalExceptionMiddleware>();
app.UseCors(LauncherCorsPolicy);
app.UseRateLimiter();
app.UseAuthentication();
app.UseAuthorization();

// OpenAPI v1 JSON & Interactive Explorer
app.MapOpenApi("/openapi/v1.json").AllowAnonymous();

static IResult RenderOpenApiExplorer() => Results.Content(
    """
    <!DOCTYPE html>
    <html lang="fr">
    <head>
      <meta charset="utf-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1" />
      <title>GameLauncher API — Documentation OpenAPI v1</title>
      <style>
        body { margin: 0; font-family: system-ui, sans-serif; background: #0b0f19; color: #e2e8f0; }
        header { padding: 16px 24px; border-bottom: 1px solid #1e293b; display: flex; justify-content: space-between; align-items: center; }
        a { color: #38bdf8; text-decoration: none; font-size: 13px; }
        pre { margin: 20px 24px; padding: 16px; background: #111827; border: 1px solid #1e293b; border-radius: 10px; overflow: auto; font-size: 12px; }
      </style>
    </head>
    <body>
      <header>
        <strong>GameLauncher REST &amp; SignalR API (ASP.NET Core 10)</strong>
        <a href="/openapi/v1.json" target="_blank" rel="noreferrer">Télécharger /openapi/v1.json</a>
      </header>
      <pre id="spec">Chargement du schéma OpenAPI /openapi/v1.json...</pre>
      <script>
        fetch('/openapi/v1.json')
          .then(r => r.json())
          .then(d => { document.getElementById('spec').textContent = JSON.stringify(d, null, 2); })
          .catch(e => { document.getElementById('spec').textContent = 'Erreur: ' + e; });
      </script>
    </body>
    </html>
    """,
    "text/html; charset=utf-8");

app.MapGet("/swagger", RenderOpenApiExplorer).AllowAnonymous().ExcludeFromDescription();
app.MapGet("/scalar/v1", RenderOpenApiExplorer).AllowAnonymous().ExcludeFromDescription();

app.MapGet("/api/health", () => Results.Ok(ApiEnvelope<object>.Ok(new
{
    Status = "Healthy",
    Service = "GameLauncher.Api",
    Timestamp = DateTimeOffset.UtcNow.ToString("O")
}))).AllowAnonymous();

// 16 REST API Route Groups + SignalR Realtime Hub
app.MapAuthUsersAndRbacEndpoints();
app.MapCatalogBuildsAndDevelopersEndpoints();
app.MapCommunityAndAdminEndpoints();
app.MapHub<LauncherHub>("/hubs/launcher").RequireCors(LauncherCorsPolicy);

var seedingOptions = app.Configuration.GetSection(SeedingOptions.SectionName).Get<SeedingOptions>()
                     ?? new SeedingOptions();

if (seedingOptions.RunOnStartup && !EF.IsDesignTime)
{
    await DatabaseSeeder.SeedAsync(app.Services);
}

app.Run();

public partial class Program { }
