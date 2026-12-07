use std::path::PathBuf;
use std::sync::{Arc, RwLock};
use tauri::{AppHandle, Emitter, State};

use crate::downloader::DownloadManager;
use crate::installer::{
    list_local_installations_sync, resolve_install_root, uninstall_game_confined,
    verify_or_repair_installation,
};
use crate::models::{
    DesktopDownloadTaskDto, DesktopEventSink, GameInstallationDto, GameProcessStateEvent,
    LaunchGameResponse, LaunchInstalledGameInput, RuntimeEnvironmentReport,
    StartDesktopDownloadInput, UninstallGameInput, VerifyOrRepairInput, VerifyOrRepairResult,
};
use crate::runtime_manager::{build_runtime_environment_report, RuntimeManager};

/// Pont d'émission d'événements temps réel vers le WebView Tauri 2 (`desktopBridge.ts`).
pub struct TauriAppEventSink {
    app: AppHandle,
}

impl TauriAppEventSink {
    pub fn new(app: AppHandle) -> Arc<dyn DesktopEventSink> {
        Arc::new(Self { app })
    }
}

impl DesktopEventSink for TauriAppEventSink {
    fn emit_download_progress(&self, task: &DesktopDownloadTaskDto) {
        let _ = self.app.emit("download-progress", task);
    }

    fn emit_game_process_state(&self, state: &GameProcessStateEvent) {
        let _ = self.app.emit("game-process-state", state);
    }
}

/// État partagé de l'application Desktop Tauri 2.
pub struct DesktopAppState {
    pub downloader: DownloadManager,
    pub runtime_manager: RuntimeManager,
    pub custom_install_root: RwLock<Option<String>>,
}

impl Default for DesktopAppState {
    fn default() -> Self {
        Self {
            downloader: DownloadManager::default(),
            runtime_manager: RuntimeManager::default(),
            custom_install_root: RwLock::new(None),
        }
    }
}

impl DesktopAppState {
    pub fn configured_install_root(&self) -> Option<String> {
        self.custom_install_root
            .read()
            .ok()
            .and_then(|g| g.clone())
    }
}

#[tauri::command]
pub async fn check_launcher_runtime_env(
    state: State<'_, DesktopAppState>,
) -> Result<RuntimeEnvironmentReport, String> {
    let custom_root = state.configured_install_root();
    Ok(build_runtime_environment_report(custom_root.as_deref()))
}

#[tauri::command]
pub async fn list_local_installations(
    install_root: Option<String>,
    state: State<'_, DesktopAppState>,
) -> Result<Vec<GameInstallationDto>, String> {
    let effective_root = install_root.or_else(|| state.configured_install_root());
    list_local_installations_sync(effective_root.as_deref()).map_err(Into::into)
}

#[tauri::command]
pub async fn start_game_download(
    mut request: StartDesktopDownloadInput,
    app: AppHandle,
    state: State<'_, DesktopAppState>,
) -> Result<DesktopDownloadTaskDto, String> {
    if request.install_root.is_none() {
        request.install_root = state.configured_install_root();
    }
    let sink = TauriAppEventSink::new(app);
    state
        .downloader
        .start_download(request, Some(sink))
        .await
        .map_err(Into::into)
}

#[tauri::command]
pub async fn pause_download(
    task_id: Option<String>,
    game_id: Option<String>,
    app: AppHandle,
    state: State<'_, DesktopAppState>,
) -> Result<bool, String> {
    let sink = TauriAppEventSink::new(app);
    state
        .downloader
        .pause_download(task_id.as_deref(), game_id.as_deref(), Some(sink))
        .await
        .map_err(Into::into)
}

#[tauri::command]
pub async fn resume_download(
    task_id: Option<String>,
    game_id: Option<String>,
    app: AppHandle,
    state: State<'_, DesktopAppState>,
) -> Result<bool, String> {
    let sink = TauriAppEventSink::new(app);
    state
        .downloader
        .resume_download(task_id.as_deref(), game_id.as_deref(), Some(sink))
        .await
        .map_err(Into::into)
}

#[tauri::command]
pub async fn cancel_download(
    task_id: Option<String>,
    game_id: Option<String>,
    state: State<'_, DesktopAppState>,
) -> Result<bool, String> {
    state
        .downloader
        .cancel_download(task_id.as_deref(), game_id.as_deref())
        .await
        .map_err(Into::into)
}

#[tauri::command]
pub async fn verify_or_repair_game(
    request: VerifyOrRepairInput,
    state: State<'_, DesktopAppState>,
) -> Result<VerifyOrRepairResult, String> {
    verify_or_repair_installation(request, state.downloader.http_client())
        .await
        .map_err(Into::into)
}

#[tauri::command]
pub async fn uninstall_game(
    request: UninstallGameInput,
    state: State<'_, DesktopAppState>,
) -> Result<bool, String> {
    let configured = state.configured_install_root();
    let allowed_root: Option<PathBuf> = resolve_install_root(configured.as_deref()).ok();
    uninstall_game_confined(&request, allowed_root.as_deref()).map_err(Into::into)
}

#[tauri::command]
pub async fn launch_installed_game(
    request: LaunchInstalledGameInput,
    app: AppHandle,
    state: State<'_, DesktopAppState>,
) -> Result<LaunchGameResponse, String> {
    let sink = TauriAppEventSink::new(app);
    state
        .runtime_manager
        .launch_installed_game(request, Some(sink))
        .await
        .map_err(Into::into)
}

#[tauri::command]
pub async fn get_install_settings(
    state: State<'_, DesktopAppState>,
) -> Result<String, String> {
    let configured = state.configured_install_root();
    let root = resolve_install_root(configured.as_deref()).map_err(String::from)?;
    Ok(root.to_string_lossy().into_owned())
}

#[tauri::command]
pub async fn set_install_settings(
    install_root_dir: String,
    state: State<'_, DesktopAppState>,
) -> Result<String, String> {
    let validated = resolve_install_root(Some(&install_root_dir)).map_err(String::from)?;
    if let Ok(mut guard) = state.custom_install_root.write() {
        *guard = Some(validated.to_string_lossy().into_owned());
    }
    Ok(validated.to_string_lossy().into_owned())
}
