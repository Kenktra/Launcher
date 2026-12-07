using System.IO.Compression;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using GameLauncher.Api.Endpoints;
using GameLauncher.Application.DTOs;
using GameLauncher.Domain.Constants;
using GameLauncher.Infrastructure.Persistence;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace GameLauncher.Tests;

public sealed class TestLauncherApiFactory : WebApplicationFactory<Program>
{
    private readonly string _dbName = $"GameLauncherTestDb_{Guid.NewGuid():N}";
    private readonly string _tempStorageDir = Path.Combine(Path.GetTempPath(), $"gl_test_storage_{Guid.NewGuid():N}");

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        Directory.CreateDirectory(_tempStorageDir);

        builder.UseEnvironment("Development");
        builder.ConfigureAppConfiguration((_, config) =>
        {
            config.AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["S3:UseLocalFallback"] = "true",
                ["S3:LocalCacheDirectory"] = _tempStorageDir,
                ["RateLimiting:AuthPermitLimit"] = "500",
                ["RateLimiting:AuthWindowSeconds"] = "60",
                ["Seeding:RunOnStartup"] = "true"
            });
        });

        builder.ConfigureServices(services =>
        {
            // Remove Npgsql DbContext registrations (including EF Core 9/10 IDbContextOptionsConfiguration<T>)
            var toRemove = services
                .Where(d =>
                    d.ServiceType == typeof(DbContextOptions<GameLauncherDbContext>) ||
                    d.ServiceType == typeof(DbContextOptions) ||
                    d.ServiceType == typeof(GameLauncherDbContext) ||
                    (d.ServiceType.IsGenericType && d.ServiceType.GetGenericArguments().Contains(typeof(GameLauncherDbContext))))
                .ToList();

            foreach (var descriptor in toRemove)
            {
                services.Remove(descriptor);
            }

            services.AddDbContext<GameLauncherDbContext>(options =>
            {
                options.UseInMemoryDatabase(_dbName);
            });
        });
    }

    protected override void Dispose(bool disposing)
    {
        base.Dispose(disposing);
        if (disposing && Directory.Exists(_tempStorageDir))
        {
            try
            {
                Directory.Delete(_tempStorageDir, recursive: true);
            }
            catch
            {
                // Ignore transient file handle cleanup on Windows
            }
        }
    }
}

