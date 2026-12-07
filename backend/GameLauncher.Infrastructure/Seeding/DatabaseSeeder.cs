using System.IO.Compression;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using GameLauncher.Application.Interfaces;
using GameLauncher.Domain.Constants;
using GameLauncher.Domain.Entities;
using GameLauncher.Infrastructure.Persistence;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Runtime.Abstractions.Models;
using Runtime.Abstractions.Validation;

namespace GameLauncher.Infrastructure.Seeding;

public static class DatabaseSeeder
{
    private static readonly JsonSerializerOptions ManifestJsonOptions = new()
    {
        WriteIndented = true
    };

    public static async Task SeedAsync(IServiceProvider services, CancellationToken ct = default)
    {
        using var scope = services.CreateScope();
        var provider = scope.ServiceProvider;
        var logger = provider.GetRequiredService<ILoggerFactory>().CreateLogger("DatabaseSeeder");
        var db = provider.GetRequiredService<GameLauncherDbContext>();
        var roleManager = provider.GetRequiredService<RoleManager<ApplicationRole>>();
        var userManager = provider.GetRequiredService<UserManager<ApplicationUser>>();
        var storage = provider.GetRequiredService<IObjectStorageService>();

        if (db.Database.IsRelational())
        {
            await db.Database.MigrateAsync(ct);
        }
        else
        {
            await db.Database.EnsureCreatedAsync(ct);
        }

        await storage.EnsureInitializedAsync(ct);

        await SeedPermissionsAndRolesAsync(db, roleManager, ct);
        var demoUsers = await SeedDemoUsersAsync(db, userManager, ct);
        var categories = await SeedCategoriesAsync(db, ct);
        await SeedIntegrationsAndSettingsAsync(db, provider.GetServices<IIntegrationPlugin>(), ct);
        await SeedDemoGamesAndBuildsAsync(db, storage, demoUsers, categories, logger, ct);
    }

    private static async Task SeedPermissionsAndRolesAsync(
        GameLauncherDbContext db,
        RoleManager<ApplicationRole> roleManager,
        CancellationToken ct)
    {
        var existingPermissions = await db.Permissions.ToDictionaryAsync(p => p.Key, StringComparer.Ordinal, ct);
        foreach (var (key, displayName, category, description) in PermissionKeys.Definitions)
        {
            if (!existingPermissions.TryGetValue(key, out var perm))
            {
                perm = new Permission
                {
                    Id = Guid.NewGuid(),
                    Key = key,
                    DisplayName = displayName,
                    Category = category,
                    Description = description
                };
                db.Permissions.Add(perm);
                existingPermissions[key] = perm;
            }
        }

        await db.SaveChangesAsync(ct);

        var roleDescriptions = new Dictionary<string, string>(StringComparer.Ordinal)
        {
            [RoleNames.Visitor] = "Visiteur non authentifié ou en lecture seule du catalogue public.",
            [RoleNames.Member] = "Joueur inscrit : téléchargement, lancement, favoris, avis et signalements.",
            [RoleNames.Developer] = "Créateur / Studio : soumission de jeux, versions et archives de builds vérifiées.",
            [RoleNames.Moderator] = "Équipe de modération : revue des publications soumises et traitement des signalements.",
            [RoleNames.Administrator] = "Administrateur plateforme : gestion utilisateurs, catalogue, stockage et paramètres.",
            [RoleNames.SuperAdmin] = "Super-administrateur : contrôle intégral incluant la matrice RBAC des rôles."
        };

        foreach (var roleName in RoleNames.All)
        {
            var role = await roleManager.FindByNameAsync(roleName);
            if (role is null)
            {
                role = new ApplicationRole
                {
                    Id = Guid.NewGuid(),
                    Name = roleName,
                    NormalizedName = roleName.ToUpperInvariant(),
                    Description = roleDescriptions.GetValueOrDefault(roleName, roleName),
                    IsSystemRole = true,
                    CreatedAt = DateTimeOffset.UtcNow
                };
                var res = await roleManager.CreateAsync(role);
                if (!res.Succeeded)
                {
                    throw new InvalidOperationException($"Échec de création du rôle '{roleName}' : {string.Join(", ", res.Errors.Select(e => e.Description))}");
                }
            }

            var currentRolePermIds = await db.RolePermissions
                .Where(rp => rp.RoleId == role.Id)
                .Select(rp => rp.PermissionId)
                .ToHashSetAsync(ct);

            if (currentRolePermIds.Count == 0)
            {
                foreach (var permKey in PermissionKeys.GetDefaultForRole(roleName))
                {
                    if (existingPermissions.TryGetValue(permKey, out var perm) && !currentRolePermIds.Contains(perm.Id))
                    {
                        db.RolePermissions.Add(new RolePermission
                        {
                            RoleId = role.Id,
                            PermissionId = perm.Id,
                            GrantedAt = DateTimeOffset.UtcNow
                        });
                    }
                }
            }
        }

        await db.SaveChangesAsync(ct);
    }

