use crate::supabase::SupabaseClient;
use launcher_core::add::add_game;
use launcher_core::db::now;
use launcher_core::launch::launch_game_with_child;
use launcher_core::models::{
    AddGameInput, CurationEntry, CurationSnapshot, Game, Platform, ScanOptions, ScanProgress,
    ScanResult, ScanStatus, ScanSummary, SyncGame,
};
use launcher_core::palette::extract_and_cache_palette;
use launcher_core::scan::scan;
use launcher_core::Database;
use reqwest::Method;
use serde::{Deserialize, Serialize};
use serde_json::{json, Map, Value};
use std::path::{Path, PathBuf};
use std::process::Child;
use std::sync::atomic::AtomicBool;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, State};

pub struct LauncherState {
    pub db: Arc<Mutex<Database>>,
    pub scan_cancel: Mutex<Arc<AtomicBool>>,
    pub supabase: Mutex<Option<Arc<SupabaseClient>>>,
    pub session_path: PathBuf,
}

impl LauncherState {
    pub fn new(db: Database, supabase: Option<SupabaseClient>, session_path: PathBuf) -> Self {
        Self {
            db: Arc::new(Mutex::new(db)),
            scan_cancel: Mutex::new(Arc::new(AtomicBool::new(false))),
            supabase: Mutex::new(supabase.map(Arc::new)),
            session_path,
        }
    }
}

fn db_lock(state: &LauncherState) -> Result<std::sync::MutexGuard<'_, Database>, String> {
    state
        .db
        .lock()
        .map_err(|_| "La base locale est indisponible.".to_string())
}

fn supabase(state: &LauncherState) -> Result<Arc<SupabaseClient>, String> {
    state
        .supabase
        .lock()
        .map_err(|_| "Client de synchronisation indisponible.".to_string())?
        .clone()
        .ok_or_else(|| {
            "Synchronisation non configurée. Renseigne SUPABASE_URL et SUPABASE_ANON_KEY (voir docs/SUPABASE.md)."
                .to_string()
        })
}

