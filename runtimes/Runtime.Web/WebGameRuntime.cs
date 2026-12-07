using Runtime.Abstractions.Interfaces;
using Runtime.Abstractions.Models;
using Runtime.Abstractions.Validation;

namespace Runtime.Web;

public sealed class WebGameRuntime : IGameRuntime
{
    public string RuntimeKey => "web";
    public IReadOnlyCollection<string> Aliases => ["html5"];
    public IReadOnlyCollection<string> SupportedPlatforms => ["web", "windows", "linux", "macos"];
    public bool CanExecuteInWeb => true;

    public bool SupportsWebTarget(ManifestTarget target) =>
        string.Equals(target.Platform, "web", StringComparison.OrdinalIgnoreCase);

    public Task<RuntimeValidationResult> ValidateTargetAsync(
        GameManifest manifest,
        ManifestTarget target,
        string? installDirectory,
        CancellationToken ct = default)
    {
        if (!target.EntryPoint.EndsWith(".html", StringComparison.OrdinalIgnoreCase) &&
            !target.EntryPoint.EndsWith(".htm", StringComparison.OrdinalIgnoreCase))
        {
            return Task.FromResult(RuntimeValidationResult.Invalid(
                "WEB_ENTRYPOINT_INVALID",
                $"Un jeu Web/HTML5 doit pointer vers un fichier .html (reçu : '{target.EntryPoint}')."));
        }

        if (!string.IsNullOrWhiteSpace(installDirectory))
        {
            var entryPath = ManifestSecurityValidator.ResolveConfinedPath(installDirectory, target.EntryPoint);
            if (!File.Exists(entryPath))
            {
                return Task.FromResult(RuntimeValidationResult.Invalid(
                    "WEB_ENTRYPOINT_MISSING",
                    $"Fichier HTML introuvable : '{target.EntryPoint}'."));
            }
        }

        return Task.FromResult(RuntimeValidationResult.Valid());
    }

    public Task<DependencyCheckResult> CheckDependenciesAsync(
        ManifestTarget target,
        CancellationToken ct = default) =>
        Task.FromResult(DependencyCheckResult.Ok(executablePath: "sandbox-iframe", version: "HTML5/ES2024"));

    public Task<PreparedRuntimeEnvironment> PrepareEnvironmentAsync(
        GameLaunchRequest request,
        ManifestTarget target,
        DependencyCheckResult dependencies,
        CancellationToken ct = default)
    {
        var workDir = request.InstallDirectory ?? "web-sandbox";
        var sandboxFlags = new[]
        {
            "allow-scripts",
            "allow-pointer-lock",
            "csp:default-src 'self' 'unsafe-inline' blob: data:"
        };
        return Task.FromResult(new PreparedRuntimeEnvironment(
            workDir,
            null,
            new Dictionary<string, string>(),
            sandboxFlags));
    }

    public Task<GameLaunchPlan> BuildLaunchSpecAsync(
        GameLaunchRequest request,
        ManifestTarget target,
        DependencyCheckResult dependencies,
        PreparedRuntimeEnvironment environment,
        CancellationToken ct = default)
    {
        var baseUrl = string.IsNullOrWhiteSpace(request.WebPlayBaseUrl)
            ? $"/api/builds/web-play/{request.GameSlug}"
            : request.WebPlayBaseUrl.TrimEnd('/');

        var launchUrl = $"{baseUrl}/{target.EntryPoint.TrimStart('/')}";

        return Task.FromResult(new GameLaunchPlan
        {
            Allowed = true,
            LaunchMode = "web-sandbox",
            RuntimeKey = RuntimeKey,
            Platform = target.Platform,
            Architecture = target.Architecture ?? "any",
            WebLaunchUrl = launchUrl,
            WorkingDirectory = environment.WorkingDirectory,
            LeastPrivilegeNoShell = true,
            SandboxFlags = environment.SandboxFlags
        });
    }
}