    private static async Task<Dictionary<string, ApplicationUser>> SeedDemoUsersAsync(
        GameLauncherDbContext db,
        UserManager<ApplicationUser> userManager,
        CancellationToken ct)
    {
        var specs = new (string UserName, string Email, string Password, string Role, string DisplayName, string Bio)[]
        {
            ("superadmin", "superadmin@gamelauncher.local", "Admin!Game2026#", RoleNames.SuperAdmin,
                "Super Administrateur [DÉMO]", "Compte de démonstration SuperAdmin disposant de la gouvernance RBAC complète."),
            ("admin", "admin@gamelauncher.local", "Admin!Game2026#", RoleNames.Administrator,
                "Administrateur Système [DÉMO]", "Compte de démonstration Administrateur pour la gestion opérationnelle."),
            ("moderator", "mod@gamelauncher.local", "Mod!Game2026#", RoleNames.Moderator,
                "Modérateur Communauté [DÉMO]", "Compte de démonstration dédié à la revue des versions et aux signalements."),
            ("studio_nova", "dev@gamelauncher.local", "Dev!Game2026#", RoleNames.Developer,
                "Studio Nova [DÉMO]", "Studio indépendant de démonstration créateur des 4 jeux jouables intégrés."),
            ("player_one", "player@gamelauncher.local", "Player!Game2026#", RoleNames.Member,
                "Player One [DÉMO]", "Compte joueur de démonstration pour tester la bibliothèque, les avis et les favoris.")
        };

        var result = new Dictionary<string, ApplicationUser>(StringComparer.OrdinalIgnoreCase);

        foreach (var spec in specs)
        {
            var user = await userManager.FindByNameAsync(spec.UserName);
            if (user is null)
            {
                user = new ApplicationUser
                {
                    Id = Guid.NewGuid(),
                    UserName = spec.UserName,
                    Email = spec.Email,
                    EmailConfirmed = true,
                    IsActive = true,
                    CreatedAt = DateTimeOffset.UtcNow
                };

                var createRes = await userManager.CreateAsync(user, spec.Password);
                if (!createRes.Succeeded)
                {
                    throw new InvalidOperationException($"Impossible d'initialiser le compte démo '{spec.UserName}' : {string.Join(", ", createRes.Errors.Select(e => e.Description))}");
                }
            }

            if (!await userManager.IsInRoleAsync(user, spec.Role))
            {
                await userManager.AddToRoleAsync(user, spec.Role);
            }

            var hasProfile = await db.UserProfiles.AnyAsync(p => p.UserId == user.Id, ct);
            if (!hasProfile)
            {
                db.UserProfiles.Add(new UserProfile
                {
                    Id = Guid.NewGuid(),
                    UserId = user.Id,
                    DisplayName = spec.DisplayName,
                    Bio = spec.Bio,
                    UpdatedAt = DateTimeOffset.UtcNow
                });
            }

            result[spec.UserName] = user;
        }

        await db.SaveChangesAsync(ct);

        var devUser = result["studio_nova"];
        var devProfile = await db.DeveloperProfiles.FirstOrDefaultAsync(d => d.UserId == devUser.Id, ct);
        if (devProfile is null)
        {
            db.DeveloperProfiles.Add(new DeveloperProfile
            {
                Id = Guid.NewGuid(),
                UserId = devUser.Id,
                StudioName = "Studio Nova [DÉMO]",
                Slug = "studio-nova",
                Bio = "Studio vitrine officiel de GameLauncher produisant des jeux HTML5, WebGL et .NET 10 natifs vérifiés par SHA-256.",
                WebsiteUrl = "https://gamelauncher.local/studios/studio-nova",
                IsVerified = true,
                CreatedAt = DateTimeOffset.UtcNow
            });
            await db.SaveChangesAsync(ct);
        }

        return result;
    }

