using Runtime.Abstractions.Interfaces;
using Runtime.Abstractions.Models;
using Runtime.Abstractions.Validation;

namespace Runtime.Native;

public sealed class NativeGameRuntime : IGameRuntime
{
    public string RuntimeKey => "native";
    public IReadOnlyCollection<string> SupportedPlatforms => ["windows", "linux", "macos"];
    public bool CanExecuteInWeb => false;

    public async Task<RuntimeValidationResult> ValidateTargetAsync(
        GameManifest manifest,
        ManifestTarget target,
        string? installDirectory,
        CancellationToken ct = default)
    {
        if (string.Equals(target.Platform, "windows", StringComparison.OrdinalIgnoreCase) &&
            !target.EntryPoint.EndsWith(".exe", StringComparison.OrdinalIgnoreCase))
        {
            return RuntimeValidationResult.Invalid(
                "NATIVE_WINDOWS_EXTENSION_INVALID",
                "Une cible native Windows doit cibler un binaire '.exe'.");
        }

        if (string.IsNullOrWhiteSpace(installDirectory))
        {
            return RuntimeValidationResult.Valid();
        }

        var fullPath = ManifestSecurityValidator.ResolveConfinedPath(installDirectory, target.EntryPoint);
        if (string.Equals(target.Platform, "macos", StringComparison.OrdinalIgnoreCase) &&
            target.EntryPoint.EndsWith(".app", StringComparison.OrdinalIgnoreCase) &&
            Directory.Exists(fullPath))
        {
            return RuntimeValidationResult.Valid();
        }

        if (!File.Exists(fullPath))
        {
            return RuntimeValidationResult.Invalid("NATIVE_BINARY_MISSING", $"Binaire natif introuvable : '{target.EntryPoint}'.");
        }

        var header = new byte[4];
        await using var fs = new FileStream(fullPath, FileMode.Open, FileAccess.Read, FileShare.Read);
        var read = await fs.ReadAsync(header.AsMemory(0, 4), ct).ConfigureAwait(false);

        if (string.Equals(target.Platform, "windows", StringComparison.OrdinalIgnoreCase))
        {
            if (read < 2 || header[0] != 0x4D || header[1] != 0x5A) // 'MZ' PE header
            {
                return RuntimeValidationResult.Invalid("INVALID_PE_HEADER", "Signature exécutable Windows PE (MZ) invalide.");
            }
        }
        else if (string.Equals(target.Platform, "linux", StringComparison.OrdinalIgnoreCase))
        {
            if (read < 4 || header[0] != 0x7F || header[1] != (byte)'E' || header[2] != (byte)'L' || header[3] != (byte)'F')
            {
                return RuntimeValidationResult.Invalid("INVALID_ELF_HEADER", "Signature exécutable Linux ELF invalide.");
            }
        }
        else if (string.Equals(target.Platform, "macos", StringComparison.OrdinalIgnoreCase))
        {
            var isMachO = read == 4 &&
                          ((header[0] == 0xCF && header[1] == 0xFA && header[2] == 0xED && header[3] == 0xFE) ||
                           (header[0] == 0xFE && header[1] == 0xED && header[2] == 0xFA && header[3] == 0xCF) ||
                           (header[0] == 0xCA && header[1] == 0xFE && header[2] == 0xBA && header[3] == 0xBE));
            if (!isMachO)
            {
                return RuntimeValidationResult.Invalid("INVALID_MACHO_HEADER", "Signature exécutable macOS Mach-O invalide.");
            }
        }

        return RuntimeValidationResult.Valid();
    }

    public Task<DependencyCheckResult> CheckDependenciesAsync(
        ManifestTarget target,
        CancellationToken ct = default) =>
        Task.FromResult(DependencyCheckResult.Ok(version: $"OS Native ({target.Platform}/{target.Architecture ?? "x64"})"));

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
                ["GAMELAUNCHER_SANDBOX"] = "1",
                ["GAMELAUNCHER_GAME_SLUG"] = request.GameSlug
            },
            ["no-shell", "least-privilege"]));
    }

    public Task<GameLaunchPlan> BuildLaunchSpecAsync(
        GameLaunchRequest request,
        ManifestTarget target,
        DependencyCheckResult dependencies,
        PreparedRuntimeEnvironment environment,
        CancellationToken ct = default)
    {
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
