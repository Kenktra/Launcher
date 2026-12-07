using System.Runtime.InteropServices;
using Runtime.Abstractions.Interfaces;
using Runtime.Abstractions.Models;
using Runtime.Abstractions.Validation;

namespace Runtime.Java;

public sealed class JavaGameRuntime : IGameRuntime
{
    public string RuntimeKey => "java";
    public IReadOnlyCollection<string> SupportedPlatforms => ["windows", "linux", "macos"];
    public bool CanExecuteInWeb => false;

    public async Task<RuntimeValidationResult> ValidateTargetAsync(
        GameManifest manifest,
        ManifestTarget target,
        string? installDirectory,
        CancellationToken ct = default)
    {
        if (!target.EntryPoint.EndsWith(".jar", StringComparison.OrdinalIgnoreCase))
        {
            return RuntimeValidationResult.Invalid(
                "JAVA_ENTRYPOINT_INVALID",
                $"Le runtime Java requiert une archive '.jar' (reçu : '{target.EntryPoint}').");
        }

        if (!string.IsNullOrWhiteSpace(installDirectory))
        {
            var jarPath = ManifestSecurityValidator.ResolveConfinedPath(installDirectory, target.EntryPoint);
            if (!File.Exists(jarPath))
            {
                return RuntimeValidationResult.Invalid("JAVA_JAR_MISSING", $"Archive JAR introuvable : '{target.EntryPoint}'.");
            }

            var magic = new byte[4];
            await using var fs = new FileStream(jarPath, FileMode.Open, FileAccess.Read, FileShare.Read);
            var read = await fs.ReadAsync(magic.AsMemory(0, 4), ct).ConfigureAwait(false);
            if (read < 2 || magic[0] != 0x50 || magic[1] != 0x4B) // PK zip header
            {
                return RuntimeValidationResult.Invalid("JAVA_JAR_CORRUPT", "Signature d'archive JAR/ZIP invalide.");
            }
        }

        return RuntimeValidationResult.Valid();
    }

    public Task<DependencyCheckResult> CheckDependenciesAsync(
        ManifestTarget target,
        CancellationToken ct = default)
    {
        var binName = RuntimeInformation.IsOSPlatform(OSPlatform.Windows) ? "java.exe" : "java";
        var javaHome = Environment.GetEnvironmentVariable("JAVA_HOME");
        if (!string.IsNullOrWhiteSpace(javaHome))
        {
            var candidate = Path.Combine(javaHome, "bin", binName);
            if (File.Exists(candidate))
            {
                return Task.FromResult(DependencyCheckResult.Ok(candidate, "JRE (JAVA_HOME)"));
            }
        }

        var pathEnv = Environment.GetEnvironmentVariable("PATH") ?? string.Empty;
        foreach (var dir in pathEnv.Split(Path.PathSeparator, StringSplitOptions.RemoveEmptyEntries))
        {
            var candidate = Path.Combine(dir.Trim(), binName);
            if (File.Exists(candidate))
            {
                return Task.FromResult(DependencyCheckResult.Ok(candidate, "JRE (PATH)"));
            }
        }

        return Task.FromResult(DependencyCheckResult.Missing("java-jre"));
    }

    public Task<PreparedRuntimeEnvironment> PrepareEnvironmentAsync(
        GameLaunchRequest request,
        ManifestTarget target,
        DependencyCheckResult dependencies,
        CancellationToken ct = default)
    {
        var baseDir = request.InstallDirectory ?? Environment.CurrentDirectory;
        var workDir = string.IsNullOrWhiteSpace(target.WorkingDirectory)
            ? Path.GetDirectoryName(ManifestSecurityValidator.ResolveConfinedPath(baseDir, target.EntryPoint)) ?? baseDir
            : ManifestSecurityValidator.ResolveConfinedPath(baseDir, target.WorkingDirectory);

        return Task.FromResult(new PreparedRuntimeEnvironment(
            workDir,
            null,
            new Dictionary<string, string> { ["GAMELAUNCHER_SANDBOX"] = "1" },
            ["no-shell", "jvm-jar"]));
    }

    public Task<GameLaunchPlan> BuildLaunchSpecAsync(
        GameLaunchRequest request,
        ManifestTarget target,
        DependencyCheckResult dependencies,
        PreparedRuntimeEnvironment environment,
        CancellationToken ct = default)
    {
        var javaBin = dependencies.ResolvedExecutablePath
                      ?? throw new InvalidOperationException("Exécutable JRE 'java' non disponible.");
        var baseDir = request.InstallDirectory ?? Environment.CurrentDirectory;
        var jarPath = ManifestSecurityValidator.ResolveConfinedPath(baseDir, target.EntryPoint);

        var args = new List<string> { "-jar", jarPath };
        if (target.Arguments is { Count: > 0 })
        {
            args.AddRange(target.Arguments);
        }

        return Task.FromResult(new GameLaunchPlan
        {
            Allowed = true,
            LaunchMode = "desktop-process",
            RuntimeKey = RuntimeKey,
            Platform = target.Platform,
            Architecture = target.Architecture ?? "any",
            ExecutablePath = javaBin,
            Arguments = args,
            WorkingDirectory = environment.WorkingDirectory,
            EnvironmentVariables = environment.EnvironmentVariables,
            LeastPrivilegeNoShell = true,
            SandboxFlags = environment.SandboxFlags
        });
    }
}
