//! Profils communautaires locaux : identité, badges, amitiés, activité et
//! confidentialité. Le moteur applique les règles côté cœur Rust ; le
//! frontend ne fournit jamais l'identité de l'acteur et ne reçoit que des
//! projections déjà filtrées par la confidentialité.

use crate::db::{now, Database};
use crate::error::{CoreError, CoreResult};
use chrono::{DateTime, Utc};
use rusqlite::{params, Connection, OptionalExtension, Row};
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
use uuid::Uuid;

const ONLINE_WINDOW_SECONDS: i64 = 300;
const ACTIVITY_LIMIT: usize = 60;
const ACTIVITY_KEEP: i64 = 400;

const ACCENT_PRESETS: [&str; 8] = [
    "#6ea8ff", "#9b8cff", "#ff8a65", "#4fd1c5", "#f472b6", "#fbbf24", "#34d399", "#e2e8f0",
];

const AUTO_BADGE_IDS: [&str; 12] = [
    "anciennete-30j",
    "anciennete-365j",
    "premier-jeu",
    "collection-10",
    "collection-50",
    "premiere-partie",
    "heures-10",
    "heures-100",
    "favoris-5",
    "premier-ami",
    "amis-5",
    "profil-complet",
];

const MANUAL_BADGES: [(&str, &str); 7] = [
    ("fondateur", "Fondateur"),
    ("developpeur", "Développeur"),
    ("createur-studio", "Créateur de studio"),
    ("beta-testeur", "Bêta-testeur"),
    ("evenement", "Participant événement"),
    ("recompense-speciale", "Récompense spéciale"),
    ("distinction", "Distinction de l’administration"),
];

const PROFILE_COLUMNS: &str = "id, account_pseudo, username, display_name, bio, avatar_url, banner_url, accent, socials_json, privacy_json, hide_status, role, created_at, updated_at, last_seen_at";

