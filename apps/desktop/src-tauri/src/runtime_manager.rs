use std::collections::HashMap;
use std::fs;
use std::io::Read;
use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::sync::Arc;
use std::time::Instant;

use chrono::Utc;
use tokio::process::Command;
use tokio::sync::RwLock;

use crate::installer::{
    default_install_root, query_disk_free_bytes, read_local_installation_record,
    resolve_install_root, write_local_installation_record, MANIFEST_FILENAME,
};
use crate::integrity::{
    compute_file_sha256_sync, constant_time_sha256_eq, contains_shell_metacharacters,
    parse_and_validate_manifest_json, resolve_confined_path, validate_safe_arguments,
    validate_safe_identifier, validate_safe_relative_path,
};
use crate::models::{
    CpuArchitecture, DesktopEventSink, GameProcessStateEvent, LaunchGameResponse,
    LaunchInstalledGameInput, LaunchLifecycleStep, LauncherError, NoopEventSink,
    RuntimeEnvironmentReport, RuntimeKind, TargetPlatform,
};

/// Détecte la plateforme OS réelle du système hôte.
pub fn detect_host_platform() -> TargetPlatform {
    #[cfg(target_os = "windows")]
    {
        TargetPlatform::Windows
    }
    #[cfg(target_os = "macos")]
    {
        TargetPlatform::Macos
    }
    #[cfg(all(not(target_os = "windows"), not(target_os = "macos")))]
    {
        TargetPlatform::Linux
    }
}

/// Détecte l'architecture processeur réelle du système hôte.
pub fn detect_host_architecture() -> CpuArchitecture {
    #[cfg(target_arch = "x86_64")]
    {
        CpuArchitecture::X64
    }
    #[cfg(target_arch = "aarch64")]
    {
        CpuArchitecture::Arm64
    }
    #[cfg(all(not(target_arch = "x86_64"), not(target_arch = "aarch64")))]
    {
        CpuArchitecture::Any
    }
}

/// Recherche l'hôte `.NET` (`dotnet` / `dotnet.exe`) sur la machine locale.
pub fn resolve_dotnet_host() -> Option<PathBuf> {
    let bin_name = if cfg!(windows) { "dotnet.exe" } else { "dotnet" };

    if let Some(dotnet_root) = std::env::var_os("DOTNET_ROOT") {
        let candidate = PathBuf::from(dotnet_root).join(bin_name);
        if candidate.is_file() {
            return Some(candidate);
        }
    }

    if let Some(found) = find_executable_in_path(&[bin_name]) {
        return Some(found);
    }

    #[cfg(windows)]
    {
        let std_win = PathBuf::from(r"C:\Program Files\dotnet\dotnet.exe");
        if std_win.is_file() {
            return Some(std_win);
        }
    }

    #[cfg(unix)]
    {
        for dir in ["/usr/share/dotnet", "/usr/local/share/dotnet", "/opt/homebrew/bin"] {
            let candidate = Path::new(dir).join(bin_name);
            if candidate.is_file() {
                return Some(candidate);
            }
        }
    }

    None
}

/// Recherche l'exécutable JRE (`java` / `java.exe`) sur la machine locale.
pub fn resolve_java_host() -> Option<PathBuf> {
    let bin_name = if cfg!(windows) { "java.exe" } else { "java" };

    if let Some(java_home) = std::env::var_os("JAVA_HOME") {
        let candidate = PathBuf::from(java_home).join("bin").join(bin_name);
        if candidate.is_file() {
            return Some(candidate);
        }
    }

    find_executable_in_path(&[bin_name])
}

/// Recherche l'interpréteur Python 3 (`python` / `python3`) sur la machine locale.
pub fn resolve_python_host() -> Option<PathBuf> {
    #[cfg(windows)]
    let candidates: &[&str] = &["python.exe", "python3.exe"];
    #[cfg(not(windows))]
    let candidates: &[&str] = &["python3", "python"];

    find_executable_in_path(candidates)
}

fn find_executable_in_path(binary_names: &[&str]) -> Option<PathBuf> {
    let path_var = std::env::var_os("PATH")?;
    for dir in std::env::split_paths(&path_var) {
        if dir.as_os_str().is_empty() {
            continue;
        }
        for name in binary_names {
            let full = dir.join(name);
            if full.is_file() {
                // Sous Windows, ignore le redirecteur Microsoft Store vide `WindowsApps\python.exe` (0 octet)
                #[cfg(windows)]
                {
                    if full.to_string_lossy().contains("WindowsApps") {
                        if fs::metadata(&full).map(|m| m.len()).unwrap_or(0) == 0 {
                            continue;
                        }
                    }
                }
                return Some(full);
            }
        }
    }
    None
}

/// Détecte dynamiquement lesquels des 7 runtimes sont disponibles sur le poste utilisateur.
pub fn detect_available_runtimes() -> Vec<RuntimeKind> {
    let mut available = vec![
        RuntimeKind::Web,
        RuntimeKind::Html5,
        RuntimeKind::Native,
        RuntimeKind::Unity,
        RuntimeKind::Godot,
    ];

    if resolve_dotnet_host().is_some() {
        available.push(RuntimeKind::Dotnet);
    }
    if resolve_java_host().is_some() {
        available.push(RuntimeKind::Java);
    }
    if resolve_python_host().is_some() {
        available.push(RuntimeKind::Python);
    }

    available
}

