use crate::db::Database;
use crate::error::CoreResult;
use crate::models::{CurationSnapshot, Game, SyncGame, SyncPayload};

pub fn sync_game_from(game: &Game) -> SyncGame {
    let cover_thumb_url = game
        .metadata
        .get("cover_thumb_url")
        .and_then(|value| value.as_str())
        .map(str::to_string);
    SyncGame {
        id: game.id.clone(),
        title: game.title.clone(),
        platform: game.platform,
        device_id: game.device_id.clone(),
        favorite: game.favorite,
        playtime_seconds: game.playtime_seconds,
        updated_at: game.updated_at.clone(),
        deleted_at: game.deleted_at.clone(),
        cover_thumb_url,
    }
}

pub fn enqueue_game_upsert(db: &Database, game: &Game) -> CoreResult<String> {
    let payload = serde_json::to_value(sync_game_from(game))?;
    db.enqueue_outbox("game", &game.id, "upsert", &payload)
}

pub fn enqueue_game_delete(db: &Database, game: &Game) -> CoreResult<String> {
    let payload = serde_json::to_value(sync_game_from(game))?;
    db.enqueue_outbox("game", &game.id, "delete", &payload)
}

pub fn build_sync_payload(db: &Database) -> CoreResult<SyncPayload> {
    db.sync_payload()
}

pub fn apply_remote_game(db: &mut Database, remote: &SyncGame) -> CoreResult<()> {
    db.apply_remote_game(remote)
}

pub fn curation_snapshot(db: &Database) -> CoreResult<CurationSnapshot> {
    db.curation_snapshot()
}
