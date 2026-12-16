use launcher_core::add::{add_game, inspect_launch_target};
use launcher_core::db::Database;
use launcher_core::error::CoreError;
use launcher_core::heuristics::{classify_dir, classify_file};
use launcher_core::launch::launch_game;
use launcher_core::models::{
    AddGameInput, LaunchKind, Platform, ScanOptions, ScanSource, ScanStatus, SyncGame,
};
use launcher_core::palette::{extract_and_cache_palette, extract_palette_from_path, sha256_bytes};
use launcher_core::scan::{scan, scan_batched};
use launcher_core::sync::{apply_remote_game, build_sync_payload};
use serde_json::json;
use std::fs;
use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use tempfile::tempdir;

#[cfg(unix)]
fn make_executable(path: &Path) {
    use std::os::unix::fs::PermissionsExt;
    let mut permissions = fs::metadata(path).unwrap().permissions();
    permissions.set_mode(0o755);
    fs::set_permissions(path, permissions).unwrap();
}

fn write_desktop(path: &Path, name: &str, exec: &str) {
    fs::write(
        path,
        format!(
            "[Desktop Entry]\nType=Application\nName={name}\nExec={exec}\nPath=/tmp\nCategories=Game;\n"
        ),
    )
    .unwrap();
}

#[test]
fn database_migrates_and_device_id_is_stable() {
    let db = Database::open_in_memory().unwrap();
    let first = db.device_id().unwrap();
    let second = db.device_id().unwrap();
    assert_eq!(first, second);
    assert!(!first.is_empty());

    db.set_setting("theme", &json!({ "id": "silver-mist" }))
        .unwrap();
    assert_eq!(
        db.get_setting("theme").unwrap().unwrap()["id"],
        "silver-mist"
    );
}

#[cfg(unix)]
#[test]
fn adds_executable_detects_duplicate_and_launches() {
    // Exécutable créé par le test : le nom du binaire système varie selon
    // l'image (par exemple /bin/true vers /usr/bin/gnutrue).
    let dir = tempdir().unwrap();
    let path = dir.path().join("demo-game");
    fs::write(&path, "#!/bin/sh\nexit 0\n").unwrap();
    make_executable(&path);
    let mut db = Database::open_in_memory().unwrap();
    let added = add_game(&mut db, AddGameInput::new(path.clone())).unwrap();
    assert_eq!(added.game.title, "demo-game");
    assert_eq!(added.game.platform, Platform::current());
    assert_eq!(db.list_games().unwrap().len(), 1);

    let duplicate = add_game(&mut db, AddGameInput::new(path));
    assert!(matches!(duplicate, Err(CoreError::Duplicate { .. })));

    let denied = launch_game(&mut db, &added.game.id, false, false);
    assert!(matches!(denied, Err(CoreError::FirstLaunchNotConfirmed)));

    let launched = launch_game(&mut db, &added.game.id, true, false).unwrap();
    assert!(launched.pid > 0);
    assert!(launched.command.contains("demo-game"));
}

#[cfg(unix)]
#[test]
fn desktop_entry_is_parsed_added_and_launched() {
    let dir = tempdir().unwrap();
    let desktop = dir.path().join("Test.desktop");
    write_desktop(&desktop, "Test Game", "/bin/true %U");

    let info = inspect_launch_target(&desktop).unwrap();
    assert_eq!(info.kind, LaunchKind::DesktopEntry);
    assert_eq!(info.title, "Test Game");
    assert!(info.args.is_empty());
    assert!(info.stable_key.starts_with("desktop:test-game"));

    let mut db = Database::open_in_memory().unwrap();
    let added = add_game(&mut db, AddGameInput::new(desktop)).unwrap();
    let launched = launch_game(&mut db, &added.game.id, true, false).unwrap();
    assert!(launched.pid > 0);
}

#[test]
fn rejects_shell_wrapper_desktop_entries() {
    let dir = tempdir().unwrap();
    let desktop = dir.path().join("Danger.desktop");
    write_desktop(&desktop, "Danger", "sh -c \"touch /tmp/pwned\"");

    let result = inspect_launch_target(&desktop);
    assert!(matches!(result, Err(CoreError::InvalidTarget(_))));
}