    private static async Task<Dictionary<string, GameCategory>> SeedCategoriesAsync(
        GameLauncherDbContext db,
        CancellationToken ct)
    {
        var specs = new (string Name, string Slug, string IconName, string Description, int Order)[]
        {
            ("Action & Arcade", "action-arcade", "Zap", "Action nerveuse, réflexes instantanés et combats arcade à haute intensité.", 1),
            ("Stratégie & Tactique", "strategie-tactique", "Shield", "Planification, défense de bastion et commandement tactique.", 2),
            ("Puzzle & Cyber", "puzzle-cyber", "Cpu", "Énigmes logiques, piratage systémique et défis cérébraux.", 3),
            ("Course & Vitesse", "course-vitesse", "Gauge", "Pilotage futuriste, esquive orbitale et contre-la-montre.", 4),
            ("Aventure & Sci-Fi", "aventure-scifi", "Rocket", "Exploration spatiale et univers de science-fiction immersifs.", 5),
            ("RPG & Progression", "rpg-progression", "Compass", "Quêtes évolutives, équipement et personnalisation de héros.", 6),
            ("Simulation & Sandbox", "simulation-sandbox", "Boxes", "Systèmes émergents, construction libre et expérimentation.", 7),
            ("Indé & Expérimental", "inde-experimental", "Sparkles", "Créations originales et prototypes multi-runtimes.", 8)
        };

        var map = await db.Categories.ToDictionaryAsync(c => c.Slug, StringComparer.OrdinalIgnoreCase, ct);
        foreach (var spec in specs)
        {
            if (!map.TryGetValue(spec.Slug, out var cat))
            {
                cat = new GameCategory
                {
                    Id = Guid.NewGuid(),
                    Name = spec.Name,
                    Slug = spec.Slug,
                    IconName = spec.IconName,
                    Description = spec.Description,
                    DisplayOrder = spec.Order,
                    CreatedAt = DateTimeOffset.UtcNow
                };
                db.Categories.Add(cat);
                map[spec.Slug] = cat;
            }
        }

        await db.SaveChangesAsync(ct);
        return map;
    }

