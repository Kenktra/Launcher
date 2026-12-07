use std::sync::{Arc, Mutex};
use serde::{Deserialize, Serialize};
use thiserror::Error;

/// Plateformes cibles supportées (alignées sur `@shared/types::TargetPlatform`).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum TargetPlatform {
    #[serde(alias = "Windows", alias = "win32")]
    Windows,
    #[serde(alias = "Linux")]
    Linux,
    #[serde(alias = "MacOS", alias = "Macos", alias = "darwin", alias = "osx")]
    Macos,
    #[serde(alias = "Web")]
    Web,
}

impl TargetPlatform {
    pub fn as_str(&self) -> &'static str {
        match self {
            Self::Windows => "windows",
            Self::Linux => "linux",
            Self::Macos => "macos",
            Self::Web => "web",
        }
    }
}

/// Architectures CPU supportées (alignées sur `@shared/types::CpuArchitecture`).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum CpuArchitecture {
    #[serde(alias = "X64", alias = "x86_64", alias = "amd64")]
    X64,
    #[serde(alias = "Arm64", alias = "aarch64")]
    Arm64,
    #[serde(alias = "Any", alias = "universal")]
    Any,
}

impl CpuArchitecture {
    pub fn as_str(&self) -> &'static str {
        match self {
            Self::X64 => "x64",
            Self::Arm64 => "arm64",
            Self::Any => "any",
        }
    }
}

/// Les 7 familles de runtimes supportées (`web`/`html5` + 6 runtimes natifs/managés).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum RuntimeKind {
    #[serde(alias = "Web")]
    Web,
    #[serde(alias = "Html5", alias = "HTML5")]
    Html5,
    #[serde(alias = "Native")]
    Native,
    #[serde(alias = "DotNet", alias = "Dotnet")]
    Dotnet,
    #[serde(alias = "Java")]
    Java,
    #[serde(alias = "Python")]
    Python,
    #[serde(alias = "Unity")]
    Unity,
    #[serde(alias = "Godot")]
    Godot,
}

impl RuntimeKind {
    pub fn as_str(&self) -> &'static str {
        match self {
            Self::Web => "web",
            Self::Html5 => "html5",
            Self::Native => "native",
            Self::Dotnet => "dotnet",
            Self::Java => "java",
            Self::Python => "python",
            Self::Unity => "unity",
            Self::Godot => "godot",
        }
    }

    pub fn is_web_only(&self) -> bool {
        matches!(self, Self::Web | Self::Html5)
    }

    pub fn supports_web_target(&self) -> bool {
        matches!(self, Self::Web | Self::Html5 | Self::Unity | Self::Godot)
    }
}

/// États du cycle de téléchargement et d'installation (`@shared/types::InstallationState`).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum InstallationState {
    Queued,
    Downloading,
    Paused,
    Verifying,
    Extracting,
    Installed,
    UpdateAvailable,
    Repairing,
    Failed,
    Uninstalling,
}

/// Les 12 étapes du cycle de lancement universel + états de suivi (`@shared/types::LaunchLifecycleStep`).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum LaunchLifecycleStep {
    FetchingGameInfo,
    CheckingAvailability,
    CheckingPlatform,
    CheckingArchitecture,
    VerifyingFiles,
    CheckingDependencies,
    PreparingEnvironment,
    LaunchingProcess,
    MonitoringState,
    ProcessExited,
    RecordingHistory,
    LaunchError,
    Running,
    Stopped,
}

/// Entrée de fichier déclarée dans `game.manifest.json`.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ManifestFileEntry {
    pub relative_path: String,
    pub size_bytes: u64,
    pub sha256: String,
}

/// Dépendance système déclarée dans `game.manifest.json`.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ManifestDependency {
    pub name: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub min_version: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub optional: Option<bool>,
}

/// Cible d'exécution déclarée dans `game.manifest.json`.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ManifestTarget {
    pub platform: TargetPlatform,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub architecture: Option<CpuArchitecture>,
    pub runtime: RuntimeKind,
    pub entry_point: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub arguments: Option<Vec<String>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub working_directory: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub archive_sha256: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub archive_size_bytes: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub files: Option<Vec<ManifestFileEntry>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub dependencies: Option<Vec<ManifestDependency>>,
}

/// Manifeste standardisé `game.manifest.json` v1.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GameManifest {
    pub manifest_version: u32,
    pub game_id: String,
    pub name: String,
    pub version: String,
    pub developer: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub description: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub min_launcher_version: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub save_data_relative_path: Option<String>,
    pub targets: Vec<ManifestTarget>,
}

