using Runtime.Abstractions.Interfaces;
using Runtime.Abstractions.Models;
using Runtime.Abstractions.Validation;

namespace Runtime.Unity;

public sealed class UnityGameRuntime : IGameRuntime
{
    public string RuntimeKey => "unity";
    public IReadOnlyCollection<string> SupportedPlatforms => ["windows", "linux", "macos", "web"];
    public bool CanExecuteInWeb => true;

    public bool SupportsWebTarget(ManifestTarget target) =>
        string.Equals(target.Platform, "web", StringComparison.OrdinalIgnoreCase);

    public Task<RuntimeValidationResult> ValidateTargetAsync(
        GameManifest manifest,
        ManifestTarget target,
        string? installDirectory,
        CancellationToken ct = default)
    {
        var isWeb = string.Equals(target.Platform, "web", StringComparison.OrdinalIgnoreCase);

        if (isWeb)
        {
            if (!target.EntryPoint.EndsWith(".html", StringComparison.OrdinalIgnoreCase))
            {
                return Task.FromResult(RuntimeValidationResult.Invalid(
                    "UNITY_WEBGL_ENTRYPOINT_INVALID",
                    "Un export Unity WebGL doit cibler 'index.html'."));
            }

            if (!string.IsNullOrWhiteSpace(installDirectory))
            {
                var buildDir = Path.Combine(installDirectory, "Build");
                var hasLoader = Directory.Exists(buildDir) &&
                                Directory.EnumerateFiles(buildDir, "*.loader.js", SearchOption.TopDirectoryOnly).Any();
                if (!hasLoader)
                {
                    return Task.FromResult(RuntimeValidationResult.Invalid(
                        "UNITY_WEBGL_LOADER_MISSING",
                        "Structure Unity WebGL incomplète : fichier 'Build/*.loader.js' introuvable."));
                }
            }
            else if (target.Files is { Count: > 0 } &&
                     !target.Files.Any(f => f.RelativePath.StartsWith("Build/", StringComparison.OrdinalIgnoreCase) &&
                                            f.RelativePath.EndsWith(".loader.js", StringComparison.OrdinalIgnoreCase)))
            {
                return Task.FromResult(RuntimeValidationResult.Invalid(
                    "UNITY_WEBGL_LOADER_MISSING",
                    "Le manifeste Unity WebGL doit inclure 'Build/*.loader.js'."));
            }

            return Task.FromResult(RuntimeValidationResult.Valid());
        }

        if (!string.IsNullOrWhiteSpace(installDirectory))
        {
            var exePath = ManifestSecurityValidator.ResolveConfinedPath(installDirectory, target.EntryPoint);
            if (!File.Exists(exePath) && !Directory.Exists(exePath))
            {
                return Task.FromResult(RuntimeValidationResult.Invalid(
                    "UNITY_EXECUTABLE_MISSING",
                    $"Exécutable Unity introuvable : '{target.EntryPoint}'."));
            }

            if (!string.Equals(target.Platform, "macos", StringComparison.OrdinalIgnoreCase))
            {
                var exeDir = Path.GetDirectoryName(exePath) ?? installDirectory;
                var expectedDataDir = Path.Combine(exeDir, $"{Path.GetFileNameWithoutExtension(exePath)}_Data");
                if (!Directory.Exists(expectedDataDir))
                {
                    return Task.FromResult(RuntimeValidationResult.Invalid(
                        "UNITY_DATA_FOLDER_MISSING",
                        $"Dossier de ressources Unity '{Path.GetFileName(expectedDataDir)}' manquant à côté de l'exécutable."));
                }
            }
        }

        return Task.FromResult(RuntimeValidationResult.Valid());
    }

    public Task<DependencyCheckResult> CheckDependenciesAsync(
        ManifestTarget target,
        CancellationToken ct = default) =>
        Task.FromResult(DependencyCheckResult.Ok(version: "Unity Player Runtime"));

    public Task<PreparedRuntimeEnvironment> PrepareEnvironmentAsync(
        GameLaunchRequest request,
        ManifestTarget target,
        DependencyCheckResult dependencies,
        CancellationToken ct = default)
    {
        if (string.Equals(target.Platform, "web", StringComparison.OrdinalIgnoreCase))
        {
            return Task.FromResult(new PreparedRuntimeEnvironment(
                request.InstallDirectory ?? "unity-webgl-sandbox",
                null,
                new Dictionary<string, string>(),
                ["allow-scripts", "allow-pointer-lock"]));
        }

        var baseDir = request.InstallDirectory ?? Environment.CurrentDirectory;
        var workDir = Path.GetDirectoryName(ManifestSecurityValidator.ResolveConfinedPath(baseDir, target.EntryPoint)) ?? baseDir;

        return Task.FromResult(new PreparedRuntimeEnvironment(
            workDir,
            null,
            new Dictionary<string, string> { ["GAMELAUNCHER_SANDBOX"] = "1" },
            ["no-shell", "unity-player"]));
    }

    public Task<GameLaunchPlan> BuildLaunchSpecAsync(
        GameLaunchRequest request,
        ManifestTarget target,
        DependencyCheckResult dependencies,
        PreparedRuntimeEnvironment environment,
        CancellationToken ct = default)
    {
        if (string.Equals(target.Platform, "web", StringComparison.OrdinalIgnoreCase))
        {
            var baseUrl = string.IsNullOrWhiteSpace(request.WebPlayBaseUrl)
                ? $"/api/builds/web-play/{request.GameSlug}"
                : request.WebPlayBaseUrl.TrimEnd('/');

            return Task.FromResult(new GameLaunchPlan
            {
                Allowed = true,
                LaunchMode = "web-sandbox",
                RuntimeKey = RuntimeKey,
                Platform = "web",
                Architecture = "any",
                WebLaunchUrl = $"{baseUrl}/{target.EntryPoint.TrimStart('/')}",
                WorkingDirectory = environment.WorkingDirectory,
                LeastPrivilegeNoShell = true,
                SandboxFlags = environment.SandboxFlags
            });
        }

        var baseDir = request.InstallDirectory ?? Environment.CurrentDirectory;
        var executable = ManifestSecurityValidator.ResolveConfinedPath(baseDir, target.EntryPoint);

        return Task.FromResult(new GameLaunchPlan
        {
            Allowed = true,
            LaunchMode = "desktop-process",
            RuntimeKey = RuntimeKey,
            Platform = target.Platform,
            Architecture = target.Architecture ?? "x64",
            ExecutablePath = executable,
            Arguments = target.Arguments ?? [],
            WorkingDirectory = environment.WorkingDirectory,
            EnvironmentVariables = environment.EnvironmentVariables,
            LeastPrivilegeNoShell = true,
            SandboxFlags = environment.SandboxFlags
        });
    }
}
