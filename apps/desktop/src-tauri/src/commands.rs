use launcher_core::add::add_game;
use launcher_core::auth::{hash_password, validate_password, verify_password, PasswordRecord};
use launcher_core::community::{self, CommunitySnapshot, ProfilePatch};
use launcher_core::db::now;
use launcher_core::launch::launch_game_with_child;
use launcher_core::models::{
    AddGameInput, Game, Platform, ScanOptions, ScanProgress, ScanResult, ScanStatus, ScanSummary,
};
use launcher_core::palette::{cover_pixels, extract_and_cache_palette};
use launcher_core::scan::scan_batched;
use launcher_core::Database;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::path::{Path, PathBuf};
use std::process::Child;
use std::sync::atomic::AtomicBool;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, State};

const LOCAL_ADMIN_PSEUDO: &str = "superadmin";
const LOCAL_ADMIN_DISPLAY_NAME: &str = "Super administrateur";
const LOCAL_ADMIN_PASSWORD: &str = "superadmin";
const SUPER_ADMIN_ROLE: &str = "super-admin";
const PLAYER_ROLE: &str = "player";
const DB_UNAVAILABLE: &str = "La base locale est indisponible.";

fn player_role() -> String {
    PLAYER_ROLE.to_string()
}

pub struct LauncherState {
    pub db: Arc<Mutex<Database>>,
    pub scan_cancel: Mutex<Arc<AtomicBool>>,
}

impl LauncherState {
    pub fn new(db: Database) -> Self {
        Self {
            db: Arc::new(Mutex::new(db)),
            scan_cancel: Mutex::new(Arc::new(AtomicBool::new(false))),
        }
    }
}

/// Exécute une tâche disque, crypto, image ou SQLite hors du thread
/// asynchrone et hors du thread principal de la fenêtre.
async fn run_blocking<T, F>(task: F) -> Result<T, String>
where
    T: Send + 'static,
    F: FnOnce() -> Result<T, String> + Send + 'static,
{
    tokio::task::spawn_blocking(task)
        .await
        .map_err(|error| format!("Tâche interrompue : {error}"))?
}

fn lock_db(db: &Arc<Mutex<Database>>) -> Result<std::sync::MutexGuard<'_, Database>, String> {
    db.lock().map_err(|_| DB_UNAVAILABLE.to_string())
}

fn err(error: impl std::fmt::Display) -> String {
    error.to_string()
}

