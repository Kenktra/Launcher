use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use std::sync::atomic::AtomicBool;
use std::sync::Arc;
use std::time::Duration;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Platform {
    Windows,
    Macos,
    Linux,
    Android,
    Ios,
    Unknown,
}

impl Platform {
    pub fn current() -> Self {
        if cfg!(target_os = "windows") {
            Self::Windows
        } else if cfg!(target_os = "macos") {
            Self::Macos
        } else if cfg!(target_os = "linux") {
            Self::Linux
        } else if cfg!(target_os = "android") {
            Self::Android
        } else if cfg!(target_os = "ios") {
            Self::Ios
        } else {
            Self::Unknown
        }
    }

    pub fn as_str(self) -> &'static str {
        match self {
            Self::Windows => "windows",
            Self::Macos => "macos",
            Self::Linux => "linux",
            Self::Android => "android",
            Self::Ios => "ios",
            Self::Unknown => "unknown",
        }
    }

    pub fn from_db(value: &str) -> Self {
        match value.to_ascii_lowercase().as_str() {
            "windows" => Self::Windows,
            "macos" | "mac" | "osx" => Self::Macos,
            "linux" => Self::Linux,
            "android" => Self::Android,
            "ios" => Self::Ios,
            _ => Self::Unknown,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum LaunchKind {
    Executable,
    DesktopEntry,
    WindowsShortcut,
    MacApp,
    Script,
    Url,
    Unknown,
}

impl LaunchKind {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Executable => "executable",
            Self::DesktopEntry => "desktop_entry",
            Self::WindowsShortcut => "windows_shortcut",
            Self::MacApp => "mac_app",
            Self::Script => "script",
            Self::Url => "url",
            Self::Unknown => "unknown",
        }
    }

    pub fn from_db(value: &str) -> Self {
        match value {
            "executable" => Self::Executable,
            "desktop_entry" => Self::DesktopEntry,
            "windows_shortcut" => Self::WindowsShortcut,
            "mac_app" => Self::MacApp,
            "script" => Self::Script,
            "url" => Self::Url,
            _ => Self::Unknown,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ScanStatus {
    New,
    Known,
    Added,
    Ignored,
    Banned,
}

impl ScanStatus {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::New => "new",
            Self::Known => "known",
            Self::Added => "added",
            Self::Ignored => "ignored",
            Self::Banned => "banned",
        }
    }

    pub fn from_db(value: &str) -> Self {
        match value {
            "known" => Self::Known,
            "added" => Self::Added,
            "ignored" => Self::Ignored,
            "banned" => Self::Banned,
            _ => Self::New,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ScanSource {
    Steam,
    DesktopEntry,
    WindowsShortcut,
    MacApp,
    UninstallEntry,
    Unity,
    Godot,
    Unreal,
    Generic,
}

impl ScanSource {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Steam => "steam",
            Self::DesktopEntry => "desktop_entry",
            Self::WindowsShortcut => "windows_shortcut",
            Self::MacApp => "mac_app",
            Self::UninstallEntry => "uninstall_entry",
            Self::Unity => "unity",
            Self::Godot => "godot",
            Self::Unreal => "unreal",
            Self::Generic => "generic",
        }
    }

    pub fn from_db(value: &str) -> Self {
        match value {
            "steam" => Self::Steam,
            "desktop_entry" => Self::DesktopEntry,
            "windows_shortcut" => Self::WindowsShortcut,
            "mac_app" => Self::MacApp,
            "uninstall_entry" => Self::UninstallEntry,
            "unity" => Self::Unity,
            "godot" => Self::Godot,
            "unreal" => Self::Unreal,
            _ => Self::Generic,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Game {
    pub id: String,
    pub title: String,
    pub platform: Platform,
    pub device_id: String,
    pub favorite: bool,
    pub added_at: String,
    pub updated_at: String,
    pub deleted_at: Option<String>,
    pub last_launched_at: Option<String>,
    pub playtime_seconds: i64,
    pub cover_id: Option<String>,
    pub fingerprint: Option<String>,
    pub metadata: serde_json::Value,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LaunchTarget {
    pub id: String,
    pub game_id: String,
    pub kind: LaunchKind,
    pub path: String,
    pub args: Vec<String>,
    pub workdir: Option<String>,
    pub fingerprint: Option<String>,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AddGameInput {
    pub path: PathBuf,
    pub title: Option<String>,
    pub platform: Option<Platform>,
    pub args: Vec<String>,
    pub workdir: Option<PathBuf>,
    pub allow_scripts: bool,
    pub allow_duplicate: bool,
}

impl AddGameInput {
    pub fn new(path: impl Into<PathBuf>) -> Self {
        Self {
            path: path.into(),
            title: None,
            platform: None,
            args: Vec::new(),
            workdir: None,
            allow_scripts: false,
            allow_duplicate: false,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AddGameResult {
    pub game: Game,
    pub target: LaunchTarget,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LaunchTargetInfo {
    pub canonical_path: PathBuf,
    pub kind: LaunchKind,
    pub title: String,
    pub args: Vec<String>,
    pub workdir: Option<PathBuf>,
    pub icon_path: Option<String>,
    pub fingerprint: String,
    pub stable_key: String,
    pub platform: Platform,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LaunchResult {
    pub pid: u32,
    pub command: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ScanCandidate {
    pub stable_key: String,
    pub title: String,
    pub path: PathBuf,
    pub platform: Platform,
    pub source: ScanSource,
    pub size_bytes: u64,
    pub modified_at: Option<String>,
    pub metadata: serde_json::Value,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ScanResult {
    pub stable_key: String,
    pub title: String,
    pub path: PathBuf,
    pub platform: Platform,
    pub source: ScanSource,
    pub status: ScanStatus,
    pub size_bytes: u64,
    pub modified_at: Option<String>,
    pub first_seen: String,
    pub last_seen: String,
    pub metadata: serde_json::Value,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ScanProgress {
    pub scanned: u64,
    pub candidates: u64,
    pub errors: u64,
    pub current_path: Option<String>,
    pub elapsed_ms: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ScanSummary {
    pub scanned: u64,
    pub candidates: u64,
    pub errors: u64,
    pub cancelled: bool,
    pub timed_out: bool,
    pub duration_ms: u64,
}

#[derive(Clone)]
pub struct ScanOptions {
    pub roots: Vec<PathBuf>,
    pub exclusions: Vec<String>,
    pub timeout: Duration,
    pub max_depth: Option<usize>,
    pub min_size: u64,
    pub max_size: u64,
    pub cancel: Arc<AtomicBool>,
    pub progress_every: u64,
    /// Nombre de candidats écrits par transaction SQLite.
    pub batch_size: usize,
}

impl Default for ScanOptions {
    fn default() -> Self {
        let roots = std::env::var_os("HOME")
            .map(PathBuf::from)
            .into_iter()
            .collect();
        Self {
            roots,
            exclusions: crate::heuristics::DEFAULT_EXCLUSIONS
                .iter()
                .map(|value| value.to_string())
                .collect(),
            timeout: Duration::from_secs(10 * 60),
            max_depth: Some(16),
            min_size: 0,
            max_size: 50 * 1024 * 1024 * 1024,
            cancel: Arc::new(AtomicBool::new(false)),
            progress_every: 250,
            batch_size: 200,
        }
    }
}

impl ScanOptions {
    pub fn for_roots(roots: Vec<PathBuf>) -> Self {
        Self {
            roots,
            ..Self::default()
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OutboxItem {
    pub id: String,
    pub entity_type: String,
    pub entity_id: String,
    pub operation: String,
    pub payload: serde_json::Value,
    pub created_at: String,
    pub attempts: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CurationEntry {
    pub stable_key: String,
    pub title: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CurationSnapshot {
    pub device_id: String,
    pub bans: Vec<CurationEntry>,
    pub ignored: Vec<CurationEntry>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SyncGame {
    pub id: String,
    pub title: String,
    pub platform: Platform,
    pub device_id: String,
    pub favorite: bool,
    pub playtime_seconds: i64,
    pub updated_at: String,
    pub deleted_at: Option<String>,
    pub cover_thumb_url: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SyncPayload {
    pub device_id: String,
    pub generated_at: String,
    pub games: Vec<SyncGame>,
    pub curation: CurationSnapshot,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Palette {
    pub colors: Vec<[u8; 3]>,
    pub dominant: [u8; 3],
}