/// Construit le rapport d'environnement complet attendu par `check_launcher_runtime_env` (`desktopBridge.ts`).
pub fn build_runtime_environment_report(
    custom_install_root: Option<&str>,
) -> RuntimeEnvironmentReport {
    let install_dir = resolve_install_root(custom_install_root)
        .unwrap_or_else(|_| default_install_root());
    let disk_free_bytes = query_disk_free_bytes(&install_dir);

    RuntimeEnvironmentReport {
        environment: "desktop".to_string(),
        os: detect_host_platform(),
        architecture: detect_host_architecture(),
        default_install_dir: install_dir.to_string_lossy().into_owned(),
        available_runtimes: detect_available_runtimes(),
        disk_free_bytes,
        launcher_version: Some(env!("CARGO_PKG_VERSION").to_string()),
    }
}

/// Spécification résolue d'exécution en moindre privilège sans shell.
#[derive(Debug)]
struct ResolvedLaunchSpec {
    executable: Option<PathBuf>,
    arguments: Vec<String>,
    working_dir: PathBuf,
    env_vars: HashMap<String, String>,
    is_web_sandbox: bool,
}

/// Gestionnaire universel des **7 runtimes** (`web`/`html5`, `native`, `dotnet`, `java`, `python`, `unity`, `godot`)
/// exécutant rigoureusement le cycle de vie sécurisé en **12 étapes**.
#[derive(Clone)]
pub struct RuntimeManager {
    running_processes: Arc<RwLock<HashMap<String, u32>>>,
    event_sink: Arc<dyn DesktopEventSink>,
}

impl Default for RuntimeManager {
    fn default() -> Self {
        Self::new(Arc::new(NoopEventSink))
    }
}

impl RuntimeManager {
    pub fn new(event_sink: Arc<dyn DesktopEventSink>) -> Self {
        Self {
            running_processes: Arc::new(RwLock::new(HashMap::new())),
            event_sink,
        }
    }

    pub async fn active_pid(&self, game_id: &str) -> Option<u32> {
        let guard = self.running_processes.read().await;
        guard.get(game_id).copied()
    }

