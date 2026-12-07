using System.Security.Cryptography;
using Runtime.Abstractions.Execution;
using Runtime.Abstractions.Interfaces;
using Runtime.Abstractions.Models;
using Runtime.DotNet;
using Runtime.Godot;
using Runtime.Java;
using Runtime.Native;
using Runtime.Python;
using Runtime.Unity;
using Runtime.Web;

namespace GameLauncher.Tests;

public sealed class UniversalGameRuntimeManagerTests
{
    private sealed class InMemoryLaunchHistorySink : IGameLaunchHistorySink
    {
        public List<(GameLaunchRequest Request, GameLaunchExecutionResult Result)> Entries { get; } = [];

        public Task RecordAsync(GameLaunchRequest request, GameLaunchExecutionResult result, CancellationToken ct = default)
        {
            Entries.Add((request, result));
            return Task.CompletedTask;
        }
    }

    private static (UniversalGameRuntimeManager Manager, InMemoryLaunchHistorySink Sink) CreateManager()
    {
        var sink = new InMemoryLaunchHistorySink();
        IGameRuntime[] runtimes =
        [
            new WebGameRuntime(),
            new NativeGameRuntime(),
            new DotNetGameRuntime(),
            new JavaGameRuntime(),
            new PythonGameRuntime(),
            new UnityGameRuntime(),
            new GodotGameRuntime()
        ];

        return (new UniversalGameRuntimeManager(runtimes, sink), sink);
    }

    [Theory]
    [InlineData("web")]
    [InlineData("html5")]
    [InlineData("native")]
    [InlineData("dotnet")]
    [InlineData("java")]
    [InlineData("python")]
    [InlineData("unity")]
    [InlineData("godot")]
    public void AllSevenRuntimesAndHtml5Alias_AreRegisteredAndResolvable(string runtimeKey)
    {
        var (manager, _) = CreateManager();

        var found = manager.TryGetRuntime(runtimeKey, out var runtime);

        Assert.True(found);
        Assert.NotNull(runtime);
    }

    [Theory]
    [InlineData("windows", "native")]
    [InlineData("windows", "dotnet")]
    [InlineData("windows", "java")]
    [InlineData("windows", "python")]
    [InlineData("linux", "unity")]
    [InlineData("macos", "godot")]
    public async Task ExecuteLifecycleAsync_BlocksAnyNativeTargetFromWebEnvironment(string platform, string runtime)
    {
        var (manager, sink) = CreateManager();
        var manifest = new GameManifest
        {
            ManifestVersion = 1,
            GameId = "iron-citadel",
            Name = "Iron Citadel",
            Version = "1.0.0",
            Developer = "Studio Nova",
            Targets =
            [
                new ManifestTarget
                {
                    Platform = platform,
                    Architecture = "x64",
                    Runtime = runtime,
                    EntryPoint = runtime switch
                    {
                        "java" => "game.jar",
                        "python" => "main.py",
                        _ => "IronCitadel.exe"
                    }
                }
            ]
        };

        var request = new GameLaunchRequest
        {
            GameEntityId = Guid.NewGuid(),
            GameSlug = "iron-citadel",
            IsGameAvailable = true,
            Environment = "web",
            RequestedPlatform = platform,
            RequestedRuntime = runtime,
            HostPlatform = "web",
            ExecuteProcess = false
        };

        var result = await manager.ExecuteLifecycleAsync(manifest, request);

        Assert.False(result.Allowed);
        Assert.False(result.Succeeded);
        Assert.Equal("WEB_NATIVE_LAUNCH_FORBIDDEN", result.ErrorCode);
        Assert.Contains(result.LifecycleEvents, e => e.Step == LaunchLifecycleStep.LaunchError);
        Assert.Single(sink.Entries);
    }

    [Fact]
    public async Task ExecuteLifecycleAsync_BlocksIncompatibleOperatingSystem_NoFakeCrossPlatform()
    {
        var (manager, _) = CreateManager();
        var manifest = new GameManifest
        {
            ManifestVersion = 1,
            GameId = "linux-only-tactics",
            Name = "Linux Only Tactics",
            Version = "1.0.0",
            Developer = "Studio Linux",
            Targets =
            [
                new ManifestTarget
                {
                    Platform = "linux",
                    Architecture = "x64",
                    Runtime = "native",
                    EntryPoint = "bin/game.x86_64"
                }
            ]
        };

        var request = new GameLaunchRequest
        {
            GameEntityId = Guid.NewGuid(),
            GameSlug = "linux-only-tactics",
            IsGameAvailable = true,
            Environment = "desktop",
            RequestedPlatform = "linux",
            RequestedRuntime = "native",
            HostPlatform = "windows",
            HostArchitecture = "x64",
            ExecuteProcess = false
        };

        var result = await manager.ExecuteLifecycleAsync(manifest, request);

        Assert.False(result.Allowed);
        Assert.Equal("OS_PLATFORM_MISMATCH", result.ErrorCode);
    }

