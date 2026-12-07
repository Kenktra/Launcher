using Runtime.Abstractions.Models;

namespace Runtime.Abstractions.Interfaces;

public interface IGameRuntime
{
    string RuntimeKey { get; }
    IReadOnlyCollection<string> Aliases => [];
    IReadOnlyCollection<string> SupportedPlatforms { get; }
    bool CanExecuteInWeb { get; }

    bool SupportsWebTarget(ManifestTarget target) =>
        CanExecuteInWeb && string.Equals(target.Platform, "web", StringComparison.OrdinalIgnoreCase);

    Task<RuntimeValidationResult> ValidateTargetAsync(
        GameManifest manifest,
        ManifestTarget target,
        string? installDirectory,
        CancellationToken ct = default);

    Task<DependencyCheckResult> CheckDependenciesAsync(
        ManifestTarget target,
        CancellationToken ct = default);

    Task<PreparedRuntimeEnvironment> PrepareEnvironmentAsync(
        GameLaunchRequest request,
        ManifestTarget target,
        DependencyCheckResult dependencies,
        CancellationToken ct = default);

    Task<GameLaunchPlan> BuildLaunchSpecAsync(
        GameLaunchRequest request,
        ManifestTarget target,
        DependencyCheckResult dependencies,
        PreparedRuntimeEnvironment environment,
        CancellationToken ct = default);
}

public interface IGameLaunchHistorySink
{
    Task RecordAsync(
        GameLaunchRequest request,
        GameLaunchExecutionResult result,
        CancellationToken ct = default);
}