    /// Exécute les **12 étapes** du cycle de lancement universel :
    /// 1. `FetchingGameInfo` -> 2. `CheckingAvailability` -> 3. `CheckingPlatform` ->
    /// 4. `CheckingArchitecture` -> 5. `VerifyingFiles` -> 6. `CheckingDependencies` ->
    /// 7. `PreparingEnvironment` -> 8. `LaunchingProcess` -> 9. `MonitoringState` ->
    /// 10. `ProcessExited` -> 11. `RecordingHistory` (ou 12. `LaunchError`).
    pub async fn launch_installed_game(
        &self,
        input: LaunchInstalledGameInput,
        override_sink: Option<Arc<dyn DesktopEventSink>>,
    ) -> Result<LaunchGameResponse, LauncherError> {
        let sink = override_sink.unwrap_or_else(|| Arc::clone(&self.event_sink));
        let game_id = input.game_id.clone();

        let emit_step = |step: LaunchLifecycleStep,
                         is_running: bool,
                         pid: Option<u32>,
                         error_message: Option<String>| {
            sink.emit_game_process_state(&GameProcessStateEvent {
                game_id: game_id.clone(),
                step,
                is_running,
                pid,
                exit_code: None,
                duration_seconds: None,
                error_message,
            });
        };

        let fail = |err: LauncherError| -> Result<LaunchGameResponse, LauncherError> {
            emit_step(
                LaunchLifecycleStep::LaunchError,
                false,
                None,
                Some(err.to_string()),
            );
            Err(err)
        };

        // Barrière de sécurité obligatoire : confirmation explicite de premier lancement
        if !input.first_launch_confirmed {
            return fail(LauncherError::FirstLaunchNotConfirmed);
        }

        // Étape 1 : Récupération et validation des informations / manifeste du jeu
        if let Err(e) = validate_safe_identifier(&input.game_id, "gameId") {
            return fail(e);
        }
        if contains_shell_metacharacters(&input.install_path) {
            return fail(LauncherError::ShellInjection {
                field: "installPath".to_string(),
            });
        }
        if let Err(e) = validate_safe_relative_path(&input.entry_point, "entryPoint") {
            return fail(e);
        }
        if let Some(ref extra_args) = input.arguments {
            if let Err(e) = validate_safe_arguments(extra_args, "arguments") {
                return fail(e);
            }
        }

        let install_dir = PathBuf::from(input.install_path.trim());
        let mut manifest_args: Vec<String> = Vec::new();
        let mut manifest_work_dir: Option<String> = None;

        let manifest_path = install_dir.join(MANIFEST_FILENAME);
        if manifest_path.exists() {
            let raw_manifest = match fs::read_to_string(&manifest_path) {
                Ok(s) => s,
                Err(e) => return fail(LauncherError::Io(e.to_string())),
            };
            let parsed_manifest = match parse_and_validate_manifest_json(&raw_manifest) {
                Ok(m) => m,
                Err(e) => return fail(e),
            };
            if let Some(matching_target) = parsed_manifest
                .targets
                .iter()
                .find(|t| t.platform == input.platform && t.runtime == input.runtime)
            {
                if let Some(ref t_args) = matching_target.arguments {
                    manifest_args.extend(t_args.iter().cloned());
                }
                manifest_work_dir = matching_target.working_directory.clone();
            }
        }
        emit_step(LaunchLifecycleStep::FetchingGameInfo, false, None, None);

        // Étape 2 : Vérification de disponibilité et prévention du double lancement concurrent
        if let Some(existing_pid) = self.active_pid(&input.game_id).await {
            return fail(LauncherError::ProcessAlreadyRunning {
                game_id: input.game_id.clone(),
                pid: existing_pid,
            });
        }

        if !install_dir.exists() || !install_dir.is_dir() {
            return fail(LauncherError::RuntimeValidation(format!(
                "Dossier d'installation introuvable : '{}'.",
                input.install_path
            )));
        }
        if fs::symlink_metadata(&install_dir)
            .map(|m| m.file_type().is_symlink())
            .unwrap_or(true)
        {
            return fail(LauncherError::PathTraversal {
                context: "installPath".to_string(),
                reason: "le dossier d'installation ne peut pas être un lien symbolique.".to_string(),
            });
        }
        emit_step(LaunchLifecycleStep::CheckingAvailability, false, None, None);

        // Étape 3 : Vérification stricte de la plateforme OS (zéro fausse compatibilité croisée)
        let host_os = detect_host_platform();
        if input.platform == TargetPlatform::Web {
            if !input.runtime.supports_web_target() {
                return fail(LauncherError::PlatformMismatch {
                    expected: format!("desktop ({})", input.runtime.as_str()),
                    actual: "web".to_string(),
                });
            }
        } else if input.platform != host_os {
            return fail(LauncherError::PlatformMismatch {
                expected: input.platform.as_str().to_string(),
                actual: host_os.as_str().to_string(),
            });
        }
        emit_step(LaunchLifecycleStep::CheckingPlatform, false, None, None);

        // Étape 4 : Vérification stricte de l'architecture CPU réelle (`x64` / `arm64` / `any`)
        let host_arch = detect_host_architecture();
        if input.platform != TargetPlatform::Web
            && input.architecture != CpuArchitecture::Any
            && host_arch != CpuArchitecture::Any
            && input.architecture != host_arch
        {
            return fail(LauncherError::ArchitectureMismatch {
                expected: input.architecture.as_str().to_string(),
                actual: host_arch.as_str().to_string(),
            });
        }
        emit_step(LaunchLifecycleStep::CheckingArchitecture, false, None, None);

        // Étape 5 : Vérification du confinement des fichiers, structure runtime et empreinte SHA-256
        let entry_full_path = match resolve_confined_path(&install_dir, &input.entry_point) {
            Ok(p) => p,
            Err(e) => return fail(e),
        };
        if let Err(e) = validate_runtime_target_structure(
            input.runtime,
            input.platform,
            &install_dir,
            &entry_full_path,
            &input.entry_point,
        ) {
            return fail(e);
        }

        if let Some(record) = read_local_installation_record(&install_dir) {
            if let Some(entry_record) = record
                .files
                .iter()
                .find(|f| f.relative_path == input.entry_point)
            {
                let actual_sha = match compute_file_sha256_sync(&entry_full_path) {
                    Ok(s) => s,
                    Err(e) => return fail(e),
                };
                if !constant_time_sha256_eq(&actual_sha, &entry_record.sha256) {
                    return fail(LauncherError::HashMismatch {
                        expected: entry_record.sha256.clone(),
                        actual: actual_sha,
                    });
                }
            }
        }
        emit_step(LaunchLifecycleStep::VerifyingFiles, false, None, None);

        // Étape 6 : Vérification des dépendances locales du runtime (JRE, .NET, Python 3, etc.)
        let dependency_host = match check_runtime_dependencies(input.runtime, &entry_full_path) {
            Ok(dep) => dep,
            Err(e) => return fail(e),
        };
        emit_step(LaunchLifecycleStep::CheckingDependencies, false, None, None);

        // Étape 7 : Préparation de l'environnement isolé et répertoire de travail confiné
        let resolved_spec = match prepare_launch_spec(
            &input,
            &install_dir,
            &entry_full_path,
            dependency_host,
            manifest_args,
            manifest_work_dir.as_deref(),
        ) {
            Ok(spec) => spec,
            Err(e) => return fail(e),
        };
        emit_step(LaunchLifecycleStep::PreparingEnvironment, false, None, None);

        // Cas Web / HTML5 : validation complète des étapes sans processus binaire OS
        if resolved_spec.is_web_sandbox {
            emit_step(LaunchLifecycleStep::LaunchingProcess, true, None, None);
            emit_step(LaunchLifecycleStep::MonitoringState, true, None, None);
            sink.emit_game_process_state(&GameProcessStateEvent {
                game_id: input.game_id.clone(),
                step: LaunchLifecycleStep::ProcessExited,
                is_running: false,
                pid: None,
                exit_code: Some(0),
                duration_seconds: None,
                error_message: None,
            });
            sink.emit_game_process_state(&GameProcessStateEvent {
                game_id: input.game_id,
                step: LaunchLifecycleStep::RecordingHistory,
                is_running: false,
                pid: None,
                exit_code: Some(0),
                duration_seconds: Some(1),
                error_message: None,
            });
            return Ok(LaunchGameResponse {
                pid: None,
                started: true,
            });
        }

        // Étape 8 : Lancement direct en moindre privilège (`tokio::process::Command::new`), SANS shell ni élévation admin
        let Some(executable_path) = resolved_spec.executable else {
            return fail(LauncherError::RuntimeValidation(
                "Aucun exécutable résolu pour le lancement Desktop.".to_string(),
            ));
        };

        let mut cmd = Command::new(&executable_path);
        cmd.args(&resolved_spec.arguments)
            .current_dir(&resolved_spec.working_dir)
            .envs(&resolved_spec.env_vars)
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .env_remove("GAMELAUNCHER_ACCESS_TOKEN")
            .env_remove("GAMELAUNCHER_REFRESH_TOKEN")
            .env_remove("AWS_SECRET_ACCESS_KEY");

        let mut child = match cmd.spawn() {
            Ok(c) => c,
            Err(e) => {
                return fail(LauncherError::RuntimeValidation(format!(
                    "Échec du démarrage du processus '{}': {e}",
                    input.entry_point
                )));
            }
        };

        let pid = child.id();
        let started_at = Instant::now();

        // Persiste la confirmation de premier lancement et l'horodatage de lancement local
        if let Some(mut record) = read_local_installation_record(&install_dir) {
            record.installation.first_launch_confirmed = true;
            record.installation.last_launched_at = Some(Utc::now().to_rfc3339());
            let _ = write_local_installation_record(&install_dir, &record);
        }

        emit_step(LaunchLifecycleStep::LaunchingProcess, true, pid, None);

        // Étape 9 : Enregistrement du PID actif et supervision non bloquante
        if let Some(p) = pid {
            let mut guard = self.running_processes.write().await;
            guard.insert(input.game_id.clone(), p);
        }
        emit_step(LaunchLifecycleStep::MonitoringState, true, pid, None);

        let running_map = Arc::clone(&self.running_processes);
        let monitored_game_id = input.game_id.clone();
        let monitor_sink = Arc::clone(&sink);

        tokio::spawn(async move {
            let wait_res = child.wait().await;
            {
                let mut guard = running_map.write().await;
                guard.remove(&monitored_game_id);
            }

            let duration_secs = started_at.elapsed().as_secs().max(1);

            match wait_res {
                Ok(status) => {
                    let code = status.code();
                    // Étape 10 : Détection de la fermeture du processus
                    monitor_sink.emit_game_process_state(&GameProcessStateEvent {
                        game_id: monitored_game_id.clone(),
                        step: LaunchLifecycleStep::ProcessExited,
                        is_running: false,
                        pid,
                        exit_code: code,
                        duration_seconds: None,
                        error_message: None,
                    });

                    // Étape 11 : Enregistrement du temps de session dans l'historique
                    monitor_sink.emit_game_process_state(&GameProcessStateEvent {
                        game_id: monitored_game_id,
                        step: LaunchLifecycleStep::RecordingHistory,
                        is_running: false,
                        pid,
                        exit_code: code,
                        duration_seconds: Some(duration_secs),
                        error_message: None,
                    });
                }
                Err(wait_err) => {
                    // Étape 12 : Gestion structurée d'erreur de supervision
                    monitor_sink.emit_game_process_state(&GameProcessStateEvent {
                        game_id: monitored_game_id,
                        step: LaunchLifecycleStep::LaunchError,
                        is_running: false,
                        pid,
                        exit_code: None,
                        duration_seconds: Some(duration_secs),
                        error_message: Some(format!(
                            "Erreur lors du suivi de fermeture du processus : {wait_err}"
                        )),
                    });
                }
            }
        });

        Ok(LaunchGameResponse { pid, started: true })
    }
}

