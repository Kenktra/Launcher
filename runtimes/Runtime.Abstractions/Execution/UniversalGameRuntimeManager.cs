using System.Diagnostics;
using Runtime.Abstractions.Interfaces;
using Runtime.Abstractions.Models;
using Runtime.Abstractions.Validation;

namespace Runtime.Abstractions.Execution;

public sealed class UniversalGameRuntimeManager
{
    private readonly Dictionary<string, IGameRuntime> _runtimes = new(StringComparer.OrdinalIgnoreCase);
    private readonly IGameLaunchHistorySink? _historySink;

    public UniversalGameRuntimeManager(
        IEnumerable<IGameRuntime> runtimes,
        IGameLaunchHistorySink? historySink = null)
    {
        ArgumentNullException.ThrowIfNull(runtimes);
        _historySink = historySink;

        foreach (var runtime in runtimes)
        {
            _runtimes[runtime.RuntimeKey] = runtime;
            foreach (var alias in runtime.Aliases)
            {
                _runtimes[alias] = runtime;
            }
        }
    }

    public IReadOnlyCollection<string> RegisteredRuntimeKeys => _runtimes.Keys;

    public bool TryGetRuntime(string runtimeKey, out IGameRuntime? runtime) =>
        _runtimes.TryGetValue(runtimeKey, out runtime);