#[test]
fn scan_finds_games_and_applies_exclusions() {
    let dir = tempdir().unwrap();
    let root = dir.path().join("root");
    let steam_dir = root.join("steamapps");
    let games_dir = root.join("Games");
    let modules_dir = root.join("node_modules");
    fs::create_dir_all(&steam_dir).unwrap();
    fs::create_dir_all(&games_dir).unwrap();
    fs::create_dir_all(&modules_dir).unwrap();

    fs::write(
        steam_dir.join("appmanifest_440.acf"),
        "\"AppState\"\n{\n \"appid\" \"440\"\n \"name\" \"Team Fortress 2\"\n}\n",
    )
    .unwrap();
    write_desktop(&games_dir.join("MyGame.desktop"), "My Game", "/bin/true");
    write_desktop(
        &modules_dir.join("Skipped.desktop"),
        "Skipped Game",
        "/bin/true",
    );
    fs::write(root.join("readme.txt"), "not a game").unwrap();

    let mut db = Database::open_in_memory().unwrap();
    let mut options = ScanOptions::for_roots(vec![root]);
    options.progress_every = 1;
    let mut events = 0;
    let summary = scan(&mut db, &options, |_| events += 1).unwrap();
    assert!(summary.candidates >= 2, "summary={summary:?}");
    assert!(events > 0);

    let results = db.list_scan_results(None).unwrap();
    assert!(results.iter().any(|item| item.stable_key == "steam:440"));
    assert!(results
        .iter()
        .any(|item| item.stable_key.contains("my-game")));
    assert!(!results
        .iter()
        .any(|item| item.title.eq_ignore_ascii_case("Skipped Game")));
}

#[test]
fn scan_respects_user_exclusions_and_never_modifies_files() {
    let dir = tempdir().unwrap();
    let root = dir.path().join("root");
    let public_games = root.join("Games");
    let private_dir = root.join("Private");
    fs::create_dir_all(&public_games).unwrap();
    fs::create_dir_all(&private_dir).unwrap();
    let kept = public_games.join("Visible.desktop");
    let hidden = private_dir.join("Hidden.desktop");
    write_desktop(&kept, "Visible Game", "/bin/true");
    write_desktop(&hidden, "Hidden Game", "/bin/true");
    let kept_before = fs::read(&kept).unwrap();
    let hidden_before = fs::read(&hidden).unwrap();

    let mut options = ScanOptions::for_roots(vec![root]);
    options.progress_every = 0;
    // Les exclusions par défaut restent présentes (node_modules, etc.).
    assert!(options
        .exclusions
        .iter()
        .any(|item| item.eq_ignore_ascii_case("node_modules")));
    options
        .exclusions
        .push(private_dir.to_string_lossy().to_string());

    let mut db = Database::open_in_memory().unwrap();
    let summary = scan(&mut db, &options, |_| {}).unwrap();
    assert_eq!(summary.errors, 0);
    let results = db.list_scan_results(None).unwrap();
    assert!(results
        .iter()
        .any(|item| item.title.eq_ignore_ascii_case("Visible Game")));
    assert!(!results
        .iter()
        .any(|item| item.title.eq_ignore_ascii_case("Hidden Game")));

    // Le scan est strictement en lecture seule sur les fichiers analysés.
    assert_eq!(fs::read(&kept).unwrap(), kept_before);
    assert_eq!(fs::read(&hidden).unwrap(), hidden_before);
}

#[test]
fn scan_batched_flushes_bounded_batches_and_persists_them() {
    let dir = tempdir().unwrap();
    let root = dir.path().join("root");
    fs::create_dir_all(&root).unwrap();
    for index in 0..5 {
        write_desktop(
            &root.join(format!("Batch{index}.desktop")),
            &format!("Batch Game {index}"),
            "/bin/true",
        );
    }

    let mut options = ScanOptions::for_roots(vec![root]);
    options.batch_size = 2;
    options.progress_every = 1;
    let mut batches: Vec<Vec<launcher_core::ScanCandidate>> = Vec::new();
    let summary = scan_batched(&options, |_| {}, |batch| {
        batches.push(batch);
        Ok(())
    })
    .unwrap();

    assert_eq!(summary.candidates, 5);
    assert!(batches.len() >= 3, "batches={}", batches.len());
    assert!(batches.iter().all(|batch| !batch.is_empty() && batch.len() <= 2));
    assert_eq!(
        batches.iter().map(Vec::len).sum::<usize>(),
        summary.candidates as usize
    );

    let mut db = Database::open_in_memory().unwrap();
    for batch in &batches {
        db.upsert_scan_candidates(batch).unwrap();
    }
    let stored = db.list_scan_results(None).unwrap();
    assert_eq!(stored.len(), 5);
    let key = stored[0].stable_key.clone();
    db.ignore(&key, "Batch Game 0").unwrap();
    db.upsert_scan_candidates(&batches.concat()).unwrap();
    let after = db.get_scan_result(&key).unwrap().unwrap();
    assert_eq!(after.status, ScanStatus::Ignored);
    assert!(db.get_scan_result("absent").unwrap().is_none());
}

