pub mod add;
pub mod auth;
pub mod community;
pub mod db;
pub mod error;
pub mod heuristics;
pub mod launch;
pub mod models;
pub mod palette;
pub mod scan;
pub mod sync;

pub use db::Database;
pub use error::{CoreError, CoreResult};
pub use models::{
    AddGameInput, AddGameResult, CurationEntry, CurationSnapshot, Game, LaunchKind, LaunchResult,
    LaunchTarget, LaunchTargetInfo, OutboxItem, Palette, Platform, ScanCandidate, ScanOptions,
    ScanProgress, ScanResult, ScanSource, ScanStatus, ScanSummary, SyncGame, SyncPayload,
};
