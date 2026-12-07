using System.Runtime.InteropServices;
using Runtime.Abstractions.Interfaces;
using Runtime.Abstractions.Models;
using Runtime.Abstractions.Validation;

namespace Runtime.Python;

public sealed class PythonGameRuntime : IGameRuntime
{
    public string RuntimeKey => "python";
    public IReadOnlyCollection<string> SupportedPlatforms => ["windows", "linux", "macos"];
    public bool CanExecuteInWeb => false;

    public Task<RuntimeValidationResult> ValidateTargetAsync(
        GameManifest manifest,
        ManifestTarget target,
        string? installDirectory,
        CancellationToken ct = default)
    {
        if (!target.EntryPoint.EndsWith(".py", StringComparison.OrdinalIgnoreCase))
        {
            return Task.FromResult(RuntimeValidationResult.Invalid(
                "PYTHON_ENTRYPOINT_INVALID",
                $"Le runtime Python requiert un script '.py' confiné (reçu : '{target.EntryPoint}')."));
        }

        if (!string.IsNullOrWhiteSpace(installDirectory))
        {
            var scriptPath = ManifestSecurityValidator.ResolveConfinedPath(installDirectory, target.EntryPoint);
            if (!File.Exists(scriptPath))
            {
                return Task.FromResult(RuntimeValidationResult.Invalid("PYTHON_SCRIPT_MISSING", $"Script Python introuvable : '{target.EntryPoint}'."));
            }
        }

        return Task.FromResult(RuntimeValidationResult.Valid());
    }

    public Task<DependencyCheckResult> CheckDependenciesAsync(
        ManifestTarget target,
        CancellationToken ct = default)
    {
        var candidates = RuntimeInformation.IsOSPlatform(OSPlatform.Windows)
            ? new[] { "python.exe", "python3.exe" }
            : new[] { "python3", "python" };

        var pathEnv = Environment.GetEnvironmentVariable("PATH") ?? string.Empty;
        foreach (var dir in pathEnv.Split(Path.PathSeparator, StringSplitOptions.RemoveEmptyEntries))
        {
            foreach (var bin in candidates)
            {
                var full = Path.Combine(dir.Trim(), bin);
                if (File.Exists(full))
                {
                    return Task.FromResult(DependencyCheckResult.Ok(full, "Python 3"));
                }
            }
        }

        return Task.FromResult(DependencyCheckResult.Missing("python3"));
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
            new Dictionary<string, string>
            {
                ["PYTHONDONTWRITEBYTECODE"] = "1",
                ["PYTHONNOUSERSITE"] = "1",
                ["GAMELAUNCHER_SANDBOX"] = "1"
            },
            ["no-shell", "python-isolated"]));
    }

    public Task<GameLaunchPlan> BuildLaunchSpecAsync(
        GameLaunchRequest request,
        ManifestTarget target,
        DependencyCheckResult dependencies,
        PreparedRuntimeEnvironment environment,
        CancellationToken ct = default)
    {
        var pythonBin = dependencies.ResolvedExecutablePath
                        ?? throw new InvalidOperationException("Interpréteur Python introuvable.");
        var baseDir = request.InstallDirectory ?? Environment.CurrentDirectory;
        var scriptPath = ManifestSecurityValidator.ResolveConfinedPath(baseDir, target.EntryPoint);

        var args = new List<string> { "-B", scriptPath };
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
            ExecutablePath = pythonBin,
            Arguments = args,
            WorkingDirectory = environment.WorkingDirectory,
            EnvironmentVariables = environment.EnvironmentVariables,
            LeastPrivilegeNoShell = true,
            SandboxFlags = environment.SandboxFlags
        });
    }
}