fn err(error: impl std::fmt::Display) -> String {
    error.to_string()
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AddGameRequest {
    pub path: String,
    #[serde(default)]
    pub title: String,
    #[serde(default)]
    pub args: Vec<String>,
    #[serde(default)]
    pub workdir: String,
    #[serde(default)]
    pub allow_scripts: bool,
    #[serde(default)]
    pub allow_duplicate: bool,
    #[serde(default)]
    pub cover_path: String,
}

#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScanRequest {
    #[serde(default)]
    pub roots: Vec<String>,
    #[serde(default)]
    pub include_home: bool,
    #[serde(default)]
    pub timeout_sec: Option<u64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct SettingsFile {
    pub theme_id: String,
    pub reduced_motion: bool,
    pub performance_mode: bool,
    pub sync_enabled: bool,
    pub device_name: String,
}

impl Default for SettingsFile {
    fn default() -> Self {
        Self {
            theme_id: "neutral-gray".to_string(),
            reduced_motion: false,
            performance_mode: false,
            sync_enabled: true,
            device_name: "Mon appareil".to_string(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LocalProfileFile {
    pub pseudo: String,
    pub display_name: String,
    pub created_at: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GameView {
    pub id: String,
    pub title: String,
    pub platform: Platform,
    pub device_id: String,
    pub favorite: bool,
    pub added_at: String,
    pub updated_at: String,
    pub last_launched_at: Option<String>,
    pub playtime_seconds: i64,
    pub cover_url: Option<String>,
    pub remote: bool,
    pub metadata: Value,
}

fn game_view(game: Game) -> GameView {
    let remote = game
        .metadata
        .get("remote")
        .and_then(Value::as_bool)
        .unwrap_or(false);
    let cover_url = game
        .metadata
        .get("cover_path")
        .and_then(Value::as_str)
        .or_else(|| game.metadata.get("cover_thumb_url").and_then(Value::as_str))
        .map(str::to_string);
    GameView {
        id: game.id,
        title: game.title,
        platform: game.platform,
        device_id: game.device_id,
        favorite: game.favorite,
        added_at: game.added_at,
        updated_at: game.updated_at,
        last_launched_at: game.last_launched_at,
        playtime_seconds: game.playtime_seconds,
        cover_url,
        remote,
        metadata: game.metadata,
    }
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ScanView {
    pub stable_key: String,
    pub title: String,
    pub path: String,
    pub platform: Platform,
    pub source: String,
    pub status: ScanStatus,
    pub size_bytes: u64,
    pub modified_at: Option<String>,
    pub first_seen: String,
    pub last_seen: String,
    pub metadata: Value,
}

impl From<ScanResult> for ScanView {
    fn from(scan: ScanResult) -> Self {
        Self {
            stable_key: scan.stable_key,
            title: scan.title,
            path: scan.path.to_string_lossy().to_string(),
            platform: scan.platform,
            source: scan.source.as_str().to_string(),
            status: scan.status,
            size_bytes: scan.size_bytes,
            modified_at: scan.modified_at,
            first_seen: scan.first_seen,
            last_seen: scan.last_seen,
            metadata: scan.metadata,
        }
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ScanProgressView {
    pub scanned: u64,
    pub candidates: u64,
    pub errors: u64,
    pub current_path: Option<String>,
    pub elapsed_ms: u64,
}

impl From<&ScanProgress> for ScanProgressView {
    fn from(progress: &ScanProgress) -> Self {
        Self {
            scanned: progress.scanned,
            candidates: progress.candidates,
            errors: progress.errors,
            current_path: progress.current_path.clone(),
            elapsed_ms: progress.elapsed_ms,
        }
    }
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ScanSummaryView {
    pub scanned: u64,
    pub candidates: u64,
    pub errors: u64,
    pub cancelled: bool,
    pub timed_out: bool,
    pub duration_ms: u64,
}

impl From<ScanSummary> for ScanSummaryView {
    fn from(summary: ScanSummary) -> Self {
        Self {
            scanned: summary.scanned,
            candidates: summary.candidates,
            errors: summary.errors,
            cancelled: summary.cancelled,
            timed_out: summary.timed_out,
            duration_ms: summary.duration_ms,
        }
    }
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CurationEntryView {
    pub stable_key: String,
    pub title: String,
    pub updated_at: String,
}

impl From<CurationEntry> for CurationEntryView {
    fn from(entry: CurationEntry) -> Self {
        Self {
            stable_key: entry.stable_key,
            title: entry.title,
            updated_at: entry.updated_at,
        }
    }
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CurationView {
    pub device_id: String,
    pub bans: Vec<CurationEntryView>,
    pub ignored: Vec<CurationEntryView>,
}

impl From<CurationSnapshot> for CurationView {
    fn from(snapshot: CurationSnapshot) -> Self {
        Self {
            device_id: snapshot.device_id,
            bans: snapshot
                .bans
                .into_iter()
                .map(CurationEntryView::from)
                .collect(),
            ignored: snapshot
                .ignored
                .into_iter()
                .map(CurationEntryView::from)
                .collect(),
        }
    }
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BootstrapView {
    pub platform: String,
    pub device_id: String,
    pub games: Vec<GameView>,
    pub profile: Option<LocalProfileFile>,
    pub settings: SettingsFile,
    pub supabase_configured: bool,
    pub account: Option<Value>,
}

fn read_settings(db: &Database) -> SettingsFile {
    db.get_setting("settings")
        .ok()
        .flatten()
        .and_then(|value| serde_json::from_value(value).ok())
        .unwrap_or_default()
}

fn read_profile(db: &Database) -> Option<LocalProfileFile> {
    db.get_setting("local_profile")
        .ok()
        .flatten()
        .and_then(|value| serde_json::from_value(value).ok())
}

fn read_string_setting(db: &Database, key: &str) -> Option<String> {
    db.get_setting(key)
        .ok()
        .flatten()
        .and_then(|value| value.as_str().map(str::to_string))
}

#[tauri::command]
pub async fn launcher_bootstrap(state: State<'_, LauncherState>) -> Result<BootstrapView, String> {
    let (games, device_id, settings, profile) = {
        let db = db_lock(&state)?;
        (
            db.list_games().map_err(err)?,
            db.device_id().map_err(err)?,
            read_settings(&db),
            read_profile(&db),
        )
    };

    let client = state.supabase.lock().ok().and_then(|slot| slot.clone());
    let account = if let Some(client) = client {
        client
            .authorized_call(Method::GET, "account", None)
            .await
            .ok()
    } else {
        None
    };

    Ok(BootstrapView {
        platform: Platform::current().as_str().to_string(),
        device_id,
        games: games.into_iter().map(game_view).collect(),
        profile,
        settings,
        supabase_configured: state
            .supabase
            .lock()
            .map(|slot| slot.is_some())
            .unwrap_or(false),
        account,
    })
}

#[tauri::command]
pub fn launcher_configure_supabase(
    url: String,
    anon_key: String,
    state: State<'_, LauncherState>,
) -> Result<bool, String> {
    let base_url = url.trim().trim_end_matches('/').to_string();
    let anon_key = anon_key.trim().to_string();
    if !(base_url.starts_with("https://") || base_url.starts_with("http://localhost")) {
        return Err("L’URL Supabase doit utiliser HTTPS.".to_string());
    }
    if anon_key.is_empty() {
        return Err("La clé anonyme Supabase est vide.".to_string());
    }
    let config = crate::supabase::SupabaseConfig { base_url, anon_key };
    let client = SupabaseClient::new(config, state.session_path.clone());
    let mut slot = state
        .supabase
        .lock()
        .map_err(|_| "Client de synchronisation indisponible.".to_string())?;
    *slot = Some(Arc::new(client));
    Ok(true)
}

#[tauri::command]
pub fn launcher_add_game(
    input: AddGameRequest,
    state: State<'_, LauncherState>,
) -> Result<GameView, String> {
    let path = PathBuf::from(input.path.trim());
    if path.as_os_str().is_empty() {
        return Err("Choisis un fichier de jeu.".to_string());
    }
    let mut db = db_lock(&state)?;
    let mut game = add_game(
        &mut db,
        AddGameInput {
            path,
            title: if input.title.trim().is_empty() {
                None
            } else {
                Some(input.title.trim().to_string())
            },
            platform: None,
            args: input.args,
            workdir: if input.workdir.trim().is_empty() {
                None
            } else {
                Some(PathBuf::from(input.workdir.trim()))
            },
            allow_scripts: input.allow_scripts,
            allow_duplicate: input.allow_duplicate,
        },
    )
    .map_err(err)?
    .game;

    if !input.cover_path.trim().is_empty() {
        game = db
            .set_game_cover(&game.id, Some(input.cover_path.trim()))
            .map_err(err)?;
    }
    Ok(game_view(game))
}

#[tauri::command]
pub fn launcher_list_games(state: State<'_, LauncherState>) -> Result<Vec<GameView>, String> {
    let db = db_lock(&state)?;
    Ok(db
        .list_games()
        .map_err(err)?
        .into_iter()
        .map(game_view)
        .collect())
}

#[tauri::command]
pub fn launcher_remove_game(
    game_id: String,
    state: State<'_, LauncherState>,
) -> Result<bool, String> {
    let mut db = db_lock(&state)?;
    db.delete_game(&game_id).map_err(err)?;
    Ok(true)
}

#[tauri::command]
pub fn launcher_set_favorite(
    game_id: String,
    favorite: bool,
    state: State<'_, LauncherState>,
) -> Result<bool, String> {
    let db = db_lock(&state)?;
    db.set_favorite(&game_id, favorite).map_err(err)?;
    Ok(true)
}

#[tauri::command]
pub fn launcher_set_game_cover(
    game_id: String,
    cover_path: String,
    state: State<'_, LauncherState>,
) -> Result<GameView, String> {
    let mut db = db_lock(&state)?;
    let game = db
        .set_game_cover(&game_id, Some(cover_path.trim()))
        .map_err(err)?;
    Ok(game_view(game))
}

#[tauri::command]
pub fn launcher_launch_game(
    game_id: String,
    allow_scripts: bool,
    first_launch_confirmed: bool,
    state: State<'_, LauncherState>,
) -> Result<Value, String> {
    let db = state.db.clone();

    #[cfg(windows)]
    {
        let mut guard = db
            .lock()
            .map_err(|_| "La base locale est indisponible.".to_string())?;
        let target = guard.get_launch_target(&game_id).map_err(err)?;
        if matches!(
            target.kind,
            launcher_core::models::LaunchKind::WindowsShortcut
        ) {
            let child = std::process::Command::new("cmd")
                .args(["/C", "start", "", ""])
                .arg(&target.path)
                .spawn()
                .map_err(err)?;
            let pid = child.id();
            guard.mark_launched(&game_id).map_err(err)?;
            drop(guard);
            spawn_playtime_recorder(db, game_id, child);
            return Ok(json!({ "pid": pid, "command": target.path }));
        }
    }

    let (result, child) = {
        let mut guard = db
            .lock()
            .map_err(|_| "La base locale est indisponible.".to_string())?;
        launch_game_with_child(&mut guard, &game_id, first_launch_confirmed, allow_scripts)
            .map_err(err)?
    };
    spawn_playtime_recorder(db, game_id, child);
    Ok(json!({ "pid": result.pid, "command": result.command }))
}

fn spawn_playtime_recorder(db: Arc<Mutex<Database>>, game_id: String, mut child: Child) {
    let started = Instant::now();
    std::thread::spawn(move || {
        let _ = child.wait();
        let seconds = started.elapsed().as_secs() as i64;
        if seconds > 0 {
            if let Ok(db) = db.lock() {
                let _ = db.record_playtime(&game_id, seconds);
            }
        }
    });
}

#[tauri::command]
pub fn launcher_record_playtime(
    game_id: String,
    seconds: i64,
    state: State<'_, LauncherState>,
) -> Result<bool, String> {
    let db = db_lock(&state)?;
    db.record_playtime(&game_id, seconds).map_err(err)?;
    Ok(true)
}

#[tauri::command]
pub async fn launcher_scan_start(
    input: ScanRequest,
    app: AppHandle,
    state: State<'_, LauncherState>,
) -> Result<ScanSummaryView, String> {
    let roots = if input.roots.is_empty() {
        default_scan_roots(input.include_home)
    } else {
        input.roots.iter().map(PathBuf::from).collect()
    };
    let cancel = Arc::new(AtomicBool::new(false));
    {
        let mut slot = state
            .scan_cancel
            .lock()
            .map_err(|_| "Scan déjà verrouillé.".to_string())?;
        *slot = cancel.clone();
    }

    let timeout = Duration::from_secs(input.timeout_sec.unwrap_or(120).clamp(10, 600));
    let db = state.db.clone();
    let app = app.clone();
    let summary = tokio::task::spawn_blocking(move || -> Result<ScanSummary, String> {
        let mut db = db
            .lock()
            .map_err(|_| "La base locale est indisponible.".to_string())?;
        let mut options = ScanOptions::for_roots(roots);
        options.timeout = timeout;
        options.max_depth = Some(18);
        options.cancel = cancel;
        options.progress_every = 250;
        scan(&mut db, &options, |progress| {
            let _ = app.emit("scan-progress", ScanProgressView::from(progress));
        })
        .map_err(err)
    })
    .await
    .map_err(err)??;

    Ok(ScanSummaryView::from(summary))
}

#[tauri::command]
pub fn launcher_scan_cancel(state: State<'_, LauncherState>) -> Result<bool, String> {
    let slot = state
        .scan_cancel
        .lock()
        .map_err(|_| "Scan indisponible.".to_string())?;
    slot.store(true, std::sync::atomic::Ordering::Relaxed);
    Ok(true)
}

#[tauri::command]
pub fn launcher_scan_list(
    status: Option<String>,
    state: State<'_, LauncherState>,
) -> Result<Vec<ScanView>, String> {
    let status = status.as_deref().and_then(|value| match value {
        "new" => Some(ScanStatus::New),
        "known" => Some(ScanStatus::Known),
        "added" => Some(ScanStatus::Added),
        "ignored" => Some(ScanStatus::Ignored),
        "banned" => Some(ScanStatus::Banned),
        _ => None,
    });
    let db = db_lock(&state)?;
    Ok(db
        .list_scan_results(status)
        .map_err(err)?
        .into_iter()
        .map(ScanView::from)
        .collect())
}

#[tauri::command]
pub fn launcher_scan_action(
    stable_key: String,
    action: String,
    state: State<'_, LauncherState>,
) -> Result<bool, String> {
    let mut db = db_lock(&state)?;
    let scan = db
        .list_scan_results(None)
        .map_err(err)?
        .into_iter()
        .find(|entry| entry.stable_key == stable_key);

    match action.as_str() {
        "accept" => {
            let scan = scan.ok_or_else(|| "Résultat de scan introuvable.".to_string())?;
            add_game(
                &mut db,
                AddGameInput {
                    path: scan.path,
                    title: Some(scan.title),
                    platform: Some(scan.platform),
                    args: Vec::new(),
                    workdir: None,
                    allow_scripts: false,
                    allow_duplicate: false,
                },
            )
            .map_err(err)?;
            db.mark_scan_added(&stable_key).map_err(err)?;
            Ok(true)
        }
        "ignore" => {
            let scan = scan.ok_or_else(|| "Résultat de scan introuvable.".to_string())?;
            db.ignore(&stable_key, &scan.title).map_err(err)?;
            Ok(true)
        }
        "unignore" => {
            db.unignore(&stable_key).map_err(err)?;
            Ok(true)
        }
        "ban" => {
            let scan = scan.ok_or_else(|| "Résultat de scan introuvable.".to_string())?;
            db.ban(&stable_key, &scan.title, None).map_err(err)?;
            Ok(true)
        }
        "unban" => {
            db.unban(&stable_key).map_err(err)?;
            Ok(true)
        }
        _ => Err("Action inconnue.".to_string()),
    }
}

#[tauri::command]
pub fn launcher_curation(state: State<'_, LauncherState>) -> Result<Vec<CurationView>, String> {
    let db = db_lock(&state)?;
    Ok(vec![CurationView::from(
        db.curation_snapshot().map_err(err)?,
    )])
}

#[tauri::command]
pub fn launcher_get_palette(
    path: String,
    state: State<'_, LauncherState>,
) -> Result<launcher_core::Palette, String> {
    let db = db_lock(&state)?;
    extract_and_cache_palette(&db, Path::new(&path), 6).map_err(err)
}

#[tauri::command]
pub fn launcher_set_profile(
    pseudo: String,
    display_name: String,
    state: State<'_, LauncherState>,
) -> Result<LocalProfileFile, String> {
    let pseudo = pseudo.trim().to_string();
    if pseudo.len() < 2 || pseudo.len() > 32 {
        return Err("Le pseudo local doit contenir entre 2 et 32 caractères.".to_string());
    }
    let db = db_lock(&state)?;
    let existing = read_profile(&db);
    let profile = LocalProfileFile {
        pseudo,
        display_name: if display_name.trim().is_empty() {
            "Joueur".to_string()
        } else {
            display_name.trim().to_string()
        },
        created_at: existing.map(|value| value.created_at).unwrap_or_else(now),
    };
    db.set_setting(
        "local_profile",
        &serde_json::to_value(&profile).map_err(err)?,
    )
    .map_err(err)?;
    Ok(profile)
}

#[tauri::command]
pub fn launcher_get_settings(state: State<'_, LauncherState>) -> Result<SettingsFile, String> {
    let db = db_lock(&state)?;
    Ok(read_settings(&db))
}

#[tauri::command]
pub fn launcher_set_settings(
    settings: SettingsFile,
    state: State<'_, LauncherState>,
) -> Result<SettingsFile, String> {
    let db = db_lock(&state)?;
    db.set_setting("settings", &serde_json::to_value(&settings).map_err(err)?)
        .map_err(err)?;
    Ok(settings)
}

fn auth_response(data: &Value) -> Value {
    json!({
        "account": {
            "profile": data.get("profile").cloned().unwrap_or(Value::Null),
            "settings": data.get("settings").cloned().unwrap_or(Value::Null),
        },
        "recoveryCode": data.get("recoveryCode").cloned().unwrap_or(Value::Null),
    })
}

#[tauri::command]
pub async fn launcher_sync_register(
    pseudo: String,
    password: String,
    display_name: String,
    state: State<'_, LauncherState>,
) -> Result<Value, String> {
    let client = supabase(&state)?;
    let data = client
        .call_public(
            Method::POST,
            "register",
            Some(json!({
                "pseudo": pseudo,
                "password": password,
                "displayName": display_name,
            })),
        )
        .await
        .map_err(err)?;
    client.store_session(&data).map_err(err)?;
    Ok(auth_response(&data))
}

#[tauri::command]
pub async fn launcher_sync_login(
    pseudo: String,
    password: String,
    state: State<'_, LauncherState>,
) -> Result<Value, String> {
    let client = supabase(&state)?;
    let data = client
        .call_public(
            Method::POST,
            "login",
            Some(json!({ "pseudo": pseudo, "password": password })),
        )
        .await
        .map_err(err)?;
    client.store_session(&data).map_err(err)?;
    Ok(auth_response(&data))
}

#[tauri::command]
pub async fn launcher_sync_recover(
    pseudo: String,
    recovery_code: String,
    new_password: String,
    state: State<'_, LauncherState>,
) -> Result<Value, String> {
    let client = supabase(&state)?;
    let data = client
        .call_public(
            Method::POST,
            "recover-password",
            Some(json!({
                "pseudo": pseudo,
                "recoveryCode": recovery_code,
                "newPassword": new_password,
            })),
        )
        .await
        .map_err(err)?;
    Ok(json!({ "recoveryCode": data.get("recoveryCode").cloned().unwrap_or(Value::Null) }))
}

fn clear_remote_device(state: &LauncherState) {
    if let Ok(db) = db_lock(state) {
        let _ = db.set_setting("remote_device_id", &Value::Null);
    }
}

#[tauri::command]
pub fn launcher_sync_logout(state: State<'_, LauncherState>) -> Result<bool, String> {
    supabase(&state)?.clear_session();
    clear_remote_device(&state);
    Ok(true)
}

#[tauri::command]
pub async fn launcher_sync_account(
    state: State<'_, LauncherState>,
) -> Result<Option<Value>, String> {
    let client = supabase(&state)?;
    match client.authorized_call(Method::GET, "account", None).await {
        Ok(data) => Ok(Some(data)),
        Err(error) if error.is_unauthorized() => Ok(None),
        Err(error) => Err(error.to_string()),
    }
}

#[tauri::command]
pub async fn launcher_sync_update_profile(
    payload: Value,
    state: State<'_, LauncherState>,
) -> Result<Value, String> {
    supabase(&state)?
        .authorized_call(Method::PATCH, "account", Some(payload))
        .await
        .map_err(err)
}

#[tauri::command]
pub async fn launcher_sync_delete_account(
    password: String,
    state: State<'_, LauncherState>,
) -> Result<bool, String> {
    let client = supabase(&state)?;
    client
        .authorized_call(
            Method::DELETE,
            "account",
            Some(json!({ "password": password })),
        )
        .await
        .map_err(err)?;
    client.clear_session();
    clear_remote_device(&state);
    Ok(true)
}

async fn ensure_device(client: &SupabaseClient, state: &LauncherState) -> Result<String, String> {
    if let Some(existing) = {
        let db = db_lock(state)?;
        read_string_setting(&db, "remote_device_id")
    } {
        return Ok(existing);
    }

    let (device_key, settings) = {
        let db = db_lock(state)?;
        (db.device_id().map_err(err)?, read_settings(&db))
    };
    let data = client
        .authorized_call(
            Method::POST,
            "device-register",
            Some(json!({
                "deviceKey": device_key,
                "name": settings.device_name,
                "platform": Platform::current().as_str(),
                "appVersion": env!("CARGO_PKG_VERSION"),
            })),
        )
        .await
        .map_err(err)?;
    let id = data
        .pointer("/device/id")
        .and_then(Value::as_str)
        .ok_or_else(|| "L’appareil n’a pas été enregistré.".to_string())?
        .to_string();
    {
        let db = db_lock(state)?;
        db.set_setting("remote_device_id", &Value::String(id.clone()))
            .map_err(err)?;
    }
    Ok(id)
}

fn revision_for(timestamp: &str) -> i64 {
    chrono::DateTime::parse_from_rfc3339(timestamp)
        .map(|date| date.timestamp().clamp(0, 2_147_483_647))
        .unwrap_or(0)
}

fn curation_entry(entry: &CurationEntry, status: &str) -> Value {
    json!({
        "key": entry.stable_key,
        "title": entry.title,
        "platform": Platform::current().as_str(),
        "source": Value::Null,
        "firstSeenAt": entry.updated_at,
        "lastSeenAt": entry.updated_at,
        "sizeBytes": Value::Null,
        "status": status,
    })
}

fn curation_json(snapshot: &CurationSnapshot) -> Value {
    json!({
        "bans": snapshot.bans.iter().map(|entry| curation_entry(entry, "banned")).collect::<Vec<_>>(),
        "ignored": snapshot.ignored.iter().map(|entry| curation_entry(entry, "ignored")).collect::<Vec<_>>(),
    })
}

#[tauri::command]
pub async fn launcher_sync_push(state: State<'_, LauncherState>) -> Result<Value, String> {
    let client = supabase(&state)?;
    let remote_device_id = ensure_device(&client, &state).await?;
    let (payload, settings) = {
        let db = db_lock(&state)?;
        (db.sync_payload().map_err(err)?, read_settings(&db))
    };

    let local_device_id = payload.device_id.clone();
    let games = payload
        .games
        .iter()
        .filter(|game| game.device_id == local_device_id)
        .map(|game| {
            let mut metadata = Map::new();
            if let Some(url) = game.cover_thumb_url.as_deref() {
                if url.starts_with("https://") {
                    metadata.insert("coverThumbUrl".to_string(), Value::String(url.to_string()));
                }
            }
            json!({
                "id": game.id,
                "deviceId": remote_device_id,
                "title": game.title,
                "platform": game.platform.as_str(),
                "favorite": game.favorite,
                "playtimeSeconds": game.playtime_seconds,
                "externalId": Value::Null,
                "metadata": Value::Object(metadata),
                "addedAt": game.updated_at,
                "deletedAt": game.deleted_at,
                "revision": revision_for(&game.updated_at),
            })
        })
        .collect::<Vec<_>>();

    let body = json!({
        "deviceId": remote_device_id,
        "games": games,
        "settings": {
            "themeId": settings.theme_id,
            "reducedMotion": settings.reduced_motion,
            "performanceMode": settings.performance_mode,
            "syncEnabled": settings.sync_enabled,
        },
        "curation": curation_json(&payload.curation),
    });

    client
        .authorized_call(Method::POST, "sync-push", Some(body))
        .await
        .map_err(err)
}

#[tauri::command]
pub async fn launcher_sync_pull(state: State<'_, LauncherState>) -> Result<Value, String> {
    let client = supabase(&state)?;
    let remote_device_id = ensure_device(&client, &state).await?;
    let data = client
        .authorized_call(
            Method::GET,
            &format!("sync-pull?deviceId={remote_device_id}"),
            None,
        )
        .await
        .map_err(err)?;

    if let Some(games) = data.get("games").and_then(Value::as_array).cloned() {
        let mut db = db_lock(&state)?;
        for item in games {
            let deleted = item
                .get("deletedAt")
                .map(|value| !value.is_null())
                .unwrap_or(false);
            if deleted {
                continue;
            }
            let device_id = item
                .get("deviceId")
                .and_then(Value::as_str)
                .unwrap_or_default();
            if device_id == remote_device_id {
                continue;
            }
            let Some(id) = item.get("id").and_then(Value::as_str) else {
                continue;
            };
            let Some(title) = item.get("title").and_then(Value::as_str) else {
                continue;
            };
            let platform = Platform::from_db(
                item.get("platform")
                    .and_then(Value::as_str)
                    .unwrap_or("unknown"),
            );
            let updated_at = item
                .get("updatedAt")
                .and_then(Value::as_str)
                .unwrap_or("")
                .to_string();
            let remote = SyncGame {
                id: id.to_string(),
                title: title.to_string(),
                platform,
                device_id: device_id.to_string(),
                favorite: item
                    .get("favorite")
                    .and_then(Value::as_bool)
                    .unwrap_or(false),
                playtime_seconds: item
                    .get("playtimeSeconds")
                    .and_then(Value::as_i64)
                    .unwrap_or(0),
                updated_at: if updated_at.is_empty() {
                    now()
                } else {
                    updated_at
                },
                deleted_at: None,
                cover_thumb_url: item
                    .get("coverThumbUrl")
                    .and_then(Value::as_str)
                    .or_else(|| {
                        item.pointer("/metadata/coverThumbUrl")
                            .and_then(Value::as_str)
                    })
                    .map(str::to_string),
            };
            let _ = db.apply_remote_game(&remote);
        }
    }

    Ok(data)
}

#[tauri::command]
pub async fn launcher_sync_devices(state: State<'_, LauncherState>) -> Result<Value, String> {
    supabase(&state)?
        .authorized_call(Method::GET, "device-list", None)
        .await
        .map_err(err)
}

#[tauri::command]
pub async fn launcher_sync_revoke_device(
    device_id: String,
    state: State<'_, LauncherState>,
) -> Result<bool, String> {
    supabase(&state)?
        .authorized_call(
            Method::POST,
            "device-revoke",
            Some(json!({ "deviceId": device_id })),
        )
        .await
        .map_err(err)?;
    Ok(true)
}

#[tauri::command]
pub async fn launcher_sync_curation(state: State<'_, LauncherState>) -> Result<Value, String> {
    supabase(&state)?
        .authorized_call(Method::GET, "curation-snapshot", None)
        .await
        .map_err(err)
}

#[tauri::command]
pub async fn launcher_social_friends(state: State<'_, LauncherState>) -> Result<Value, String> {
    supabase(&state)?
        .authorized_call(Method::GET, "friends-list", None)
        .await
        .map_err(err)
}

#[tauri::command]
pub async fn launcher_social_search(
    query: String,
    state: State<'_, LauncherState>,
) -> Result<Value, String> {
    let encoded = urlencoding::encode(&query);
    supabase(&state)?
        .authorized_call(Method::GET, &format!("profile-search?q={encoded}"), None)
        .await
        .map_err(err)
}

#[tauri::command]
pub async fn launcher_social_profile(
    pseudo: String,
    state: State<'_, LauncherState>,
) -> Result<Value, String> {
    let encoded = urlencoding::encode(&pseudo);
    supabase(&state)?
        .authorized_call(Method::GET, &format!("profile?pseudo={encoded}"), None)
        .await
        .map_err(err)
}

#[tauri::command]
pub async fn launcher_social_request(
    pseudo: String,
    state: State<'_, LauncherState>,
) -> Result<bool, String> {
    supabase(&state)?
        .authorized_call(
            Method::POST,
            "friend-request",
            Some(json!({ "pseudo": pseudo })),
        )
        .await
        .map_err(err)?;
    Ok(true)
}

#[tauri::command]
pub async fn launcher_social_respond(
    friendship_id: String,
    action: String,
    state: State<'_, LauncherState>,
) -> Result<bool, String> {
    supabase(&state)?
        .authorized_call(
            Method::POST,
            "friend-respond",
            Some(json!({ "friendshipId": friendship_id, "action": action })),
        )
        .await
        .map_err(err)?;
    Ok(true)
}

#[tauri::command]
pub async fn launcher_social_block(
    user_id: String,
    blocked: bool,
    state: State<'_, LauncherState>,
) -> Result<bool, String> {
    supabase(&state)?
        .authorized_call(
            Method::POST,
            "block-user",
            Some(json!({ "userId": user_id, "blocked": blocked })),
        )
        .await
        .map_err(err)?;
    Ok(true)
}

fn default_scan_roots(include_home: bool) -> Vec<PathBuf> {
    let mut roots: Vec<PathBuf> = Vec::new();
    let home = std::env::var_os("HOME")
        .or_else(|| std::env::var_os("USERPROFILE"))
        .map(PathBuf::from);

    if cfg!(windows) {
        for key in ["ProgramFiles", "ProgramFiles(x86)", "LOCALAPPDATA"] {
            if let Some(value) = std::env::var_os(key) {
                roots.push(PathBuf::from(value).join("Programs"));
            }
        }
        if let Some(home) = &home {
            roots.push(home.join("Games"));
            roots.push(home.join("AppData/Local/Programs"));
            roots.push(home.join("AppData/Roaming/Steam/steamapps/common"));
            roots.push(home.join("AppData/Local/Steam/steamapps/common"));
        }
        if let Some(value) = std::env::var_os("PROGRAMDATA") {
            roots.push(PathBuf::from(value).join("Steam/steamapps/common"));
        }
    } else if cfg!(target_os = "macos") {
        roots.push(PathBuf::from("/Applications"));
        if let Some(home) = &home {
            roots.push(home.join("Applications"));
            roots.push(home.join("Library/Application Support/Steam/steamapps/common"));
        }
    } else if cfg!(any(target_os = "android", target_os = "ios")) {
        // Les stores mobiles ne permettent pas un scan arbitraire du système.
    } else {
        roots.push(PathBuf::from("/usr/share/applications"));
        roots.push(PathBuf::from("/usr/local/games"));
        roots.push(PathBuf::from("/opt"));
        if let Some(home) = &home {
            roots.push(home.join(".local/share/Steam/steamapps/common"));
            roots.push(home.join(".steam/steam/steamapps/common"));
            roots.push(home.join("Games"));
            roots.push(home.join(".local/share/applications"));
        }
    }

    if include_home {
        if let Some(home) = &home {
            roots.push(home.clone());
        }
    }

    let mut deduped: Vec<PathBuf> = Vec::new();
    for root in roots {
        if root.exists() && !deduped.iter().any(|existing| existing == &root) {
            deduped.push(root);
        }
    }
    deduped
}