/// Validation structurelle et binaire spécifique à chacun des **7 runtimes**.
pub fn validate_runtime_target_structure(
    runtime: RuntimeKind,
    platform: TargetPlatform,
    install_dir: &Path,
    entry_full_path: &Path,
    entry_point_rel: &str,
) -> Result<(), LauncherError> {
    if !entry_full_path.exists() {
        return Err(LauncherError::RuntimeValidation(format!(
            "Point d'entrée introuvable dans le dossier confiné : '{entry_point_rel}'."
        )));
    }

    let lower_entry = entry_point_rel.to_ascii_lowercase();

    match runtime {
        RuntimeKind::Web | RuntimeKind::Html5 => {
            if !lower_entry.ends_with(".html") && !lower_entry.ends_with(".htm") {
                return Err(LauncherError::RuntimeValidation(format!(
                    "Un jeu Web/HTML5 doit cibler un fichier '.html' (reçu : '{entry_point_rel}')."
                )));
            }
        }
        RuntimeKind::Native => {
            match platform {
                TargetPlatform::Windows => {
                    if !lower_entry.ends_with(".exe") {
                        return Err(LauncherError::RuntimeValidation(
                            "Une cible native Windows doit cibler un exécutable '.exe'.".to_string(),
                        ));
                    }
                    verify_binary_magic_header(entry_full_path, TargetPlatform::Windows)?;
                }
                TargetPlatform::Linux => {
                    verify_binary_magic_header(entry_full_path, TargetPlatform::Linux)?;
                }
                TargetPlatform::Macos => {
                    if lower_entry.ends_with(".app") && entry_full_path.is_dir() {
                        return Ok(());
                    }
                    verify_binary_magic_header(entry_full_path, TargetPlatform::Macos)?;
                }
                TargetPlatform::Web => {
                    return Err(LauncherError::PlatformMismatch {
                        expected: "desktop".to_string(),
                        actual: "web".to_string(),
                    });
                }
            }
        }
        RuntimeKind::Dotnet => {
            let is_dll = lower_entry.ends_with(".dll");
            let is_exe = lower_entry.ends_with(".exe");
            if platform == TargetPlatform::Windows && !is_dll && !is_exe {
                return Err(LauncherError::RuntimeValidation(
                    "Une cible .NET sous Windows doit cibler un assemblage '.dll' ou un hôte '.exe'."
                        .to_string(),
                ));
            }
            if is_dll {
                let runtime_cfg = entry_full_path.with_extension("runtimeconfig.json");
                if !runtime_cfg.is_file() {
                    return Err(LauncherError::RuntimeValidation(format!(
                        "Fichier '{}' requis à côté de l'assemblage .NET managé.",
                        runtime_cfg
                            .file_name()
                            .unwrap_or_default()
                            .to_string_lossy()
                    )));
                }
            }
        }
        RuntimeKind::Java => {
            if !lower_entry.ends_with(".jar") {
                return Err(LauncherError::RuntimeValidation(format!(
                    "Le runtime Java requiert une archive '.jar' (reçu : '{entry_point_rel}')."
                )));
            }
            let mut f = fs::File::open(entry_full_path)?;
            let mut magic = [0u8; 4];
            let n = f.read(&mut magic)?;
            if n < 2 || magic[0] != 0x50 || magic[1] != 0x4B {
                return Err(LauncherError::RuntimeValidation(
                    "Signature d'archive JAR/ZIP ('PK') invalide.".to_string(),
                ));
            }
        }
        RuntimeKind::Python => {
            if !lower_entry.ends_with(".py") {
                return Err(LauncherError::RuntimeValidation(format!(
                    "Le runtime Python requiert un script '.py' confiné (reçu : '{entry_point_rel}')."
                )));
            }
        }
        RuntimeKind::Unity => {
            if platform == TargetPlatform::Web {
                if !lower_entry.ends_with(".html") {
                    return Err(LauncherError::RuntimeValidation(
                        "Un export Unity WebGL doit cibler un fichier '.html'.".to_string(),
                    ));
                }
                return Ok(());
            }
            if platform != TargetPlatform::Macos {
                let exe_dir = entry_full_path.parent().unwrap_or(install_dir);
                let stem = entry_full_path
                    .file_stem()
                    .unwrap_or_default()
                    .to_string_lossy();
                let expected_data_dir = exe_dir.join(format!("{stem}_Data"));
                if !expected_data_dir.is_dir() {
                    return Err(LauncherError::RuntimeValidation(format!(
                        "Dossier de ressources Unity '{stem}_Data' introuvable à côté de l'exécutable."
                    )));
                }
            }
        }
        RuntimeKind::Godot => {
            if platform == TargetPlatform::Web {
                if !lower_entry.ends_with(".html") {
                    return Err(LauncherError::RuntimeValidation(
                        "Un export Godot Web doit cibler un fichier '.html'.".to_string(),
                    ));
                }
                return Ok(());
            }
            let exe_dir = entry_full_path.parent().unwrap_or(install_dir);
            let has_pck = fs::read_dir(exe_dir)
                .ok()
                .into_iter()
                .flatten()
                .flatten()
                .any(|e| {
                    e.path()
                        .extension()
                        .and_then(|ext| ext.to_str())
                        .is_some_and(|ext| ext.eq_ignore_ascii_case("pck"))
                });
            if !has_pck {
                return Err(LauncherError::RuntimeValidation(
                    "Archive de ressources Godot ('.pck') introuvable à côté de l'exécutable."
                        .to_string(),
                ));
            }
        }
    }

    Ok(())
}

