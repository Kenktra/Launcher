using System.Diagnostics;
using System.Runtime.InteropServices;
using Runtime.Abstractions.Interfaces;
using Runtime.Abstractions.Models;
using Runtime.Abstractions.Validation;

namespace Runtime.DotNet;

public sealed class DotNetGameRuntime : IGameRuntime
{
    public string RuntimeKey => "dotnet";
    public IReadOnlyCollection<string> SupportedPlatforms => ["windows", "linux", "macos"];
    public bool CanExecuteInWeb => false;

    public Task<RuntimeValidationResult> ValidateTargetAsync(
        GameManifest manifest,
        ManifestTarget target,
        string? installDirectory,
        CancellationToken ct = default)
    {
        var isDll = target.EntryPoint.EndsWith(".dll", StringComparison.OrdinalIgnoreCase);
        var isExe = target.EntryPoint.EndsWith(".exe", StringComparison.OrdinalIgnoreCase);

        if (!isDll && !isExe && string.Equals(target.Platform, "windows", StringComparison.OrdinalIgnoreCase))
        {
            return Task.FromResult(RuntimeValidationResult.Invalid(
                "DOTNET_ENTRYPOINT_INVALID",
                "Un jeu .NET sous Windows doit cibler un assemblage '.dll' ou un hôte '.exe'."));
        }

        if (!string.IsNullOrWhiteSpace(installDirectory))
        {
            var entryPath = ManifestSecurityValidator.ResolveConfinedPath(installDirectory, target.EntryPoint);
            if (!File.Exists(entryPath))
            {
                return Task.FromResult(RuntimeValidationResult.Invalid(
                    "DOTNET_BINARY_MISSING",
                    $"Assemblage .NET introuvable : '{target.EntryPoint}'."));
            }

            var runtimeConfig = Path.ChangeExtension(entryPath, ".runtimeconfig.json");
            if (isDll && !File.Exists(runtimeConfig))
            {
                return Task.FromResult(RuntimeValidationResult.Invalid(
                    "DOTNET_RUNTIMECONFIG_MISSING",
                    $"Fichier '{Path.GetFileName(runtimeConfig)}' requis pour un lancement managé '.dll'."));
            }
        }

        return Task.FromResult(RuntimeValidationResult.Valid());
    }

    public async Task<DependencyCheckResult> CheckDependenciesAsync(
        ManifestTarget target,
        CancellationToken ct = default)
    {
        var dotnetExe = ResolveDotNetHostPath();
        if (dotnetExe is null)
        {
            return DependencyCheckResult.Missing("dotnet-runtime");
        }

        try
        {
            var psi = new ProcessStartInfo
            {
                FileName = dotnetExe,
                UseShellExecute = false,
                RedirectStandardOutput = true,
                RedirectStandardError = true,
                CreateNoWindow = true
            };
            psi.ArgumentList.Add("--version");

            using var proc = Process.Start(psi);
            if (proc is null) return DependencyCheckResult.Missing("dotnet-runtime");

            var output = await proc.StandardOutput.ReadToEndAsync(ct).ConfigureAwait(false);
            await proc.WaitForExitAsync(ct).ConfigureAwait(false);

            return proc.ExitCode == 0
                ? DependencyCheckResult.Ok(dotnetExe, $".NET {output.Trim()}")
                : DependencyCheckResult.Ok(dotnetExe, $".NET {Environment.Version}");
        }
        catch
        {
            return DependencyCheckResult.Ok(dotnetExe, $".NET {Environment.Version}");
        }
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
                ["DOTNET_CLI_TELEMETRY_OPTOUT"] = "1",
                ["GAMELAUNCHER_SANDBOX"] = "1"
            },
            ["no-shell", "managed-dotnet"]));
    }

    public Task<GameLaunchPlan> BuildLaunchSpecAsync(
        GameLaunchRequest request,
        ManifestTarget target,
        DependencyCheckResult dependencies,
        PreparedRuntimeEnvironment environment,
        CancellationToken ct = default)
    {
        var baseDir = request.InstallDirectory ?? Environment.CurrentDirectory;
        var targetFile = ManifestSecurityValidator.ResolveConfinedPath(baseDir, target.EntryPoint);
        var isDll = targetFile.EndsWith(".dll", StringComparison.OrdinalIgnoreCase);

        string executable;
        var args = new List<string>();

        if (isDll)
        {
            executable = dependencies.ResolvedExecutablePath
                         ?? throw new InvalidOperationException("Hôte 'dotnet' introuvable.");
            args.Add(targetFile);
        }
        else
        {
            executable = targetFile;
        }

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
            Architecture = target.Architecture ?? "x64",
            ExecutablePath = executable,
            Arguments = args,
            WorkingDirectory = environment.WorkingDirectory,
            EnvironmentVariables = environment.EnvironmentVariables,
            LeastPrivilegeNoShell = true,
            SandboxFlags = environment.SandboxFlags
        });
    }

    private static string? ResolveDotNetHostPath()
    {
        var binName = RuntimeInformation.IsOSPlatform(OSPlatform.Windows) ? "dotnet.exe" : "dotnet";
        var dotnetRoot = Environment.GetEnvironmentVariable("DOTNET_ROOT");
        if (!string.IsNullOrWhiteSpace(dotnetRoot))
        {
            var candidate = Path.Combine(dotnetRoot, binName);
            if (File.Exists(candidate)) return candidate;
        }

        var processPath = Environment.ProcessPath;
        if (!string.IsNullOrWhiteSpace(processPath) &&
            Path.GetFileName(processPath).Equals(binName, StringComparison.OrdinalIgnoreCase))
        {
            return processPath;
        }

        var pathEnv = Environment.GetEnvironmentVariable("PATH") ?? string.Empty;
        foreach (var dir in pathEnv.Split(Path.PathSeparator, StringSplitOptions.RemoveEmptyEntries))
        {
            var candidate = Path.Combine(dir.Trim(), binName);
            if (File.Exists(candidate)) return candidate;
        }

        var defaultWin = @"C:\Program Files\dotnet\dotnet.exe";
        if (RuntimeInformation.IsOSPlatform(OSPlatform.Windows) && File.Exists(defaultWin))
        {
            return defaultWin;
        }

        return null;
    }
}
