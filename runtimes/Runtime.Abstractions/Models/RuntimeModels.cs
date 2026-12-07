using System.Runtime.InteropServices;

namespace Runtime.Abstractions.Models;

public enum LaunchLifecycleStep
{
    FetchingGameInfo = 1,
    CheckingAvailability = 2,
    CheckingPlatform = 3,
    CheckingArchitecture = 4,
    VerifyingFiles = 5,
    CheckingDependencies = 6,
    PreparingEnvironment = 7,
    LaunchingProcess = 8,
    MonitoringState = 9,
    ProcessExited = 10,
    RecordingHistory = 11,
    LaunchError = 12
}

public sealed record LaunchLifecycleEvent(
    LaunchLifecycleStep Step,
    int StepNumber,
    DateTimeOffset TimestampUtc,
    bool Success,
    string Message,
    string? ErrorCode = null);

public sealed record RuntimeValidationResult(
    bool IsValid,
    IReadOnlyList<string> Errors,
    string? ErrorCode = null)
{
    public static RuntimeValidationResult Valid() => new(true, []);
    public static RuntimeValidationResult Invalid(string errorCode, params string[] errors) => new(false, errors, errorCode);
}

public sealed record DependencyCheckResult(
    bool Satisfied,
    string? ResolvedExecutablePath,
    string? DetectedVersion,
    IReadOnlyList<string> MissingDependencies)
{
    public static DependencyCheckResult Ok(string? executablePath = null, string? version = null) =>
        new(true, executablePath, version, []);

    public static DependencyCheckResult Missing(params string[] missing) =>
        new(false, null, null, missing);
}

public sealed record PreparedRuntimeEnvironment(
    string WorkingDirectory,
    string? SaveDataDirectory,
    IReadOnlyDictionary<string, string> EnvironmentVariables,
    IReadOnlyList<string> SandboxFlags);

public sealed record GameLaunchRequest
{
    public Guid GameEntityId { get; init; }
    public Guid? UserId { get; init; }
    public Guid? BuildId { get; init; }
    public string GameSlug { get; init; } = string.Empty;
    public bool IsGameAvailable { get; init; } = true;
    public string Environment { get; init; } = "desktop"; // "web" | "desktop"
    public string RequestedPlatform { get; init; } = string.Empty;
    public string RequestedRuntime { get; init; } = string.Empty;
    public string HostPlatform { get; init; } = DetectCurrentOsPlatform();
    public string HostArchitecture { get; init; } = DetectCurrentArchitecture();
    public string? InstallDirectory { get; init; }
    public string? WebPlayBaseUrl { get; init; }
    public bool ExecuteProcess { get; init; }
    public TimeSpan MaxExecutionDuration { get; init; } = TimeSpan.FromSeconds(15);

    public static string DetectCurrentOsPlatform()
    {
        if (RuntimeInformation.IsOSPlatform(OSPlatform.Windows)) return "windows";
        if (RuntimeInformation.IsOSPlatform(OSPlatform.Linux)) return "linux";
        if (RuntimeInformation.IsOSPlatform(OSPlatform.OSX)) return "macos";
        return "web";
    }

    public static string DetectCurrentArchitecture() => RuntimeInformation.ProcessArchitecture switch
    {
        Architecture.X64 => "x64",
        Architecture.Arm64 => "arm64",
        _ => "any"
    };
}

public sealed record GameLaunchPlan
{
    public bool Allowed { get; init; }
    public string LaunchMode { get; init; } = "desktop-process"; // "web-sandbox" | "desktop-process"
    public string RuntimeKey { get; init; } = string.Empty;
    public string Platform { get; init; } = string.Empty;
    public string Architecture { get; init; } = "any";
    public string? ExecutablePath { get; init; }
    public IReadOnlyList<string> Arguments { get; init; } = [];
    public string? WorkingDirectory { get; init; }
    public IReadOnlyDictionary<string, string> EnvironmentVariables { get; init; } = new Dictionary<string, string>();
    public string? WebLaunchUrl { get; init; }
    public bool LeastPrivilegeNoShell { get; init; } = true;
    public IReadOnlyList<string> SandboxFlags { get; init; } = [];
}

public sealed record GameLaunchExecutionResult
{
    public Guid LaunchId { get; init; }
    public bool Allowed { get; init; }
    public bool Succeeded { get; init; }
    public GameLaunchPlan? Plan { get; init; }
    public int? ExitCode { get; init; }
    public double DurationSeconds { get; init; }
    public string? ErrorCode { get; init; }
    public string? Message { get; init; }
    public IReadOnlyList<LaunchLifecycleEvent> LifecycleEvents { get; init; } = [];
}
