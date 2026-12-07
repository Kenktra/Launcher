using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;

namespace GameLauncher.Infrastructure.Persistence;

public sealed class DesignTimeDbContextFactory : IDesignTimeDbContextFactory<GameLauncherDbContext>
{
    public GameLauncherDbContext CreateDbContext(string[] args)
    {
        var connectionString =
            Environment.GetEnvironmentVariable("ConnectionStrings__DefaultConnection") ??
            "Host=127.0.0.1;Port=5432;Database=gamelauncher_db;Username=gamelauncher;Password=gamelauncher_dev_local";

        var optionsBuilder = new DbContextOptionsBuilder<GameLauncherDbContext>();
        optionsBuilder.UseNpgsql(connectionString, npgsql =>
        {
            npgsql.MigrationsAssembly(typeof(GameLauncherDbContext).Assembly.FullName);
        });

        return new GameLauncherDbContext(optionsBuilder.Options);
    }
}