    [Fact]
    public async Task ExecuteLifecycleAsync_BlocksCpuArchitectureMismatch()
    {
        var (manager, _) = CreateManager();
        var manifest = new GameManifest
        {
            ManifestVersion = 1,
            GameId = "arm-native-game",
            Name = "ARM Native Game",
            Version = "1.0.0",
            Developer = "Studio ARM",
            Targets =
            [
                new ManifestTarget
                {
                    Platform = "windows",
                    Architecture = "arm64",
                    Runtime = "native",
                    EntryPoint = "GameArm.exe"
                }
            ]
        };

        var request = new GameLaunchRequest
        {
            GameEntityId = Guid.NewGuid(),
            GameSlug = "arm-native-game",
            IsGameAvailable = true,
            Environment = "desktop",
            RequestedPlatform = "windows",
            RequestedRuntime = "native",
            HostPlatform = "windows",
            HostArchitecture = "x64",
            ExecuteProcess = false
        };

        var result = await manager.ExecuteLifecycleAsync(manifest, request);

        Assert.False(result.Allowed);
        Assert.Equal("CPU_ARCHITECTURE_MISMATCH", result.ErrorCode);
    }

    [Fact]
    public async Task ExecuteLifecycleAsync_WebRuntime_CompletesAllNominalLifecycleSteps()
    {
        var (manager, sink) = CreateManager();
        var manifest = new GameManifest
        {
            ManifestVersion = 1,
            GameId = "nebula-vanguard",
            Name = "Nebula Vanguard",
            Version = "1.2.0",
            Developer = "Studio Nova",
            Targets =
            [
                new ManifestTarget
                {
                    Platform = "web",
                    Architecture = "any",
                    Runtime = "html5",
                    EntryPoint = "index.html"
                }
            ]
        };

        var observedSteps = new List<LaunchLifecycleStep>();
        var request = new GameLaunchRequest
        {
            GameEntityId = Guid.NewGuid(),
            GameSlug = "nebula-vanguard",
            IsGameAvailable = true,
            Environment = "web",
            RequestedPlatform = "web",
            RequestedRuntime = "web",
            HostPlatform = "web",
            HostArchitecture = "any",
            WebPlayBaseUrl = "/api/builds/web-play/nebula-vanguard",
            ExecuteProcess = false
        };

        var result = await manager.ExecuteLifecycleAsync(manifest, request, evt => observedSteps.Add(evt.Step));

        Assert.True(result.Allowed);
        Assert.True(result.Succeeded);
        Assert.NotNull(result.Plan);
        Assert.Equal("web-sandbox", result.Plan!.LaunchMode);
        Assert.Equal("/api/builds/web-play/nebula-vanguard/index.html", result.Plan.WebLaunchUrl);
        Assert.True(result.Plan.LeastPrivilegeNoShell);

        LaunchLifecycleStep[] expectedOrder =
        [
            LaunchLifecycleStep.FetchingGameInfo,
            LaunchLifecycleStep.CheckingAvailability,
            LaunchLifecycleStep.CheckingPlatform,
            LaunchLifecycleStep.CheckingArchitecture,
            LaunchLifecycleStep.VerifyingFiles,
            LaunchLifecycleStep.CheckingDependencies,
            LaunchLifecycleStep.PreparingEnvironment,
            LaunchLifecycleStep.LaunchingProcess,
            LaunchLifecycleStep.MonitoringState,
            LaunchLifecycleStep.ProcessExited,
            LaunchLifecycleStep.RecordingHistory
        ];

        Assert.Equal(expectedOrder, observedSteps);
        Assert.Single(sink.Entries);
    }