/// Les erreurs de validation du domaine communautaire sont déjà rédigées en
/// français pour l'utilisateur : on ne les préfixe pas.
fn community_err(error: launcher_core::CoreError) -> String {
    match error {
        launcher_core::CoreError::InvalidInput(message) => message,
        other => other.to_string(),
    }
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
    /// Dossiers ajoutés aux exclusions par défaut (scanner intelligent).
    #[serde(default)]
    pub exclusions: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct SettingsFile {
    pub theme_id: String,
    pub reduced_motion: bool,
    pub performance_mode: bool,
    pub device_name: String,
    pub hover_duration: u32,
    pub hover_edge: String,
    pub hover_exit: String,
    pub hover_fluidity: u32,
    pub hover_irregularity: u32,
}

impl Default for SettingsFile {
    fn default() -> Self {
        Self {
            theme_id: "neutral-gray".to_string(),
            reduced_motion: false,
            performance_mode: false,
            device_name: "Mon appareil".to_string(),
            hover_duration: 700,
            hover_edge: "fade".to_string(),
            hover_exit: "shrink".to_string(),
            hover_fluidity: 65,
            hover_irregularity: 12,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LocalProfileFile {
    pub pseudo: String,
    pub display_name: String,
    pub created_at: String,
    #[serde(default = "player_role")]
    pub role: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LocalAccountFile {
    pub pseudo: String,
    pub display_name: String,
    pub created_at: String,
    #[serde(default = "player_role")]
    pub role: String,
    pub password: PasswordRecord,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AccountView {
    pub pseudo: String,
    pub display_name: String,
    pub created_at: String,
    pub role: String,
}

impl From<&LocalAccountFile> for AccountView {
    fn from(account: &LocalAccountFile) -> Self {
        Self {
            pseudo: account.pseudo.clone(),
            display_name: account.display_name.clone(),
            created_at: account.created_at.clone(),
            role: account.role.clone(),
        }
    }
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
    pub metadata: Value,
}

fn game_view(game: Game) -> GameView {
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
pub struct BootstrapView {
    pub platform: String,
    pub device_id: String,
    pub games: Vec<GameView>,
    pub profile: Option<LocalProfileFile>,
    pub accounts: Vec<AccountView>,
    pub settings: SettingsFile,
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

fn read_password_record(db: &Database) -> Option<PasswordRecord> {
    db.get_setting("local_password")
        .ok()
        .flatten()
        .and_then(|value| serde_json::from_value(value).ok())
}

fn read_accounts(db: &Database) -> Vec<LocalAccountFile> {
    let stored: Vec<LocalAccountFile> = db
        .get_setting("local_accounts")
        .ok()
        .flatten()
        .and_then(|value| serde_json::from_value(value).ok())
        .unwrap_or_default();
    if !stored.is_empty() {
        return stored;
    }
    match (read_profile(db), read_password_record(db)) {
        (Some(profile), Some(password)) => vec![LocalAccountFile {
            pseudo: profile.pseudo,
            display_name: profile.display_name,
            created_at: profile.created_at,
            role: profile.role,
            password,
        }],
        _ => Vec::new(),
    }
}

fn save_accounts(db: &Database, accounts: &[LocalAccountFile]) -> Result<(), String> {
    db.set_setting(
        "local_accounts",
        &serde_json::to_value(accounts).map_err(err)?,
    )
    .map_err(err)
}

fn set_active_profile(db: &Database, profile: &LocalProfileFile) -> Result<(), String> {
    db.set_setting(
        "local_profile",
        &serde_json::to_value(profile).map_err(err)?,
    )
    .map_err(err)
}

fn account_profile(account: &LocalAccountFile) -> LocalProfileFile {
    LocalProfileFile {
        pseudo: account.pseudo.clone(),
        display_name: account.display_name.clone(),
        created_at: account.created_at.clone(),
        role: account.role.clone(),
    }
}

fn ensure_local_admin_account(db: &Database) -> Result<(), String> {
    let mut accounts = read_accounts(db);
    if accounts
        .iter()
        .any(|account| account.pseudo.eq_ignore_ascii_case(LOCAL_ADMIN_PSEUDO))
    {
        return Ok(());
    }
    let profile = LocalProfileFile {
        pseudo: LOCAL_ADMIN_PSEUDO.to_string(),
        display_name: LOCAL_ADMIN_DISPLAY_NAME.to_string(),
        created_at: now(),
        role: SUPER_ADMIN_ROLE.to_string(),
    };
    let record = hash_password(LOCAL_ADMIN_PASSWORD).map_err(err)?;
    accounts.push(LocalAccountFile {
        pseudo: profile.pseudo.clone(),
        display_name: profile.display_name.clone(),
        created_at: profile.created_at.clone(),
        role: profile.role.clone(),
        password: record,
    });
    save_accounts(db, &accounts)
}

fn login_with_password(
    db: &Database,
    pseudo: &str,
    password: &str,
) -> Result<LocalProfileFile, String> {
    if pseudo.trim().eq_ignore_ascii_case(LOCAL_ADMIN_PSEUDO) {
        ensure_local_admin_account(db)?;
    }
    let accounts = read_accounts(db);
    if accounts.is_empty() {
        return Err("Aucun compte local sur cet ordinateur.".to_string());
    }
    let account = accounts
        .iter()
        .find(|account| account.pseudo.eq_ignore_ascii_case(pseudo.trim()))
        .ok_or_else(|| "Compte introuvable sur cet ordinateur.".to_string())?;
    if !verify_password(password, &account.password).map_err(err)? {
        return Err("Mot de passe incorrect.".to_string());
    }
    let profile = account_profile(account);
    set_active_profile(db, &profile)?;
    Ok(profile)
}

#[tauri::command]
pub async fn launcher_bootstrap(state: State<'_, LauncherState>) -> Result<BootstrapView, String> {
    let db = state.db.clone();
    run_blocking(move || {
        let db = lock_db(&db)?;
        ensure_local_admin_account(&db)?;
        let accounts = read_accounts(&db);
        let profile = read_profile(&db);
        Ok(BootstrapView {
            platform: Platform::current().as_str().to_string(),
            device_id: db.device_id().map_err(err)?,
            games: db
                .list_games()
                .map_err(err)?
                .into_iter()
                .map(game_view)
                .collect(),
            profile,
            accounts: accounts.iter().map(AccountView::from).collect(),
            settings: read_settings(&db),
        })
    })
    .await
}

#[tauri::command]
pub async fn launcher_add_game(
    input: AddGameRequest,
    state: State<'_, LauncherState>,
) -> Result<GameView, String> {
    let path = PathBuf::from(input.path.trim());
    if path.as_os_str().is_empty() {
        return Err("Choisis un fichier de jeu.".to_string());
    }
    let db = state.db.clone();
    run_blocking(move || {
        let mut db = lock_db(&db)?;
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
    })
    .await
}

#[tauri::command]
pub async fn launcher_list_games(
    state: State<'_, LauncherState>,
) -> Result<Vec<GameView>, String> {
    let db = state.db.clone();
    run_blocking(move || {
        let db = lock_db(&db)?;
        Ok(db
            .list_games()
            .map_err(err)?
            .into_iter()
            .map(game_view)
            .collect())
    })
    .await
}

#[tauri::command]
pub async fn launcher_remove_game(
    game_id: String,
    state: State<'_, LauncherState>,
) -> Result<bool, String> {
    let db = state.db.clone();
    run_blocking(move || {
        let mut db = lock_db(&db)?;
        db.delete_game(&game_id).map_err(err)?;
        Ok(true)
    })
    .await
}

#[tauri::command]
pub async fn launcher_set_favorite(
    game_id: String,
    favorite: bool,
    state: State<'_, LauncherState>,
) -> Result<bool, String> {
    let db = state.db.clone();
    run_blocking(move || {
        let db = lock_db(&db)?;
        db.set_favorite(&game_id, favorite).map_err(err)?;
        Ok(true)
    })
    .await
}

#[tauri::command]
pub async fn launcher_set_game_cover(
    game_id: String,
    cover_path: String,
    state: State<'_, LauncherState>,
) -> Result<GameView, String> {
    let db = state.db.clone();
    run_blocking(move || {
        let mut db = lock_db(&db)?;
        let game = db
            .set_game_cover(&game_id, Some(cover_path.trim()))
            .map_err(err)?;
        Ok(game_view(game))
    })
    .await
}

#[tauri::command]
pub async fn launcher_launch_game(
    game_id: String,
    allow_scripts: bool,
    first_launch_confirmed: bool,
    state: State<'_, LauncherState>,
) -> Result<Value, String> {
    let db = state.db.clone();
    run_blocking(move || {
        #[cfg(windows)]
        {
            let guard = lock_db(&db)?;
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
                spawn_playtime_recorder(db.clone(), game_id, child);
                return Ok(json!({ "pid": pid, "command": target.path }));
            }
        }

        let (result, child) = {
            let mut guard = lock_db(&db)?;
            launch_game_with_child(&mut guard, &game_id, first_launch_confirmed, allow_scripts)
                .map_err(err)?
        };
        spawn_playtime_recorder(db.clone(), game_id, child);
        Ok(json!({ "pid": result.pid, "command": result.command }))
    })
    .await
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
pub async fn launcher_record_playtime(
    game_id: String,
    seconds: i64,
    state: State<'_, LauncherState>,
) -> Result<bool, String> {
    let db = state.db.clone();
    run_blocking(move || {
        let db = lock_db(&db)?;
        db.record_playtime(&game_id, seconds).map_err(err)?;
        Ok(true)
    })
    .await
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
    // Exclusions choisies par l'utilisateur : bornées et ajoutées aux
    // exclusions par défaut, jamais substituées.
    let user_exclusions: Vec<String> = input
        .exclusions
        .iter()
        .take(200)
        .filter_map(|value| {
            let trimmed = value.trim();
            (!trimmed.is_empty() && trimmed.len() <= 512 && !trimmed.chars().any(|c| c.is_control()))
                .then(|| trimmed.to_string())
        })
        .collect();
    let db = state.db.clone();
    let app = app.clone();
    let summary = run_blocking(move || -> Result<ScanSummary, String> {
        let mut options = ScanOptions::for_roots(roots);
        options.timeout = timeout;
        options.max_depth = Some(18);
        options.cancel = cancel;
        options.progress_every = 250;
        for exclusion in user_exclusions {
            if !options.exclusions.iter().any(|item| item == &exclusion) {
                options.exclusions.push(exclusion);
            }
        }
        // Le parcours des dossiers se fait sans verrou. Seule l'écriture de
        // chaque lot de candidats verrouille la base, le temps d'une transaction.
        scan_batched(
            &options,
            |progress| {
                let _ = app.emit("scan-progress", ScanProgressView::from(progress));
            },
            |batch| {
                let mut guard = db.lock().map_err(|_| {
                    launcher_core::CoreError::InvalidInput(DB_UNAVAILABLE.to_string())
                })?;
                guard.upsert_scan_candidates(&batch)
            },
        )
        .map_err(err)
    })
    .await?;

    Ok(ScanSummaryView::from(summary))
}

#[tauri::command]
pub async fn launcher_scan_cancel(state: State<'_, LauncherState>) -> Result<bool, String> {
    let slot = state
        .scan_cancel
        .lock()
        .map_err(|_| "Scan indisponible.".to_string())?;
    slot.store(true, std::sync::atomic::Ordering::Relaxed);
    Ok(true)
}

#[tauri::command]
pub async fn launcher_scan_list(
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
    let db = state.db.clone();
    run_blocking(move || {
        let db = lock_db(&db)?;
        Ok(db
            .list_scan_results(status)
            .map_err(err)?
            .into_iter()
            .map(ScanView::from)
            .collect())
    })
    .await
}

#[tauri::command]
pub async fn launcher_scan_action(
    stable_key: String,
    action: String,
    state: State<'_, LauncherState>,
) -> Result<bool, String> {
    let db = state.db.clone();
    run_blocking(move || {
        let mut db = lock_db(&db)?;
        let scan = db.get_scan_result(&stable_key).map_err(err)?;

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
    })
    .await
}

#[tauri::command]
pub async fn launcher_get_cover_pixels(path: String) -> Result<Vec<u8>, String> {
    // 56 × 32 couvre la carte 16:9 ; le frontend fait le clustering OKLab.
    run_blocking(move || cover_pixels(Path::new(&path), 56, 32).map_err(err)).await
}

#[tauri::command]
pub async fn launcher_get_palette(
    path: String,
    state: State<'_, LauncherState>,
) -> Result<launcher_core::Palette, String> {
    let db = state.db.clone();
    run_blocking(move || {
        let db = lock_db(&db)?;
        extract_and_cache_palette(&db, Path::new(&path), 6).map_err(err)
    })
    .await
}

#[tauri::command]
pub async fn launcher_set_profile(
    pseudo: String,
    display_name: String,
    password: String,
    state: State<'_, LauncherState>,
) -> Result<LocalProfileFile, String> {
    let pseudo = pseudo.trim().to_string();
    if pseudo.len() < 2 || pseudo.len() > 32 {
        return Err("Le pseudo local doit contenir entre 2 et 32 caractères.".to_string());
    }
    validate_password(&password).map_err(err)?;
    let db = state.db.clone();
    run_blocking(move || {
        let db = lock_db(&db)?;
        let mut accounts = read_accounts(&db);
        if accounts
            .iter()
            .any(|account| account.pseudo.eq_ignore_ascii_case(&pseudo))
        {
            return Err("Un compte avec ce pseudo existe déjà.".to_string());
        }
        let profile = LocalProfileFile {
            pseudo,
            display_name: if display_name.trim().is_empty() {
                "Joueur".to_string()
            } else {
                display_name.trim().to_string()
            },
            created_at: now(),
            role: PLAYER_ROLE.to_string(),
        };
        let record = hash_password(&password).map_err(err)?;
        accounts.push(LocalAccountFile {
            pseudo: profile.pseudo.clone(),
            display_name: profile.display_name.clone(),
            created_at: profile.created_at.clone(),
            role: profile.role.clone(),
            password: record,
        });
        save_accounts(&db, &accounts)?;
        set_active_profile(&db, &profile)?;
        Ok(profile)
    })
    .await
}

#[tauri::command]
pub async fn launcher_list_accounts(
    state: State<'_, LauncherState>,
) -> Result<Vec<AccountView>, String> {
    let db = state.db.clone();
    run_blocking(move || {
        let db = lock_db(&db)?;
        Ok(read_accounts(&db).iter().map(AccountView::from).collect())
    })
    .await
}

#[tauri::command]
pub async fn launcher_login(
    password: String,
    state: State<'_, LauncherState>,
) -> Result<LocalProfileFile, String> {
    let db = state.db.clone();
    run_blocking(move || {
        let db = lock_db(&db)?;
        let accounts = read_accounts(&db);
        let pseudo = read_profile(&db)
            .map(|profile| profile.pseudo)
            .or_else(|| accounts.first().map(|account| account.pseudo.clone()))
            .ok_or_else(|| "Aucun compte local sur cet ordinateur.".to_string())?;
        login_with_password(&db, &pseudo, &password)
    })
    .await
}

#[tauri::command]
pub async fn launcher_login_account(
    pseudo: String,
    password: String,
    state: State<'_, LauncherState>,
) -> Result<LocalProfileFile, String> {
    let db = state.db.clone();
    run_blocking(move || {
        let db = lock_db(&db)?;
        login_with_password(&db, &pseudo, &password)
    })
    .await
}

#[cfg(target_os = "windows")]
#[tauri::command]
pub async fn launcher_open_release(url: String) -> Result<(), String> {
    let url = url.trim().to_string();
    if !is_release_url(&url) {
        return Err("Lien non autorisé.".to_string());
    }
    run_blocking(move || {
        // explorer.exe reçoit l'URL comme argument direct, sans passer par cmd.
        std::process::Command::new("explorer.exe")
            .arg(&url)
            .spawn()
            .map_err(err)?;
        Ok(())
    })
    .await
}

#[cfg(target_os = "macos")]
#[tauri::command]
pub async fn launcher_open_release(url: String) -> Result<(), String> {
    let url = url.trim().to_string();
    if !is_release_url(&url) {
        return Err("Lien non autorisé.".to_string());
    }
    run_blocking(move || {
        std::process::Command::new("open")
            .arg(&url)
            .spawn()
            .map_err(err)?;
        Ok(())
    })
    .await
}

#[cfg(all(unix, not(any(target_os = "macos", target_os = "android", target_os = "ios"))))]
#[tauri::command]
pub async fn launcher_open_release(url: String) -> Result<(), String> {
    let url = url.trim().to_string();
    if !is_release_url(&url) {
        return Err("Lien non autorisé.".to_string());
    }
    run_blocking(move || {
        std::process::Command::new("xdg-open")
            .arg(&url)
            .spawn()
            .map_err(err)?;
        Ok(())
    })
    .await
}

#[cfg(any(target_os = "android", target_os = "ios"))]
#[tauri::command]
pub async fn launcher_open_release(_url: String) -> Result<(), String> {
    Err("L’ouverture de la page GitHub n’est pas disponible sur cet appareil.".to_string())
}

fn is_release_url(url: &str) -> bool {
    url.starts_with("https://github.com/Kenktra/Launcher/releases")
        && !url
            .chars()
            .any(|character| character.is_whitespace() || character.is_control())
}

#[tauri::command]
pub async fn launcher_get_settings(state: State<'_, LauncherState>) -> Result<SettingsFile, String> {
    let db = state.db.clone();
    run_blocking(move || {
        let db = lock_db(&db)?;
        Ok(read_settings(&db))
    })
    .await
}

#[tauri::command]
pub async fn launcher_set_settings(
    settings: SettingsFile,
    state: State<'_, LauncherState>,
) -> Result<SettingsFile, String> {
    let db = state.db.clone();
    run_blocking(move || {
        let db = lock_db(&db)?;
        db.set_setting("settings", &serde_json::to_value(&settings).map_err(err)?)
            .map_err(err)?;
        Ok(settings)
    })
    .await
}

// --- Profils communautaires -------------------------------------------------
// Toutes les commandes résolvent le compte actif depuis la base locale : le
// frontend ne fournit jamais l'identité de l'acteur et ne peut pas contourner
// les contrôles de permission ou de confidentialité.

#[tauri::command]
pub async fn launcher_community_load(
    state: State<'_, LauncherState>,
) -> Result<CommunitySnapshot, String> {
    let db = state.db.clone();
    run_blocking(move || {
        let db = lock_db(&db)?;
        community::load(&db).map_err(community_err)
    })
    .await
}

#[tauri::command]
pub async fn launcher_community_update_profile(
    patch: ProfilePatch,
    state: State<'_, LauncherState>,
) -> Result<(), String> {
    let db = state.db.clone();
    run_blocking(move || {
        let db = lock_db(&db)?;
        community::update_profile(&db, patch).map_err(community_err)
    })
    .await
}

#[tauri::command]
pub async fn launcher_community_set_library(
    game_ids: Vec<String>,
    state: State<'_, LauncherState>,
) -> Result<(), String> {
    let db = state.db.clone();
    run_blocking(move || {
        let db = lock_db(&db)?;
        community::set_library(&db, game_ids).map_err(community_err)
    })
    .await
}

#[tauri::command]
pub async fn launcher_community_set_favorites(
    game_ids: Vec<String>,
    state: State<'_, LauncherState>,
) -> Result<(), String> {
    let db = state.db.clone();
    run_blocking(move || {
        let db = lock_db(&db)?;
        community::set_favorites(&db, game_ids).map_err(community_err)
    })
    .await
}

#[tauri::command]
pub async fn launcher_community_set_featured_badges(
    badge_ids: Vec<String>,
    state: State<'_, LauncherState>,
) -> Result<(), String> {
    let db = state.db.clone();
    run_blocking(move || {
        let db = lock_db(&db)?;
        community::set_featured_badges(&db, badge_ids).map_err(community_err)
    })
    .await
}

#[tauri::command]
pub async fn launcher_community_set_badge_hidden(
    badge_id: String,
    hidden: bool,
    state: State<'_, LauncherState>,
) -> Result<(), String> {
    let db = state.db.clone();
    run_blocking(move || {
        let db = lock_db(&db)?;
        community::set_badge_hidden(&db, &badge_id, hidden).map_err(community_err)
    })
    .await
}

#[tauri::command]
pub async fn launcher_community_friend_request(
    target_id: String,
    state: State<'_, LauncherState>,
) -> Result<(), String> {
    let db = state.db.clone();
    run_blocking(move || {
        let db = lock_db(&db)?;
        community::friend_request(&db, &target_id).map_err(community_err)
    })
    .await
}

#[tauri::command]
pub async fn launcher_community_friend_respond(
    profile_id: String,
    accept: bool,
    state: State<'_, LauncherState>,
) -> Result<(), String> {
    let db = state.db.clone();
    run_blocking(move || {
        let db = lock_db(&db)?;
        community::friend_respond(&db, &profile_id, accept).map_err(community_err)
    })
    .await
}

#[tauri::command]
pub async fn launcher_community_friend_cancel(
    target_id: String,
    state: State<'_, LauncherState>,
) -> Result<(), String> {
    let db = state.db.clone();
    run_blocking(move || {
        let db = lock_db(&db)?;
        community::friend_cancel(&db, &target_id).map_err(community_err)
    })
    .await
}

#[tauri::command]
pub async fn launcher_community_friend_remove(
    profile_id: String,
    state: State<'_, LauncherState>,
) -> Result<(), String> {
    let db = state.db.clone();
    run_blocking(move || {
        let db = lock_db(&db)?;
        community::friend_remove(&db, &profile_id).map_err(community_err)
    })
    .await
}

#[tauri::command]
pub async fn launcher_community_award_badge(
    profile_id: String,
    badge_id: String,
    note: String,
    state: State<'_, LauncherState>,
) -> Result<(), String> {
    let db = state.db.clone();
    run_blocking(move || {
        let db = lock_db(&db)?;
        community::award_badge(&db, &profile_id, &badge_id, &note).map_err(community_err)
    })
    .await
}

#[tauri::command]
pub async fn launcher_community_revoke_badge(
    profile_id: String,
    badge_id: String,
    state: State<'_, LauncherState>,
) -> Result<(), String> {
    let db = state.db.clone();
    run_blocking(move || {
        let db = lock_db(&db)?;
        community::revoke_badge(&db, &profile_id, &badge_id).map_err(community_err)
    })
    .await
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