fn verify_binary_magic_header(
    binary_path: &Path,
    platform: TargetPlatform,
) -> Result<(), LauncherError> {
    let mut f = fs::File::open(binary_path)?;
    let mut header = [0u8; 4];
    let n = f.read(&mut header)?;

    match platform {
        TargetPlatform::Windows => {
            if n < 2 || header[0] != 0x4D || header[1] != 0x5A {
                return Err(LauncherError::RuntimeValidation(
                    "Signature exécutable Windows PE ('MZ') invalide.".to_string(),
                ));
            }
        }
        TargetPlatform::Linux => {
            if n < 4 || header != [0x7F, b'E', b'L', b'F'] {
                return Err(LauncherError::RuntimeValidation(
                    "Signature exécutable Linux ELF invalide.".to_string(),
                ));
            }
        }
        TargetPlatform::Macos => {
            let is_macho = n == 4
                && (header == [0xCF, 0xFA, 0xED, 0xFE]
                    || header == [0xFE, 0xED, 0xFA, 0xCF]
                    || header == [0xCA, 0xFE, 0xBA, 0xBE]);
            if !is_macho {
                return Err(LauncherError::RuntimeValidation(
                    "Signature exécutable macOS Mach-O invalide.".to_string(),
                ));
            }
        }
        TargetPlatform::Web => {}
    }

    Ok(())
}

/// Vérifie la présence sur l'hôte des moteurs d'exécution requis par le runtime cible.
fn check_runtime_dependencies(
    runtime: RuntimeKind,
    entry_full_path: &Path,
) -> Result<Option<PathBuf>, LauncherError> {
    match runtime {
        RuntimeKind::Web | RuntimeKind::Html5 => Ok(None),
        RuntimeKind::Native | RuntimeKind::Unity | RuntimeKind::Godot => Ok(None),
        RuntimeKind::Dotnet => {
            let is_dll = entry_full_path
                .extension()
                .and_then(|e| e.to_str())
                .is_some_and(|ext| ext.eq_ignore_ascii_case("dll"));
            if is_dll {
                let host = resolve_dotnet_host().ok_or_else(|| LauncherError::MissingDependency {
                    runtime: "dotnet".to_string(),
                    detail: "Runtime .NET ('dotnet') introuvable sur le système hôte.".to_string(),
                })?;
                Ok(Some(host))
            } else {
                Ok(None)
            }
        }
        RuntimeKind::Java => {
            let host = resolve_java_host().ok_or_else(|| LauncherError::MissingDependency {
                runtime: "java".to_string(),
                detail: "Environnement JRE ('java') introuvable dans JAVA_HOME ou PATH."
                    .to_string(),
            })?;
            Ok(Some(host))
        }
        RuntimeKind::Python => {
            let host = resolve_python_host().ok_or_else(|| LauncherError::MissingDependency {
                runtime: "python".to_string(),
                detail: "Interpréteur Python 3 ('python' / 'python3') introuvable dans PATH."
                    .to_string(),
            })?;
            Ok(Some(host))
        }
    }
}