#[test]
fn stable_keys_survive_different_paths_and_bans_persist() {
    let dir = tempdir().unwrap();
    let first_dir = dir.path().join("first");
    let second_dir = dir.path().join("second");
    fs::create_dir_all(&first_dir).unwrap();
    fs::create_dir_all(&second_dir).unwrap();
    let first = first_dir.join("Shared.desktop");
    let second = second_dir.join("Shared.desktop");
    write_desktop(&first, "Shared Game", "/bin/true");
    write_desktop(&second, "Shared Game", "/bin/true");

    let first_info = inspect_launch_target(&first).unwrap();
    let second_info = inspect_launch_target(&second).unwrap();
    assert_eq!(first_info.stable_key, second_info.stable_key);

    let mut db = Database::open_in_memory().unwrap();
    add_game(&mut db, AddGameInput::new(first.clone())).unwrap();
    let duplicate = add_game(&mut db, AddGameInput::new(second.clone()));
    assert!(matches!(duplicate, Err(CoreError::Duplicate { .. })));

    db.ban(&first_info.stable_key, "Shared Game", Some("test"))
        .unwrap();

    let mut options = ScanOptions::for_roots(vec![dir.path().to_path_buf()]);
    options.progress_every = 1;
    scan(&mut db, &options, |_| {}).unwrap();

    let results = db.list_scan_results(None).unwrap();
    assert!(results
        .iter()
        .any(|item| item.stable_key == first_info.stable_key && item.status == ScanStatus::Banned));
    assert_eq!(db.list_bans().unwrap().len(), 1);

    db.unban(&first_info.stable_key).unwrap();
    let results = db.list_scan_results(None).unwrap();
    assert!(results
        .iter()
        .any(|item| item.stable_key == first_info.stable_key && item.status == ScanStatus::Known));
}

#[test]
fn scan_can_be_cancelled() {
    let dir = tempdir().unwrap();
    let root = dir.path().join("root");
    fs::create_dir_all(&root).unwrap();
    for index in 0..4 {
        write_desktop(
            &root.join(format!("Game{index}.desktop")),
            &format!("Game {index}"),
            "/bin/true",
        );
    }

    let mut db = Database::open_in_memory().unwrap();
    let cancel = Arc::new(AtomicBool::new(false));
    let mut options = ScanOptions::for_roots(vec![root]);
    options.progress_every = 1;
    options.cancel = cancel.clone();

    let summary = scan(&mut db, &options, |_| {
        cancel.store(true, Ordering::SeqCst);
    })
    .unwrap();
    assert!(summary.cancelled);
}

#[test]
fn palette_extracts_dominant_colors_and_caches() {
    let dir = tempdir().unwrap();
    let path = dir.path().join("cover.png");
    let mut image = image::RgbImage::new(64, 64);
    for (x, _y, pixel) in image.enumerate_pixels_mut() {
        *pixel = if x < 32 {
            image::Rgb([230, 20, 20])
        } else {
            image::Rgb([20, 20, 230])
        };
    }
    image.save(&path).unwrap();

    let palette = extract_palette_from_path(&path, 2).unwrap();
    assert!(palette.colors.len() >= 2);
    assert!(palette
        .colors
        .iter()
        .any(|color| color[0] > 180 && color[1] < 80 && color[2] < 80));
    assert!(palette
        .colors
        .iter()
        .any(|color| color[2] > 180 && color[0] < 80 && color[1] < 80));

    let bytes = fs::read(&path).unwrap();
    let cache_key = format!("{}:2", sha256_bytes(&bytes));
    let db = Database::open_in_memory().unwrap();
    extract_and_cache_palette(&db, &path, 2).unwrap();
    assert!(db.get_cached_palette(&cache_key).unwrap().is_some());
}

