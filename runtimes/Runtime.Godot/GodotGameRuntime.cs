using Runtime.Abstractions.Interfaces;
using Runtime.Abstractions.Models;
using Runtime.Abstractions.Validation;

namespace Runtime.Godot;

public sealed class GodotGameRuntime : IGameRuntime
{
    public string RuntimeKey => "godot";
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
                    "GODOT_WEB_ENTRYPOINT_INVALID",
                    "Un export Godot Web doit cibler un fichier '.html'."));
            }

            if (!string.IsNullOrWhiteSpace(installDirectory))
            {
                var hasWasm = Directory.EnumerateFiles(installDirectory, "*.wasm", SearchOption.AllDirectories).Any();
                var hasPck = Directory.EnumerateFiles(installDirectory, "*.pck", SearchOption.AllDirectories).Any();
                if (!hasWasm || !hasPck)
                {
                    return Task.FromResult(RuntimeValidationResult.Invalid(
                        "GODOT_WEB_PACK_MISSING",
                        "Structure Godot Web incomplète : fichiers '.wasm' et '.pck' requis."));
                }
            }

            return Task.FromResult(RuntimeValidationResult.Valid());
        }

        if (!string.IsNullOrWhiteSpace(installDirectory))
        {
            var exePath = ManifestSecurityValidator.ResolveConfinedPath(installDirectory, target.EntryPoint);
            if (!File.Exists(exePath))
            {
                return Task.FromResult(RuntimeValidationResult.Invalid(
                    "GODOT_EXECUTABLE_MISSING",
                    $"Exécutable Godot introuvable : '{target.EntryPoint}'."));
            }

            var exeDir = Path.GetDirectoryName(exePath) ?? installDirectory;
            var hasPck = Directory.EnumerateFiles(exeDir, "*.pck", SearchOption.TopDirectoryOnly).Any();
            if (!hasPck)
            {
                return Task.FromResult(RuntimeValidationResult.Invalid(
                    "GODOT_PCK_MISSING",
                    "Archive de ressources Godot ('.pck') introuvable à côté de l'exécutable."));
            }
        }

        return Task.FromResult(RuntimeValidationResult.Valid());
    }

    public Task<DependencyCheckResult> CheckDependenciesAsync(
        ManifestTarget target,
        CancellationToken ct = default) =>
        Task.FromResult(DependencyCheckResult.Ok(version: "Godot Engine Runtime"));

    public Task<PreparedRuntimeEnvironment> PrepareEnvironmentAsync(
        GameLaunchRequest request,
        ManifestTarget target,
        DependencyCheckResult dependencies,
        CancellationToken ct = default)
    {
        if (string.Equals(target.Platform, "web", StringComparison.OrdinalIgnoreCase))
        {
            return Task.FromResult(new PreparedRuntimeEnvironment(
                request.InstallDirectory ?? "godot-wasm-sandbox",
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
            ["no-shell", "godot-runner"]));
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