    /// <summary>
    /// Exécute rigoureusement les 12 étapes du cycle de vie de lancement :
    /// 1. Infos jeu -> 2. Disponibilité -> 3. Plateforme -> 4. Architecture ->
    /// 5. Fichiers/SHA-256 -> 6. Dépendances -> 7. Préparation env ->
    /// 8. Plan/Lancement moindre privilège -> 9. Suivi état -> 10. Fermeture ->
    /// 11. Historique -> 12. Gestion erreurs.
    /// </summary>
    public async Task<GameLaunchExecutionResult> ExecuteLifecycleAsync(
        GameManifest? manifest,
        GameLaunchRequest request,
        Action<LaunchLifecycleEvent>? onStepEvent = null,
        CancellationToken ct = default)
    {
        ArgumentNullException.ThrowIfNull(request);

        var launchId = Guid.NewGuid();
        var events = new List<LaunchLifecycleEvent>(12);
        var stopwatch = Stopwatch.StartNew();

        void Emit(LaunchLifecycleStep step, bool success, string message, string? errorCode = null)
        {
            var evt = new LaunchLifecycleEvent(step, (int)step, DateTimeOffset.UtcNow, success, message, errorCode);
            events.Add(evt);
            onStepEvent?.Invoke(evt);
        }

        async Task<GameLaunchExecutionResult> FailAsync(string errorCode, string message)
        {
            Emit(LaunchLifecycleStep.LaunchError, false, message, errorCode);
            stopwatch.Stop();
            var failedResult = new GameLaunchExecutionResult
            {
                LaunchId = launchId,
                Allowed = false,
                Succeeded = false,
                Plan = null,
                ExitCode = null,
                DurationSeconds = Math.Round(stopwatch.Elapsed.TotalSeconds, 3),
                ErrorCode = errorCode,
                Message = message,
                LifecycleEvents = events
            };

            if (_historySink is not null)
            {
                await _historySink.RecordAsync(request, failedResult, ct).ConfigureAwait(false);
            }

            return failedResult;
        }

        // Étape 1 : Récupération et validation des informations/manifeste du jeu
        if (manifest is null)
        {
            Emit(LaunchLifecycleStep.FetchingGameInfo, false, "Manifeste du jeu absent.", "MANIFEST_MISSING");
            return await FailAsync("MANIFEST_MISSING", "Impossible de récupérer le manifeste du jeu.").ConfigureAwait(false);
        }

        var manifestCheck = ManifestSecurityValidator.Validate(manifest);
        if (!manifestCheck.IsValid)
        {
            var errMsg = string.Join(" | ", manifestCheck.Errors);
            Emit(LaunchLifecycleStep.FetchingGameInfo, false, errMsg, manifestCheck.ErrorCode);
            return await FailAsync(manifestCheck.ErrorCode ?? "MANIFEST_INVALID", errMsg).ConfigureAwait(false);
        }

        Emit(LaunchLifecycleStep.FetchingGameInfo, true, $"Informations et manifeste v{manifest.ManifestVersion} chargés pour '{manifest.Name}' ({manifest.Version}).");

        // Étape 2 : Vérification de disponibilité + interdiction formelle de lancement natif depuis le Web
        if (!request.IsGameAvailable)
        {
            Emit(LaunchLifecycleStep.CheckingAvailability, false, "Ce jeu est actuellement indisponible ou suspendu.", "GAME_UNAVAILABLE");
            return await FailAsync("GAME_UNAVAILABLE", "Ce jeu n'est pas disponible au lancement.").ConfigureAwait(false);
        }

        var isWebEnv = string.Equals(request.Environment, "web", StringComparison.OrdinalIgnoreCase);

        if (isWebEnv)
        {
            var requestedRt = request.RequestedRuntime.Trim().ToLowerInvariant();
            var requestedPlat = string.IsNullOrWhiteSpace(request.RequestedPlatform)
                ? "web"
                : request.RequestedPlatform.Trim().ToLowerInvariant();

            if (!string.Equals(requestedPlat, "web", StringComparison.OrdinalIgnoreCase))
            {
                const string msg = "Sécurité : le lancement d'une cible native depuis le navigateur Web est formellement interdit.";
                Emit(LaunchLifecycleStep.CheckingAvailability, false, msg, "WEB_NATIVE_LAUNCH_FORBIDDEN");
                return await FailAsync("WEB_NATIVE_LAUNCH_FORBIDDEN", msg).ConfigureAwait(false);
            }

            if (!_runtimes.TryGetValue(requestedRt, out var candidateRt) || !candidateRt.CanExecuteInWeb)
            {
                var msg = $"Sécurité : le runtime '{request.RequestedRuntime}' est natif et ne peut jamais être exécuté depuis la plateforme Web.";
                Emit(LaunchLifecycleStep.CheckingAvailability, false, msg, "WEB_NATIVE_LAUNCH_FORBIDDEN");
                return await FailAsync("WEB_NATIVE_LAUNCH_FORBIDDEN", msg).ConfigureAwait(false);
            }
        }

        var target = SelectMatchingTarget(manifest, request);
        if (target is null)
        {
            var msg = $"Aucune cible compatible trouvée dans le manifeste pour platform='{request.RequestedPlatform}', runtime='{request.RequestedRuntime}'.";
            Emit(LaunchLifecycleStep.CheckingAvailability, false, msg, "TARGET_NOT_FOUND");
            return await FailAsync("TARGET_NOT_FOUND", msg).ConfigureAwait(false);
        }

        if (!_runtimes.TryGetValue(target.Runtime, out var runtime))
        {
            var msg = $"Aucun adaptateur runtime enregistré pour '{target.Runtime}'.";
            Emit(LaunchLifecycleStep.CheckingAvailability, false, msg, "RUNTIME_NOT_REGISTERED");
            return await FailAsync("RUNTIME_NOT_REGISTERED", msg).ConfigureAwait(false);
        }

        if (isWebEnv && !runtime.SupportsWebTarget(target))
        {
            const string msg = "Lancement natif bloqué depuis le Web : veuillez installer l'application Desktop GameLauncher.";
            Emit(LaunchLifecycleStep.CheckingAvailability, false, msg, "WEB_NATIVE_LAUNCH_FORBIDDEN");
            return await FailAsync("WEB_NATIVE_LAUNCH_FORBIDDEN", msg).ConfigureAwait(false);
        }

        Emit(LaunchLifecycleStep.CheckingAvailability, true, $"Cible disponible et autorisée ({target.Platform} / {target.Runtime}).");

        // Étape 3 : Vérification stricte de la compatibilité de plateforme (zéro fausse compatibilité croisée OS)
        if (!runtime.SupportedPlatforms.Contains(target.Platform, StringComparer.OrdinalIgnoreCase))
        {
            var msg = $"Le runtime '{runtime.RuntimeKey}' ne supporte pas la plateforme '{target.Platform}'.";
            Emit(LaunchLifecycleStep.CheckingPlatform, false, msg, "PLATFORM_UNSUPPORTED_BY_RUNTIME");
            return await FailAsync("PLATFORM_UNSUPPORTED_BY_RUNTIME", msg).ConfigureAwait(false);
        }

        if (!isWebEnv && !string.Equals(target.Platform, "web", StringComparison.OrdinalIgnoreCase))
        {
            if (!string.Equals(target.Platform, request.HostPlatform, StringComparison.OrdinalIgnoreCase))
            {
                var msg = $"Incompatibilité système d'exploitation : binaire prévu pour '{target.Platform}', hôte actuel '{request.HostPlatform}'.";
                Emit(LaunchLifecycleStep.CheckingPlatform, false, msg, "OS_PLATFORM_MISMATCH");
                return await FailAsync("OS_PLATFORM_MISMATCH", msg).ConfigureAwait(false);
            }
        }

        Emit(LaunchLifecycleStep.CheckingPlatform, true, $"Compatibilité plateforme validée ({target.Platform} sur hôte {request.HostPlatform}).");

        // Étape 4 : Vérification stricte de l'architecture matérielle (x64 / arm64 / any)
        var targetArch = string.IsNullOrWhiteSpace(target.Architecture) ? "any" : target.Architecture.ToLowerInvariant();
        if (!string.Equals(target.Platform, "web", StringComparison.OrdinalIgnoreCase) &&
            !string.Equals(targetArch, "any", StringComparison.OrdinalIgnoreCase) &&
            !string.Equals(request.HostArchitecture, "any", StringComparison.OrdinalIgnoreCase) &&
            !string.Equals(targetArch, request.HostArchitecture, StringComparison.OrdinalIgnoreCase))
        {
            var msg = $"Incompatibilité d'architecture CPU : binaire '{targetArch}', processeur hôte '{request.HostArchitecture}'.";
            Emit(LaunchLifecycleStep.CheckingArchitecture, false, msg, "CPU_ARCHITECTURE_MISMATCH");
            return await FailAsync("CPU_ARCHITECTURE_MISMATCH", msg).ConfigureAwait(false);
        }

        Emit(LaunchLifecycleStep.CheckingArchitecture, true, $"Architecture processeur compatible ({targetArch}).");

        // Étape 5 : Vérification des fichiers locaux, confinement et empreintes SHA-256 + structure runtime
        if (!string.IsNullOrWhiteSpace(request.InstallDirectory))
        {
            var integrity = await ManifestSecurityValidator
                .VerifyInstalledFilesIntegrityAsync(target, request.InstallDirectory, ct)
                .ConfigureAwait(false);

            if (!integrity.IsValid)
            {
                var err = string.Join(" | ", integrity.Errors);
                Emit(LaunchLifecycleStep.VerifyingFiles, false, err, integrity.ErrorCode);
                return await FailAsync(integrity.ErrorCode ?? "FILE_INTEGRITY_FAILED", err).ConfigureAwait(false);
            }
        }

        var runtimeValidation = await runtime
            .ValidateTargetAsync(manifest, target, request.InstallDirectory, ct)
            .ConfigureAwait(false);

        if (!runtimeValidation.IsValid)
        {
            var err = string.Join(" | ", runtimeValidation.Errors);
            Emit(LaunchLifecycleStep.VerifyingFiles, false, err, runtimeValidation.ErrorCode);
            return await FailAsync(runtimeValidation.ErrorCode ?? "RUNTIME_TARGET_INVALID", err).ConfigureAwait(false);
        }

        Emit(LaunchLifecycleStep.VerifyingFiles, true, "Intégrité des fichiers et structure du runtime validées.");

        // Étape 6 : Vérification des dépendances runtime (JRE, .NET, Python, etc.)
        var depCheck = await runtime.CheckDependenciesAsync(target, ct).ConfigureAwait(false);
        if (!depCheck.Satisfied)
        {
            var missing = string.Join(", ", depCheck.MissingDependencies);
            var msg = $"Dépendances d'exécution manquantes : {missing}.";
            Emit(LaunchLifecycleStep.CheckingDependencies, false, msg, "MISSING_RUNTIME_DEPENDENCIES");
            return await FailAsync("MISSING_RUNTIME_DEPENDENCIES", msg).ConfigureAwait(false);
        }

        Emit(LaunchLifecycleStep.CheckingDependencies, true, $"Dépendances vérifiées ({depCheck.DetectedVersion ?? "intégrées"}).");

        // Étape 7 : Préparation de l'environnement isolé
        PreparedRuntimeEnvironment preparedEnv;
        try
        {
            preparedEnv = await runtime
                .PrepareEnvironmentAsync(request, target, depCheck, ct)
                .ConfigureAwait(false);
            Emit(LaunchLifecycleStep.PreparingEnvironment, true, $"Environnement isolé préparé ({preparedEnv.WorkingDirectory}).");
        }
        catch (Exception ex)
        {
            Emit(LaunchLifecycleStep.PreparingEnvironment, false, ex.Message, "ENVIRONMENT_PREP_FAILED");
            return await FailAsync("ENVIRONMENT_PREP_FAILED", ex.Message).ConfigureAwait(false);
        }

        // Étape 8 : Construction du plan et lancement en moindre privilège (UseShellExecute = false)
        GameLaunchPlan plan;
        try
        {
            plan = await runtime
                .BuildLaunchSpecAsync(request, target, depCheck, preparedEnv, ct)
                .ConfigureAwait(false);
        }
        catch (Exception ex)
        {
            Emit(LaunchLifecycleStep.LaunchingProcess, false, ex.Message, "LAUNCH_SPEC_FAILED");
            return await FailAsync("LAUNCH_SPEC_FAILED", ex.Message).ConfigureAwait(false);
        }

        if (!plan.Allowed || !plan.LeastPrivilegeNoShell)
        {
            const string msg = "Plan de lancement refusé par la politique de moindre privilège.";
            Emit(LaunchLifecycleStep.LaunchingProcess, false, msg, "LEAST_PRIVILEGE_VIOLATION");
            return await FailAsync("LEAST_PRIVILEGE_VIOLATION", msg).ConfigureAwait(false);
        }

        int? exitCode = 0;

        if (request.ExecuteProcess && string.Equals(plan.LaunchMode, "desktop-process", StringComparison.Ordinal))
        {
            if (string.IsNullOrWhiteSpace(plan.ExecutablePath))
            {
                const string msg = "Aucun exécutable résolu pour le lancement Desktop.";
                Emit(LaunchLifecycleStep.LaunchingProcess, false, msg, "EXECUTABLE_NOT_RESOLVED");
                return await FailAsync("EXECUTABLE_NOT_RESOLVED", msg).ConfigureAwait(false);
            }

            try
            {
                var psi = new ProcessStartInfo
                {
                    FileName = plan.ExecutablePath,
                    WorkingDirectory = plan.WorkingDirectory ?? Environment.CurrentDirectory,
                    UseShellExecute = false,
                    CreateNoWindow = false,
                    RedirectStandardOutput = false,
                    RedirectStandardError = false
                };

                foreach (var arg in plan.Arguments)
                {
                    if (ManifestSecurityValidator.ContainsShellMetacharacters(arg))
                    {
                        throw new InvalidOperationException("Argument contenant des métacaractères shell bloqué avant exécution.");
                    }
                    psi.ArgumentList.Add(arg);
                }

                foreach (var kv in plan.EnvironmentVariables)
                {
                    psi.Environment[kv.Key] = kv.Value;
                }

                using var proc = Process.Start(psi)
                    ?? throw new InvalidOperationException("Échec du démarrage du processus système.");

                Emit(LaunchLifecycleStep.LaunchingProcess, true, $"Processus démarré en moindre privilège (PID {proc.Id}).");

                // Étape 9 : Suivi de l'état d'exécution
                Emit(LaunchLifecycleStep.MonitoringState, true, $"Supervision active du processus PID {proc.Id}.");

                using var timeoutCts = CancellationTokenSource.CreateLinkedTokenSource(ct);
                timeoutCts.CancelAfter(request.MaxExecutionDuration);
                try
                {
                    await proc.WaitForExitAsync(timeoutCts.Token).ConfigureAwait(false);
                    exitCode = proc.ExitCode;
                }
                catch (OperationCanceledException) when (!ct.IsCancellationRequested)
                {
                    exitCode = null;
                }

                // Étape 10 : Détection de la fermeture
                Emit(LaunchLifecycleStep.ProcessExited, true, exitCode.HasValue
                    ? $"Processus terminé proprement (code retour {exitCode.Value})."
                    : "Processus toujours actif en arrière-plan supervisé.");
            }
            catch (Exception ex)
            {
                Emit(LaunchLifecycleStep.LaunchingProcess, false, ex.Message, "PROCESS_START_FAILED");
                return await FailAsync("PROCESS_START_FAILED", ex.Message).ConfigureAwait(false);
            }
        }
        else
        {
            Emit(LaunchLifecycleStep.LaunchingProcess, true,
                plan.LaunchMode == "web-sandbox"
                    ? $"Session Web sandbox prête ({plan.WebLaunchUrl})."
                    : "Plan de lancement Desktop validé et prêt pour exécution moindre privilège.");

            // Étape 9 : Suivi d'état
            Emit(LaunchLifecycleStep.MonitoringState, true, "État de session initialisé et supervisé.");

            // Étape 10 : Fermeture / cycle nominal
            Emit(LaunchLifecycleStep.ProcessExited, true, "Cycle de session nominal prêt à la clôture.");
        }

        stopwatch.Stop();

        // Étape 11 : Journalisation dans l'historique
        Emit(LaunchLifecycleStep.RecordingHistory, true, "Lancement enregistré dans l'historique utilisateur.");

        var successResult = new GameLaunchExecutionResult
        {
            LaunchId = launchId,
            Allowed = true,
            Succeeded = true,
            Plan = plan,
            ExitCode = exitCode,
            DurationSeconds = Math.Round(stopwatch.Elapsed.TotalSeconds, 3),
            Message = "Lancement autorisé et vérifié.",
            LifecycleEvents = events
        };

        if (_historySink is not null)
        {
            await _historySink.RecordAsync(request, successResult, ct).ConfigureAwait(false);
        }

        return successResult;
    }