// ---------------------------------------------------------------------------
// Types sérialisés pour le frontend
// ---------------------------------------------------------------------------

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct SocialLink {
    #[serde(default)]
    pub id: String,
    pub label: String,
    pub url: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ProfilePrivacy {
    pub library: String,
    pub activity: String,
    pub badges: String,
    pub playtime: String,
    pub friends: String,
}

impl Default for ProfilePrivacy {
    fn default() -> Self {
        Self {
            library: "public".to_string(),
            activity: "friends".to_string(),
            badges: "public".to_string(),
            playtime: "public".to_string(),
            friends: "public".to_string(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BadgeAward {
    pub badge_id: String,
    pub awarded_at: String,
    pub awarded_by: Option<String>,
    pub note: Option<String>,
    pub hidden: bool,
    pub featured: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OwnStats {
    pub library_count: i64,
    pub favorite_count: i64,
    pub total_playtime_seconds: i64,
    pub launched_games: i64,
    pub friends_count: i64,
    pub level: i64,
    pub xp: i64,
    pub account_age_days: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProfileStats {
    pub library_count: Option<i64>,
    pub favorite_count: Option<i64>,
    pub total_playtime_seconds: Option<i64>,
    pub launched_games: Option<i64>,
    pub friends_count: Option<i64>,
    pub level: Option<i64>,
    pub xp: Option<i64>,
    pub account_age_days: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OwnProfile {
    pub id: String,
    pub username: String,
    pub display_name: String,
    pub bio: String,
    pub avatar_url: Option<String>,
    pub banner_url: Option<String>,
    pub accent: String,
    pub socials: Vec<SocialLink>,
    pub privacy: ProfilePrivacy,
    pub hide_status: bool,
    pub role: String,
    pub created_at: String,
    pub updated_at: String,
    pub online: bool,
    pub library_game_ids: Vec<String>,
    pub favorite_game_ids: Vec<String>,
    pub badges: Vec<BadgeAward>,
    pub featured_badge_ids: Vec<String>,
    pub stats: OwnStats,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PublicProfile {
    pub id: String,
    pub username: String,
    pub display_name: String,
    pub bio: String,
    pub avatar_url: Option<String>,
    pub banner_url: Option<String>,
    pub accent: String,
    pub socials: Vec<SocialLink>,
    pub privacy: ProfilePrivacy,
    pub role: String,
    pub created_at: String,
    pub updated_at: String,
    pub online: Option<bool>,
    pub friendship: String,
    pub badges: Option<Vec<BadgeAward>>,
    pub library_game_ids: Option<Vec<String>>,
    pub favorite_game_ids: Option<Vec<String>>,
    pub stats: ProfileStats,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ActivityEvent {
    pub id: String,
    pub profile_id: String,
    pub username: String,
    pub display_name: String,
    pub avatar_url: Option<String>,
    pub kind: String,
    pub detail: String,
    pub target_id: Option<String>,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CommunitySnapshot {
    pub me: OwnProfile,
    pub profiles: Vec<PublicProfile>,
    pub activity: Vec<ActivityEvent>,
}

#[derive(Debug, Clone, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct PrivacyPatch {
    pub library: Option<String>,
    pub activity: Option<String>,
    pub badges: Option<String>,
    pub playtime: Option<String>,
    pub friends: Option<String>,
}

#[derive(Debug, Clone, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct ProfilePatch {
    pub display_name: Option<String>,
    pub username: Option<String>,
    pub bio: Option<String>,
    pub avatar_url: Option<String>,
    pub banner_url: Option<String>,
    pub accent: Option<String>,
    pub socials: Option<Vec<SocialLink>>,
    pub privacy: Option<PrivacyPatch>,
    pub hide_status: Option<bool>,
}

// ---------------------------------------------------------------------------
// Lignes internes
// ---------------------------------------------------------------------------

#[derive(Debug, Clone)]
struct ProfileRow {
    id: String,
    #[allow(dead_code)]
    account_pseudo: String,
    username: String,
    display_name: String,
    bio: String,
    avatar_url: Option<String>,
    banner_url: Option<String>,
    accent: String,
    socials_json: String,
    privacy_json: String,
    hide_status: bool,
    role: String,
    created_at: String,
    updated_at: String,
    last_seen_at: Option<String>,
}

impl ProfileRow {
    fn socials(&self) -> Vec<SocialLink> {
        serde_json::from_str(&self.socials_json).unwrap_or_default()
    }

    fn privacy(&self) -> ProfilePrivacy {
        let mut privacy = ProfilePrivacy::default();
        if let Ok(value) = serde_json::from_str::<serde_json::Value>(&self.privacy_json) {
            let pairs = [
                ("library", &mut privacy.library),
                ("activity", &mut privacy.activity),
                ("badges", &mut privacy.badges),
                ("playtime", &mut privacy.playtime),
                ("friends", &mut privacy.friends),
            ];
            for (field, target) in pairs {
                if let Some(raw) = value.get(field).and_then(|entry| entry.as_str()) {
                    if is_valid_visibility(raw) {
                        *target = raw.to_string();
                    }
                }
            }
        }
        privacy
    }
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
struct AccountSetting {
    #[serde(default)]
    pseudo: String,
    #[serde(default)]
    display_name: String,
    #[serde(default)]
    created_at: String,
    #[serde(default)]
    role: String,
}

fn invalid(message: impl Into<String>) -> CoreError {
    CoreError::InvalidInput(message.into())
}

fn parse_ts(value: &str) -> Option<DateTime<Utc>> {
    DateTime::parse_from_rfc3339(value)
        .ok()
        .map(|date| date.with_timezone(&Utc))
        .or_else(|| {
            chrono::NaiveDateTime::parse_from_str(value, "%Y-%m-%dT%H:%M:%S")
                .ok()
                .map(|naive| naive.and_utc())
        })
}

fn row_to_profile(row: &Row<'_>) -> rusqlite::Result<ProfileRow> {
    Ok(ProfileRow {
        id: row.get(0)?,
        account_pseudo: row.get(1)?,
        username: row.get(2)?,
        display_name: row.get(3)?,
        bio: row.get(4)?,
        avatar_url: row.get(5)?,
        banner_url: row.get(6)?,
        accent: row.get(7)?,
        socials_json: row.get(8)?,
        privacy_json: row.get(9)?,
        hide_status: row.get::<_, i64>(10)? != 0,
        role: row.get(11)?,
        created_at: row.get(12)?,
        updated_at: row.get(13)?,
        last_seen_at: row.get(14)?,
    })
}

fn get_profile_by_id(conn: &Connection, id: &str) -> CoreResult<Option<ProfileRow>> {
    let sql = format!("SELECT {PROFILE_COLUMNS} FROM community_profiles WHERE id = ?1");
    let profile = conn
        .query_row(&sql, params![id], row_to_profile)
        .optional()?;
    Ok(profile)
}

fn get_profile_by_account(conn: &Connection, pseudo: &str) -> CoreResult<Option<ProfileRow>> {
    let sql = format!(
        "SELECT {PROFILE_COLUMNS} FROM community_profiles WHERE account_pseudo = ?1 COLLATE NOCASE"
    );
    let profile = conn
        .query_row(&sql, params![pseudo.trim()], row_to_profile)
        .optional()?;
    Ok(profile)
}

fn list_profiles(conn: &Connection) -> CoreResult<Vec<ProfileRow>> {
    let sql = format!("SELECT {PROFILE_COLUMNS} FROM community_profiles ORDER BY rowid ASC");
    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt.query_map([], row_to_profile)?;
    Ok(rows.collect::<rusqlite::Result<Vec<_>>>()?)
}

fn read_accounts(db: &Database) -> Vec<AccountSetting> {
    let mut accounts: Vec<AccountSetting> = db
        .get_setting("local_accounts")
        .ok()
        .flatten()
        .and_then(|value| serde_json::from_value::<Vec<AccountSetting>>(value).ok())
        .unwrap_or_default();
    if accounts.is_empty() {
        if let Some(profile) = db
            .get_setting("local_profile")
            .ok()
            .flatten()
            .and_then(|value| serde_json::from_value::<AccountSetting>(value).ok())
        {
            accounts.push(profile);
        }
    }
    accounts
}

fn read_active_setting(db: &Database) -> Option<AccountSetting> {
    db.get_setting("local_profile")
        .ok()
        .flatten()
        .and_then(|value| serde_json::from_value::<AccountSetting>(value).ok())
}

fn active_pseudo(db: &Database) -> Option<String> {
    read_active_setting(db)
        .map(|profile| profile.pseudo.trim().to_string())
        .filter(|pseudo| !pseudo.is_empty())
}

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

fn is_valid_visibility(value: &str) -> bool {
    matches!(value, "public" | "friends" | "private")
}

fn is_valid_username(value: &str) -> bool {
    let length = value.chars().count();
    (2..=24).contains(&length)
        && value
            .chars()
            .all(|c| matches!(c, 'a'..='z' | '0'..='9' | '_' | '.' | '-'))
}

fn truncate_chars(value: &str, max: usize) -> String {
    value.chars().take(max).collect()
}

fn hash_accent(seed: &str) -> String {
    let mut hash: u32 = 0;
    for unit in seed.encode_utf16() {
        hash = hash.wrapping_mul(31).wrapping_add(unit as u32);
    }
    ACCENT_PRESETS[(hash % ACCENT_PRESETS.len() as u32) as usize].to_string()
}

fn username_from_account(conn: &Connection, account_pseudo: &str) -> CoreResult<String> {
    let normalized = account_pseudo.trim().to_lowercase();
    let base = if is_valid_username(&normalized) {
        normalized
    } else {
        let filtered: String = normalized
            .chars()
            .filter(|c| matches!(c, 'a'..='z' | '0'..='9' | '_' | '.' | '-'))
            .take(20)
            .collect();
        let base = if filtered.is_empty() {
            "joueur".to_string()
        } else {
            filtered
        };
        if base.chars().count() >= 2 {
            base
        } else {
            format!("{base}1")
        }
    };
    let mut candidate = base.clone();
    let mut suffix = 2;
    loop {
        let exists: Option<i64> = conn
            .query_row(
                "SELECT 1 FROM community_profiles WHERE username = ?1 COLLATE NOCASE",
                params![candidate],
                |row| row.get(0),
            )
            .optional()?;
        if exists.is_none() {
            return Ok(candidate);
        }
        let prefix = truncate_chars(&base, 20);
        candidate = format!("{prefix}-{suffix}");
        suffix += 1;
    }
}

fn decode_base64(input: &str) -> Option<Vec<u8>> {
    if input.is_empty() {
        return None;
    }
    let bytes = input.as_bytes();
    let padding = bytes.iter().rev().take_while(|&&b| b == b'=').count();
    if padding > 2 {
        return None;
    }
    if bytes[..bytes.len() - padding].contains(&b'=') {
        return None;
    }
    let chars = bytes.len() - padding;
    if padding > 0 {
        if bytes.len() % 4 != 0 {
            return None;
        }
        if (padding == 1 && chars % 4 != 3) || (padding == 2 && chars % 4 != 2) {
            return None;
        }
    } else if bytes.len() % 4 == 1 {
        return None;
    }

    let mut output = Vec::with_capacity(bytes.len() * 3 / 4);
    let mut buffer: u32 = 0;
    let mut bits: u32 = 0;
    for &byte in &bytes[..chars] {
        let value = match byte {
            b'A'..=b'Z' => byte - b'A',
            b'a'..=b'z' => byte - b'a' + 26,
            b'0'..=b'9' => byte - b'0' + 52,
            b'+' => 62,
            b'/' => 63,
            _ => return None,
        } as u32;
        buffer = (buffer << 6) | value;
        bits += 6;
        if bits >= 8 {
            bits -= 8;
            output.push(((buffer >> bits) & 0xFF) as u8);
            buffer &= (1 << bits) - 1;
        }
    }
    Some(output)
}

fn validate_image_data_url(value: &str, kind: &str) -> CoreResult<()> {
    let payload = value
        .strip_prefix("data:image/png;base64,")
        .or_else(|| value.strip_prefix("data:image/jpeg;base64,"))
        .or_else(|| value.strip_prefix("data:image/webp;base64,"))
        .ok_or_else(|| {
            invalid("Format d’image refusé. Utilise une image PNG, JPEG ou WebP.")
        })?;
    let bytes = decode_base64(payload).ok_or_else(|| {
        invalid("Format d’image refusé. Utilise une image PNG, JPEG ou WebP.")
    })?;
    if bytes.is_empty() {
        return Err(invalid("L’image est vide ou illisible."));
    }
    let max_bytes = if kind == "avatar" {
        512 * 1024usize
    } else {
        1024 * 1024usize
    };
    if bytes.len() > max_bytes {
        let kb = ((bytes.len() as f64) / 1024.0).round() as usize;
        return Err(invalid(format!(
            "L’image est trop lourde ({kb} Ko). Maximum : {} Ko.",
            max_bytes / 1024
        )));
    }
    let decoded = image::load_from_memory(&bytes)
        .map_err(|_| invalid("L’image est vide ou illisible."))?;
    let (width, height) = (decoded.width(), decoded.height());
    let upper = if kind == "avatar" { 4096 } else { 8192 };
    if width < 16 || height < 16 || width > upper || height > upper {
        return Err(invalid("Dimensions d’image refusées."));
    }
    Ok(())
}

fn validate_socials(socials: &[SocialLink]) -> CoreResult<Vec<SocialLink>> {
    if socials.len() > 4 {
        return Err(invalid("4 liens sociaux au maximum."));
    }
    let mut cleaned = Vec::with_capacity(socials.len());
    for social in socials {
        let label = social.label.trim().to_string();
        let url = social.url.trim().to_string();
        if label.is_empty() || label.chars().count() > 24 {
            return Err(invalid(
                "Chaque lien social doit avoir un libellé de 1 à 24 caractères.",
            ));
        }
        let url_length = url.chars().count();
        if url.is_empty() || url_length > 300 {
            return Err(invalid("Chaque lien social doit avoir une adresse valide."));
        }
        let lower = url.to_ascii_lowercase();
        if !(lower.starts_with("http://") || lower.starts_with("https://"))
            || url.chars().any(|c| c.is_whitespace() || c.is_control())
        {
            return Err(invalid(
                "Une adresse sociale doit commencer par http:// ou https://.",
            ));
        }
        let id = if social.id.trim().is_empty() {
            format!("lien-{}", Uuid::new_v4())
        } else {
            social.id.trim().to_string()
        };
        cleaned.push(SocialLink { id, label, url });
    }
    Ok(cleaned)
}

fn validate_accent(value: &str) -> CoreResult<String> {
    let bytes = value.as_bytes();
    let valid = bytes.len() == 7
        && bytes[0] == b'#'
        && bytes[1..].iter().all(|byte| byte.is_ascii_hexdigit());
    if !valid {
        return Err(invalid("Couleur d’accent invalide."));
    }
    Ok(value.to_ascii_lowercase())
}

// ---------------------------------------------------------------------------
// Badges
// ---------------------------------------------------------------------------

fn badge_name(id: &str) -> Option<&'static str> {
    let name = match id {
        "anciennete-30j" => "Un mois ensemble",
        "anciennete-365j" => "Vétéran du launcher",
        "premier-jeu" => "Première case",
        "collection-10" => "Collectionneur",
        "collection-50" => "Bibliothèque légendaire",
        "premiere-partie" => "Premier lancement",
        "heures-10" => "Dix heures de jeu",
        "heures-100" => "Cent heures de jeu",
        "favoris-5" => "Cinq coups de cœur",
        "premier-ami" => "Premier compagnon",
        "amis-5" => "Cercle d’amis",
        "profil-complet" => "Profil soigné",
        _ => return manual_badge_name(id),
    };
    Some(name)
}

fn manual_badge_name(id: &str) -> Option<&'static str> {
    MANUAL_BADGES
        .iter()
        .find(|(badge_id, _)| *badge_id == id)
        .map(|(_, name)| *name)
}

fn badge_rarity(id: &str) -> i64 {
    match id {
        "fondateur" | "recompense-speciale" => 4,
        "collection-50" | "developpeur" | "distinction" => 3,
        "anciennete-365j" | "heures-100" | "favoris-5" | "amis-5" | "createur-studio"
        | "beta-testeur" | "evenement" => 2,
        _ => 1,
    }
}

fn is_known_badge(id: &str) -> bool {
    AUTO_BADGE_IDS.contains(&id) || manual_badge_name(id).is_some()
}

fn auto_badge_earned(id: &str, stats: &OwnStats, profile_complete: bool) -> bool {
    match id {
        "anciennete-30j" => stats.account_age_days >= 30,
        "anciennete-365j" => stats.account_age_days >= 365,
        "premier-jeu" => stats.library_count >= 1,
        "collection-10" => stats.library_count >= 10,
        "collection-50" => stats.library_count >= 50,
        "premiere-partie" => stats.launched_games >= 1,
        "heures-10" => stats.total_playtime_seconds >= 36_000,
        "heures-100" => stats.total_playtime_seconds >= 360_000,
        "favoris-5" => stats.favorite_count >= 5,
        "premier-ami" => stats.friends_count >= 1,
        "amis-5" => stats.friends_count >= 5,
        "profil-complet" => profile_complete,
        _ => false,
    }
}

fn add_activity(
    conn: &Connection,
    profile_id: &str,
    kind: &str,
    detail: &str,
    target_id: Option<&str>,
    at: &str,
) -> CoreResult<()> {
    let id = format!("act-{}", Uuid::new_v4());
    conn.execute(
        "INSERT INTO community_activity (id, profile_id, kind, detail, target_id, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        params![id, profile_id, kind, detail, target_id, at],
    )?;
    conn.execute(
        "DELETE FROM community_activity WHERE rowid NOT IN
            (SELECT rowid FROM community_activity ORDER BY rowid DESC LIMIT ?1)",
        params![ACTIVITY_KEEP],
    )?;
    Ok(())
}

// ---------------------------------------------------------------------------
// Profils : création et migration des comptes existants
// ---------------------------------------------------------------------------

fn ensure_profiles(db: &Database, at: &str) -> CoreResult<()> {
    let mut accounts = read_accounts(db);
    if let Some(active) = active_pseudo(db) {
        if !accounts
            .iter()
            .any(|account| account.pseudo.trim().eq_ignore_ascii_case(&active))
        {
            let setting = read_active_setting(db).unwrap_or(AccountSetting {
                pseudo: active.clone(),
                display_name: active.clone(),
                created_at: at.to_string(),
                role: "player".to_string(),
            });
            accounts.push(setting);
        }
    }

    let active_games: Vec<String> = {
        let mut stmt =
            db.conn
                .prepare("SELECT id FROM games WHERE deleted_at IS NULL ORDER BY added_at ASC")?;
        let rows = stmt.query_map([], |row| row.get::<_, String>(0))?;
        rows.collect::<rusqlite::Result<Vec<_>>>()?
    };

    for account in accounts {
        let pseudo = account.pseudo.trim();
        if pseudo.is_empty() {
            continue;
        }
        let role = if account.role == "super-admin" {
            "super-admin"
        } else {
            "player"
        };
        if let Some(existing) = get_profile_by_account(&db.conn, pseudo)? {
            if existing.role != role {
                db.conn.execute(
                    "UPDATE community_profiles SET role = ?2 WHERE id = ?1",
                    params![existing.id, role],
                )?;
            }
            continue;
        }
        let username = username_from_account(&db.conn, pseudo)?;
        let display_name = if account.display_name.trim().is_empty() {
            pseudo.to_string()
        } else {
            truncate_chars(account.display_name.trim(), 48)
        };
        let created_at = if account.created_at.trim().is_empty() {
            at.to_string()
        } else {
            account.created_at.clone()
        };
        let accent = hash_accent(pseudo);
        let privacy_json = serde_json::to_string(&ProfilePrivacy::default())?;
        let id = format!("profil-{}", Uuid::new_v4());
        db.conn.execute(
            "INSERT INTO community_profiles (
                id, account_pseudo, username, display_name, bio, avatar_url, banner_url,
                accent, socials_json, privacy_json, hide_status, role, created_at,
                updated_at, last_seen_at
             ) VALUES (?1, ?2, ?3, ?4, '', NULL, NULL, ?5, '[]', ?6, 0, ?7, ?8, ?9, NULL)",
            params![
                id,
                pseudo,
                username,
                display_name,
                accent,
                privacy_json,
                role,
                created_at,
                at
            ],
        )?;
        for game_id in &active_games {
            db.conn.execute(
                "INSERT OR IGNORE INTO community_games (profile_id, game_id, added_at)
                 VALUES (?1, ?2, ?3)",
                params![id, game_id, at],
            )?;
        }
        add_activity(
            &db.conn,
            &id,
            "profile_created",
            "a rejoint la communauté",
            None,
            at,
        )?;
    }
    Ok(())
}

fn active_me(db: &Database, at: &str) -> CoreResult<ProfileRow> {
    ensure_profiles(db, at)?;
    let pseudo = active_pseudo(db)
        .ok_or_else(|| invalid("Profil communautaire introuvable. Recharge la page."))?;
    get_profile_by_account(&db.conn, &pseudo)?
        .ok_or_else(|| invalid("Profil communautaire introuvable. Recharge la page."))
}

fn is_active_admin(db: &Database) -> bool {
    let Some(active) = active_pseudo(db) else {
        return false;
    };
    read_accounts(db).iter().any(|account| {
        account.pseudo.trim().eq_ignore_ascii_case(&active) && account.role == "super-admin"
    })
}

// ---------------------------------------------------------------------------
// Lecture des données liées
// ---------------------------------------------------------------------------

fn profile_library(conn: &Connection, profile_id: &str) -> CoreResult<Vec<String>> {
    let mut stmt = conn.prepare(
        "SELECT game_id FROM community_games WHERE profile_id = ?1 ORDER BY game_id ASC",
    )?;
    let rows = stmt.query_map(params![profile_id], |row| row.get::<_, String>(0))?;
    Ok(rows.collect::<rusqlite::Result<Vec<_>>>()?)
}

fn profile_favorites(conn: &Connection, profile_id: &str) -> CoreResult<Vec<String>> {
    let mut stmt = conn.prepare(
        "SELECT game_id FROM community_favorites WHERE profile_id = ?1 ORDER BY game_id ASC",
    )?;
    let rows = stmt.query_map(params![profile_id], |row| row.get::<_, String>(0))?;
    Ok(rows.collect::<rusqlite::Result<Vec<_>>>()?)
}

fn featured_ids(conn: &Connection, profile_id: &str) -> CoreResult<Vec<String>> {
    let mut stmt = conn.prepare(
        "SELECT badge_id FROM community_featured WHERE profile_id = ?1 ORDER BY position ASC",
    )?;
    let rows = stmt.query_map(params![profile_id], |row| row.get::<_, String>(0))?;
    Ok(rows.collect::<rusqlite::Result<Vec<_>>>()?)
}

fn device_game_map(conn: &Connection) -> CoreResult<HashMap<String, (i64, Option<String>)>> {
    let mut stmt = conn.prepare(
        "SELECT id, playtime_seconds, last_launched_at FROM games WHERE deleted_at IS NULL",
    )?;
    let rows = stmt.query_map([], |row| {
        Ok((
            row.get::<_, String>(0)?,
            (row.get::<_, i64>(1)?, row.get::<_, Option<String>>(2)?),
        ))
    })?;
    let mut map = HashMap::new();
    for row in rows {
        let (id, value) = row?;
        map.insert(id, value);
    }
    Ok(map)
}

fn friends_count(conn: &Connection, profile_id: &str) -> CoreResult<i64> {
    let count: i64 = conn.query_row(
        "SELECT COUNT(*) FROM community_friendships
         WHERE status = 'accepted' AND (requester_id = ?1 OR addressee_id = ?1)",
        params![profile_id],
        |row| row.get(0),
    )?;
    Ok(count)
}

fn compute_stats(
    conn: &Connection,
    profile: &ProfileRow,
    games: &HashMap<String, (i64, Option<String>)>,
    now_dt: DateTime<Utc>,
) -> CoreResult<OwnStats> {
    let library = profile_library(conn, &profile.id)?;
    let library_set: HashSet<&String> = library.iter().collect();
    let favorites = profile_favorites(conn, &profile.id)?;
    let favorite_count = favorites
        .iter()
        .filter(|id| library_set.contains(id))
        .count() as i64;
    let mut playtime: i64 = 0;
    let mut launched: i64 = 0;
    for game_id in &library {
        if let Some((seconds, last_launched)) = games.get(game_id) {
            playtime += (*seconds).max(0);
            if last_launched.is_some() {
                launched += 1;
            }
        }
    }
    let library_count = library.len() as i64;
    let xp = playtime / 60 + library_count * 10;
    let level = xp / 500 + 1;
    let account_age_days = parse_ts(&profile.created_at)
        .map(|created| (now_dt - created).num_days().max(0))
        .unwrap_or(0);
    Ok(OwnStats {
        library_count,
        favorite_count,
        total_playtime_seconds: playtime,
        launched_games: launched,
        friends_count: friends_count(conn, &profile.id)?,
        level,
        xp,
        account_age_days,
    })
}

fn load_awards(conn: &Connection, profile_id: &str, include_hidden: bool) -> CoreResult<Vec<BadgeAward>> {
    let featured: HashSet<String> = featured_ids(conn, profile_id)?.into_iter().collect();
    let mut stmt = conn.prepare(
        "SELECT badge_id, awarded_at, awarded_by, note, hidden
         FROM community_badges WHERE profile_id = ?1",
    )?;
    let rows = stmt.query_map(params![profile_id], |row| {
        let badge_id: String = row.get(0)?;
        Ok(BadgeAward {
            badge_id,
            awarded_at: row.get(1)?,
            awarded_by: row.get(2)?,
            note: row.get(3)?,
            hidden: row.get::<_, i64>(4)? != 0,
            featured: false,
        })
    })?;
    let mut entries: Vec<(BadgeAward, i64, i64)> = Vec::new();
    for row in rows {
        let mut award = row?;
        if !include_hidden && award.hidden {
            continue;
        }
        award.featured = featured.contains(&award.badge_id);
        let rarity = badge_rarity(&award.badge_id);
        let timestamp = parse_ts(&award.awarded_at)
            .map(|date| date.timestamp_millis())
            .unwrap_or(0);
        entries.push((award, rarity, timestamp));
    }
    entries.sort_by(|(left, left_rarity, left_time), (right, right_rarity, right_time)| {
        right
            .featured
            .cmp(&left.featured)
            .then_with(|| right_rarity.cmp(left_rarity))
            .then_with(|| right_time.cmp(left_time))
    });
    Ok(entries.into_iter().map(|(award, _, _)| award).collect())
}

fn sync_auto_badges(conn: &Connection, at: &str) -> CoreResult<()> {
    let games = device_game_map(conn)?;
    let now_dt = parse_ts(at).unwrap_or_else(Utc::now);
    let profiles = list_profiles(conn)?;
    for profile in profiles {
        let stats = compute_stats(conn, &profile, &games, now_dt)?;
        let profile_complete = !profile.bio.trim().is_empty()
            && profile.avatar_url.is_some()
            && profile.banner_url.is_some();
        for badge_id in AUTO_BADGE_IDS {
            if !auto_badge_earned(badge_id, &stats, profile_complete) {
                continue;
            }
            let exists: Option<i64> = conn
                .query_row(
                    "SELECT 1 FROM community_badges WHERE profile_id = ?1 AND badge_id = ?2",
                    params![profile.id, badge_id],
                    |row| row.get(0),
                )
                .optional()?;
            if exists.is_some() {
                continue;
            }
            let award_id = format!("badge-{}", Uuid::new_v4());
            conn.execute(
                "INSERT INTO community_badges (id, profile_id, badge_id, awarded_at, awarded_by, note, hidden)
                 VALUES (?1, ?2, ?3, ?4, NULL, NULL, 0)",
                params![award_id, profile.id, badge_id, at],
            )?;
            let name = badge_name(badge_id).unwrap_or(badge_id);
            add_activity(
                conn,
                &profile.id,
                "badge_earned",
                &format!("a obtenu le badge « {name} »"),
                Some(badge_id),
                at,
            )?;
        }
    }
    Ok(())
}

// ---------------------------------------------------------------------------
// Confidentialité et snapshot
// ---------------------------------------------------------------------------

fn can_view(visibility: &str, relation: &str) -> bool {
    match visibility {
        "public" => true,
        "friends" => relation == "friends",
        _ => false,
    }
}

fn friendship_status(conn: &Connection, viewer_id: &str, target_id: &str) -> CoreResult<&'static str> {
    let mut stmt = conn.prepare(
        "SELECT requester_id, status FROM community_friendships
         WHERE (requester_id = ?1 AND addressee_id = ?2)
            OR (requester_id = ?2 AND addressee_id = ?1)",
    )?;
    let rows = stmt.query_map(params![viewer_id, target_id], |row| {
        Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?))
    })?;
    let mut outgoing = false;
    let mut incoming = false;
    for row in rows {
        let (requester, status) = row?;
        if status == "accepted" {
            return Ok("friends");
        }
        if status == "pending" {
            if requester == viewer_id {
                outgoing = true;
            } else {
                incoming = true;
            }
        }
    }
    Ok(if outgoing {
        "outgoing"
    } else if incoming {
        "incoming"
    } else {
        "none"
    })
}

fn project_profile(
    conn: &Connection,
    viewer: &ProfileRow,
    target: &ProfileRow,
    games: &HashMap<String, (i64, Option<String>)>,
    now_dt: DateTime<Utc>,
) -> CoreResult<PublicProfile> {
    let relation = friendship_status(conn, &viewer.id, &target.id)?;
    let stats = compute_stats(conn, target, games, now_dt)?;
    let privacy = target.privacy();
    let library = profile_library(conn, &target.id)?;
    let library_set: HashSet<&String> = library.iter().collect();
    let favorites: Vec<String> = profile_favorites(conn, &target.id)?
        .into_iter()
        .filter(|id| library_set.contains(id))
        .collect();
    let library_visible = can_view(&privacy.library, relation);
    let badges_visible = can_view(&privacy.badges, relation);
    let playtime_visible = can_view(&privacy.playtime, relation);
    let friends_visible = can_view(&privacy.friends, relation);
    let badges = if badges_visible {
        Some(load_awards(conn, &target.id, false)?)
    } else {
        None
    };
    let online = if target.hide_status {
        None
    } else {
        let flag = target
            .last_seen_at
            .as_deref()
            .and_then(parse_ts)
            .map(|seen| {
                let delta = now_dt.signed_duration_since(seen);
                delta >= chrono::Duration::zero()
                    && delta <= chrono::Duration::seconds(ONLINE_WINDOW_SECONDS)
            })
            .unwrap_or(false);
        Some(flag)
    };
    let stats_projection = ProfileStats {
        library_count: library_visible.then_some(stats.library_count),
        favorite_count: library_visible.then_some(stats.favorite_count),
        total_playtime_seconds: playtime_visible.then_some(stats.total_playtime_seconds),
        launched_games: playtime_visible.then_some(stats.launched_games),
        friends_count: friends_visible.then_some(stats.friends_count),
        level: playtime_visible.then_some(stats.level),
        xp: playtime_visible.then_some(stats.xp),
        account_age_days: stats.account_age_days,
    };
    Ok(PublicProfile {
        id: target.id.clone(),
        username: target.username.clone(),
        display_name: target.display_name.clone(),
        bio: target.bio.clone(),
        avatar_url: target.avatar_url.clone(),
        banner_url: target.banner_url.clone(),
        accent: target.accent.clone(),
        socials: target.socials(),
        privacy,
        role: target.role.clone(),
        created_at: target.created_at.clone(),
        updated_at: target.updated_at.clone(),
        online,
        friendship: relation.to_string(),
        badges,
        library_game_ids: library_visible.then_some(library),
        favorite_game_ids: library_visible.then_some(favorites),
        stats: stats_projection,
    })
}

fn build_snapshot(conn: &Connection, me: &ProfileRow, at: &str) -> CoreResult<CommunitySnapshot> {
    let now_dt = parse_ts(at).unwrap_or_else(Utc::now);
    let games = device_game_map(conn)?;
    let profiles = list_profiles(conn)?;
    let stats = compute_stats(conn, me, &games, now_dt)?;
    let awards = load_awards(conn, &me.id, true)?;
    let featured = featured_ids(conn, &me.id)?;
    let featured_valid: Vec<String> = featured
        .into_iter()
        .filter(|badge_id| {
            awards
                .iter()
                .any(|award| &award.badge_id == badge_id && !award.hidden)
        })
        .collect();
    let library = profile_library(conn, &me.id)?;
    let library_set: HashSet<&String> = library.iter().collect();
    let favorite_ids: Vec<String> = profile_favorites(conn, &me.id)?
        .into_iter()
        .filter(|id| library_set.contains(id))
        .collect();
    let own = OwnProfile {
        id: me.id.clone(),
        username: me.username.clone(),
        display_name: me.display_name.clone(),
        bio: me.bio.clone(),
        avatar_url: me.avatar_url.clone(),
        banner_url: me.banner_url.clone(),
        accent: me.accent.clone(),
        socials: me.socials(),
        privacy: me.privacy(),
        hide_status: me.hide_status,
        role: me.role.clone(),
        created_at: me.created_at.clone(),
        updated_at: me.updated_at.clone(),
        online: true,
        library_game_ids: library,
        favorite_game_ids: favorite_ids,
        badges: awards,
        featured_badge_ids: featured_valid,
        stats,
    };

    let profile_map: HashMap<&str, &ProfileRow> =
        profiles.iter().map(|profile| (profile.id.as_str(), profile)).collect();
    let mut public_profiles = Vec::new();
    for profile in &profiles {
        if profile.id == me.id {
            continue;
        }
        public_profiles.push(project_profile(conn, me, profile, &games, now_dt)?);
    }

    let mut stmt = conn.prepare(
        "SELECT rowid, id, profile_id, kind, detail, target_id, created_at
         FROM community_activity",
    )?;
    let rows = stmt.query_map([], |row| {
        Ok((
            row.get::<_, i64>(0)?,
            ActivityEvent {
                id: row.get(1)?,
                profile_id: row.get(2)?,
                username: String::new(),
                display_name: String::new(),
                avatar_url: None,
                kind: row.get(3)?,
                detail: row.get(4)?,
                target_id: row.get(5)?,
                created_at: row.get(6)?,
            },
        ))
    })?;
    let mut raw_events: Vec<(i64, i64, ActivityEvent)> = Vec::new();
    for row in rows {
        let (rowid, mut event) = row?;
        let Some(actor) = profile_map.get(event.profile_id.as_str()) else {
            continue;
        };
        if event.profile_id != me.id {
            let relation = friendship_status(conn, &me.id, &actor.id)?;
            if !can_view(&actor.privacy().activity, relation) {
                continue;
            }
            // Un jeu ajouté ne doit jamais révéler le contenu d'une bibliothèque masquée.
            if event.kind == "game_added" && !can_view(&actor.privacy().library, relation) {
                continue;
            }
            // Un badge obtenu reste soumis à la confidentialité des badges du profil.
            if event.kind == "badge_earned" && !can_view(&actor.privacy().badges, relation) {
                continue;
            }
        }
        // Un badge masqué ou révoqué ne laisse aucun événement visible, même à son propriétaire.
        if event.kind == "badge_earned" {
            let Some(badge_id) = event.target_id.as_deref() else {
                continue;
            };
            let hidden: Option<bool> = conn
                .query_row(
                    "SELECT hidden FROM community_badges WHERE profile_id = ?1 AND badge_id = ?2",
                    params![event.profile_id, badge_id],
                    |row| row.get(0),
                )
                .optional()?;
            if hidden != Some(false) {
                continue;
            }
        }
        event.username = actor.username.clone();
        event.display_name = actor.display_name.clone();
        event.avatar_url = actor.avatar_url.clone();
        let timestamp = parse_ts(&event.created_at)
            .map(|date| date.timestamp_millis())
            .unwrap_or(0);
        raw_events.push((timestamp, rowid, event));
    }
    raw_events.sort_by(|(left_time, left_row, _), (right_time, right_row, _)| {
        right_time
            .cmp(left_time)
            .then_with(|| right_row.cmp(left_row))
    });
    let activity: Vec<ActivityEvent> = raw_events
        .into_iter()
        .take(ACTIVITY_LIMIT)
        .map(|(_, _, event)| event)
        .collect();

    Ok(CommunitySnapshot {
        me: own,
        profiles: public_profiles,
        activity,
    })
}

// ---------------------------------------------------------------------------
// API publique : lecture et mutations
// ---------------------------------------------------------------------------

/// Charge le snapshot du compte actif : profils projetés selon la
/// confidentialité, badges automatiques synchronisés et activité filtrée.
pub fn load(db: &Database) -> CoreResult<CommunitySnapshot> {
    let at = now();
    ensure_profiles(db, &at)?;
    let pseudo = active_pseudo(db)
        .ok_or_else(|| invalid("Profil communautaire introuvable. Recharge la page."))?;
    let mut me = get_profile_by_account(&db.conn, &pseudo)?
        .ok_or_else(|| invalid("Profil communautaire introuvable. Recharge la page."))?;
    db.conn.execute(
        "UPDATE community_profiles SET last_seen_at = ?2 WHERE id = ?1",
        params![me.id, at],
    )?;
    me.last_seen_at = Some(at.clone());
    sync_auto_badges(&db.conn, &at)?;
    build_snapshot(&db.conn, &me, &at)
}

fn save_profile_row(conn: &Connection, profile: &ProfileRow) -> CoreResult<()> {
    conn.execute(
        "UPDATE community_profiles SET
            username = ?2, display_name = ?3, bio = ?4, avatar_url = ?5, banner_url = ?6,
            accent = ?7, socials_json = ?8, privacy_json = ?9, hide_status = ?10, updated_at = ?11
         WHERE id = ?1",
        params![
            profile.id,
            profile.username,
            profile.display_name,
            profile.bio,
            profile.avatar_url,
            profile.banner_url,
            profile.accent,
            profile.socials_json,
            profile.privacy_json,
            if profile.hide_status { 1 } else { 0 },
            profile.updated_at,
        ],
    )?;
    Ok(())
}

pub fn update_profile(db: &Database, patch: ProfilePatch) -> CoreResult<()> {
    let at = now();
    let mut me = active_me(db, &at)?;
    if let Some(display_name) = patch.display_name {
        let clean = display_name.trim().to_string();
        let length = clean.chars().count();
        if length < 1 {
            return Err(invalid("Le pseudo d’affichage ne peut pas être vide."));
        }
        if length > 48 {
            return Err(invalid(
                "Le pseudo d’affichage ne doit pas dépasser 48 caractères.",
            ));
        }
        me.display_name = clean;
    }
    if let Some(username) = patch.username {
        let clean = username.trim().to_lowercase();
        if clean.is_empty() {
            return Err(invalid("Choisis un pseudo unique."));
        }
        if !is_valid_username(&clean) {
            return Err(invalid(
                "Le pseudo unique doit contenir 2 à 24 caractères : lettres, chiffres, point, tiret ou underscore.",
            ));
        }
        let taken: Option<i64> = db
            .conn
            .query_row(
                "SELECT 1 FROM community_profiles WHERE username = ?1 COLLATE NOCASE AND id <> ?2",
                params![clean, me.id],
                |row| row.get(0),
            )
            .optional()?;
        if taken.is_some() {
            return Err(invalid("Ce pseudo unique est déjà utilisé."));
        }
        me.username = clean;
    }
    if let Some(bio) = patch.bio {
        if bio.chars().count() > 300 {
            return Err(invalid("La description ne doit pas dépasser 300 caractères."));
        }
        me.bio = bio.trim().to_string();
    }
    if let Some(avatar_url) = patch.avatar_url {
        if avatar_url.is_empty() {
            me.avatar_url = None;
        } else {
            validate_image_data_url(&avatar_url, "avatar")?;
            me.avatar_url = Some(avatar_url);
        }
    }
    if let Some(banner_url) = patch.banner_url {
        if banner_url.is_empty() {
            me.banner_url = None;
        } else {
            validate_image_data_url(&banner_url, "banner")?;
            me.banner_url = Some(banner_url);
        }
    }
    if let Some(accent) = patch.accent {
        me.accent = validate_accent(&accent)?;
    }
    if let Some(socials) = patch.socials {
        let cleaned = validate_socials(&socials)?;
        me.socials_json = serde_json::to_string(&cleaned)?;
    }
    if let Some(privacy_patch) = patch.privacy {
        let mut privacy = me.privacy();
        let entries = [
            (privacy_patch.library, &mut privacy.library),
            (privacy_patch.activity, &mut privacy.activity),
            (privacy_patch.badges, &mut privacy.badges),
            (privacy_patch.playtime, &mut privacy.playtime),
            (privacy_patch.friends, &mut privacy.friends),
        ];
        for (incoming, target) in entries {
            if let Some(value) = incoming {
                if !is_valid_visibility(&value) {
                    return Err(invalid("Valeur de confidentialité invalide."));
                }
                *target = value;
            }
        }
        me.privacy_json = serde_json::to_string(&privacy)?;
    }
    if let Some(hide_status) = patch.hide_status {
        me.hide_status = hide_status;
    }
    me.updated_at = at;
    save_profile_row(&db.conn, &me)
}

fn clean_game_ids(game_ids: &[String]) -> Vec<String> {
    let mut seen = HashSet::new();
    let mut result = Vec::new();
    for raw in game_ids {
        let clean = raw.trim();
        if clean.is_empty() || clean.chars().count() > 128 {
            continue;
        }
        if seen.insert(clean.to_string()) {
            result.push(clean.to_string());
        }
    }
    result
}

pub fn set_library(db: &Database, game_ids: Vec<String>) -> CoreResult<()> {
    let at = now();
    let me = active_me(db, &at)?;
    let next = clean_game_ids(&game_ids);
    if next.len() > 5000 {
        return Err(invalid(
            "La bibliothèque de profil est limitée à 5000 jeux.",
        ));
    }
    let previous: HashSet<String> = profile_library(&db.conn, &me.id)?.into_iter().collect();
    let next_set: HashSet<&String> = next.iter().collect();
    let tx = db.conn.unchecked_transaction()?;
    tx.execute(
        "DELETE FROM community_games WHERE profile_id = ?1",
        params![me.id],
    )?;
    for game_id in &next {
        tx.execute(
            "INSERT INTO community_games (profile_id, game_id, added_at) VALUES (?1, ?2, ?3)",
            params![me.id, game_id, at],
        )?;
    }
    let favorites = profile_favorites(&tx, &me.id)?;
    for favorite in favorites {
        if !next_set.contains(&favorite) {
            tx.execute(
                "DELETE FROM community_favorites WHERE profile_id = ?1 AND game_id = ?2",
                params![me.id, favorite],
            )?;
        }
    }
    for game_id in &next {
        if !previous.contains(game_id) {
            add_activity(
                &tx,
                &me.id,
                "game_added",
                "a ajouté un jeu à sa bibliothèque",
                Some(game_id),
                &at,
            )?;
        }
    }
    tx.execute(
        "UPDATE community_profiles SET updated_at = ?2 WHERE id = ?1",
        params![me.id, at],
    )?;
    tx.commit()?;
    Ok(())
}

pub fn set_favorites(db: &Database, game_ids: Vec<String>) -> CoreResult<()> {
    let at = now();
    let me = active_me(db, &at)?;
    let library: HashSet<String> = profile_library(&db.conn, &me.id)?.into_iter().collect();
    let next: Vec<String> = clean_game_ids(&game_ids)
        .into_iter()
        .filter(|id| library.contains(id))
        .collect();
    if next.len() > 12 {
        return Err(invalid("12 jeux favoris au maximum."));
    }
    let tx = db.conn.unchecked_transaction()?;
    tx.execute(
        "DELETE FROM community_favorites WHERE profile_id = ?1",
        params![me.id],
    )?;
    for game_id in &next {
        tx.execute(
            "INSERT INTO community_favorites (profile_id, game_id, added_at) VALUES (?1, ?2, ?3)",
            params![me.id, game_id, at],
        )?;
    }
    tx.execute(
        "UPDATE community_profiles SET updated_at = ?2 WHERE id = ?1",
        params![me.id, at],
    )?;
    tx.commit()?;
    Ok(())
}

pub fn set_featured_badges(db: &Database, badge_ids: Vec<String>) -> CoreResult<()> {
    let at = now();
    let me = active_me(db, &at)?;
    let mut seen = HashSet::new();
    let mut next = Vec::new();
    for badge_id in badge_ids {
        if seen.insert(badge_id.clone()) {
            next.push(badge_id);
        }
    }
    if next.len() > 6 {
        return Err(invalid("6 badges mis en avant au maximum."));
    }
    let awards = load_awards(&db.conn, &me.id, true)?;
    for badge_id in &next {
        let valid = is_known_badge(badge_id)
            && awards
                .iter()
                .any(|award| &award.badge_id == badge_id && !award.hidden);
        if !valid {
            return Err(invalid(
                "Sélectionne uniquement des badges obtenus et visibles.",
            ));
        }
    }
    let tx = db.conn.unchecked_transaction()?;
    tx.execute(
        "DELETE FROM community_featured WHERE profile_id = ?1",
        params![me.id],
    )?;
    for (position, badge_id) in next.iter().enumerate() {
        tx.execute(
            "INSERT INTO community_featured (profile_id, badge_id, position) VALUES (?1, ?2, ?3)",
            params![me.id, badge_id, position as i64],
        )?;
    }
    tx.execute(
        "UPDATE community_profiles SET updated_at = ?2 WHERE id = ?1",
        params![me.id, at],
    )?;
    tx.commit()?;
    Ok(())
}

pub fn set_badge_hidden(db: &Database, badge_id: &str, hidden: bool) -> CoreResult<()> {
    let at = now();
    let me = active_me(db, &at)?;
    let award: Option<(String, i64)> = db
        .conn
        .query_row(
            "SELECT id, hidden FROM community_badges WHERE profile_id = ?1 AND badge_id = ?2",
            params![me.id, badge_id],
            |row| Ok((row.get(0)?, row.get(1)?)),
        )
        .optional()?;
    let Some((award_id, current)) = award else {
        return Err(invalid("Badge introuvable sur ce profil."));
    };
    let effective = hidden || current != 0;
    db.conn.execute(
        "UPDATE community_badges SET hidden = ?2 WHERE id = ?1",
        params![award_id, if hidden { 1 } else { 0 }],
    )?;
    if effective {
        db.conn.execute(
            "DELETE FROM community_featured WHERE profile_id = ?1 AND badge_id = ?2",
            params![me.id, badge_id],
        )?;
    }
    db.conn.execute(
        "UPDATE community_profiles SET updated_at = ?2 WHERE id = ?1",
        params![me.id, at],
    )?;
    Ok(())
}

pub fn friend_request(db: &Database, target_id: &str) -> CoreResult<()> {
    let at = now();
    let me = active_me(db, &at)?;
    let Some(target) = get_profile_by_id(&db.conn, target_id)? else {
        return Err(invalid("Profil introuvable."));
    };
    if target.id == me.id {
        return Err(invalid("Tu ne peux pas t’ajouter toi-même."));
    }
    match friendship_status(&db.conn, &me.id, &target.id)? {
        "friends" => return Err(invalid("Vous êtes déjà amis.")),
        "outgoing" => return Err(invalid("Une demande est déjà en attente.")),
        "incoming" => {
            return Err(invalid(
                "Cette personne t’a déjà envoyé une demande : accepte-la.",
            ))
        }
        _ => {}
    }
    let id = format!("ami-{}", Uuid::new_v4());
    db.conn.execute(
        "INSERT INTO community_friendships (id, requester_id, addressee_id, status, created_at, responded_at)
         VALUES (?1, ?2, ?3, 'pending', ?4, NULL)",
        params![id, me.id, target.id, at],
    )?;
    Ok(())
}

pub fn friend_respond(db: &Database, profile_id: &str, accept: bool) -> CoreResult<()> {
    let at = now();
    let me = active_me(db, &at)?;
    let request_id: Option<String> = db
        .conn
        .query_row(
            "SELECT id FROM community_friendships
             WHERE status = 'pending' AND requester_id = ?1 AND addressee_id = ?2",
            params![profile_id, me.id],
            |row| row.get(0),
        )
        .optional()?;
    let Some(request_id) = request_id else {
        return Err(invalid("Aucune demande d’ami à traiter."));
    };
    if !accept {
        db.conn.execute(
            "DELETE FROM community_friendships WHERE id = ?1",
            params![request_id],
        )?;
        return Ok(());
    }
    let other = get_profile_by_id(&db.conn, profile_id)?;
    let other_username = other
        .as_ref()
        .map(|profile| profile.username.clone())
        .unwrap_or_else(|| "joueur".to_string());
    let tx = db.conn.unchecked_transaction()?;
    tx.execute(
        "UPDATE community_friendships SET status = 'accepted', responded_at = ?2 WHERE id = ?1",
        params![request_id, at],
    )?;
    add_activity(
        &tx,
        &me.id,
        "friend_added",
        &format!("est désormais ami avec @{other_username}"),
        Some(profile_id),
        &at,
    )?;
    add_activity(
        &tx,
        profile_id,
        "friend_added",
        &format!("est désormais ami avec @{}", me.username),
        Some(&me.id),
        &at,
    )?;
    tx.commit()?;
    Ok(())
}

pub fn friend_cancel(db: &Database, target_id: &str) -> CoreResult<()> {
    let at = now();
    let me = active_me(db, &at)?;
    let changed = db.conn.execute(
        "DELETE FROM community_friendships
         WHERE status = 'pending' AND requester_id = ?1 AND addressee_id = ?2",
        params![me.id, target_id],
    )?;
    if changed == 0 {
        return Err(invalid("Aucune demande à annuler."));
    }
    Ok(())
}

pub fn friend_remove(db: &Database, profile_id: &str) -> CoreResult<()> {
    let at = now();
    let me = active_me(db, &at)?;
    let changed = db.conn.execute(
        "DELETE FROM community_friendships
         WHERE status = 'accepted'
           AND ((requester_id = ?1 AND addressee_id = ?2)
             OR (requester_id = ?2 AND addressee_id = ?1))",
        params![me.id, profile_id],
    )?;
    if changed == 0 {
        return Err(invalid("Cette personne n’est pas dans tes amis."));
    }
    Ok(())
}

pub fn award_badge(db: &Database, profile_id: &str, badge_id: &str, note: &str) -> CoreResult<()> {
    let at = now();
    let me = active_me(db, &at)?;
    if !is_active_admin(db) {
        return Err(invalid(
            "Seul un administrateur autorisé peut attribuer un badge manuel.",
        ));
    }
    let Some(name) = manual_badge_name(badge_id) else {
        return Err(invalid("Ce badge ne peut pas être attribué manuellement."));
    };
    let Some(target) = get_profile_by_id(&db.conn, profile_id)? else {
        return Err(invalid("Profil introuvable."));
    };
    let clean_note = note.trim().to_string();
    if clean_note.chars().count() > 200 {
        return Err(invalid("La note ne doit pas dépasser 200 caractères."));
    }
    let existing: Option<i64> = db
        .conn
        .query_row(
            "SELECT 1 FROM community_badges WHERE profile_id = ?1 AND badge_id = ?2",
            params![target.id, badge_id],
            |row| row.get(0),
        )
        .optional()?;
    if existing.is_some() {
        return Err(invalid("Ce badge est déjà attribué à ce profil."));
    }
    let award_id = format!("badge-{}", Uuid::new_v4());
    let tx = db.conn.unchecked_transaction()?;
    tx.execute(
        "INSERT INTO community_badges (id, profile_id, badge_id, awarded_at, awarded_by, note, hidden)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, 0)",
        params![
            award_id,
            target.id,
            badge_id,
            at,
            me.username,
            if clean_note.is_empty() {
                None
            } else {
                Some(clean_note)
            }
        ],
    )?;
    add_activity(
        &tx,
        &target.id,
        "badge_earned",
        &format!("a reçu le badge « {name} »"),
        Some(badge_id),
        &at,
    )?;
    tx.commit()?;
    Ok(())
}

pub fn revoke_badge(db: &Database, profile_id: &str, badge_id: &str) -> CoreResult<()> {
    let at = now();
    let _me = active_me(db, &at)?;
    if !is_active_admin(db) {
        return Err(invalid(
            "Seul un administrateur autorisé peut retirer un badge manuel.",
        ));
    }
    let award_id: Option<String> = db
        .conn
        .query_row(
            "SELECT id FROM community_badges
             WHERE profile_id = ?1 AND badge_id = ?2 AND awarded_by IS NOT NULL",
            params![profile_id, badge_id],
            |row| row.get(0),
        )
        .optional()?;
    let Some(award_id) = award_id else {
        return Err(invalid(
            "Seuls les badges attribués manuellement peuvent être retirés.",
        ));
    };
    let tx = db.conn.unchecked_transaction()?;
    tx.execute(
        "DELETE FROM community_badges WHERE id = ?1",
        params![award_id],
    )?;
    tx.execute(
        "DELETE FROM community_featured WHERE profile_id = ?1 AND badge_id = ?2",
        params![profile_id, badge_id],
    )?;
    // Un badge révoqué ne doit plus laisser d'événement « badge obtenu » dans l'activité.
    tx.execute(
        "DELETE FROM community_activity
         WHERE profile_id = ?1 AND kind = 'badge_earned' AND target_id = ?2",
        params![profile_id, badge_id],
    )?;
    tx.commit()?;
    Ok(())
}