fn prepare_launch_spec(
    input: &LaunchInstalledGameInput,
    install_dir: &Path,
    entry_full_path: &Path,
    dependency_host: Option<PathBuf>,
    manifest_args: Vec<String>,
    manifest_work_dir: Option<&str>,
) -> Result<ResolvedLaunchSpec, LauncherError> {
    let userdata_dir = install_dir.join("userdata");
    fs::create_dir_all(&userdata_dir)?;

    let working_dir = match manifest_work_dir {
        Some(rel_wd) => resolve_confined_path(install_dir, rel_wd)?,
        None => entry_full_path
            .parent()
            .map(Path::to_path_buf)
            .unwrap_or_else(|| install_dir.to_path_buf()),
    };

    let mut env_vars = HashMap::new();
    env_vars.insert("GAMELAUNCHER_SANDBOX".to_string(), "1".to_string());
    env_vars.insert("GAMELAUNCHER_GAME_ID".to_string(), input.game_id.clone());
    env_vars.insert(
        "GAMELAUNCHER_USERDATA_DIR".to_string(),
        userdata_dir.to_string_lossy().into_owned(),
    );

    if input.runtime.is_web_only() || input.platform == TargetPlatform::Web {
        return Ok(ResolvedLaunchSpec {
            executable: None,
            arguments: Vec::new(),
            working_dir,
            env_vars,
            is_web_sandbox: true,
        });
    }

    let mut final_args = Vec::new();
    let executable = match input.runtime {
        RuntimeKind::Dotnet => {
            env_vars.insert("DOTNET_CLI_TELEMETRY_OPTOUT".to_string(), "1".to_string());
            if let Some(dotnet_bin) = dependency_host {
                final_args.push(entry_full_path.to_string_lossy().into_owned());
                dotnet_bin
            } else {
                ensure_unix_executable_bit(entry_full_path);
                entry_full_path.to_path_buf()
            }
        }
        RuntimeKind::Java => {
            let java_bin = dependency_host.ok_or_else(|| LauncherError::MissingDependency {
                runtime: "java".to_string(),
                detail: "Binaire 'java' requis.".to_string(),
            })?;
            final_args.push("-jar".to_string());
            final_args.push(entry_full_path.to_string_lossy().into_owned());
            java_bin
        }
        RuntimeKind::Python => {
            env_vars.insert("PYTHONDONTWRITEBYTECODE".to_string(), "1".to_string());
            env_vars.insert("PYTHONNOUSERSITE".to_string(), "1".to_string());
            let python_bin = dependency_host.ok_or_else(|| LauncherError::MissingDependency {
                runtime: "python".to_string(),
                detail: "Binaire 'python' requis.".to_string(),
            })?;
            final_args.push("-B".to_string());
            final_args.push(entry_full_path.to_string_lossy().into_owned());
            python_bin
        }
        RuntimeKind::Native | RuntimeKind::Unity | RuntimeKind::Godot => {
            ensure_unix_executable_bit(entry_full_path);
            entry_full_path.to_path_buf()
        }
        RuntimeKind::Web | RuntimeKind::Html5 => unreachable!("filtré ci-dessus"),
    };

    final_args.extend(manifest_args);
    if let Some(ref extra) = input.arguments {
        final_args.extend(extra.iter().cloned());
    }

    Ok(ResolvedLaunchSpec {
        executable: Some(executable),
        arguments: final_args,
        working_dir,
        env_vars,
        is_web_sandbox: false,
    })
}

