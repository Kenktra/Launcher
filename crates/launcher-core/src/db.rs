use crate::error::{CoreError, CoreResult};
use crate::models::{
    CurationEntry, CurationSnapshot, Game, LaunchKind, LaunchTarget, OutboxItem, Palette, Platform,
    ScanCandidate, ScanResult, ScanSource, ScanStatus, SyncGame, SyncPayload,
};
use chrono::{SecondsFormat, Utc};
use rusqlite::{params, Connection, OptionalExtension, Row};
use std::path::Path;

pub const SCHEMA_VERSION: i64 = 2;

const MIGRATION_1: &str = r#"
CREATE TABLE IF NOT EXISTS schema_migrations (
    version INTEGER PRIMARY KEY,
    applied_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value_json TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS games (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    platform TEXT NOT NULL,
    device_id TEXT NOT NULL,
    favorite INTEGER NOT NULL DEFAULT 0,
    added_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT,
    last_launched_at TEXT,
    playtime_seconds INTEGER NOT NULL DEFAULT 0,
    cover_id TEXT,
    fingerprint TEXT,
    metadata_json TEXT NOT NULL DEFAULT '{}'
);
CREATE INDEX IF NOT EXISTS idx_games_device ON games(device_id);
CREATE INDEX IF NOT EXISTS idx_games_deleted ON games(deleted_at);

CREATE TABLE IF NOT EXISTS launch_targets (
    id TEXT PRIMARY KEY,
    game_id TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
    kind TEXT NOT NULL,
    path TEXT NOT NULL,
    args_json TEXT NOT NULL DEFAULT '[]',
    workdir TEXT,
    fingerprint TEXT,
    created_at TEXT NOT NULL,
    UNIQUE(game_id, path)
);
CREATE INDEX IF NOT EXISTS idx_launch_targets_path ON launch_targets(path);

CREATE TABLE IF NOT EXISTS covers (
    id TEXT PRIMARY KEY,
    game_id TEXT REFERENCES games(id) ON DELETE CASCADE,
    path TEXT NOT NULL,
    width INTEGER,
    height INTEGER,
    sha256 TEXT,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS scan_results (
    stable_key TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    path TEXT NOT NULL,
    platform TEXT NOT NULL,
    source TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'new',
    size_bytes INTEGER NOT NULL DEFAULT 0,
    modified_at TEXT,
    first_seen TEXT NOT NULL,
    last_seen TEXT NOT NULL,
    metadata_json TEXT NOT NULL DEFAULT '{}'
);
CREATE INDEX IF NOT EXISTS idx_scan_status ON scan_results(status);

CREATE TABLE IF NOT EXISTS bans (
    stable_key TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    reason TEXT,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS ignored (
    stable_key TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS outbox (
    id TEXT PRIMARY KEY,
    entity_type TEXT NOT NULL,
    entity_id TEXT NOT NULL,
    operation TEXT NOT NULL,
    payload_json TEXT NOT NULL,
    created_at TEXT NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    last_error TEXT
);
CREATE INDEX IF NOT EXISTS idx_outbox_created ON outbox(created_at);

CREATE TABLE IF NOT EXISTS sync_state (
    key TEXT PRIMARY KEY,
    value_json TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS palette_cache (
    image_sha256 TEXT PRIMARY KEY,
    palette_json TEXT NOT NULL,
    created_at TEXT NOT NULL
);
"#;

/// Migration 2 : profils communautaires, badges, amitiés et activité.
const MIGRATION_2: &str = r#"
CREATE TABLE IF NOT EXISTS community_profiles (
    id TEXT PRIMARY KEY,
    account_pseudo TEXT NOT NULL,
    username TEXT NOT NULL,
    display_name TEXT NOT NULL,
    bio TEXT NOT NULL DEFAULT '',
    avatar_url TEXT,
    banner_url TEXT,
    accent TEXT NOT NULL,
    socials_json TEXT NOT NULL DEFAULT '[]',
    privacy_json TEXT NOT NULL DEFAULT '{}',
    hide_status INTEGER NOT NULL DEFAULT 0,
    role TEXT NOT NULL DEFAULT 'player',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    last_seen_at TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS community_profiles_account
    ON community_profiles(account_pseudo COLLATE NOCASE);
CREATE UNIQUE INDEX IF NOT EXISTS community_profiles_username
    ON community_profiles(username COLLATE NOCASE);

CREATE TABLE IF NOT EXISTS community_games (
    profile_id TEXT NOT NULL REFERENCES community_profiles(id) ON DELETE CASCADE,
    game_id TEXT NOT NULL,
    added_at TEXT NOT NULL,
    PRIMARY KEY(profile_id, game_id)
);

CREATE TABLE IF NOT EXISTS community_favorites (
    profile_id TEXT NOT NULL REFERENCES community_profiles(id) ON DELETE CASCADE,
    game_id TEXT NOT NULL,
    added_at TEXT NOT NULL,
    PRIMARY KEY(profile_id, game_id)
);

CREATE TABLE IF NOT EXISTS community_badges (
    id TEXT PRIMARY KEY,
    profile_id TEXT NOT NULL REFERENCES community_profiles(id) ON DELETE CASCADE,
    badge_id TEXT NOT NULL,
    awarded_at TEXT NOT NULL,
    awarded_by TEXT,
    note TEXT,
    hidden INTEGER NOT NULL DEFAULT 0,
    UNIQUE(profile_id, badge_id)
);

CREATE TABLE IF NOT EXISTS community_featured (
    profile_id TEXT NOT NULL REFERENCES community_profiles(id) ON DELETE CASCADE,
    badge_id TEXT NOT NULL,
    position INTEGER NOT NULL,
    PRIMARY KEY(profile_id, badge_id)
);

CREATE TABLE IF NOT EXISTS community_friendships (
    id TEXT PRIMARY KEY,
    requester_id TEXT NOT NULL REFERENCES community_profiles(id) ON DELETE CASCADE,
    addressee_id TEXT NOT NULL REFERENCES community_profiles(id) ON DELETE CASCADE,
    status TEXT NOT NULL CHECK(status IN ('pending','accepted')),
    created_at TEXT NOT NULL,
    responded_at TEXT,
    UNIQUE(requester_id, addressee_id)
);

CREATE TABLE IF NOT EXISTS community_activity (
    id TEXT PRIMARY KEY,
    profile_id TEXT NOT NULL REFERENCES community_profiles(id) ON DELETE CASCADE,
    kind TEXT NOT NULL,
    detail TEXT NOT NULL,
    target_id TEXT,
    created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_community_activity_created ON community_activity(created_at);
"#;

pub struct Database {
    pub(crate) conn: Connection,
}

impl Database {
    pub fn open(path: impl AsRef<Path>) -> CoreResult<Self> {
        let path = path.as_ref();
        if let Some(parent) = path.parent() {
            std::fs::create_dir_all(parent)?;
        }
        let conn = Connection::open(path)?;
        Self::from_connection(conn)
    }

    pub fn open_in_memory() -> CoreResult<Self> {
        Self::from_connection(Connection::open_in_memory()?)
    }

    fn from_connection(conn: Connection) -> CoreResult<Self> {
        conn.busy_timeout(std::time::Duration::from_secs(5))?;
        conn.execute_batch("PRAGMA foreign_keys = ON;")?;
        let _ = conn.pragma_update(None, "journal_mode", "WAL");
        // WAL + NORMAL : les transactions par lot restent durables entre deux
        // points de contrôle sans payer un fsync complet à chaque écriture.
        let _ = conn.pragma_update(None, "synchronous", "NORMAL");
        let db = Self { conn };
        db.migrate()?;
        Ok(db)
    }

    fn migrate(&self) -> CoreResult<()> {
        self.conn.execute_batch(
            "CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL);",
        )?;
        let applied: i64 = self.conn.query_row(
            "SELECT COALESCE(MAX(version), 0) FROM schema_migrations",
            [],
            |row| row.get(0),
        )?;
        if applied < 1 {
            self.conn.execute_batch(MIGRATION_1)?;
            self.conn.execute(
                "INSERT INTO schema_migrations (version, applied_at) VALUES (1, ?1)",
                params![now()],
            )?;
        }
        if applied < 2 {
            self.conn.execute_batch(MIGRATION_2)?;
            self.conn.execute(
                "INSERT INTO schema_migrations (version, applied_at) VALUES (2, ?1)",
                params![now()],
            )?;
        }
        Ok(())
    }

    pub fn device_id(&self) -> CoreResult<String> {
        if let Some(value) = self.get_setting("device_id")? {
            if let Some(id) = value.as_str() {
                if !id.is_empty() {
                    return Ok(id.to_string());
                }
            }
        }
        let id = uuid::Uuid::new_v4().to_string();
        self.set_setting("device_id", &serde_json::Value::String(id.clone()))?;
        Ok(id)
    }

    pub fn get_setting(&self, key: &str) -> CoreResult<Option<serde_json::Value>> {
        let raw: Option<String> = self
            .conn
            .query_row(
                "SELECT value_json FROM settings WHERE key = ?1",
                params![key],
                |row| row.get(0),
            )
            .optional()?;
        match raw {
            Some(value) => Ok(Some(serde_json::from_str(&value)?)),
            None => Ok(None),
        }
    }

    pub fn set_setting(&self, key: &str, value: &serde_json::Value) -> CoreResult<()> {
        self.conn.execute(
            "INSERT INTO settings (key, value_json, updated_at) VALUES (?1, ?2, ?3)
             ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at",
            params![key, serde_json::to_string(value)?, now()],
        )?;
        Ok(())
    }

    pub fn insert_game(&mut self, game: &Game, target: &LaunchTarget) -> CoreResult<()> {
        let tx = self.conn.transaction()?;
        tx.execute(
            "INSERT INTO games (
                id, title, platform, device_id, favorite, added_at, updated_at, deleted_at,
                last_launched_at, playtime_seconds, cover_id, fingerprint, metadata_json
             ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)",
            params![
                game.id,
                game.title,
                game.platform.as_str(),
                game.device_id,
                if game.favorite { 1 } else { 0 },
                game.added_at,
                game.updated_at,
                game.deleted_at,
                game.last_launched_at,
                game.playtime_seconds,
                game.cover_id,
                game.fingerprint,
                serde_json::to_string(&game.metadata)?,
            ],
        )?;
        tx.execute(
            "INSERT INTO launch_targets (
                id, game_id, kind, path, args_json, workdir, fingerprint, created_at
             ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
            params![
                target.id,
                target.game_id,
                target.kind.as_str(),
                target.path,
                serde_json::to_string(&target.args)?,
                target.workdir,
                target.fingerprint,
                target.created_at,
            ],
        )?;
        tx.commit()?;
        Ok(())
    }

    pub fn find_duplicate(
        &self,
        canonical_path: &str,
        fingerprint: &str,
        stable_key: &str,
    ) -> CoreResult<Option<String>> {
        let id: Option<String> = self
            .conn
            .query_row(
                "SELECT g.id FROM games g
                 LEFT JOIN launch_targets lt ON lt.game_id = g.id
                 WHERE g.deleted_at IS NULL
                   AND (
                     lt.path = ?1
                     OR (?2 <> '' AND g.fingerprint = ?2)
                     OR (?3 <> '' AND json_extract(g.metadata_json, '$.stable_key') = ?3)
                   )
                 LIMIT 1",
                params![canonical_path, fingerprint, stable_key],
                |row| row.get(0),
            )
            .optional()?;
        Ok(id)
    }

    pub fn list_games(&self) -> CoreResult<Vec<Game>> {
        let mut stmt = self.conn.prepare(
            "SELECT id, title, platform, device_id, favorite, added_at, updated_at, deleted_at,
                    last_launched_at, playtime_seconds, cover_id, fingerprint, metadata_json
             FROM games WHERE deleted_at IS NULL ORDER BY added_at DESC",
        )?;
        let rows = stmt.query_map([], row_to_game)?;
        Ok(rows.collect::<rusqlite::Result<Vec<_>>>()?)
    }

    pub fn get_game(&self, id: &str) -> CoreResult<Game> {
        self.conn
            .query_row(
                "SELECT id, title, platform, device_id, favorite, added_at, updated_at, deleted_at,
                        last_launched_at, playtime_seconds, cover_id, fingerprint, metadata_json
                 FROM games WHERE id = ?1",
                params![id],
                row_to_game,
            )
            .optional()?
            .ok_or_else(|| CoreError::NotFound(format!("jeu {id}")))
    }

    pub fn get_active_game(&self, id: &str) -> CoreResult<Game> {
        let game = self.get_game(id)?;
        if game.deleted_at.is_some() {
            return Err(CoreError::NotFound(format!("jeu actif {id}")));
        }
        Ok(game)
    }

    pub fn get_launch_target(&self, game_id: &str) -> CoreResult<LaunchTarget> {
        self.conn
            .query_row(
                "SELECT id, game_id, kind, path, args_json, workdir, fingerprint, created_at
                 FROM launch_targets WHERE game_id = ?1 ORDER BY created_at ASC LIMIT 1",
                params![game_id],
                row_to_target,
            )
            .optional()?
            .ok_or_else(|| CoreError::InvalidTarget("aucune cible de lancement locale".into()))
    }

    pub fn mark_launched(&self, game_id: &str) -> CoreResult<()> {
        let timestamp = now();
        self.conn.execute(
            "UPDATE games SET last_launched_at = ?2, updated_at = ?2 WHERE id = ?1",
            params![game_id, timestamp],
        )?;
        Ok(())
    }

    pub fn delete_game(&mut self, id: &str) -> CoreResult<Game> {
        let game = self.get_active_game(id)?;
        let timestamp = now();
        let tx = self.conn.transaction()?;
        tx.execute(
            "UPDATE games SET deleted_at = ?2, updated_at = ?2 WHERE id = ?1",
            params![id, timestamp],
        )?;
        tx.execute("DELETE FROM launch_targets WHERE game_id = ?1", params![id])?;
        tx.commit()?;
        Ok(game)
    }

    pub fn set_favorite(&self, id: &str, favorite: bool) -> CoreResult<()> {
        self.conn.execute(
            "UPDATE games SET favorite = ?2, updated_at = ?3 WHERE id = ?1",
            params![id, if favorite { 1 } else { 0 }, now()],
        )?;
        Ok(())
    }

    /// Associe (ou retire) une jaquette personnalisée à un jeu local.
    /// Le chemin reste uniquement dans les métadonnées locales et n'entre
    /// jamais dans le payload de synchronisation.
    pub fn set_game_cover(&mut self, id: &str, cover_path: Option<&str>) -> CoreResult<Game> {
        let mut game = self.get_active_game(id)?;
        if !game.metadata.is_object() {
            game.metadata = serde_json::json!({});
        }
        if let Some(object) = game.metadata.as_object_mut() {
            match cover_path {
                Some(path) if !path.trim().is_empty() => {
                    object.insert(
                        "cover_path".to_string(),
                        serde_json::Value::String(path.to_string()),
                    );
                }
                _ => {
                    object.remove("cover_path");
                }
            }
        }
        game.updated_at = now();
        self.conn.execute(
            "UPDATE games SET metadata_json = ?2, updated_at = ?3 WHERE id = ?1",
            params![id, serde_json::to_string(&game.metadata)?, game.updated_at,],
        )?;
        Ok(game)
    }

    pub fn record_playtime(&self, id: &str, seconds: i64) -> CoreResult<()> {
        if seconds <= 0 {
            return Ok(());
        }
        self.conn.execute(
            "UPDATE games
             SET playtime_seconds = playtime_seconds + ?2, updated_at = ?3
             WHERE id = ?1",
            params![id, seconds, now()],
        )?;
        Ok(())
    }

    pub fn is_banned(&self, stable_key: &str) -> CoreResult<bool> {
        let found: Option<i64> = self
            .conn
            .query_row(
                "SELECT 1 FROM bans WHERE stable_key = ?1",
                params![stable_key],
                |row| row.get(0),
            )
            .optional()?;
        Ok(found.is_some())
    }

    pub fn is_ignored(&self, stable_key: &str) -> CoreResult<bool> {
        let found: Option<i64> = self
            .conn
            .query_row(
                "SELECT 1 FROM ignored WHERE stable_key = ?1",
                params![stable_key],
                |row| row.get(0),
            )
            .optional()?;
        Ok(found.is_some())
    }

    /// Écrit un lot de candidats dans une seule transaction : le scan ne
    /// verrouille la base qu'une fois par lot, pas pendant tout le parcours.
    pub fn upsert_scan_candidates(&mut self, candidates: &[ScanCandidate]) -> CoreResult<()> {
        if candidates.is_empty() {
            return Ok(());
        }
        let tx = self.conn.transaction()?;
        for candidate in candidates {
            upsert_scan_candidate_conn(&tx, candidate)?;
        }
        tx.commit()?;
        Ok(())
    }

    pub fn get_scan_result(&self, stable_key: &str) -> CoreResult<Option<ScanResult>> {
        let result = self
            .conn
            .query_row(
                "SELECT stable_key, title, path, platform, source, status, size_bytes,
                        modified_at, first_seen, last_seen, metadata_json
                 FROM scan_results WHERE stable_key = ?1",
                params![stable_key],
                row_to_scan_result,
            )
            .optional()?;
        Ok(result)
    }

    pub fn list_scan_results(&self, status: Option<ScanStatus>) -> CoreResult<Vec<ScanResult>> {
        let base = "SELECT stable_key, title, path, platform, source, status, size_bytes,
                           modified_at, first_seen, last_seen, metadata_json
                    FROM scan_results";
        let mut results = Vec::new();
        if let Some(status) = status {
            let mut stmt = self.conn.prepare(&format!(
                "{base} WHERE status = ?1 ORDER BY title COLLATE NOCASE"
            ))?;
            let rows = stmt.query_map(params![status.as_str()], row_to_scan_result)?;
            results.extend(rows.collect::<rusqlite::Result<Vec<_>>>()?);
        } else {
            let mut stmt = self
                .conn
                .prepare(&format!("{base} ORDER BY title COLLATE NOCASE"))?;
            let rows = stmt.query_map([], row_to_scan_result)?;
            results.extend(rows.collect::<rusqlite::Result<Vec<_>>>()?);
        }
        Ok(results)
    }

    pub fn set_scan_status(&self, stable_key: &str, status: ScanStatus) -> CoreResult<()> {
        self.conn.execute(
            "UPDATE scan_results SET status = ?2, last_seen = ?3 WHERE stable_key = ?1",
            params![stable_key, status.as_str(), now()],
        )?;
        Ok(())
    }

    pub fn ban(&self, stable_key: &str, title: &str, reason: Option<&str>) -> CoreResult<()> {
        self.conn.execute(
            "INSERT INTO bans (stable_key, title, reason, created_at) VALUES (?1, ?2, ?3, ?4)
             ON CONFLICT(stable_key) DO UPDATE SET title = excluded.title, reason = excluded.reason",
            params![stable_key, title, reason, now()],
        )?;
        self.conn.execute(
            "DELETE FROM ignored WHERE stable_key = ?1",
            params![stable_key],
        )?;
        self.set_scan_status(stable_key, ScanStatus::Banned)?;
        Ok(())
    }

    pub fn unban(&self, stable_key: &str) -> CoreResult<()> {
        self.conn.execute(
            "DELETE FROM bans WHERE stable_key = ?1",
            params![stable_key],
        )?;
        self.set_scan_status(stable_key, ScanStatus::Known)?;
        Ok(())
    }

    pub fn ignore(&self, stable_key: &str, title: &str) -> CoreResult<()> {
        self.conn.execute(
            "INSERT INTO ignored (stable_key, title, created_at) VALUES (?1, ?2, ?3)
             ON CONFLICT(stable_key) DO UPDATE SET title = excluded.title",
            params![stable_key, title, now()],
        )?;
        self.set_scan_status(stable_key, ScanStatus::Ignored)?;
        Ok(())
    }

    pub fn unignore(&self, stable_key: &str) -> CoreResult<()> {
        self.conn.execute(
            "DELETE FROM ignored WHERE stable_key = ?1",
            params![stable_key],
        )?;
        self.set_scan_status(stable_key, ScanStatus::Known)?;
        Ok(())
    }

    pub fn mark_scan_added(&self, stable_key: &str) -> CoreResult<()> {
        self.set_scan_status(stable_key, ScanStatus::Added)
    }

    pub fn list_bans(&self) -> CoreResult<Vec<CurationEntry>> {
        let mut stmt = self.conn.prepare(
            "SELECT stable_key, title, created_at FROM bans ORDER BY title COLLATE NOCASE",
        )?;
        let rows = stmt.query_map([], |row| {
            Ok(CurationEntry {
                stable_key: row.get(0)?,
                title: row.get(1)?,
                updated_at: row.get(2)?,
            })
        })?;
        Ok(rows.collect::<rusqlite::Result<Vec<_>>>()?)
    }

    pub fn list_ignored(&self) -> CoreResult<Vec<CurationEntry>> {
        let mut stmt = self.conn.prepare(
            "SELECT stable_key, title, created_at FROM ignored ORDER BY title COLLATE NOCASE",
        )?;
        let rows = stmt.query_map([], |row| {
            Ok(CurationEntry {
                stable_key: row.get(0)?,
                title: row.get(1)?,
                updated_at: row.get(2)?,
            })
        })?;
        Ok(rows.collect::<rusqlite::Result<Vec<_>>>()?)
    }

    pub fn curation_snapshot(&self) -> CoreResult<CurationSnapshot> {
        Ok(CurationSnapshot {
            device_id: self.device_id()?,
            bans: self.list_bans()?,
            ignored: self.list_ignored()?,
        })
    }

    pub fn enqueue_outbox(
        &self,
        entity_type: &str,
        entity_id: &str,
        operation: &str,
        payload: &serde_json::Value,
    ) -> CoreResult<String> {
        let id = uuid::Uuid::new_v4().to_string();
        self.conn.execute(
            "INSERT INTO outbox (id, entity_type, entity_id, operation, payload_json, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
            params![
                id,
                entity_type,
                entity_id,
                operation,
                serde_json::to_string(payload)?,
                now(),
            ],
        )?;
        Ok(id)
    }

    pub fn pending_outbox(&self, limit: usize) -> CoreResult<Vec<OutboxItem>> {
        let mut stmt = self.conn.prepare(
            "SELECT id, entity_type, entity_id, operation, payload_json, created_at, attempts
             FROM outbox ORDER BY created_at ASC LIMIT ?1",
        )?;
        let rows = stmt.query_map(params![limit as i64], |row| {
            let payload_raw: String = row.get(4)?;
            Ok(OutboxItem {
                id: row.get(0)?,
                entity_type: row.get(1)?,
                entity_id: row.get(2)?,
                operation: row.get(3)?,
                payload: serde_json::from_str(&payload_raw).unwrap_or(serde_json::Value::Null),
                created_at: row.get(5)?,
                attempts: row.get(6)?,
            })
        })?;
        Ok(rows.collect::<rusqlite::Result<Vec<_>>>()?)
    }

    pub fn mark_outbox_sent(&self, id: &str) -> CoreResult<()> {
        self.conn
            .execute("DELETE FROM outbox WHERE id = ?1", params![id])?;
        Ok(())
    }

    pub fn mark_outbox_error(&self, id: &str, error: &str) -> CoreResult<()> {
        self.conn.execute(
            "UPDATE outbox SET attempts = attempts + 1, last_error = ?2 WHERE id = ?1",
            params![id, error],
        )?;
        Ok(())
    }

    pub fn sync_payload(&self) -> CoreResult<SyncPayload> {
        let mut stmt = self.conn.prepare(
            "SELECT id, title, platform, device_id, favorite, playtime_seconds, updated_at,
                    deleted_at, metadata_json
             FROM games ORDER BY added_at ASC",
        )?;
        let rows = stmt.query_map([], |row| {
            let metadata_raw: String = row.get(8)?;
            let metadata: serde_json::Value =
                serde_json::from_str(&metadata_raw).unwrap_or(serde_json::Value::Null);
            let cover_thumb_url = metadata
                .get("cover_thumb_url")
                .and_then(|value| value.as_str())
                .map(str::to_string);
            Ok(SyncGame {
                id: row.get(0)?,
                title: row.get(1)?,
                platform: Platform::from_db(&row.get::<_, String>(2)?),
                device_id: row.get(3)?,
                favorite: row.get::<_, i64>(4)? != 0,
                playtime_seconds: row.get(5)?,
                updated_at: row.get(6)?,
                deleted_at: row.get(7)?,
                cover_thumb_url,
            })
        })?;
        let games = rows.collect::<rusqlite::Result<Vec<_>>>()?;
        Ok(SyncPayload {
            device_id: self.device_id()?,
            generated_at: now(),
            games,
            curation: self.curation_snapshot()?,
        })
    }

    pub fn apply_remote_game(&mut self, remote: &SyncGame) -> CoreResult<()> {
        let existing: Option<String> = self
            .conn
            .query_row(
                "SELECT id FROM games WHERE id = ?1",
                params![remote.id],
                |row| row.get(0),
            )
            .optional()?;

        let metadata = serde_json::json!({
            "remote": true,
            "cover_thumb_url": remote.cover_thumb_url,
        });
        if existing.is_some() {
            self.conn.execute(
                "UPDATE games SET title = ?2, platform = ?3, favorite = ?4,
                        playtime_seconds = ?5, updated_at = ?6, deleted_at = ?7,
                        metadata_json = ?8
                 WHERE id = ?1",
                params![
                    remote.id,
                    remote.title,
                    remote.platform.as_str(),
                    if remote.favorite { 1 } else { 0 },
                    remote.playtime_seconds,
                    remote.updated_at,
                    remote.deleted_at,
                    serde_json::to_string(&metadata)?,
                ],
            )?;
        } else {
            self.conn.execute(
                "INSERT INTO games (
                    id, title, platform, device_id, favorite, added_at, updated_at, deleted_at,
                    last_launched_at, playtime_seconds, cover_id, fingerprint, metadata_json
                 ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?6, ?7, NULL, ?8, NULL, NULL, ?9)",
                params![
                    remote.id,
                    remote.title,
                    remote.platform.as_str(),
                    remote.device_id,
                    if remote.favorite { 1 } else { 0 },
                    remote.updated_at,
                    remote.deleted_at,
                    remote.playtime_seconds,
                    serde_json::to_string(&metadata)?,
                ],
            )?;
        }
        Ok(())
    }

    pub fn get_cached_palette(&self, image_sha256: &str) -> CoreResult<Option<Palette>> {
        let raw: Option<String> = self
            .conn
            .query_row(
                "SELECT palette_json FROM palette_cache WHERE image_sha256 = ?1",
                params![image_sha256],
                |row| row.get(0),
            )
            .optional()?;
        match raw {
            Some(value) => Ok(Some(serde_json::from_str(&value)?)),
            None => Ok(None),
        }
    }

    pub fn put_cached_palette(&self, image_sha256: &str, palette: &Palette) -> CoreResult<()> {
        self.conn.execute(
            "INSERT INTO palette_cache (image_sha256, palette_json, created_at)
             VALUES (?1, ?2, ?3)
             ON CONFLICT(image_sha256) DO UPDATE SET palette_json = excluded.palette_json,
                                                     created_at = excluded.created_at",
            params![image_sha256, serde_json::to_string(palette)?, now()],
        )?;
        Ok(())
    }
}

fn upsert_scan_candidate_conn(
    conn: &Connection,
    candidate: &ScanCandidate,
) -> CoreResult<ScanStatus> {
    let existing: Option<String> = conn
        .query_row(
            "SELECT status FROM scan_results WHERE stable_key = ?1",
            params![candidate.stable_key],
            |row| row.get(0),
        )
        .optional()?;
    let banned: bool = conn
        .query_row(
            "SELECT 1 FROM bans WHERE stable_key = ?1",
            params![candidate.stable_key],
            |row| row.get::<_, i64>(0),
        )
        .optional()?
        .is_some();
    let ignored: bool = conn
        .query_row(
            "SELECT 1 FROM ignored WHERE stable_key = ?1",
            params![candidate.stable_key],
            |row| row.get::<_, i64>(0),
        )
        .optional()?
        .is_some();

    let status = if banned {
        ScanStatus::Banned
    } else if ignored {
        ScanStatus::Ignored
    } else if existing.as_deref() == Some("added") {
        ScanStatus::Added
    } else if let Some(value) = existing.as_deref() {
        ScanStatus::from_db(value)
    } else {
        ScanStatus::New
    };

    let timestamp = now();
    conn.execute(
        "INSERT INTO scan_results (
            stable_key, title, path, platform, source, status, size_bytes, modified_at,
            first_seen, last_seen, metadata_json
         ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?9, ?10)
         ON CONFLICT(stable_key) DO UPDATE SET
            title = excluded.title,
            path = excluded.path,
            platform = excluded.platform,
            source = excluded.source,
            status = ?6,
            size_bytes = excluded.size_bytes,
            modified_at = excluded.modified_at,
            last_seen = excluded.last_seen,
            metadata_json = excluded.metadata_json",
        params![
            candidate.stable_key,
            candidate.title,
            candidate.path.to_string_lossy(),
            candidate.platform.as_str(),
            candidate.source.as_str(),
            status.as_str(),
            candidate.size_bytes as i64,
            candidate.modified_at,
            timestamp,
            serde_json::to_string(&candidate.metadata)?,
        ],
    )?;
    Ok(status)
}

fn row_to_game(row: &Row<'_>) -> rusqlite::Result<Game> {
    let metadata_raw: String = row.get(12)?;
    let metadata: serde_json::Value =
        serde_json::from_str(&metadata_raw).unwrap_or(serde_json::Value::Null);
    Ok(Game {
        id: row.get(0)?,
        title: row.get(1)?,
        platform: Platform::from_db(&row.get::<_, String>(2)?),
        device_id: row.get(3)?,
        favorite: row.get::<_, i64>(4)? != 0,
        added_at: row.get(5)?,
        updated_at: row.get(6)?,
        deleted_at: row.get(7)?,
        last_launched_at: row.get(8)?,
        playtime_seconds: row.get(9)?,
        cover_id: row.get(10)?,
        fingerprint: row.get(11)?,
        metadata,
    })
}

fn row_to_target(row: &Row<'_>) -> rusqlite::Result<LaunchTarget> {
    let args_raw: String = row.get(4)?;
    let args: Vec<String> = serde_json::from_str(&args_raw).unwrap_or_default();
    Ok(LaunchTarget {
        id: row.get(0)?,
        game_id: row.get(1)?,
        kind: LaunchKind::from_db(&row.get::<_, String>(2)?),
        path: row.get(3)?,
        args,
        workdir: row.get(5)?,
        fingerprint: row.get(6)?,
        created_at: row.get(7)?,
    })
}

fn row_to_scan_result(row: &Row<'_>) -> rusqlite::Result<ScanResult> {
    let metadata_raw: String = row.get(10)?;
    Ok(ScanResult {
        stable_key: row.get(0)?,
        title: row.get(1)?,
        path: std::path::PathBuf::from(row.get::<_, String>(2)?),
        platform: Platform::from_db(&row.get::<_, String>(3)?),
        source: ScanSource::from_db(&row.get::<_, String>(4)?),
        status: ScanStatus::from_db(&row.get::<_, String>(5)?),
        size_bytes: row.get::<_, i64>(6)?.max(0) as u64,
        modified_at: row.get(7)?,
        first_seen: row.get(8)?,
        last_seen: row.get(9)?,
        metadata: serde_json::from_str(&metadata_raw).unwrap_or(serde_json::Value::Null),
    })
}

pub fn now() -> String {
    Utc::now().to_rfc3339_opts(SecondsFormat::Secs, true)
}