    private static ManifestTarget? SelectMatchingTarget(GameManifest manifest, GameLaunchRequest request)
    {
        var reqPlatform = request.RequestedPlatform.Trim();
        var reqRuntime = request.RequestedRuntime.Trim();

        return manifest.Targets.FirstOrDefault(t =>
                   (string.IsNullOrEmpty(reqPlatform) || string.Equals(t.Platform, reqPlatform, StringComparison.OrdinalIgnoreCase)) &&
                   (string.IsNullOrEmpty(reqRuntime) || IsRuntimeEquivalent(t.Runtime, reqRuntime)))
               ?? manifest.Targets.FirstOrDefault(t =>
                   !string.IsNullOrEmpty(reqPlatform) && string.Equals(t.Platform, reqPlatform, StringComparison.OrdinalIgnoreCase));
    }

    private static bool IsRuntimeEquivalent(string a, string b)
    {
        if (string.Equals(a, b, StringComparison.OrdinalIgnoreCase)) return true;
        return (a.Equals("web", StringComparison.OrdinalIgnoreCase) && b.Equals("html5", StringComparison.OrdinalIgnoreCase)) ||
               (a.Equals("html5", StringComparison.OrdinalIgnoreCase) && b.Equals("web", StringComparison.OrdinalIgnoreCase));
    }
}