fn ensure_unix_executable_bit(path: &Path) {
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        if let Ok(meta) = fs::metadata(path) {
            let mode = meta.permissions().mode();
            if mode & 0o111 == 0 {
                let _ = fs::set_permissions(path, fs::Permissions::from_mode(mode | 0o755));
            }
        }
    }
    #[cfg(not(unix))]
    let _ = path;
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::Duration;
    use crate::models::RecordingEventSink;

    #[tokio::test]
    async fn blocks_execution_strictly_when_first_launch_confirmed_is_false() {
        let tmp = tempfile::tempdir().expect("tempdir");
        let game_dir = tmp.path().join("iron-citadel");
        fs::create_dir_all(&game_dir).unwrap();
        fs::write(game_dir.join("main.py"), b"raise SystemExit(0)").unwrap();

        let sink = Arc::new(RecordingEventSink::new());
        let mgr = RuntimeManager::new(sink.clone());

        let err = mgr
            .launch_installed_game(
                LaunchInstalledGameInput {
                    game_id: "iron-citadel".to_string(),
                    installation_id: None,
                    install_path: game_dir.to_string_lossy().into_owned(),
                    entry_point: "main.py".to_string(),
                    runtime: RuntimeKind::Python,
                    platform: detect_host_platform(),
                    architecture: CpuArchitecture::Any,
                    arguments: None,
                    first_launch_confirmed: false,
                },
                None,
            )
            .await
            .expect_err("Must block when first_launch_confirmed == false");

        assert!(matches!(err, LauncherError::FirstLaunchNotConfirmed));
        let events = sink.process_events();
        assert_eq!(events.len(), 1);
        assert_eq!(events[0].step, LaunchLifecycleStep::LaunchError);
        assert!(!events[0].is_running);
    }

    #[tokio::test]
    async fn rejects_incompatible_os_platform() {
        let tmp = tempfile::tempdir().expect("tempdir");
        let game_dir = tmp.path().join("os-mismatch-game");
        fs::create_dir_all(&game_dir).unwrap();
        fs::write(game_dir.join("game.bin"), b"\x7FELFbinary").unwrap();

        let wrong_platform = if detect_host_platform() == TargetPlatform::Windows {
            TargetPlatform::Linux
        } else {
            TargetPlatform::Windows
        };

        let sink = Arc::new(RecordingEventSink::new());
        let mgr = RuntimeManager::new(sink);

        let err = mgr
            .launch_installed_game(
                LaunchInstalledGameInput {
                    game_id: "os-mismatch-game".to_string(),
                    installation_id: None,
                    install_path: game_dir.to_string_lossy().into_owned(),
                    entry_point: "game.bin".to_string(),
                    runtime: RuntimeKind::Native,
                    platform: wrong_platform,
                    architecture: CpuArchitecture::Any,
                    arguments: None,
                    first_launch_confirmed: true,
                },
                None,
            )
            .await
            .expect_err("Incompatible OS must be rejected");

        assert!(matches!(err, LauncherError::PlatformMismatch { .. }));
    }

    #[tokio::test]
    async fn rejects_path_traversal_and_shell_metacharacters_in_runtime_manager() {
        let tmp = tempfile::tempdir().expect("tempdir");
        let game_dir = tmp.path().join("sec-game");
        fs::create_dir_all(&game_dir).unwrap();

        let mgr = RuntimeManager::default();

        // 1. Rejet `../` dans `entryPoint`
        let err_traversal = mgr
            .launch_installed_game(
                LaunchInstalledGameInput {
                    game_id: "sec-game".to_string(),
                    installation_id: None,
                    install_path: game_dir.to_string_lossy().into_owned(),
                    entry_point: "../System32/calc.exe".to_string(),
                    runtime: RuntimeKind::Native,
                    platform: detect_host_platform(),
                    architecture: CpuArchitecture::Any,
                    arguments: None,
                    first_launch_confirmed: true,
                },
                None,
            )
            .await
            .expect_err("Path traversal must fail");
        assert!(matches!(err_traversal, LauncherError::PathTraversal { .. }));

        // 2. Rejet métacaractères shell dans `entryPoint`
        let err_shell_entry = mgr
            .launch_installed_game(
                LaunchInstalledGameInput {
                    game_id: "sec-game".to_string(),
                    installation_id: None,
                    install_path: game_dir.to_string_lossy().into_owned(),
                    entry_point: "game.exe & calc.exe".to_string(),
                    runtime: RuntimeKind::Native,
                    platform: detect_host_platform(),
                    architecture: CpuArchitecture::Any,
                    arguments: None,
                    first_launch_confirmed: true,
                },
                None,
            )
            .await
            .expect_err("Shell injection in entryPoint must fail");
        assert!(matches!(
            err_shell_entry,
            LauncherError::ShellInjection { .. }
        ));

        // 3. Rejet métacaractères shell dans `arguments`
        let err_shell_args = mgr
            .launch_installed_game(
                LaunchInstalledGameInput {
                    game_id: "sec-game".to_string(),
                    installation_id: None,
                    install_path: game_dir.to_string_lossy().into_owned(),
                    entry_point: "game.exe".to_string(),
                    runtime: RuntimeKind::Native,
                    platform: detect_host_platform(),
                    architecture: CpuArchitecture::Any,
                    arguments: Some(vec!["--name=test;whoami".to_string()]),
                    first_launch_confirmed: true,
                },
                None,
            )
            .await
            .expect_err("Shell injection in arguments must fail");
        assert!(matches!(
            err_shell_args,
            LauncherError::ShellInjection { .. }
        ));
    }

    #[test]
    fn validates_seven_runtimes_structural_rules() {
        let tmp = tempfile::tempdir().expect("tempdir");
        let dir = tmp.path();

        // 1. Web & HTML5
        let html = dir.join("index.html");
        fs::write(&html, b"<!doctype html>").unwrap();
        assert!(validate_runtime_target_structure(
            RuntimeKind::Web,
            TargetPlatform::Web,
            dir,
            &html,
            "index.html"
        )
        .is_ok());
        assert!(validate_runtime_target_structure(
            RuntimeKind::Html5,
            TargetPlatform::Web,
            dir,
            &html,
            "index.html"
        )
        .is_ok());

        // 2. Native (faux `.exe` texte rejeté car pas d'en-tête PE `MZ`)
        let fake_exe = dir.join("fake.exe");
        fs::write(&fake_exe, b"not-a-pe-binary").unwrap();
        assert!(validate_runtime_target_structure(
            RuntimeKind::Native,
            TargetPlatform::Windows,
            dir,
            &fake_exe,
            "fake.exe"
        )
        .is_err());

        // 3. .NET (`.dll` sans `.runtimeconfig.json` rejeté, puis accepté avec `.runtimeconfig.json`)
        let dll = dir.join("Game.dll");
        fs::write(&dll, b"MZ-managed").unwrap();
        assert!(validate_runtime_target_structure(
            RuntimeKind::Dotnet,
            TargetPlatform::Windows,
            dir,
            &dll,
            "Game.dll"
        )
        .is_err());
        fs::write(dir.join("Game.runtimeconfig.json"), b"{}").unwrap();
        assert!(validate_runtime_target_structure(
            RuntimeKind::Dotnet,
            TargetPlatform::Windows,
            dir,
            &dll,
            "Game.dll"
        )
        .is_ok());

        // 4. Java (`.jar` avec signature ZIP `PK` accepté)
        let jar = dir.join("game.jar");
        fs::write(&jar, b"PK\x03\x04jarcontent").unwrap();
        assert!(validate_runtime_target_structure(
            RuntimeKind::Java,
            TargetPlatform::Windows,
            dir,
            &jar,
            "game.jar"
        )
        .is_ok());

        // 5. Python
        let py = dir.join("main.py");
        fs::write(&py, b"print('ok')").unwrap();
        assert!(validate_runtime_target_structure(
            RuntimeKind::Python,
            TargetPlatform::Windows,
            dir,
            &py,
            "main.py"
        )
        .is_ok());

        // 6. Unity (requiert `<stem>_Data`)
        let unity_exe = dir.join("Runner.exe");
        fs::write(&unity_exe, b"MZ").unwrap();
        assert!(validate_runtime_target_structure(
            RuntimeKind::Unity,
            TargetPlatform::Windows,
            dir,
            &unity_exe,
            "Runner.exe"
        )
        .is_err());
        fs::create_dir_all(dir.join("Runner_Data")).unwrap();
        assert!(validate_runtime_target_structure(
            RuntimeKind::Unity,
            TargetPlatform::Windows,
            dir,
            &unity_exe,
            "Runner.exe"
        )
        .is_ok());

        // 7. Godot (requiert `.pck`)
        let godot_dir = dir.join("godot_sub");
        fs::create_dir_all(&godot_dir).unwrap();
        let godot_exe = godot_dir.join("GodotGame.exe");
        fs::write(&godot_exe, b"MZ").unwrap();
        assert!(validate_runtime_target_structure(
            RuntimeKind::Godot,
            TargetPlatform::Windows,
            &godot_dir,
            &godot_exe,
            "GodotGame.exe"
        )
        .is_err());
        fs::write(godot_dir.join("GodotGame.pck"), b"GDPC").unwrap();
        assert!(validate_runtime_target_structure(
            RuntimeKind::Godot,
            TargetPlatform::Windows,
            &godot_dir,
            &godot_exe,
            "GodotGame.exe"
        )
        .is_ok());
    }

    #[tokio::test]
    async fn launches_real_benign_subprocess_and_tracks_exit_code_zero() {
        let tmp = tempfile::tempdir().expect("tempdir");
        let game_dir = tmp.path().join("benign-native-game");
        fs::create_dir_all(&game_dir).unwrap();

        // Copie un véritable binaire système bénin dans le dossier confiné du jeu afin de tester le lancement réel
        #[cfg(windows)]
        let (entry_name, src_bin) = ("hostname.exe", PathBuf::from(r"C:\Windows\System32\hostname.exe"));
        #[cfg(not(windows))]
        let (entry_name, src_bin) = (
            "true_bin",
            if Path::new("/usr/bin/true").exists() {
                PathBuf::from("/usr/bin/true")
            } else {
                PathBuf::from("/bin/true")
            },
        );

        fs::copy(&src_bin, game_dir.join(entry_name)).expect("copy benign binary");

        let sink = Arc::new(RecordingEventSink::new());
        let mgr = RuntimeManager::new(sink.clone());

        let launch_res = mgr
            .launch_installed_game(
                LaunchInstalledGameInput {
                    game_id: "benign-native-game".to_string(),
                    installation_id: Some("inst-001".to_string()),
                    install_path: game_dir.to_string_lossy().into_owned(),
                    entry_point: entry_name.to_string(),
                    runtime: RuntimeKind::Native,
                    platform: detect_host_platform(),
                    architecture: detect_host_architecture(),
                    arguments: None,
                    first_launch_confirmed: true,
                },
                None,
            )
            .await
            .expect("launch_installed_game must succeed");

        assert!(launch_res.started);
        assert!(launch_res.pid.is_some());

        // Attend que le superviseur asynchrone détecte la sortie code 0 et émette `ProcessExited` + `RecordingHistory`
        let wait_start = Instant::now();
        loop {
            let events = sink.process_events();
            if events
                .iter()
                .any(|e| e.step == LaunchLifecycleStep::RecordingHistory)
            {
                break;
            }
            assert!(
                wait_start.elapsed() < Duration::from_secs(5),
                "Délai dépassé en attendant la sortie du sous-processus bénin"
            );
            tokio::time::sleep(Duration::from_millis(20)).await;
        }

        let events = sink.process_events();
        let steps: Vec<LaunchLifecycleStep> = events.iter().map(|e| e.step).collect();
        assert_eq!(
            steps,
            vec![
                LaunchLifecycleStep::FetchingGameInfo,
                LaunchLifecycleStep::CheckingAvailability,
                LaunchLifecycleStep::CheckingPlatform,
                LaunchLifecycleStep::CheckingArchitecture,
                LaunchLifecycleStep::VerifyingFiles,
                LaunchLifecycleStep::CheckingDependencies,
                LaunchLifecycleStep::PreparingEnvironment,
                LaunchLifecycleStep::LaunchingProcess,
                LaunchLifecycleStep::MonitoringState,
                LaunchLifecycleStep::ProcessExited,
                LaunchLifecycleStep::RecordingHistory,
            ]
        );

        let exited_evt = events
            .iter()
            .find(|e| e.step == LaunchLifecycleStep::ProcessExited)
            .expect("ProcessExited event");
        assert!(!exited_evt.is_running);
        assert_eq!(exited_evt.exit_code, Some(0));

        let history_evt = events
            .iter()
            .find(|e| e.step == LaunchLifecycleStep::RecordingHistory)
            .expect("RecordingHistory event");
        assert!(!history_evt.is_running);
        assert_eq!(history_evt.exit_code, Some(0));
        assert!(history_evt.duration_seconds.unwrap_or(0) >= 1);
        assert!(mgr.active_pid("benign-native-game").await.is_none());
    }
}