/// Rapport d'environnement retourné par `check_launcher_runtime_env` (`desktopBridge.ts`).
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RuntimeEnvironmentReport {
    pub environment: String,
    pub os: TargetPlatform,
    pub architecture: CpuArchitecture,
    pub default_install_dir: String,
    pub available_runtimes: Vec<RuntimeKind>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub disk_free_bytes: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub launcher_version: Option<String>,
}

/// Paramètres d'entrée de `start_game_download` (`StartDesktopDownloadInput` dans `desktopBridge.ts`).
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StartDesktopDownloadInput {
    pub game_id: String,
    pub build_id: String,
    pub version_number: String,
    pub game_title: String,
    pub cover_image_url: String,
    pub download_url: String,
    pub expected_sha256: String,
    pub total_bytes: u64,
    pub platform: TargetPlatform,
    pub architecture: CpuArchitecture,
    pub runtime: RuntimeKind,
    pub entry_point: String,
    #[serde(default)]
    pub install_root: Option<String>,
}

/// État temps réel d'une tâche de téléchargement (`DesktopDownloadTaskDto` dans `@shared/contracts`).
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DesktopDownloadTaskDto {
    pub task_id: String,
    pub game_id: String,
    pub build_id: String,
    pub version_number: String,
    pub game_title: String,
    pub cover_image_url: String,
    pub download_url: String,
    pub expected_sha256: String,
    pub total_bytes: u64,
    pub downloaded_bytes: u64,
    pub speed_bytes_per_sec: u64,
    pub state: InstallationState,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error_message: Option<String>,
}

/// Jeu installé localement (`GameInstallationDto` dans `@shared/contracts`).
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GameInstallationDto {
    pub id: String,
    pub game_id: String,
    pub game_title: String,
    pub cover_image_url: String,
    pub installed_version: String,
    pub latest_version: String,
    pub update_available: bool,
    pub platform: TargetPlatform,
    pub architecture: CpuArchitecture,
    pub runtime: RuntimeKind,
    pub install_path: String,
    pub entry_point: String,
    pub size_bytes: u64,
    pub sha256: String,
    pub first_launch_confirmed: bool,
    pub installed_at: String,
    pub last_launched_at: Option<String>,
}

/// Métadonnées complètes stockées sur disque dans `<installPath>/.gamelauncher-install.json`.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LocalInstallationRecord {
    pub installation: GameInstallationDto,
    #[serde(default)]
    pub build_id: String,
    #[serde(default)]
    pub save_data_relative_path: Option<String>,
    #[serde(default)]
    pub files: Vec<ManifestFileEntry>,
}

/// Paramètres d'entrée de `verify_or_repair_game` (`VerifyOrRepairInput` dans `desktopBridge.ts`).
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VerifyOrRepairInput {
    pub game_id: String,
    #[serde(default)]
    pub installation_id: Option<String>,
    pub install_path: String,
    pub expected_sha256: String,
    #[serde(default)]
    pub download_url: Option<String>,
    pub entry_point: String,
}

/// Résultat de `verify_or_repair_game` (`VerifyOrRepairResult` dans `desktopBridge.ts`).
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VerifyOrRepairResult {
    pub valid: bool,
    pub repaired: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub computed_sha256: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub message: Option<String>,
}

/// Paramètres d'entrée de `uninstall_game` (`desktopBridge.ts`).
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UninstallGameInput {
    pub game_id: String,
    #[serde(default)]
    pub installation_id: Option<String>,
    pub install_path: String,
}

/// Paramètres d'entrée de `launch_installed_game` (`LaunchInstalledGameInput` dans `desktopBridge.ts`).
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LaunchInstalledGameInput {
    pub game_id: String,
    #[serde(default)]
    pub installation_id: Option<String>,
    pub install_path: String,
    pub entry_point: String,
    pub runtime: RuntimeKind,
    pub platform: TargetPlatform,
    pub architecture: CpuArchitecture,
    #[serde(default)]
    pub arguments: Option<Vec<String>>,
    pub first_launch_confirmed: bool,
}

/// Réponse de `launch_installed_game` (`{ pid?: number; started: boolean }`).
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LaunchGameResponse {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub pid: Option<u32>,
    pub started: bool,
}

/// Événement `"game-process-state"` émis vers `desktopBridge.ts`.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GameProcessStateEvent {
    pub game_id: String,
    pub step: LaunchLifecycleStep,
    pub is_running: bool,
    pub pid: Option<u32>,
    pub exit_code: Option<i32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub duration_seconds: Option<u64>,
    pub error_message: Option<String>,
}

/// Erreurs typées du moteur système Desktop Rust (jamais d'exposition de secrets/tokens S3).
#[derive(Debug, Error)]
pub enum LauncherError {
    #[error("[SEC_PATH_TRAVERSAL] Chemin refusé ({context}) : {reason}")]
    PathTraversal { context: String, reason: String },