    [Fact]
    public async Task ExecuteLifecycleAsync_DesktopNativeWithPeHeaderAndSha256_ValidatesAndBuildsLeastPrivilegePlan()
    {
        var (manager, _) = CreateManager();
        var installDir = Path.Combine(Path.GetTempPath(), $"gl_native_rt_{Guid.NewGuid():N}");
        Directory.CreateDirectory(installDir);

        try
        {
            // Minimal MZ PE header bytes for Windows executable verification
            byte[] peBytes = [0x4D, 0x5A, 0x90, 0x00, 0x03, 0x00, 0x00, 0x00];
            var exeSha256 = Convert.ToHexString(SHA256.HashData(peBytes)).ToLowerInvariant();
            await File.WriteAllBytesAsync(Path.Combine(installDir, "IronCitadel.exe"), peBytes);

            var manifest = new GameManifest
            {
                ManifestVersion = 1,
                GameId = "iron-citadel",
                Name = "Iron Citadel",
                Version = "1.0.0",
                Developer = "Studio Nova",
                Targets =
                [
                    new ManifestTarget
                    {
                        Platform = "windows",
                        Architecture = "x64",
                        Runtime = "native",
                        EntryPoint = "IronCitadel.exe",
                        Arguments = ["--windowed"],
                        Files =
                        [
                            new ManifestFileEntry
                            {
                                RelativePath = "IronCitadel.exe",
                                SizeBytes = peBytes.LongLength,
                                Sha256 = exeSha256
                            }
                        ]
                    }
                ]
            };

            var request = new GameLaunchRequest
            {
                GameEntityId = Guid.NewGuid(),
                GameSlug = "iron-citadel",
                IsGameAvailable = true,
                Environment = "desktop",
                RequestedPlatform = "windows",
                RequestedRuntime = "native",
                HostPlatform = "windows",
                HostArchitecture = "x64",
                InstallDirectory = installDir,
                ExecuteProcess = false
            };

            var result = await manager.ExecuteLifecycleAsync(manifest, request);

            Assert.True(result.Allowed, result.Message);
            Assert.NotNull(result.Plan);
            Assert.Equal("desktop-process", result.Plan!.LaunchMode);
            Assert.True(result.Plan.LeastPrivilegeNoShell);
            Assert.Equal("1", result.Plan.EnvironmentVariables["GAMELAUNCHER_SANDBOX"]);
            Assert.Contains("--windowed", result.Plan.Arguments);
        }
        finally
        {
            if (Directory.Exists(installDir))
            {
                Directory.Delete(installDir, recursive: true);
            }
        }
    }

    [Fact]
    public async Task IndividualRuntimes_RejectMalformedBinaryHeadersAndWrongExtensions()
    {
        var dummyManifest = new GameManifest
        {
            ManifestVersion = 1,
            GameId = "probe-game",
            Name = "Probe Game",
            Version = "1.0.0",
            Developer = "Probe Studio",
            Targets = []
        };

        // Java runtime requires .jar
        var javaRt = new JavaGameRuntime();
        var javaBad = await javaRt.ValidateTargetAsync(dummyManifest, new ManifestTarget
        {
            Platform = "windows",
            Runtime = "java",
            EntryPoint = "Start.exe"
        }, null);
        Assert.False(javaBad.IsValid);
        Assert.Equal("JAVA_ENTRYPOINT_INVALID", javaBad.ErrorCode);

        // Python runtime requires .py
        var pyRt = new PythonGameRuntime();
        var pyBad = await pyRt.ValidateTargetAsync(dummyManifest, new ManifestTarget
        {
            Platform = "windows",
            Runtime = "python",
            EntryPoint = "run.bat"
        }, null);
        Assert.False(pyBad.IsValid);
        Assert.Equal("PYTHON_ENTRYPOINT_INVALID", pyBad.ErrorCode);

        // Native Windows runtime rejects fake .exe without MZ header
        var tempDir = Path.Combine(Path.GetTempPath(), $"gl_badpe_{Guid.NewGuid():N}");
        Directory.CreateDirectory(tempDir);
        try
        {
            await File.WriteAllBytesAsync(Path.Combine(tempDir, "Fake.exe"), "NOT_AN_EXE"u8.ToArray());
            var nativeRt = new NativeGameRuntime();
            var peCheck = await nativeRt.ValidateTargetAsync(dummyManifest, new ManifestTarget
            {
                Platform = "windows",
                Runtime = "native",
                EntryPoint = "Fake.exe"
            }, tempDir);

            Assert.False(peCheck.IsValid);
            Assert.Equal("INVALID_PE_HEADER", peCheck.ErrorCode);
        }
        finally
        {
            if (Directory.Exists(tempDir))
            {
                Directory.Delete(tempDir, recursive: true);
            }
        }
    }
}