#[test]
fn classifies_unity_engine_and_macos_bundle() {
    let dir = tempdir().unwrap();
    let unity = dir.path().join("UnityGame");
    fs::create_dir_all(&unity).unwrap();
    fs::write(unity.join("UnityPlayer.dll"), b"unity").unwrap();
    let exe = unity.join("game.exe");
    fs::write(&exe, b"exe").unwrap();
    let metadata = fs::metadata(&exe).unwrap();
    let candidate = classify_file(&exe, &metadata).unwrap();
    assert_eq!(candidate.source, ScanSource::Unity);

    let app = dir.path().join("Foo.app");
    let contents = app.join("Contents");
    fs::create_dir_all(&contents).unwrap();
    fs::write(
        contents.join("Info.plist"),
        "<plist><dict><key>CFBundleName</key><string>Foo</string>\
         <key>CFBundleIdentifier</key><string>com.example.foo</string></dict></plist>",
    )
    .unwrap();
    let bundle = classify_dir(&app).unwrap();
    assert_eq!(bundle.title, "Foo");
    assert_eq!(bundle.stable_key, "macos:com-example-foo");
}

#[cfg(unix)]
#[test]
fn add_enqueues_a_path_free_outbox_entry() {
    let mut db = Database::open_in_memory().unwrap();
    add_game(&mut db, AddGameInput::new("/bin/true")).unwrap();
    let pending = db.pending_outbox(10).unwrap();
    assert_eq!(pending.len(), 1);
    let serialized = serde_json::to_string(&pending[0].payload).unwrap();
    assert!(!serialized.contains("/bin/true"));
    db.mark_outbox_sent(&pending[0].id).unwrap();
    assert!(db.pending_outbox(10).unwrap().is_empty());
}

#[cfg(unix)]
#[test]
fn sync_payload_excludes_paths_and_remote_games_have_no_launch_target() {
    let dir = tempdir().unwrap();
    let path = dir.path().join("local-game");
    fs::write(&path, "#!/bin/sh\nexit 0\n").unwrap();
    make_executable(&path);

    let mut db = Database::open_in_memory().unwrap();
    add_game(&mut db, AddGameInput::new(path)).unwrap();
    let payload = build_sync_payload(&db).unwrap();
    let serialized = serde_json::to_string(&payload).unwrap();
    assert!(!serialized.contains(dir.path().to_str().unwrap()));
    assert!(!serialized.contains("\"args\""));
    assert!(!serialized.contains("\"workdir\""));
    assert!(serialized.contains("local-game"));

    let remote = SyncGame {
        id: "remote-game".to_string(),
        title: "Remote Game".to_string(),
        platform: Platform::Linux,
        device_id: "other-device".to_string(),
        favorite: false,
        playtime_seconds: 42,
        updated_at: "2026-01-01T00:00:00Z".to_string(),
        deleted_at: None,
        cover_thumb_url: None,
    };
    apply_remote_game(&mut db, &remote).unwrap();
    assert!(db
        .list_games()
        .unwrap()
        .iter()
        .any(|game| game.id == "remote-game"));
    assert!(db.get_launch_target("remote-game").is_err());
}

#[cfg(unix)]
#[test]
fn deleting_a_game_keeps_a_sync_tombstone() {
    let dir = tempdir().unwrap();
    let path = dir.path().join("delete-me");
    fs::write(&path, "#!/bin/sh\nexit 0\n").unwrap();
    make_executable(&path);

    let mut db = Database::open_in_memory().unwrap();
    let added = add_game(&mut db, AddGameInput::new(path)).unwrap();
    db.delete_game(&added.game.id).unwrap();
    assert!(db.list_games().unwrap().is_empty());

    let payload = build_sync_payload(&db).unwrap();
    let tombstone = payload
        .games
        .iter()
        .find(|game| game.id == added.game.id)
        .unwrap();
    assert!(tombstone.deleted_at.is_some());
}