    #[error("[SEC_SHELL_INJECTION] Métacaractères shell interdits détectés dans {field}")]
    ShellInjection { field: String },

    #[error("[SEC_ZIP_SLIP] Archive malveillante rejetée (Zip Slip) : {entry}")]
    ZipSlip { entry: String },

    #[error("[SEC_HASH_MISMATCH] Empreinte SHA-256 invalide (attendu : {expected}, calculé : {actual})")]
    HashMismatch { expected: String, actual: String },

    #[error("[SEC_INVALID_SHA256] Format d'empreinte SHA-256 invalide : {value}")]
    InvalidSha256Format { value: String },

    #[error("[SEC_FIRST_LAUNCH_REQUIRED] Confirmation explicite de premier lancement obligatoire avant d'exécuter un binaire tiers.")]
    FirstLaunchNotConfirmed,

    #[error("[SEC_MANIFEST_INVALID] Manifeste de jeu invalide : {0}")]
    ManifestInvalid(String),

    #[error("[OS_PLATFORM_MISMATCH] Incompatibilité OS : binaire prévu pour '{expected}', système hôte actuel '{actual}'.")]
    PlatformMismatch { expected: String, actual: String },

    #[error("[CPU_ARCH_MISMATCH] Incompatibilité d'architecture CPU : binaire '{expected}', processeur hôte '{actual}'.")]
    ArchitectureMismatch { expected: String, actual: String },

    #[error("[MISSING_DEPENDENCY] Dépendance d'exécution locale introuvable pour le runtime '{runtime}' : {detail}")]
    MissingDependency { runtime: String, detail: String },

    #[error("[PROCESS_CONFLICT] Une instance du jeu '{game_id}' est déjà en cours d'exécution (PID {pid}).")]
    ProcessAlreadyRunning { game_id: String, pid: u32 },

    #[error("[RUNTIME_ERROR] {0}")]
    RuntimeValidation(String),

    #[error("[NETWORK_ERROR] {0}")]
    Network(String),

    #[error("[TASK_NOT_FOUND] Tâche de téléchargement introuvable : {0}")]
    TaskNotFound(String),

    #[error("[ARCHIVE_ERROR] Erreur d'archive ZIP : {0}")]
    Archive(String),

    #[error("[IO_ERROR] Erreur système de fichiers : {0}")]
    Io(String),
}

impl From<std::io::Error> for LauncherError {
    fn from(err: std::io::Error) -> Self {
        Self::Io(err.to_string())
    }
}

impl From<zip::result::ZipError> for LauncherError {
    fn from(err: zip::result::ZipError) -> Self {
        Self::Archive(err.to_string())
    }
}

impl From<LauncherError> for String {
    fn from(err: LauncherError) -> Self {
        err.to_string()
    }
}

/// Abstraction d'émission d'événements permettant le découplage entre `tauri::AppHandle` et les tests Rust.
pub trait DesktopEventSink: Send + Sync {
    fn emit_download_progress(&self, task: &DesktopDownloadTaskDto);
    fn emit_game_process_state(&self, state: &GameProcessStateEvent);
}

/// Émetteur silencieux par défaut.
#[derive(Default)]
pub struct NoopEventSink;

impl DesktopEventSink for NoopEventSink {
    fn emit_download_progress(&self, _task: &DesktopDownloadTaskDto) {}
    fn emit_game_process_state(&self, _state: &GameProcessStateEvent) {}
}

/// Collecteur d'événements en mémoire pour les tests d'intégration automatisés.
#[derive(Default, Clone)]
pub struct RecordingEventSink {
    pub downloads: Arc<Mutex<Vec<DesktopDownloadTaskDto>>>,
    pub process_states: Arc<Mutex<Vec<GameProcessStateEvent>>>,
}

impl RecordingEventSink {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn download_events(&self) -> Vec<DesktopDownloadTaskDto> {
        self.downloads
            .lock()
            .map(|g| g.clone())
            .unwrap_or_default()
    }

    pub fn process_events(&self) -> Vec<GameProcessStateEvent> {
        self.process_states
            .lock()
            .map(|g| g.clone())
            .unwrap_or_default()
    }
}

impl DesktopEventSink for RecordingEventSink {
    fn emit_download_progress(&self, task: &DesktopDownloadTaskDto) {
        if let Ok(mut guard) = self.downloads.lock() {
            guard.push(task.clone());
        }
    }

    fn emit_game_process_state(&self, state: &GameProcessStateEvent) {
        if let Ok(mut guard) = self.process_states.lock() {
            guard.push(state.clone());
        }
    }
}