    private static async Task SeedIntegrationsAndSettingsAsync(
        GameLauncherDbContext db,
        IEnumerable<IIntegrationPlugin> plugins,
        CancellationToken ct)
    {
        var existingPlugins = await db.IntegrationConfigs.ToDictionaryAsync(i => i.ProviderKey, StringComparer.OrdinalIgnoreCase, ct);
        foreach (var plugin in plugins)
        {
            if (!existingPlugins.ContainsKey(plugin.ProviderKey))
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
                    LastSyncMessage = "Initialisé lors du démarrage.",
                    UpdatedAt = DateTimeOffset.UtcNow
                });
            }
        }

        var defaultSettings = new (string Key, string Value, string Category, string Description)[]
        {
            ("platformName", "GameLauncher", "General", "Nom officiel affiché dans le portail Web et le client Desktop."),
            ("maintenanceMode", "false", "Operations", "Active le mode maintenance lecture seule pour les opérations critiques."),
            ("allowPublicRegistration", "true", "Security", "Autorise l'ouverture de nouveaux comptes Membres sans invitation."),
            ("requireModerationBeforePublish", "true", "Moderation", "Impose la validation Modérateur/Admin avant toute publication publique."),
            ("requireEmailConfirmation", "false", "Security", "Requiert la confirmation d'adresse e-mail avant le téléchargement."),
            ("maxUploadSizeMb", "512", "Storage", "Taille maximale autorisée par archive de build (.zip) en mégaoctets."),
            ("defaultInstallDirectory", @"C:\Games\GameLauncher", "Desktop", "Répertoire d'installation par défaut suggéré dans le client Desktop."),
            ("announcementBanner", "Catalogue unifié Web & Desktop actif — Builds vérifiés par empreinte SHA-256.", "General", "Bandeau d'information global.")
        };

        var existingSettings = await db.PlatformSettings.ToDictionaryAsync(s => s.Key, StringComparer.OrdinalIgnoreCase, ct);
        foreach (var s in defaultSettings)
        {
            if (!existingSettings.ContainsKey(s.Key))
            {
                db.PlatformSettings.Add(new PlatformSetting
                {
                    Id = Guid.NewGuid(),
                    Key = s.Key,
                    Value = s.Value,
                    Category = s.Category,
                    Description = s.Description,
                    UpdatedAt = DateTimeOffset.UtcNow
                });
            }
        }

        await db.SaveChangesAsync(ct);
    }

    private static async Task SeedDemoGamesAndBuildsAsync(
        GameLauncherDbContext db,
        IObjectStorageService storage,
        Dictionary<string, ApplicationUser> demoUsers,
        Dictionary<string, GameCategory> categories,
        ILogger logger,
        CancellationToken ct)
    {
        var samplesRoot = WorkspacePathResolver.ResolveSamplesRootDirectory();
        if (samplesRoot is null)
        {
            logger.LogWarning("Dossier 'shared/manifests/samples' introuvable ; initialisation des jeux démo ignorée.");
            return;
        }

        var studioUser = demoUsers["studio_nova"];
        var devProfile = await db.DeveloperProfiles.FirstAsync(d => d.UserId == studioUser.Id, ct);

        var gameSpecs = new[]
        {
            new
            {
                Slug = "nebula-vanguard",
                Title = "Nebula Vanguard [DÉMO]",
                ShortDescription = "Shooter spatial arcade HTML5 Canvas à 60 FPS avec vagues dynamiques et boucliers énergétiques.",
                Description = "Jeu de démonstration officiel [DÉMO] jouable instantanément dans le navigateur Web et dans le client Desktop Tauri 2. Prenez les commandes du chasseur Vanguard, gérez votre surchauffe laser et repoussez les escadrons stellaires.",
                CoverImageUrl = "/assets/covers/nebula-vanguard.png",
                BannerImageUrl = "/assets/covers/hero-banner.png",
                PrimaryCategory = "action-arcade",
                SecondaryCategory = "aventure-scifi",
                ProgrammingLanguage = "JavaScript (ES2024)",
                EngineOrFramework = "HTML5 Canvas 2D",
                Downloads = 184,
                Launches = 412
            },
            new
            {
                Slug = "cybergrid-protocol",
                Title = "CyberGrid Protocol [DÉMO]",
                ShortDescription = "Puzzle tactique cybernétique sous haute tension : inversez la polarité des nœuds corrompus.",
                Description = "Jeu de démonstration officiel [DÉMO] conçu pour illustrer l'exécution WebRuntime confinée. Chaque impulsion inverse le nœud ciblé ainsi que ses voisins orthogonaux : stabilisez toute la matrice avant l'expiration du compte à rebours.",
                CoverImageUrl = "/assets/covers/cybergrid-protocol.png",
                BannerImageUrl = "/assets/covers/cybergrid-protocol.png",
                PrimaryCategory = "puzzle-cyber",
                SecondaryCategory = "strategie-tactique",
                ProgrammingLanguage = "TypeScript / JS",
                EngineOrFramework = "Canvas Tactical Grid",
                Downloads = 129,
                Launches = 285
            },
            new
            {
                Slug = "void-drift-3d",
                Title = "Void Drift 3D [DÉMO]",
                ShortDescription = "Course orbitale 3D haute vitesse dans un tunnel octogonal ponctué de barrières laser.",
                Description = "Jeu de démonstration officiel [DÉMO] exploitant un rendu 3D temps réel fluide. Faites pivoter le vaisseau sur les 8 facettes du tunnel hyper-spatial et déclenchez le saut de phase pour franchir les anneaux verrouillés.",
                CoverImageUrl = "/assets/covers/void-drift-3d.png",
                BannerImageUrl = "/assets/covers/void-drift-3d.png",
                PrimaryCategory = "course-vitesse",
                SecondaryCategory = "action-arcade",
                ProgrammingLanguage = "JavaScript 3D",
                EngineOrFramework = "WebGL / Projection 3D",
                Downloads = 231,
                Launches = 519
            },
            new
            {
                Slug = "iron-citadel",
                Title = "Iron Citadel Tactics [DÉMO]",
                ShortDescription = "Défense tactique multi-cibles : build natif Windows x64 (.NET 10) vérifié SHA-256 + version Web HTML5.",
                Description = "Jeu de démonstration hybride [DÉMO] validant toute la chaîne Desktop & Web : téléchargement HTTP Range avec pause/reprise depuis MinIO S3, vérification cryptographique SHA-256, installation locale Windows x64 (IronCitadel.exe) et lancement confiné en moindre privilège.",
                CoverImageUrl = "/assets/covers/iron-citadel.png",
                BannerImageUrl = "/assets/covers/hero-banner.png",
                PrimaryCategory = "strategie-tactique",
                SecondaryCategory = "inde-experimental",
                ProgrammingLanguage = "C# 13 / JavaScript",
                EngineOrFramework = ".NET 10 Native + HTML5",
                Downloads = 342,
                Launches = 298
            }
        };

        foreach (var spec in gameSpecs)
        {
            var existingGame = await db.Games
                .Include(g => g.Versions)
                .ThenInclude(v => v.Builds)
                .FirstOrDefaultAsync(g => g.Slug == spec.Slug, ct);

            var sampleDir = Path.Combine(samplesRoot, spec.Slug);
            var manifestPath = Path.Combine(sampleDir, "game.manifest.json");
            if (!File.Exists(manifestPath))
            {
                logger.LogWarning("Manifeste introuvable pour le jeu démo '{Slug}' ({Path}).", spec.Slug, manifestPath);
                continue;
            }

            var rawManifestJson = await File.ReadAllTextAsync(manifestPath, ct);
            var validation = ManifestSecurityValidator.ParseAndValidateJson(rawManifestJson, out var parsedManifest);
            if (!validation.IsValid || parsedManifest is null)
            {
                throw new InvalidOperationException($"Manifeste démo invalide pour '{spec.Slug}' : {string.Join(" | ", validation.Errors)}");
            }

            if (existingGame is not null && existingGame.Versions.Count > 0)
            {
                // Ensure WebPlay files exist in object storage even on subsequent boots
                await EnsureWebPlayAssetsUploadedAsync(storage, spec.Slug, parsedManifest.Version, sampleDir, parsedManifest, ct);
                continue;
            }

            var now = DateTimeOffset.UtcNow;
            var game = existingGame ?? new Game
            {
                Id = Guid.NewGuid(),
                DeveloperProfileId = devProfile.Id,
                Slug = spec.Slug,
                Title = spec.Title,
                ShortDescription = spec.ShortDescription,
                Description = spec.Description,
                CoverImageUrl = spec.CoverImageUrl,
                BannerImageUrl = spec.BannerImageUrl,
                GalleryImagesJson = JsonSerializer.Serialize(new[] { spec.CoverImageUrl, "/assets/covers/hero-banner.png" }),
                ProgrammingLanguage = spec.ProgrammingLanguage,
                EngineOrFramework = spec.EngineOrFramework,
                CurrentVersion = parsedManifest.Version,
                Status = PublicationStatuses.Published,
                IsFeatured = true,
                IsDemoContent = true,
                DownloadsCount = spec.Downloads,
                LaunchesCount = spec.Launches,
                PublishedAt = now.AddDays(-7),
                CreatedAt = now.AddDays(-10),
                UpdatedAt = now
            };

            if (existingGame is null)
            {
                db.Games.Add(game);
                if (categories.TryGetValue(spec.PrimaryCategory, out var primaryCat))
                {
                    db.GameCategoryLinks.Add(new GameCategoryLink
                    {
                        GameId = game.Id,
                        CategoryId = primaryCat.Id,
                        IsPrimary = true
                    });
                }

                if (categories.TryGetValue(spec.SecondaryCategory, out var secondaryCat))
                {
                    db.GameCategoryLinks.Add(new GameCategoryLink
                    {
                        GameId = game.Id,
                        CategoryId = secondaryCat.Id,
                        IsPrimary = false
                    });
                }
            }

            var version = new GameVersion
            {
                Id = Guid.NewGuid(),
                GameId = game.Id,
                VersionNumber = parsedManifest.Version,
                Changelog = $"[DÉMO] Version initiale publiée v{parsedManifest.Version} vérifiée par empreinte SHA-256.",
                Status = PublicationStatuses.Published,
                ModerationNotes = "Validation automatique du contenu officiel de démonstration [DÉMO].",
                SubmittedAt = now.AddDays(-8),
                ReviewedAt = now.AddDays(-7),
                PublishedAt = now.AddDays(-7),
                CreatedAt = now.AddDays(-8)
            };
            db.GameVersions.Add(version);

            var updatedTargets = new List<ManifestTarget>();
            long totalVersionBytes = 0;

            foreach (var target in parsedManifest.Targets)
            {
                var arch = string.IsNullOrWhiteSpace(target.Architecture) ? "any" : target.Architecture;
                var zipFileName = $"{spec.Slug}-{parsedManifest.Version}-{target.Platform}-{arch}.zip";
                var storageKey = $"builds/{spec.Slug}/{parsedManifest.Version}/{target.Platform}-{arch}/{zipFileName}";

                var (zipBytes, zipSha256, extractedFiles) = await BuildTargetZipAsync(sampleDir, target, rawManifestJson, ct);
                await using (var zipStream = new MemoryStream(zipBytes, writable: false))
                {
                    await storage.UploadAsync(storageKey, zipStream, "application/zip", zipSha256, ct);
                }

                string? webPlayPrefix = null;
                if (string.Equals(target.Platform, "web", StringComparison.OrdinalIgnoreCase))
                {
                    webPlayPrefix = $"web-play/{spec.Slug}";
                    foreach (var ef in extractedFiles)
                    {
                        await using var msLatest = new MemoryStream(ef.Bytes, writable: false);
                        await storage.UploadAsync($"{webPlayPrefix}/{ef.RelativePath}", msLatest, ef.ContentType, ef.Sha256, ct);

                        await using var msVer = new MemoryStream(ef.Bytes, writable: false);
                        await storage.UploadAsync($"{webPlayPrefix}/{parsedManifest.Version}/{ef.RelativePath}", msVer, ef.ContentType, ef.Sha256, ct);
                    }
                }

                var build = new GameBuild
                {
                    Id = Guid.NewGuid(),
                    VersionId = version.Id,
                    Platform = target.Platform,
                    Architecture = arch,
                    Runtime = target.Runtime,
                    EntryPoint = target.EntryPoint,
                    FileName = zipFileName,
                    ObjectStorageKey = storageKey,
                    SizeBytes = zipBytes.LongLength,
                    Sha256 = zipSha256,
                    WebPlayPrefix = webPlayPrefix,
                    SecurityScanPassed = true,
                    CreatedAt = now.AddDays(-7)
                };
                db.GameBuilds.Add(build);

                foreach (var ef in extractedFiles)
                {
                    db.GameFiles.Add(new GameFile
                    {
                        Id = Guid.NewGuid(),
                        BuildId = build.Id,
                        RelativePath = ef.RelativePath,
                        SizeBytes = ef.Bytes.LongLength,
                        Sha256 = ef.Sha256,
                        ContentType = ef.ContentType,
                        ObjectStorageKey = webPlayPrefix is not null ? $"{webPlayPrefix}/{ef.RelativePath}" : null
                    });
                }

                totalVersionBytes += zipBytes.LongLength;
                updatedTargets.Add(target with
                {
                    ArchiveSha256 = zipSha256,
                    ArchiveSizeBytes = zipBytes.LongLength
                });
            }

            game.TotalSizeBytes = totalVersionBytes;

            var enrichedManifest = parsedManifest with { Targets = updatedTargets };
            var enrichedJson = JsonSerializer.Serialize(enrichedManifest, ManifestJsonOptions);

            db.GameManifestRecords.Add(new GameManifestRecord
            {
                Id = Guid.NewGuid(),
                VersionId = version.Id,
                ManifestVersion = enrichedManifest.ManifestVersion,
                RawJson = enrichedJson,
                ChecksumSha256 = ManifestSecurityValidator.ComputeUtf8Sha256Hex(enrichedJson),
                IsValid = true,
                ValidatedAt = now
            });

            await db.SaveChangesAsync(ct);
            logger.LogInformation("Jeu démo '{Title}' ({Slug} v{Version}) empaqueté et téléversé vers le stockage objet ({Bytes} octets).",
                game.Title, game.Slug, version.VersionNumber, totalVersionBytes);
        }

        // Seed 1 PendingReview version on nebula-vanguard to demonstrate moderation workflow out-of-the-box
        var nebula = await db.Games
            .Include(g => g.Versions)
            .FirstOrDefaultAsync(g => g.Slug == "nebula-vanguard", ct);

        if (nebula is not null && nebula.Versions.All(v => v.VersionNumber != "1.3.0-rc1"))
        {
            var nebulaDir = Path.Combine(samplesRoot, "nebula-vanguard");
            var baseManifestJson = await File.ReadAllTextAsync(Path.Combine(nebulaDir, "game.manifest.json"), ct);
            ManifestSecurityValidator.ParseAndValidateJson(baseManifestJson, out var baseManifest);

            if (baseManifest is not null)
            {
                var rcManifest = baseManifest with { Version = "1.3.0-rc1" };
                var rcRawJson = JsonSerializer.Serialize(rcManifest, ManifestJsonOptions);
                var target = rcManifest.Targets[0];
                var (zipBytes, zipSha256, _) = await BuildTargetZipAsync(nebulaDir, target, rcRawJson, ct);
                var rcKey = "builds/nebula-vanguard/1.3.0-rc1/web-any/nebula-vanguard-1.3.0-rc1-web-any.zip";

                await using (var zs = new MemoryStream(zipBytes, writable: false))
                {
                    await storage.UploadAsync(rcKey, zs, "application/zip", zipSha256, ct);
                }

                var pendingVersion = new GameVersion
                {
                    Id = Guid.NewGuid(),
                    GameId = nebula.Id,
                    VersionNumber = "1.3.0-rc1",
                    Changelog = "[DÉMO] Ajout du boss Hyperdrive secteur 4, rééquilibrage de la cadence plasma et correctif collision bouclier (en attente de revue modérateur).",
                    Status = PublicationStatuses.PendingReview,
                    SubmittedAt = DateTimeOffset.UtcNow.AddHours(-2),
                    CreatedAt = DateTimeOffset.UtcNow.AddHours(-3)
                };
                db.GameVersions.Add(pendingVersion);

                db.GameBuilds.Add(new GameBuild
                {
                    Id = Guid.NewGuid(),
                    VersionId = pendingVersion.Id,
                    Platform = "web",
                    Architecture = "any",
                    Runtime = "html5",
                    EntryPoint = "index.html",
                    FileName = "nebula-vanguard-1.3.0-rc1-web-any.zip",
                    ObjectStorageKey = rcKey,
                    SizeBytes = zipBytes.LongLength,
                    Sha256 = zipSha256,
                    WebPlayPrefix = "web-play/nebula-vanguard",
                    SecurityScanPassed = true,
                    CreatedAt = DateTimeOffset.UtcNow.AddHours(-2)
                });

                var enrichedRcManifest = rcManifest with
                {
                    Targets = [target with { ArchiveSha256 = zipSha256, ArchiveSizeBytes = zipBytes.LongLength }]
                };
                var enrichedRcJson = JsonSerializer.Serialize(enrichedRcManifest, ManifestJsonOptions);
                db.GameManifestRecords.Add(new GameManifestRecord
                {
                    Id = Guid.NewGuid(),
                    VersionId = pendingVersion.Id,
                    ManifestVersion = 1,
                    RawJson = enrichedRcJson,
                    ChecksumSha256 = ManifestSecurityValidator.ComputeUtf8Sha256Hex(enrichedRcJson),
                    IsValid = true,
                    ValidatedAt = DateTimeOffset.UtcNow.AddHours(-2)
                });

                await db.SaveChangesAsync(ct);
            }
        }

        await SeedDemoCommunityActivityAsync(db, demoUsers, ct);
    }

    private static async Task EnsureWebPlayAssetsUploadedAsync(
        IObjectStorageService storage,
        string slug,
        string version,
        string sampleDir,
        GameManifest manifest,
        CancellationToken ct)
    {
        var webTarget = manifest.Targets.FirstOrDefault(t => string.Equals(t.Platform, "web", StringComparison.OrdinalIgnoreCase));
        if (webTarget?.Files is null)
        {
            return;
        }

        var entryKey = $"web-play/{slug}/{webTarget.EntryPoint}";
        if (await storage.ExistsAsync(entryKey, ct))
        {
            return;
        }

        foreach (var f in webTarget.Files)
        {
            var diskPath = ManifestSecurityValidator.ResolveConfinedPath(sampleDir, f.RelativePath);
            if (!File.Exists(diskPath)) continue;

            var bytes = await File.ReadAllBytesAsync(diskPath, ct);
            var mime = WorkspacePathResolver.ResolveMimeType(f.RelativePath);

            await using var s1 = new MemoryStream(bytes, writable: false);
            await storage.UploadAsync($"web-play/{slug}/{f.RelativePath}", s1, mime, null, ct);

            await using var s2 = new MemoryStream(bytes, writable: false);
            await storage.UploadAsync($"web-play/{slug}/{version}/{f.RelativePath}", s2, mime, null, ct);
        }
    }

    private static async Task SeedDemoCommunityActivityAsync(
        GameLauncherDbContext db,
        Dictionary<string, ApplicationUser> demoUsers,
        CancellationToken ct)
    {
        if (await db.GameReviews.AnyAsync(ct))
        {
            return;
        }

        var player = demoUsers["player_one"];
        var moderator = demoUsers["moderator"];
        var games = await db.Games.Where(g => g.IsDemoContent).ToListAsync(ct);
        if (games.Count == 0)
        {
            return;
        }

        foreach (var game in games)
        {
            db.GameReviews.Add(new GameReview
            {
                Id = Guid.NewGuid(),
                GameId = game.Id,
                UserId = player.Id,
                Rating = 5,
                Title = $"[DÉMO] Excellente prise en main sur {game.Title}",
                Content = "Chargement instantané, contrôles réactifs et vérification SHA-256 transparente côté launcher.",
                HelpfulCount = 4,
                CreatedAt = DateTimeOffset.UtcNow.AddDays(-2),
                UpdatedAt = DateTimeOffset.UtcNow.AddDays(-2)
            });

            game.AverageRating = 5.0;
            game.ReviewsCount = 1;

            db.GameFavorites.Add(new GameFavorite
            {
                UserId = player.Id,
                GameId = game.Id,
                CreatedAt = DateTimeOffset.UtcNow.AddDays(-3)
            });

            db.GameLaunchHistories.Add(new GameLaunchHistory
            {
                Id = Guid.NewGuid(),
                UserId = player.Id,
                GameId = game.Id,
                Environment = "web",
                Platform = "web",
                Runtime = "web",
                Allowed = true,
                DurationSeconds = 900,
                LaunchedAt = DateTimeOffset.UtcNow.AddHours(-6)
            });
        }

        db.Notifications.Add(new Notification
        {
            Id = Guid.NewGuid(),
            UserId = player.Id,
            Type = "System",
            Title = "Bienvenue sur GameLauncher [DÉMO]",
            Message = "Les 4 jeux de démonstration jouables sont prêts dans le catalogue Web et Desktop.",
            ActionUrl = "/catalog",
            IsRead = false,
            CreatedAt = DateTimeOffset.UtcNow.AddHours(-1)
        });

        db.Notifications.Add(new Notification
        {
            Id = Guid.NewGuid(),
            UserId = moderator.Id,
            Type = "Moderation",
            Title = "Soumission en attente : Nebula Vanguard v1.3.0-rc1",
            Message = "Studio Nova [DÉMO] a soumis la version 1.3.0-rc1 à la revue de modération.",
            ActionUrl = "/admin",
            IsRead = false,
            CreatedAt = DateTimeOffset.UtcNow.AddMinutes(-45)
        });

        db.AuditLogs.Add(new AuditLog
        {
            Id = Guid.NewGuid(),
            ActorUserName = "system",
            Action = "seed.initialized",
            EntityType = "Platform",
            EntityId = "gamelauncher",
            Summary = "Initialisation complète des rôles, permissions, comptes [DÉMO] et des 4 jeux jouables dans PostgreSQL & S3.",
            CreatedAt = DateTimeOffset.UtcNow
        });

        await db.SaveChangesAsync(ct);
    }

    private sealed record ExtractedFilePayload(
        string RelativePath,
        byte[] Bytes,
        string Sha256,
        string ContentType);

    private static async Task<(byte[] ZipBytes, string ZipSha256, List<ExtractedFilePayload> Files)> BuildTargetZipAsync(
        string sampleDir,
        ManifestTarget target,
        string manifestJson,
        CancellationToken ct)
    {
        var filesToPack = new List<ExtractedFilePayload>();
        var declaredPaths = target.Files?.Select(f => f.RelativePath).ToList() ?? [target.EntryPoint];

        foreach (var relPath in declaredPaths.Distinct(StringComparer.OrdinalIgnoreCase))
        {
            var fullPath = ManifestSecurityValidator.ResolveConfinedPath(sampleDir, relPath);
            var bytes = await File.ReadAllBytesAsync(fullPath, ct);
            var sha256 = Convert.ToHexString(SHA256.HashData(bytes)).ToLowerInvariant();
            var contentType = WorkspacePathResolver.ResolveMimeType(relPath);
            filesToPack.Add(new ExtractedFilePayload(relPath, bytes, sha256, contentType));
        }

        using var ms = new MemoryStream();
        using (var archive = new ZipArchive(ms, ZipArchiveMode.Create, leaveOpen: true))
        {
            var manifestEntry = archive.CreateEntry("game.manifest.json", CompressionLevel.Optimal);
            await using (var es = manifestEntry.Open())
            {
                var manifestBytes = Encoding.UTF8.GetBytes(manifestJson);
                await es.WriteAsync(manifestBytes, ct);
            }

            foreach (var fp in filesToPack)
            {
                var zipEntry = archive.CreateEntry(fp.RelativePath.Replace('\\', '/'), CompressionLevel.Optimal);
                await using var es = zipEntry.Open();
                await es.WriteAsync(fp.Bytes, ct);
            }
        }

        var zipBytes = ms.ToArray();
        var zipSha256 = Convert.ToHexString(SHA256.HashData(zipBytes)).ToLowerInvariant();
        return (zipBytes, zipSha256, filesToPack);
    }
}