public sealed class ApiIntegrationTests : IClassFixture<TestLauncherApiFactory>
{
    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNameCaseInsensitive = true
    };

    private readonly TestLauncherApiFactory _factory;

    public ApiIntegrationTests(TestLauncherApiFactory factory)
    {
        _factory = factory;
    }

    private HttpClient CreateAuthenticatedClient(string accessToken)
    {
        var client = _factory.CreateClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", accessToken);
        return client;
    }

    private async Task<AuthResponseDto> LoginAsync(string identifier, string password)
    {
        using var client = _factory.CreateClient();
        var res = await client.PostAsJsonAsync("/api/auth/login", new LoginRequestDto(identifier, password, "xUnit Test", "desktop"));
        Assert.Equal(HttpStatusCode.OK, res.StatusCode);

        var env = await res.Content.ReadFromJsonAsync<ApiEnvelope<AuthResponseDto>>(JsonOptions);
        Assert.NotNull(env);
        Assert.True(env!.Success);
        return env.Data;
    }

    [Fact]
    public async Task Register_ValidNewMember_IssuesJwtAndAssignsMemberRole()
    {
        using var client = _factory.CreateClient();
        var suffix = Guid.NewGuid().ToString("N")[..8];
        var registerReq = new RegisterRequestDto(
            UserName: $"member_{suffix}",
            Email: $"member_{suffix}@gamelauncher.local",
            Password: "Member!Pass2026#",
            DisplayName: "Nouveau Joueur Test");

        var res = await client.PostAsJsonAsync("/api/auth/register", registerReq);
        Assert.Equal(HttpStatusCode.OK, res.StatusCode);

        var env = await res.Content.ReadFromJsonAsync<ApiEnvelope<AuthResponseDto>>(JsonOptions);
        Assert.NotNull(env);
        Assert.True(env!.Success);
        Assert.False(string.IsNullOrWhiteSpace(env.Data.AccessToken));
        Assert.False(string.IsNullOrWhiteSpace(env.Data.RefreshToken));
        Assert.Contains(RoleNames.Member, env.Data.User.Roles);

        using var authed = CreateAuthenticatedClient(env.Data.AccessToken);
        var meRes = await authed.GetAsync("/api/auth/me");
        Assert.Equal(HttpStatusCode.OK, meRes.StatusCode);

        var meEnv = await meRes.Content.ReadFromJsonAsync<ApiEnvelope<AuthUserDto>>(JsonOptions);
        Assert.Equal($"member_{suffix}", meEnv!.Data.UserName);
    }

    [Fact]
    public async Task Login_WithValidAndInvalidPasswords_EnforcesAuthentication()
    {
        using var client = _factory.CreateClient();

        // Seeded demo member account with valid password
        var okRes = await client.PostAsJsonAsync("/api/auth/login", new LoginRequestDto("player_one", "Player!Game2026#"));
        Assert.Equal(HttpStatusCode.OK, okRes.StatusCode);

        // Wrong password must return 401 Unauthorized
        var badRes = await client.PostAsJsonAsync("/api/auth/login", new LoginRequestDto("player_one", "WrongPassword123!"));
        Assert.Equal(HttpStatusCode.Unauthorized, badRes.StatusCode);
    }

    [Fact]
    public async Task RevokeSession_ImmediatelyInvalidatesIssuedAccessToken()
    {
        var auth = await LoginAsync("player_one", "Player!Game2026#");
        using var authed = CreateAuthenticatedClient(auth.AccessToken);

        // Verify session is active
        var sessionsRes = await authed.GetAsync("/api/auth/sessions");
        Assert.Equal(HttpStatusCode.OK, sessionsRes.StatusCode);

        // Revoke current session
        var revokeRes = await authed.DeleteAsync($"/api/auth/sessions/{auth.SessionId}");
        Assert.Equal(HttpStatusCode.OK, revokeRes.StatusCode);

        // Subsequent request with the same JWT must be rejected by OnTokenValidated (401)
        var afterRevokeMe = await authed.GetAsync("/api/auth/me");
        Assert.Equal(HttpStatusCode.Unauthorized, afterRevokeMe.StatusCode);
    }

    [Fact]
    public async Task RefreshToken_RotatesRefreshTokenAndRejectsReusedToken()
    {
        var initialAuth = await LoginAsync("player_one", "Player!Game2026#");
        using var client = _factory.CreateClient();

        var refreshRes = await client.PostAsJsonAsync("/api/auth/refresh", new RefreshTokenRequestDto(initialAuth.RefreshToken));
        Assert.Equal(HttpStatusCode.OK, refreshRes.StatusCode);

        var refreshedEnv = await refreshRes.Content.ReadFromJsonAsync<ApiEnvelope<AuthResponseDto>>(JsonOptions);
        Assert.NotNull(refreshedEnv);
        Assert.NotEqual(initialAuth.RefreshToken, refreshedEnv!.Data.RefreshToken);

        // Re-using the rotated-out refresh token must fail with 401
        var replayRes = await client.PostAsJsonAsync("/api/auth/refresh", new RefreshTokenRequestDto(initialAuth.RefreshToken));
        Assert.Equal(HttpStatusCode.Unauthorized, replayRes.StatusCode);
    }

    [Fact]
    public async Task Rbac_MemberReceives403OnAdminDashboardUsersAndPublicationApproval()
    {
        var memberAuth = await LoginAsync("player_one", "Player!Game2026#");
        using var memberClient = CreateAuthenticatedClient(memberAuth.AccessToken);

        var dashRes = await memberClient.GetAsync("/api/admin/dashboard");
        Assert.Equal(HttpStatusCode.Forbidden, dashRes.StatusCode);

        var usersRes = await memberClient.GetAsync("/api/admin/users");
        Assert.Equal(HttpStatusCode.Forbidden, usersRes.StatusCode);

        var approveRes = await memberClient.PostAsJsonAsync(
            $"/api/admin/publications/{Guid.NewGuid()}/approve",
            new ApprovePublicationRequestDto("Tentative non autorisée", true));
        Assert.Equal(HttpStatusCode.Forbidden, approveRes.StatusCode);

        var quickCreateRes = await memberClient.PostAsJsonAsync(
            "/api/admin/games/quick-create",
            new AdminQuickCreateGameRequestDto("Forbidden Game", "Should fail"));
        Assert.Equal(HttpStatusCode.Forbidden, quickCreateRes.StatusCode);
    }

    [Fact]
    public async Task DeveloperSubmission_StaysPendingReviewAndHiddenFromCatalog_UntilAdminApproves()
    {
        var devAuth = await LoginAsync("studio_nova", "Dev!Game2026#");
        var adminAuth = await LoginAsync("admin", "Admin!Game2026#");
        using var devClient = CreateAuthenticatedClient(devAuth.AccessToken);
        using var adminClient = CreateAuthenticatedClient(adminAuth.AccessToken);
        using var anonClient = _factory.CreateClient();

        var uniqueTitle = $"Starlight Odyssey {Guid.NewGuid():N}"[..26];

        // 1. Developer creates a new game -> starts strictly in Draft
        var createGameRes = await devClient.PostAsJsonAsync("/api/games", new UpsertGameRequestDto(
            Title: uniqueTitle,
            ShortDescription: "Exploration orbitale procédurale.",
            Description: "Soumission développeur soumise au workflow complet de modération.",
            CoverImageUrl: "/assets/covers/nebula-vanguard.png",
            ProgrammingLanguage: "TypeScript",
            EngineOrFramework: "HTML5 Canvas"));
        Assert.Equal(HttpStatusCode.OK, createGameRes.StatusCode);

        var createdGame = (await createGameRes.Content.ReadFromJsonAsync<ApiEnvelope<GameDetailDto>>(JsonOptions))!.Data;
        Assert.Equal(PublicationStatuses.Draft, createdGame.Status);

        // 2. Developer creates version 1.0.0 and uploads a real .zip build archive
        var createVerRes = await devClient.PostAsJsonAsync($"/api/versions/game/{createdGame.Id}",
            new CreateVersionRequestDto("1.0.0", "Build initial soumis à la revue."));
        Assert.Equal(HttpStatusCode.OK, createVerRes.StatusCode);
        var createdVer = (await createVerRes.Content.ReadFromJsonAsync<ApiEnvelope<GameVersionDto>>(JsonOptions))!.Data;

        byte[] zipBytes;
        using (var ms = new MemoryStream())
        {
            using (var zip = new ZipArchive(ms, ZipArchiveMode.Create, leaveOpen: true))
            {
                var entry = zip.CreateEntry("index.html");
                await using var es = entry.Open();
                await es.WriteAsync(Encoding.UTF8.GetBytes("<!doctype html><html><body>Starlight</body></html>"));
            }
            zipBytes = ms.ToArray();
        }

        using (var multipart = new MultipartFormDataContent())
        {
            var fileContent = new ByteArrayContent(zipBytes);
            fileContent.Headers.ContentType = new MediaTypeHeaderValue("application/zip");
            multipart.Add(fileContent, "file", "starlight-web.zip");
            multipart.Add(new StringContent("web"), "platform");
            multipart.Add(new StringContent("any"), "architecture");
            multipart.Add(new StringContent("html5"), "runtime");
            multipart.Add(new StringContent("index.html"), "entryPoint");

            var uploadRes = await devClient.PostAsync($"/api/builds/version/{createdVer.Id}/upload", multipart);
            Assert.Equal(HttpStatusCode.OK, uploadRes.StatusCode);
        }

        // 3. Developer submits version -> MUST transition to PendingReview (NEVER Published!)
        var submitRes = await devClient.PostAsync($"/api/versions/{createdVer.Id}/submit", content: null);
        Assert.Equal(HttpStatusCode.OK, submitRes.StatusCode);
        var submittedVer = (await submitRes.Content.ReadFromJsonAsync<ApiEnvelope<GameVersionDto>>(JsonOptions))!.Data;
        Assert.Equal(PublicationStatuses.PendingReview, submittedVer.Status);

        // 4. Developer trying to self-publish before approval MUST receive 403 Forbidden
        var selfPublishRes = await devClient.PostAsync($"/api/versions/{createdVer.Id}/publish", content: null);
        Assert.Equal(HttpStatusCode.Forbidden, selfPublishRes.StatusCode);

        // 5. Public catalog (/api/games) MUST NOT expose the PendingReview game
        var publicBeforeRes = await anonClient.GetFromJsonAsync<ApiEnvelope<PagedResult<GameSummaryDto>>>(
            $"/api/games?search={Uri.EscapeDataString(uniqueTitle)}", JsonOptions);
        Assert.DoesNotContain(publicBeforeRes!.Data.Items, g => g.Id == createdGame.Id);

        var detailAnonBefore = await anonClient.GetAsync($"/api/games/{createdGame.Slug}");
        Assert.Equal(HttpStatusCode.NotFound, detailAnonBefore.StatusCode);

        // 6. Admin sees it in /api/admin/publications/pending and approves it
        var pendingQueue = await adminClient.GetFromJsonAsync<ApiEnvelope<List<PendingPublicationDto>>>(
            "/api/admin/publications/pending", JsonOptions);
        Assert.Contains(pendingQueue!.Data, p => p.VersionId == createdVer.Id);

        var approveRes = await adminClient.PostAsJsonAsync(
            $"/api/admin/publications/{createdVer.Id}/approve",
            new ApprovePublicationRequestDto("Archive SHA-256 et manifeste conformes.", PublishImmediately: true));
        Assert.Equal(HttpStatusCode.OK, approveRes.StatusCode);
        var approvedVer = (await approveRes.Content.ReadFromJsonAsync<ApiEnvelope<GameVersionDto>>(JsonOptions))!.Data;
        Assert.Equal(PublicationStatuses.Published, approvedVer.Status);

        // 7. Public catalog NOW exposes the published game
        var publicAfterRes = await anonClient.GetFromJsonAsync<ApiEnvelope<PagedResult<GameSummaryDto>>>(
            $"/api/games?search={Uri.EscapeDataString(uniqueTitle)}", JsonOptions);
        Assert.Contains(publicAfterRes!.Data.Items, g => g.Id == createdGame.Id && g.Status == PublicationStatuses.Published);
    }

    [Fact]
    public async Task ModeratorRejectPublication_RequiresExplicitReasonAndSetsRejectedStatus()
    {
        var devAuth = await LoginAsync("studio_nova", "Dev!Game2026#");
        var modAuth = await LoginAsync("moderator", "Mod!Game2026#");
        using var devClient = CreateAuthenticatedClient(devAuth.AccessToken);
        using var modClient = CreateAuthenticatedClient(modAuth.AccessToken);

        var gameRes = await devClient.PostAsJsonAsync("/api/games", new UpsertGameRequestDto(
            Title: $"Rejectable Proto {Guid.NewGuid():N}"[..24],
            ShortDescription: "Prototype pour test de rejet motivé."));
        var game = (await gameRes.Content.ReadFromJsonAsync<ApiEnvelope<GameDetailDto>>(JsonOptions))!.Data;

        var validManifest = $$"""
            {
              "manifestVersion": 1,
              "gameId": "{{game.Slug}}",
              "name": "{{game.Title}}",
              "version": "0.2.0",
              "developer": "Studio Nova",
              "targets": [
                {
                  "platform": "web",
                  "runtime": "html5",
                  "entryPoint": "index.html"
                }
              ]
            }
            """;

        var verRes = await devClient.PostAsJsonAsync($"/api/versions/game/{game.Id}",
            new CreateVersionRequestDto("0.2.0", "Prototype initial", validManifest));
        var ver = (await verRes.Content.ReadFromJsonAsync<ApiEnvelope<GameVersionDto>>(JsonOptions))!.Data;

        await devClient.PostAsync($"/api/versions/{ver.Id}/submit", null);

        // Empty rejection reason must be rejected with 400 BadRequest
        var emptyReject = await modClient.PostAsJsonAsync(
            $"/api/admin/publications/{ver.Id}/reject",
            new RejectPublicationRequestDto(""));
        Assert.Equal(HttpStatusCode.BadRequest, emptyReject.StatusCode);

        // Motivated rejection succeeds and marks version Rejected
        const string reason = "Assets graphiques manquants dans l'archive Web.";
        var validReject = await modClient.PostAsJsonAsync(
            $"/api/admin/publications/{ver.Id}/reject",
            new RejectPublicationRequestDto(reason));
        Assert.Equal(HttpStatusCode.OK, validReject.StatusCode);

        var rejectedVer = (await validReject.Content.ReadFromJsonAsync<ApiEnvelope<GameVersionDto>>(JsonOptions))!.Data;
        Assert.Equal(PublicationStatuses.Rejected, rejectedVer.Status);
        Assert.Equal(reason, rejectedVer.ModerationNotes);
    }

    [Fact]
    public async Task AdminQuickCreateGame_PublishesPlayableGameImmediately()
    {
        var adminAuth = await LoginAsync("admin", "Admin!Game2026#");
        var memberAuth = await LoginAsync("player_one", "Player!Game2026#");
        using var adminClient = CreateAuthenticatedClient(adminAuth.AccessToken);
        using var memberClient = CreateAuthenticatedClient(memberAuth.AccessToken);

        var title = $"Horizon Blitz {Guid.NewGuid():N}"[..22];
        var res = await adminClient.PostAsJsonAsync("/api/admin/games/quick-create", new AdminQuickCreateGameRequestDto(
            Title: title,
            ShortDescription: "Jeu créé en quelques clics depuis l'administration.",
            CategorySlug: "action-arcade",
            ProgrammingLanguage: "TypeScript",
            EngineOrFramework: "HTML5 Canvas",
            VersionNumber: "1.0.0",
            PublishImmediately: true));

        Assert.Equal(HttpStatusCode.OK, res.StatusCode);
        var created = (await res.Content.ReadFromJsonAsync<ApiEnvelope<GameDetailDto>>(JsonOptions))!.Data;
        Assert.Equal(PublicationStatuses.Published, created.Status);
        Assert.True(created.LaunchConfig.CanPlayInWeb);

        // Member can launch the quick-created game in Web mode immediately
        var launchRes = await memberClient.PostAsJsonAsync($"/api/games/{created.Id}/launch",
            new LaunchGameRequestDto("web", "html5", "web"));
        Assert.Equal(HttpStatusCode.OK, launchRes.StatusCode);
        var launchData = (await launchRes.Content.ReadFromJsonAsync<ApiEnvelope<LaunchGameResponseDto>>(JsonOptions))!.Data;
        Assert.True(launchData.Allowed);
        Assert.Contains("/api/builds/web-play/", launchData.WebLaunchUrl);
    }

    [Fact]
    public async Task CommunityWorkflow_FavoritesReviewsCommentsAndReports_WorksEndToEnd()
    {
        var memberAuth = await LoginAsync("player_one", "Player!Game2026#");
        var adminAuth = await LoginAsync("admin", "Admin!Game2026#");
        using var memberClient = CreateAuthenticatedClient(memberAuth.AccessToken);
        using var adminClient = CreateAuthenticatedClient(adminAuth.AccessToken);

        var gamesEnv = await memberClient.GetFromJsonAsync<ApiEnvelope<PagedResult<GameSummaryDto>>>("/api/games", JsonOptions);
        var targetGame = gamesEnv!.Data.Items.First();

        // Favorite add / list / remove
        var favAdd = await memberClient.PostAsync($"/api/favorites/{targetGame.Id}", null);
        Assert.Equal(HttpStatusCode.OK, favAdd.StatusCode);

        var favList = await memberClient.GetFromJsonAsync<ApiEnvelope<List<GameSummaryDto>>>("/api/favorites", JsonOptions);
        Assert.Contains(favList!.Data, g => g.Id == targetGame.Id);

        // Review + Comment
        var revRes = await memberClient.PostAsJsonAsync($"/api/reviews/game/{targetGame.Id}",
            new CreateReviewRequestDto(5, "Super fluide", "Excellent gameplay 60 FPS."));
        Assert.Equal(HttpStatusCode.OK, revRes.StatusCode);
        var review = (await revRes.Content.ReadFromJsonAsync<ApiEnvelope<GameReviewDto>>(JsonOptions))!.Data;

        var commentRes = await memberClient.PostAsJsonAsync($"/api/reviews/{review.Id}/comments",
            new CreateReviewCommentRequestDto("Entièrement d'accord !"));
        Assert.Equal(HttpStatusCode.OK, commentRes.StatusCode);

        // Report + Admin Resolution
        var reportRes = await memberClient.PostAsJsonAsync("/api/reviews/reports",
            new CreateReportRequestDto("Review", review.Id, "Test modération", "Vérification du flux de signalement."));
        Assert.Equal(HttpStatusCode.OK, reportRes.StatusCode);
        var report = (await reportRes.Content.ReadFromJsonAsync<ApiEnvelope<ReportDto>>(JsonOptions))!.Data;

        var resolveRes = await adminClient.PutAsJsonAsync($"/api/admin/reports/{report.Id}/resolve",
            new ResolveReportRequestDto("Resolved", "Contenu vérifié conforme par l'administration."));
        Assert.Equal(HttpStatusCode.OK, resolveRes.StatusCode);
        var resolved = (await resolveRes.Content.ReadFromJsonAsync<ApiEnvelope<ReportDto>>(JsonOptions))!.Data;
        Assert.Equal("Resolved", resolved.Status);
    }

    [Fact]
    public async Task InstallationsAndAdminGovernance_SyncCheckUpdatesUsersStorageAndSettings_WorkEndToEnd()
    {
        var memberAuth = await LoginAsync("player_one", "Player!Game2026#");
        var superAdminAuth = await LoginAsync("superadmin", "Admin!Game2026#");
        using var memberClient = CreateAuthenticatedClient(memberAuth.AccessToken);
        using var adminClient = CreateAuthenticatedClient(superAdminAuth.AccessToken);

        var gamesEnv = await memberClient.GetFromJsonAsync<ApiEnvelope<PagedResult<GameSummaryDto>>>("/api/games", JsonOptions);
        var game = gamesEnv!.Data.Items.First();

        // Sync installation on older version 0.9.0 -> check-updates detects updateAvailable = true
        var syncRes = await memberClient.PostAsJsonAsync("/api/installations/sync", new SyncInstallationRequestDto(
            GameId: game.Id,
            InstalledVersion: "0.9.0",
            Platform: "windows",
            Architecture: "x64",
            Runtime: "dotnet",
            InstallPath: @"C:\Games\GameLauncher\iron-citadel",
            EntryPoint: "IronCitadel.exe",
            SizeBytes: 65536,
            Sha256: "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
            FirstLaunchConfirmed: true));
        Assert.Equal(HttpStatusCode.OK, syncRes.StatusCode);

        var updatesEnv = await memberClient.GetFromJsonAsync<ApiEnvelope<List<InstallationUpdateCheckDto>>>(
            "/api/installations/check-updates", JsonOptions);
        Assert.Contains(updatesEnv!.Data, u => u.GameId == game.Id && u.UpdateAvailable);

        // Admin dashboard, storage, settings & quick user creation
        var dashRes = await adminClient.GetAsync("/api/admin/dashboard");
        Assert.Equal(HttpStatusCode.OK, dashRes.StatusCode);

        var storageRes = await adminClient.GetAsync("/api/admin/storage");
        Assert.Equal(HttpStatusCode.OK, storageRes.StatusCode);

        var settingsUpdateRes = await adminClient.PutAsJsonAsync("/api/admin/settings", new
        {
            settings = new Dictionary<string, string>
            {
                ["announcementBanner"] = "Mise à jour testée via xUnit"
            }
        });
        Assert.Equal(HttpStatusCode.OK, settingsUpdateRes.StatusCode);

        var suffix = Guid.NewGuid().ToString("N")[..6];
        var createUserRes = await adminClient.PostAsJsonAsync("/api/admin/users", new AdminCreateUserRequestDto(
            UserName: $"qa_{suffix}",
            Email: $"qa_{suffix}@gamelauncher.local",
            Role: RoleNames.Moderator,
            IsActive: true));
        Assert.Equal(HttpStatusCode.OK, createUserRes.StatusCode);
        var createdUser = (await createUserRes.Content.ReadFromJsonAsync<ApiEnvelope<AdminCreateUserResponseDto>>(JsonOptions))!.Data;
        Assert.False(string.IsNullOrWhiteSpace(createdUser.GeneratedTemporaryPassword));

        var resetRes = await adminClient.PostAsync($"/api/admin/users/{createdUser.User.Id}/reset-access", null);
        Assert.Equal(HttpStatusCode.OK, resetRes.StatusCode);
    }
}
