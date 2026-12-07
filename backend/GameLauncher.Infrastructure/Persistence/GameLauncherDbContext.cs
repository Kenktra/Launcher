using GameLauncher.Domain.Entities;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;

namespace GameLauncher.Infrastructure.Persistence;

public class GameLauncherDbContext : IdentityDbContext<
    ApplicationUser,
    ApplicationRole,
    Guid,
    IdentityUserClaim<Guid>,
    UserRole,
    IdentityUserLogin<Guid>,
    IdentityRoleClaim<Guid>,
    IdentityUserToken<Guid>>
{
    public GameLauncherDbContext(DbContextOptions<GameLauncherDbContext> options)
        : base(options)
    {
    }

    public DbSet<Permission> Permissions => Set<Permission>();
    public DbSet<RolePermission> RolePermissions => Set<RolePermission>();
    public DbSet<UserPermission> UserPermissions => Set<UserPermission>();
    public DbSet<UserSession> UserSessions => Set<UserSession>();
    public DbSet<UserGameAccess> UserGameAccesses => Set<UserGameAccess>();
    public DbSet<UserProfile> UserProfiles => Set<UserProfile>();
    public DbSet<DeveloperProfile> DeveloperProfiles => Set<DeveloperProfile>();

    public DbSet<Game> Games => Set<Game>();
    public DbSet<GameCategory> Categories => Set<GameCategory>();
    public DbSet<GameCategoryLink> GameCategoryLinks => Set<GameCategoryLink>();
    public DbSet<GameVersion> GameVersions => Set<GameVersion>();
    public DbSet<GameBuild> GameBuilds => Set<GameBuild>();
    public DbSet<GameFile> GameFiles => Set<GameFile>();
    public DbSet<GameManifestRecord> GameManifestRecords => Set<GameManifestRecord>();

    public DbSet<GameReview> GameReviews => Set<GameReview>();
    public DbSet<ReviewComment> ReviewComments => Set<ReviewComment>();
    public DbSet<GameFavorite> GameFavorites => Set<GameFavorite>();
    public DbSet<GameInstallation> GameInstallations => Set<GameInstallation>();
    public DbSet<GameLaunchHistory> GameLaunchHistories => Set<GameLaunchHistory>();
    public DbSet<Report> Reports => Set<Report>();
    public DbSet<Notification> Notifications => Set<Notification>();
    public DbSet<IntegrationConfig> IntegrationConfigs => Set<IntegrationConfig>();
    public DbSet<AuditLog> AuditLogs => Set<AuditLog>();
    public DbSet<PlatformSetting> PlatformSettings => Set<PlatformSetting>();

    protected override void OnModelCreating(ModelBuilder builder)
    {
        base.OnModelCreating(builder);

        builder.Entity<ApplicationUser>(b =>
        {
            b.ToTable("Users");
            b.HasIndex(u => u.Email).IsUnique();
            b.HasIndex(u => u.UserName).IsUnique();
        });

        builder.Entity<ApplicationRole>(b =>
        {
            b.ToTable("Roles");
            b.Property(r => r.Description).HasMaxLength(500);
        });

        builder.Entity<UserRole>(b =>
        {
            b.ToTable("UserRoles");
            b.HasKey(ur => new { ur.UserId, ur.RoleId });
            b.HasOne(ur => ur.User)
                .WithMany(u => u.UserRoles)
                .HasForeignKey(ur => ur.UserId)
                .OnDelete(DeleteBehavior.Cascade);
            b.HasOne(ur => ur.Role)
                .WithMany(r => r.UserRoles)
                .HasForeignKey(ur => ur.RoleId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        builder.Entity<IdentityUserClaim<Guid>>().ToTable("UserClaims");
        builder.Entity<IdentityUserLogin<Guid>>().ToTable("UserLogins");
        builder.Entity<IdentityRoleClaim<Guid>>().ToTable("RoleClaims");
        builder.Entity<IdentityUserToken<Guid>>().ToTable("UserTokens");

        builder.Entity<Permission>(b =>
        {
            b.ToTable("Permissions");
            b.HasKey(p => p.Id);
            b.Property(p => p.Key).HasMaxLength(128).IsRequired();
            b.Property(p => p.DisplayName).HasMaxLength(200).IsRequired();
            b.Property(p => p.Category).HasMaxLength(100).IsRequired();
            b.Property(p => p.Description).HasMaxLength(500);
            b.HasIndex(p => p.Key).IsUnique();
        });

        builder.Entity<RolePermission>(b =>
        {
            b.ToTable("RolePermissions");
            b.HasKey(rp => new { rp.RoleId, rp.PermissionId });
            b.HasOne(rp => rp.Role)
                .WithMany(r => r.RolePermissions)
                .HasForeignKey(rp => rp.RoleId)
                .OnDelete(DeleteBehavior.Cascade);
            b.HasOne(rp => rp.Permission)
                .WithMany(p => p.RolePermissions)
                .HasForeignKey(rp => rp.PermissionId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        builder.Entity<UserPermission>(b =>
        {
            b.ToTable("UserPermissions");
            b.HasKey(up => new { up.UserId, up.PermissionId });
            b.HasOne(up => up.User)
                .WithMany(u => u.UserPermissions)
                .HasForeignKey(up => up.UserId)
                .OnDelete(DeleteBehavior.Cascade);
            b.HasOne(up => up.Permission)
                .WithMany(p => p.UserPermissions)
                .HasForeignKey(up => up.PermissionId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        builder.Entity<UserSession>(b =>
        {
            b.ToTable("UserSessions");
            b.HasKey(s => s.Id);
            b.Property(s => s.RefreshTokenHash).HasMaxLength(128).IsRequired();
            b.Property(s => s.DeviceName).HasMaxLength(200);
            b.Property(s => s.Platform).HasMaxLength(64);
            b.Property(s => s.IpAddress).HasMaxLength(64);
            b.HasIndex(s => s.RefreshTokenHash).IsUnique();
            b.HasIndex(s => new { s.UserId, s.IsRevoked });
            b.HasOne(s => s.User)
                .WithMany(u => u.Sessions)
                .HasForeignKey(s => s.UserId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        builder.Entity<UserGameAccess>(b =>
        {
            b.ToTable("UserGameAccesses");
            b.HasKey(uga => new { uga.UserId, uga.GameId });
            b.HasOne(uga => uga.User)
                .WithMany(u => u.AllowedGames)
                .HasForeignKey(uga => uga.UserId)
                .OnDelete(DeleteBehavior.Cascade);
            b.HasOne(uga => uga.Game)
                .WithMany(g => g.RestrictedUsers)
                .HasForeignKey(uga => uga.GameId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        builder.Entity<UserProfile>(b =>
        {
            b.ToTable("UserProfiles");
            b.HasKey(up => up.Id);
            b.Property(up => up.DisplayName).HasMaxLength(120).IsRequired();
            b.Property(up => up.Bio).HasMaxLength(2000);
            b.Property(up => up.AvatarUrl).HasMaxLength(512);
            b.Property(up => up.BannerUrl).HasMaxLength(512);
            b.HasIndex(up => up.UserId).IsUnique();
            b.HasOne(up => up.User)
                .WithOne(u => u.Profile)
                .HasForeignKey<UserProfile>(up => up.UserId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        builder.Entity<DeveloperProfile>(b =>
        {
            b.ToTable("DeveloperProfiles");
            b.HasKey(dp => dp.Id);
            b.Property(dp => dp.StudioName).HasMaxLength(140).IsRequired();
            b.Property(dp => dp.Slug).HasMaxLength(140).IsRequired();
            b.Property(dp => dp.Bio).HasMaxLength(2000);
            b.Property(dp => dp.WebsiteUrl).HasMaxLength(512);
            b.HasIndex(dp => dp.UserId).IsUnique();
            b.HasIndex(dp => dp.Slug).IsUnique();
            b.HasOne(dp => dp.User)
                .WithOne(u => u.DeveloperProfile)
                .HasForeignKey<DeveloperProfile>(dp => dp.UserId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        builder.Entity<Game>(b =>
        {
            b.ToTable("Games");
            b.HasKey(g => g.Id);
            b.Property(g => g.Slug).HasMaxLength(140).IsRequired();
            b.Property(g => g.Title).HasMaxLength(160).IsRequired();
            b.Property(g => g.ShortDescription).HasMaxLength(500).IsRequired();
            b.Property(g => g.CoverImageUrl).HasMaxLength(512);
            b.Property(g => g.BannerImageUrl).HasMaxLength(512);
            b.Property(g => g.ProgrammingLanguage).HasMaxLength(80);
            b.Property(g => g.EngineOrFramework).HasMaxLength(120);
            b.Property(g => g.CurrentVersion).HasMaxLength(64);
            b.Property(g => g.Status).HasMaxLength(40).IsRequired();
            b.HasIndex(g => g.Slug).IsUnique();
            b.HasIndex(g => new { g.Status, g.IsFeatured });
            b.HasIndex(g => g.DeveloperProfileId);
            b.HasOne(g => g.DeveloperProfile)
                .WithMany(dp => dp.Games)
                .HasForeignKey(g => g.DeveloperProfileId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        builder.Entity<GameCategory>(b =>
        {
            b.ToTable("Categories");
            b.HasKey(c => c.Id);
            b.Property(c => c.Name).HasMaxLength(100).IsRequired();
            b.Property(c => c.Slug).HasMaxLength(100).IsRequired();
            b.Property(c => c.Description).HasMaxLength(500);
            b.Property(c => c.IconName).HasMaxLength(64);
            b.HasIndex(c => c.Slug).IsUnique();
            b.HasIndex(c => c.Name).IsUnique();
        });

        builder.Entity<GameCategoryLink>(b =>
        {
            b.ToTable("GameCategoryLinks");
            b.HasKey(l => new { l.GameId, l.CategoryId });
            b.HasIndex(l => l.CategoryId);
            b.HasOne(l => l.Game)
                .WithMany(g => g.CategoryLinks)
                .HasForeignKey(l => l.GameId)
                .OnDelete(DeleteBehavior.Cascade);
            b.HasOne(l => l.Category)
                .WithMany(c => c.GameLinks)
                .HasForeignKey(l => l.CategoryId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        builder.Entity<GameVersion>(b =>
        {
            b.ToTable("GameVersions");
            b.HasKey(v => v.Id);
            b.Property(v => v.VersionNumber).HasMaxLength(64).IsRequired();
            b.Property(v => v.Status).HasMaxLength(40).IsRequired();
            b.HasIndex(v => new { v.GameId, v.VersionNumber }).IsUnique();
            b.HasIndex(v => v.Status);
            b.HasOne(v => v.Game)
                .WithMany(g => g.Versions)
                .HasForeignKey(v => v.GameId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        builder.Entity<GameManifestRecord>(b =>
        {
            b.ToTable("GameManifestRecords");
            b.HasKey(m => m.Id);
            b.Property(m => m.ChecksumSha256).HasMaxLength(64);
            b.HasIndex(m => m.VersionId).IsUnique();
            b.HasOne(m => m.Version)
                .WithOne(v => v.ManifestRecord)
                .HasForeignKey<GameManifestRecord>(m => m.VersionId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        builder.Entity<GameBuild>(b =>
        {
            b.ToTable("GameBuilds");
            b.HasKey(b => b.Id);
            b.Property(b => b.Platform).HasMaxLength(32).IsRequired();
            b.Property(b => b.Architecture).HasMaxLength(32).IsRequired();
            b.Property(b => b.Runtime).HasMaxLength(32).IsRequired();
            b.Property(b => b.EntryPoint).HasMaxLength(260).IsRequired();
            b.Property(b => b.FileName).HasMaxLength(260).IsRequired();
            b.Property(b => b.ObjectStorageKey).HasMaxLength(512).IsRequired();
            b.Property(b => b.Sha256).HasMaxLength(64).IsRequired();
            b.Property(b => b.WebPlayPrefix).HasMaxLength(512);
            b.HasIndex(b => new { b.VersionId, b.Platform, b.Architecture, b.Runtime }).IsUnique();
            b.HasOne(b => b.Version)
                .WithMany(v => v.Builds)
                .HasForeignKey(b => b.VersionId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        builder.Entity<GameFile>(b =>
        {
            b.ToTable("GameFiles");
            b.HasKey(f => f.Id);
            b.Property(f => f.RelativePath).HasMaxLength(260).IsRequired();
            b.Property(f => f.Sha256).HasMaxLength(64).IsRequired();
            b.Property(f => f.ContentType).HasMaxLength(128);
            b.Property(f => f.ObjectStorageKey).HasMaxLength(512);
            b.HasIndex(f => new { f.BuildId, f.RelativePath }).IsUnique();
            b.HasOne(f => f.Build)
                .WithMany(b => b.Files)
                .HasForeignKey(f => f.BuildId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        builder.Entity<GameReview>(b =>
        {
            b.ToTable("GameReviews", t =>
                t.HasCheckConstraint("CK_GameReviews_Rating", "\"Rating\" >= 1 AND \"Rating\" <= 5"));
            b.HasKey(r => r.Id);
            b.Property(r => r.Title).HasMaxLength(200).IsRequired();
            b.Property(r => r.Content).HasMaxLength(4000).IsRequired();
            b.HasIndex(r => new { r.GameId, r.UserId }).IsUnique();
            b.HasIndex(r => r.UserId);
            b.HasOne(r => r.Game)
                .WithMany(g => g.Reviews)
                .HasForeignKey(r => r.GameId)
                .OnDelete(DeleteBehavior.Cascade);
            b.HasOne(r => r.User)
                .WithMany(u => u.Reviews)
                .HasForeignKey(r => r.UserId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        builder.Entity<ReviewComment>(b =>
        {
            b.ToTable("ReviewComments");
            b.HasKey(c => c.Id);
            b.Property(c => c.Content).HasMaxLength(2000).IsRequired();
            b.HasIndex(c => c.ReviewId);
            b.HasIndex(c => c.AuthorUserId);
            b.HasOne(c => c.Review)
                .WithMany(r => r.Comments)
                .HasForeignKey(c => c.ReviewId)
                .OnDelete(DeleteBehavior.Cascade);
            b.HasOne(c => c.AuthorUser)
                .WithMany()
                .HasForeignKey(c => c.AuthorUserId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        builder.Entity<GameFavorite>(b =>
        {
            b.ToTable("GameFavorites");
            b.HasKey(f => new { f.UserId, f.GameId });
            b.HasIndex(f => f.GameId);
            b.HasOne(f => f.User)
                .WithMany(u => u.Favorites)
                .HasForeignKey(f => f.UserId)
                .OnDelete(DeleteBehavior.Cascade);
            b.HasOne(f => f.Game)
                .WithMany(g => g.Favorites)
                .HasForeignKey(f => f.GameId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        builder.Entity<GameInstallation>(b =>
        {
            b.ToTable("GameInstallations");
            b.HasKey(i => i.Id);
            b.Property(i => i.InstalledVersion).HasMaxLength(64).IsRequired();
            b.Property(i => i.Platform).HasMaxLength(32).IsRequired();
            b.Property(i => i.Architecture).HasMaxLength(32).IsRequired();
            b.Property(i => i.Runtime).HasMaxLength(32).IsRequired();
            b.Property(i => i.InstallPath).HasMaxLength(512);
            b.Property(i => i.EntryPoint).HasMaxLength(260);
            b.Property(i => i.Sha256).HasMaxLength(64);
            b.Property(i => i.State).HasMaxLength(40);
            b.HasIndex(i => new { i.UserId, i.GameId, i.Platform }).IsUnique();
            b.HasIndex(i => i.GameId);
            b.HasOne(i => i.User)
                .WithMany(u => u.Installations)
                .HasForeignKey(i => i.UserId)
                .OnDelete(DeleteBehavior.Cascade);
            b.HasOne(i => i.Game)
                .WithMany(g => g.Installations)
                .HasForeignKey(i => i.GameId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        builder.Entity<GameLaunchHistory>(b =>
        {
            b.ToTable("GameLaunchHistories");
            b.HasKey(h => h.Id);
            b.Property(h => h.Environment).HasMaxLength(32);
            b.Property(h => h.Platform).HasMaxLength(32);
            b.Property(h => h.Runtime).HasMaxLength(32);
            b.HasIndex(h => new { h.UserId, h.LaunchedAt });
            b.HasIndex(h => h.GameId);
            b.HasOne(h => h.User)
                .WithMany(u => u.LaunchHistory)
                .HasForeignKey(h => h.UserId)
                .OnDelete(DeleteBehavior.SetNull);
            b.HasOne(h => h.Game)
                .WithMany(g => g.LaunchHistory)
                .HasForeignKey(h => h.GameId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        builder.Entity<Report>(b =>
        {
            b.ToTable("Reports");
            b.HasKey(r => r.Id);
            b.Property(r => r.TargetType).HasMaxLength(40).IsRequired();
            b.Property(r => r.TargetId).HasMaxLength(128).IsRequired();
            b.Property(r => r.Reason).HasMaxLength(200).IsRequired();
            b.Property(r => r.Details).HasMaxLength(2000);
            b.Property(r => r.Status).HasMaxLength(40).IsRequired();
            b.HasIndex(r => r.Status);
            b.HasIndex(r => r.ReporterUserId);
            b.HasOne(r => r.ReporterUser)
                .WithMany()
                .HasForeignKey(r => r.ReporterUserId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        builder.Entity<Notification>(b =>
        {
            b.ToTable("Notifications");
            b.HasKey(n => n.Id);
            b.Property(n => n.Type).HasMaxLength(40).IsRequired();
            b.Property(n => n.Title).HasMaxLength(200).IsRequired();
            b.Property(n => n.Message).HasMaxLength(2000).IsRequired();
            b.Property(n => n.ActionUrl).HasMaxLength(512);
            b.HasIndex(n => new { n.UserId, n.IsRead, n.CreatedAt });
            b.HasOne(n => n.User)
                .WithMany(u => u.Notifications)
                .HasForeignKey(n => n.UserId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        builder.Entity<IntegrationConfig>(b =>
        {
            b.ToTable("IntegrationConfigs");
            b.HasKey(i => i.Id);
            b.Property(i => i.ProviderKey).HasMaxLength(100).IsRequired();
            b.Property(i => i.DisplayName).HasMaxLength(160).IsRequired();
            b.Property(i => i.Category).HasMaxLength(64).IsRequired();
            b.HasIndex(i => i.ProviderKey).IsUnique();
        });

        builder.Entity<AuditLog>(b =>
        {
            b.ToTable("AuditLogs");
            b.HasKey(a => a.Id);
            b.Property(a => a.ActorUserName).HasMaxLength(128);
            b.Property(a => a.Action).HasMaxLength(128).IsRequired();
            b.Property(a => a.EntityType).HasMaxLength(80).IsRequired();
            b.Property(a => a.EntityId).HasMaxLength(128).IsRequired();
            b.Property(a => a.Summary).HasMaxLength(2000);
            b.Property(a => a.IpAddress).HasMaxLength(64);
            b.HasIndex(a => a.CreatedAt);
            b.HasIndex(a => new { a.EntityType, a.EntityId });
        });

        builder.Entity<PlatformSetting>(b =>
        {
            b.ToTable("PlatformSettings");
            b.HasKey(s => s.Id);
            b.Property(s => s.Key).HasMaxLength(128).IsRequired();
            b.Property(s => s.Value).HasMaxLength(2000);
            b.Property(s => s.Category).HasMaxLength(64);
            b.Property(s => s.Description).HasMaxLength(500);
            b.HasIndex(s => s.Key).IsUnique();
        });
    }
}
