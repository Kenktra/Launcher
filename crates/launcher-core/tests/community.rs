use launcher_core::community::{
    self, PrivacyPatch, ProfilePatch,
};
use launcher_core::error::CoreError;
use launcher_core::models::{Game, LaunchKind, LaunchTarget, Platform};
use launcher_core::Database;
use serde_json::{json, Value};

fn account(pseudo: &str, display: &str, created: &str, role: &str) -> Value {
    json!({
        "pseudo": pseudo,
        "displayName": display,
        "createdAt": created,
        "role": role
    })
}

fn seed_accounts(db: &Database, accounts: &[Value]) {
    db.set_setting("local_accounts", &json!(accounts)).unwrap();
}

fn login_as(db: &Database, pseudo: &str, display: &str, created: &str, role: &str) {
    db.set_setting(
        "local_profile",
        &json!({
            "pseudo": pseudo,
            "displayName": display,
            "createdAt": created,
            "role": role
        }),
    )
    .unwrap();
}

fn default_alice() -> Value {
    account("alice", "Alice", "2026-12-01T10:00:00Z", "player")
}

fn default_bob() -> Value {
    account("bob", "Bob", "2026-12-02T10:00:00Z", "player")
}

fn setup_two_accounts(db: &Database) {
    seed_accounts(db, &[default_alice(), default_bob()]);
    login_as(db, "alice", "Alice", "2026-12-01T10:00:00Z", "player");
}

fn insert_game(db: &mut Database, id: &str, playtime_seconds: i64, launched: bool) {
    let now = "2026-12-10T10:00:00Z";
    let game = Game {
        id: id.to_string(),
        title: format!("Jeu {id}"),
        platform: Platform::Linux,
        device_id: "appareil-test".to_string(),
        favorite: false,
        added_at: now.to_string(),
        updated_at: now.to_string(),
        deleted_at: None,
        last_launched_at: launched.then(|| "2026-12-12T10:00:00Z".to_string()),
        playtime_seconds,
        cover_id: None,
        fingerprint: None,
        metadata: json!({}),
    };
    let target = LaunchTarget {
        id: format!("cible-{id}"),
        game_id: id.to_string(),
        kind: LaunchKind::Executable,
        path: format!("/tmp/{id}.bin"),
        args: Vec::new(),
        workdir: None,
        fingerprint: None,
        created_at: now.to_string(),
    };
    db.insert_game(&game, &target).unwrap();
}

fn base64_encode(bytes: &[u8]) -> String {
    const TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::new();
    for chunk in bytes.chunks(3) {
        let b0 = chunk[0] as u32;
        let b1 = *chunk.get(1).unwrap_or(&0) as u32;
        let b2 = *chunk.get(2).unwrap_or(&0) as u32;
        let triple = (b0 << 16) | (b1 << 8) | b2;
        out.push(TABLE[((triple >> 18) & 0x3f) as usize] as char);
        out.push(TABLE[((triple >> 12) & 0x3f) as usize] as char);
        out.push(if chunk.len() > 1 {
            TABLE[((triple >> 6) & 0x3f) as usize] as char
        } else {
            '='
        });
        out.push(if chunk.len() > 2 {
            TABLE[(triple & 0x3f) as usize] as char
        } else {
            '='
        });
    }
    out
}

fn png_data_url(width: u32, height: u32) -> String {
    let image = image::RgbaImage::from_pixel(width, height, image::Rgba([110, 168, 255, 255]));
    let mut bytes = Vec::new();
    let mut cursor = std::io::Cursor::new(&mut bytes);
    image::DynamicImage::ImageRgba8(image)
        .write_to(&mut cursor, image::ImageFormat::Png)
        .unwrap();
    format!("data:image/png;base64,{}", base64_encode(&bytes))
}

fn patch_display(name: &str) -> ProfilePatch {
    ProfilePatch {
        display_name: Some(name.to_string()),
        ..Default::default()
    }
}

fn strings(values: &[&str]) -> Vec<String> {
    values.iter().map(|value| value.to_string()).collect()
}

fn expect_invalid(result: Result<(), CoreError>, needle: &str) {
    match result {
        Err(CoreError::InvalidInput(message)) => {
            assert!(
                message.contains(needle),
                "message « {message} » ne contient pas « {needle} »"
            );
        }
        other => panic!("erreur attendue contenant « {needle} », obtenu {other:?}"),
    }
}

#[test]
fn migration_creates_community_tables_and_migrates_existing_library() {
    let mut db = Database::open_in_memory().unwrap();
    insert_game(&mut db, "jeu-existant", 3600, true);
    setup_two_accounts(&db);

    let snapshot = community::load(&db).unwrap();
    assert_eq!(snapshot.me.username, "alice");
    assert_eq!(snapshot.me.display_name, "Alice");
    assert_eq!(snapshot.me.created_at, "2026-12-01T10:00:00Z");
    assert_eq!(snapshot.me.library_game_ids, strings(&["jeu-existant"]));
    assert_eq!(snapshot.profiles.len(), 1);
    assert_eq!(snapshot.profiles[0].username, "bob");

    // Les données historiques restent intactes.
    let stored = db.get_setting("local_accounts").unwrap().unwrap();
    assert_eq!(stored.as_array().unwrap().len(), 2);
    assert_eq!(db.list_games().unwrap().len(), 1);

    // Sérialisation camelCase attendue par le frontend.
    let value = serde_json::to_value(&snapshot).unwrap();
    assert!(value["me"]["displayName"].is_string());
    assert!(value["me"]["libraryGameIds"].is_array());
    assert!(value["me"]["featuredBadgeIds"].is_array());
}

#[test]
fn accounts_migrate_with_stable_identity_and_roles() {
    let mut db = Database::open_in_memory().unwrap();
    insert_game(&mut db, "jeu-1", 0, false);
    seed_accounts(
        &db,
        &[
            account("Alice", "Alice A", "2026-11-01T10:00:00Z", "player"),
            account("bob", "Bob", "2026-11-02T10:00:00Z", "super-admin"),
        ],
    );
    login_as(&db, "alice", "Alice A", "2026-11-01T10:00:00Z", "player");

    let first = community::load(&db).unwrap();
    let alice_id = first.me.id.clone();

    community::update_profile(
        &db,
        ProfilePatch {
            username: Some("Alice.New".to_string()),
            ..Default::default()
        },
    )
    .unwrap();
    let second = community::load(&db).unwrap();
    assert_eq!(second.me.id, alice_id);
    assert_eq!(second.me.username, "alice.new");

    login_as(&db, "bob", "Bob", "2026-07-01T10:00:00Z", "super-admin");
    let bob = community::load(&db).unwrap();
    assert_eq!(bob.me.role, "super-admin");
    assert_eq!(bob.me.username, "bob");
    assert!(bob.me.library_game_ids.contains(&"jeu-1".to_string()));
}

#[test]
fn username_is_unique_but_display_name_is_free() {
    let db = Database::open_in_memory().unwrap();
    setup_two_accounts(&db);
    community::load(&db).unwrap();

    expect_invalid(
        community::update_profile(
            &db,
            ProfilePatch {
                username: Some("BOB".to_string()),
                ..Default::default()
            },
        ),
        "déjà utilisé",
    );
    expect_invalid(
        community::update_profile(
            &db,
            ProfilePatch {
                username: Some("a b".to_string()),
                ..Default::default()
            },
        ),
        "2 à 24 caractères",
    );

    // Le pseudo d'affichage peut être identique à celui d'un autre joueur.
    community::update_profile(&db, patch_display("Bob")).unwrap();
    let snapshot = community::load(&db).unwrap();
    assert_eq!(snapshot.me.display_name, "Bob");
    assert_eq!(snapshot.me.username, "alice");
}

#[test]
fn avatar_and_banner_are_validated_replaced_and_removed() {
    let db = Database::open_in_memory().unwrap();
    setup_two_accounts(&db);
    community::load(&db).unwrap();

    let avatar = png_data_url(64, 64);
    let banner = png_data_url(120, 45);
    community::update_profile(
        &db,
        ProfilePatch {
            bio: Some("Joueur passionné de jeux indépendants.".to_string()),
            avatar_url: Some(avatar.clone()),
            banner_url: Some(banner.clone()),
            ..Default::default()
        },
    )
    .unwrap();
    let snapshot = community::load(&db).unwrap();
    assert_eq!(snapshot.me.avatar_url.as_deref(), Some(avatar.as_str()));
    assert_eq!(snapshot.me.banner_url.as_deref(), Some(banner.as_str()));
    let complete = snapshot
        .me
        .badges
        .iter()
        .find(|award| award.badge_id == "profil-complet")
        .expect("badge profil-complet");
    assert!(complete.awarded_by.is_none());
    assert!(!complete.awarded_at.is_empty());

    // Remplacement puis suppression.
    let second_avatar = png_data_url(32, 32);
    community::update_profile(
        &db,
        ProfilePatch {
            avatar_url: Some(second_avatar.clone()),
            ..Default::default()
        },
    )
    .unwrap();
    let snapshot = community::load(&db).unwrap();
    assert_eq!(snapshot.me.avatar_url.as_deref(), Some(second_avatar.as_str()));

    community::update_profile(
        &db,
        ProfilePatch {
            avatar_url: Some(String::new()),
            banner_url: Some(String::new()),
            ..Default::default()
        },
    )
    .unwrap();
    let snapshot = community::load(&db).unwrap();
    assert!(snapshot.me.avatar_url.is_none());
    assert!(snapshot.me.banner_url.is_none());
}

#[test]
fn image_validation_rejects_bad_format_size_and_dimensions() {
    let db = Database::open_in_memory().unwrap();
    setup_two_accounts(&db);
    community::load(&db).unwrap();

    expect_invalid(
        community::update_profile(
            &db,
            ProfilePatch {
                avatar_url: Some("data:image/gif;base64,AAAA".to_string()),
                ..Default::default()
            },
        ),
        "Format d’image refusé",
    );
    expect_invalid(
        community::update_profile(
            &db,
            ProfilePatch {
                avatar_url: Some("data:image/png;base64,!!!pas-du-base64".to_string()),
                ..Default::default()
            },
        ),
        "Format d’image refusé",
    );
    expect_invalid(
        community::update_profile(
            &db,
            ProfilePatch {
                avatar_url: Some(png_data_url(8, 8)),
                ..Default::default()
            },
        ),
        "Dimensions d’image refusées",
    );

    // Une image valide mais trop lourde pour un avatar (> 512 Kio).
    let big_bytes = vec![0u8; 600 * 1024];
    let too_big = format!("data:image/png;base64,{}", base64_encode(&big_bytes));
    expect_invalid(
        community::update_profile(
            &db,
            ProfilePatch {
                avatar_url: Some(too_big),
                ..Default::default()
            },
        ),
        "trop lourde",
    );

    let wrong_type = format!(
        "data:image/png;base64,{}",
        base64_encode(b"ceci n'est pas une image")
    );
    expect_invalid(
        community::update_profile(
            &db,
            ProfilePatch {
                avatar_url: Some(wrong_type),
                ..Default::default()
            },
        ),
        "illisible",
    );
}

#[test]
fn auto_badges_are_awarded_once_with_real_conditions() {
    let mut db = Database::open_in_memory().unwrap();
    for index in 0..5 {
        insert_game(
            &mut db,
            &format!("jeu-{index}"),
            7_200,
            index == 0,
        );
    }
    seed_accounts(
        &db,
        &[account("alice", "Alice", "2026-10-01T10:00:00Z", "player")],
    );
    login_as(&db, "alice", "Alice", "2026-10-01T10:00:00Z", "player");
    let first = community::load(&db).unwrap();
    let ids: Vec<&str> = first
        .me
        .badges
        .iter()
        .map(|award| award.badge_id.as_str())
        .collect();
    for expected in [
        "anciennete-30j",
        "premier-jeu",
        "premiere-partie",
        "heures-10",
    ] {
        assert!(ids.contains(&expected), "badge {expected} manquant : {ids:?}");
    }
    assert!(!ids.contains(&"heures-100"));

    community::set_favorites(
        &db,
        vec![
            "jeu-0".into(),
            "jeu-1".into(),
            "jeu-2".into(),
            "jeu-3".into(),
            "jeu-4".into(),
        ],
    )
    .unwrap();
    let second = community::load(&db).unwrap();
    let fav = second
        .me
        .badges
        .iter()
        .find(|award| award.badge_id == "favoris-5")
        .expect("badge favoris-5");
    assert!(fav.awarded_by.is_none());

    // Un second chargement ne crée pas de doublon et conserve la date.
    let third = community::load(&db).unwrap();
    let count_fav = third
        .me
        .badges
        .iter()
        .filter(|award| award.badge_id == "favoris-5")
        .count();
    assert_eq!(count_fav, 1);
    assert_eq!(
        third
            .me
            .badges
            .iter()
            .find(|award| award.badge_id == "favoris-5")
            .unwrap()
            .awarded_at,
        fav.awarded_at
    );
}

#[test]
fn manual_badges_require_an_authorized_administrator() {
    let db = Database::open_in_memory().unwrap();
    setup_two_accounts(&db);
    community::load(&db).unwrap();
    let bob_id = community::load(&db).unwrap().profiles[0].id.clone();

    expect_invalid(
        community::award_badge(&db, &bob_id, "fondateur", "Merci"),
        "administrateur autorisé",
    );

    // Promotion du compte actif en super administrateur local.
    seed_accounts(
        &db,
        &[
            account("alice", "Alice", "2026-12-01T10:00:00Z", "super-admin"),
            default_bob(),
        ],
    );
    community::load(&db).unwrap();
    expect_invalid(
        community::award_badge(&db, &bob_id, "premier-jeu", ""),
        "ne peut pas être attribué manuellement",
    );
    community::award_badge(&db, &bob_id, "fondateur", "Fondateur historique").unwrap();
    expect_invalid(
        community::award_badge(&db, &bob_id, "fondateur", ""),
        "déjà attribué",
    );

    login_as(&db, "bob", "Bob", "2026-12-02T10:00:00Z", "player");
    let bob = community::load(&db).unwrap();
    let founder = bob
        .me
        .badges
        .iter()
        .find(|award| award.badge_id == "fondateur")
        .expect("badge fondateur");
    assert_eq!(founder.awarded_by.as_deref(), Some("alice"));
    assert_eq!(founder.note.as_deref(), Some("Fondateur historique"));

    // Retrait : refusé pour un joueur, autorisé pour l'admin, et seulement
    // pour les badges attribués manuellement.
    expect_invalid(
        community::revoke_badge(&db, &bob_id, "fondateur"),
        "administrateur autorisé",
    );
    login_as(&db, "alice", "Alice", "2026-12-01T10:00:00Z", "super-admin");
    community::load(&db).unwrap();
    community::revoke_badge(&db, &bob_id, "fondateur").unwrap();
    expect_invalid(
        community::revoke_badge(&db, &bob_id, "premier-jeu"),
        "attribués manuellement",
    );
    login_as(&db, "bob", "Bob", "2026-12-02T10:00:00Z", "player");
    let bob = community::load(&db).unwrap();
    assert!(bob
        .me
        .badges
        .iter()
        .all(|award| award.badge_id != "fondateur"));
}

#[test]
fn friendship_requests_keep_relationships_across_username_change() {
    let db = Database::open_in_memory().unwrap();
    setup_two_accounts(&db);
    let alice_id = community::load(&db).unwrap().me.id.clone();
    let bob_id = community::load(&db).unwrap().profiles[0].id.clone();

    community::friend_request(&db, &bob_id).unwrap();
    expect_invalid(
        community::friend_request(&db, &bob_id),
        "déjà en attente",
    );
    let alice_view = community::load(&db).unwrap();
    assert_eq!(alice_view.profiles[0].friendship, "outgoing");

    login_as(&db, "bob", "Bob", "2026-12-02T10:00:00Z", "player");
    let bob_view = community::load(&db).unwrap();
    assert_eq!(bob_view.profiles[0].friendship, "incoming");
    community::friend_respond(&db, &alice_id, true).unwrap();
    let bob_view = community::load(&db).unwrap();
    assert_eq!(bob_view.profiles[0].friendship, "friends");
    assert_eq!(bob_view.me.stats.friends_count, 1);
    assert!(bob_view
        .me
        .badges
        .iter()
        .any(|award| award.badge_id == "premier-ami"));

    // Alice change de pseudo unique : l'amitié reste liée à l'identité.
    login_as(&db, "alice", "Alice", "2026-12-01T10:00:00Z", "player");
    community::update_profile(
        &db,
        ProfilePatch {
            username: Some("alice-renamed".to_string()),
            ..Default::default()
        },
    )
    .unwrap();
    let alice_view = community::load(&db).unwrap();
    assert_eq!(alice_view.me.id, alice_id);
    assert_eq!(alice_view.profiles[0].friendship, "friends");

    // Retrait et nouvelle demande.
    community::friend_remove(&db, &bob_id).unwrap();
    expect_invalid(
        community::friend_remove(&db, &bob_id),
        "pas dans tes amis",
    );
    community::friend_request(&db, &bob_id).unwrap();
    community::friend_cancel(&db, &bob_id).unwrap();
    expect_invalid(community::friend_cancel(&db, &bob_id), "Aucune demande");
    community::friend_request(&db, &bob_id).unwrap();

    login_as(&db, "bob", "Bob", "2026-12-02T10:00:00Z", "player");
    community::friend_respond(&db, &alice_id, false).unwrap();
    expect_invalid(
        community::friend_respond(&db, &alice_id, true),
        "Aucune demande",
    );
}

fn privacy_patch(field: &str, value: &str) -> ProfilePatch {
    let mut patch = ProfilePatch::default();
    let mut privacy = PrivacyPatch::default();
    match field {
        "library" => privacy.library = Some(value.to_string()),
        "activity" => privacy.activity = Some(value.to_string()),
        "badges" => privacy.badges = Some(value.to_string()),
        "playtime" => privacy.playtime = Some(value.to_string()),
        "friends" => privacy.friends = Some(value.to_string()),
        _ => panic!("champ inconnu"),
    }
    patch.privacy = Some(privacy);
    patch
}

#[test]
fn privacy_filters_library_badges_stats_status_and_activity() {
    let mut db = Database::open_in_memory().unwrap();
    insert_game(&mut db, "jeu-1", 3600, true);
    setup_two_accounts(&db);
    let bob_id = community::load(&db).unwrap().profiles[0].id.clone();
    let alice_id = community::load(&db).unwrap().me.id.clone();

    // Bob rend tout privé et masque son statut.
    login_as(&db, "bob", "Bob", "2026-12-02T10:00:00Z", "player");
    community::load(&db).unwrap();
    community::update_profile(
        &db,
        ProfilePatch {
            privacy: Some(PrivacyPatch {
                library: Some("private".to_string()),
                activity: Some("private".to_string()),
                badges: Some("private".to_string()),
                playtime: Some("private".to_string()),
                friends: Some("private".to_string()),
            }),
            hide_status: Some(true),
            ..Default::default()
        },
    )
    .unwrap();
    let bob = community::load(&db).unwrap();
    let hidden_badge = bob.me.badges.first().unwrap().badge_id.clone();
    community::set_badge_hidden(&db, &hidden_badge, true).unwrap();

    login_as(&db, "alice", "Alice", "2026-12-01T10:00:00Z", "player");
    let alice_view = community::load(&db).unwrap();
    let bob_public = alice_view
        .profiles
        .iter()
        .find(|profile| profile.id == bob_id)
        .unwrap();
    assert!(bob_public.library_game_ids.is_none());
    assert!(bob_public.favorite_game_ids.is_none());
    assert!(bob_public.badges.is_none());
    assert!(bob_public.stats.library_count.is_none());
    assert!(bob_public.stats.total_playtime_seconds.is_none());
    assert!(bob_public.stats.friends_count.is_none());
    assert!(bob_public.online.is_none());
    assert!(alice_view
        .activity
        .iter()
        .all(|event| event.profile_id == alice_id));

    // Amis uniquement : rien tant que l'amitié n'est pas acceptée.
    login_as(&db, "bob", "Bob", "2026-12-02T10:00:00Z", "player");
    community::update_profile(&db, privacy_patch("library", "friends")).unwrap();
    community::update_profile(&db, privacy_patch("badges", "friends")).unwrap();
    community::update_profile(&db, privacy_patch("playtime", "friends")).unwrap();
    community::set_badge_hidden(&db, &hidden_badge, false).unwrap();

    login_as(&db, "alice", "Alice", "2026-12-01T10:00:00Z", "player");
    let before_friend = community::load(&db).unwrap();
    let bob_before = before_friend
        .profiles
        .iter()
        .find(|profile| profile.id == bob_id)
        .unwrap();
    assert!(bob_before.library_game_ids.is_none());
    assert!(bob_before.badges.is_none());
    assert!(bob_before.stats.total_playtime_seconds.is_none());

    community::friend_request(&db, &bob_id).unwrap();
    login_as(&db, "bob", "Bob", "2026-12-02T10:00:00Z", "player");
    community::friend_respond(&db, &alice_id, true).unwrap();

    login_as(&db, "alice", "Alice", "2026-12-01T10:00:00Z", "player");
    let after_friend = community::load(&db).unwrap();
    let bob_after = after_friend
        .profiles
        .iter()
        .find(|profile| profile.id == bob_id)
        .unwrap();
    assert_eq!(bob_after.friendship, "friends");
    assert_eq!(
        bob_after.library_game_ids,
        Some(strings(&["jeu-1"]))
    );
    assert!(bob_after.badges.is_some());
    assert!(bob_after.stats.library_count.is_some());
    assert!(bob_after.stats.total_playtime_seconds.is_some());

    // Badge masqué : absent de la vue publique, présent dans sa propre vue.
    login_as(&db, "bob", "Bob", "2026-12-02T10:00:00Z", "player");
    let bob = community::load(&db).unwrap();
    let target_badge = bob.me.badges[0].badge_id.clone();
    community::set_badge_hidden(&db, &target_badge, true).unwrap();
    let bob = community::load(&db).unwrap();
    assert!(bob
        .me
        .badges
        .iter()
        .any(|award| award.badge_id == target_badge && award.hidden));

    login_as(&db, "alice", "Alice", "2026-12-01T10:00:00Z", "player");
    let alice_view = community::load(&db).unwrap();
    let bob_public = alice_view
        .profiles
        .iter()
        .find(|profile| profile.id == bob_id)
        .unwrap();
    assert!(bob_public
        .badges
        .as_ref()
        .unwrap()
        .iter()
        .all(|award| award.badge_id != target_badge));
}

#[test]
fn library_comparison_data_is_exact_and_favorites_stay_in_library() {
    let mut db = Database::open_in_memory().unwrap();
    insert_game(&mut db, "g1", 100, false);
    insert_game(&mut db, "g2", 200, false);
    insert_game(&mut db, "g3", 300, false);
    insert_game(&mut db, "g4", 400, false);
    seed_accounts(&db, &[default_alice(), default_bob()]);
    login_as(&db, "alice", "Alice", "2026-12-01T10:00:00Z", "player");
    let bob_id = community::load(&db).unwrap().profiles[0].id.clone();
    let alice_id = community::load(&db).unwrap().me.id.clone();

    community::set_library(
        &db,
        vec![
            "g1".into(),
            "g2".into(),
            "g3".into(),
            "g-extra".into(),
            "g2".into(),
        ],
    )
    .unwrap();
    community::set_favorites(&db, vec!["g1".into(), "g3".into(), "g4".into()]).unwrap();
    let alice = community::load(&db).unwrap();
    assert_eq!(
        alice.me.library_game_ids,
        strings(&["g-extra", "g1", "g2", "g3"])
    );
    assert_eq!(alice.me.favorite_game_ids, strings(&["g1", "g3"]));

    login_as(&db, "bob", "Bob", "2026-12-02T10:00:00Z", "player");
    community::load(&db).unwrap();
    community::set_library(&db, vec!["g2".into(), "g3".into(), "g4".into()]).unwrap();
    community::set_favorites(&db, vec!["g1".into(), "g3".into()]).unwrap();
    let bob = community::load(&db).unwrap();
    assert_eq!(bob.me.library_game_ids, strings(&["g2", "g3", "g4"]));
    // g1 n'est pas dans la bibliothèque de Bob : il est filtré.
    assert_eq!(bob.me.favorite_game_ids, strings(&["g3"]));

    community::friend_request(&db, &alice_id).unwrap();
    login_as(&db, "alice", "Alice", "2026-12-01T10:00:00Z", "player");
    community::friend_respond(&db, &bob_id, true).unwrap();
    let alice = community::load(&db).unwrap();
    let bob_public = alice
        .profiles
        .iter()
        .find(|profile| profile.id == bob_id)
        .unwrap();
    let bob_library = bob_public.library_game_ids.clone().unwrap();
    let alice_set: std::collections::HashSet<&String> = alice.me.library_game_ids.iter().collect();
    let shared: Vec<&String> = bob_library.iter().filter(|id| alice_set.contains(id)).collect();
    assert_eq!(shared, vec!["g2", "g3"]);
    let added: Vec<&str> = alice
        .activity
        .iter()
        .filter(|event| event.kind == "game_added" && event.profile_id == alice_id)
        .filter_map(|event| event.target_id.as_deref())
        .collect();
    assert_eq!(added, vec!["g-extra"]);
}

#[test]
fn featured_badges_must_be_earned_and_visible() {
    let mut db = Database::open_in_memory().unwrap();
    insert_game(&mut db, "g1", 0, false);
    seed_accounts(
        &db,
        &[account("alice", "Alice", "2026-12-01T10:00:00Z", "player")],
    );
    login_as(&db, "alice", "Alice", "2026-12-01T10:00:00Z", "player");
    let snapshot = community::load(&db).unwrap();
    let earned: Vec<String> = snapshot
        .me
        .badges
        .iter()
        .filter(|award| !award.hidden)
        .map(|award| award.badge_id.clone())
        .collect();
    assert!(!earned.is_empty());
    community::set_featured_badges(&db, vec![earned[0].clone(), earned[0].clone()]).unwrap();
    let snapshot = community::load(&db).unwrap();
    assert_eq!(snapshot.me.featured_badge_ids, vec![earned[0].clone()]);
    assert!(snapshot.me.badges.iter().any(|award| award.badge_id == earned[0] && award.featured));

    expect_invalid(
        community::set_featured_badges(&db, vec!["fondateur".to_string()]),
        "badges obtenus et visibles",
    );

    community::set_badge_hidden(&db, &earned[0], true).unwrap();
    let snapshot = community::load(&db).unwrap();
    assert!(snapshot.me.featured_badge_ids.is_empty());
    expect_invalid(
        community::set_featured_badges(&db, vec![earned[0].clone()]),
        "badges obtenus et visibles",
    );
}

#[test]
fn input_validation_rejects_invalid_profile_fields() {
    let db = Database::open_in_memory().unwrap();
    setup_two_accounts(&db);
    community::load(&db).unwrap();

    expect_invalid(
        community::update_profile(&db, patch_display("   ")),
        "ne peut pas être vide",
    );
    expect_invalid(
        community::update_profile(&db, patch_display(&"a".repeat(49))),
        "48 caractères",
    );
    expect_invalid(
        community::update_profile(
            &db,
            ProfilePatch {
                bio: Some("b".repeat(301)),
                ..Default::default()
            },
        ),
        "300 caractères",
    );
    expect_invalid(
        community::update_profile(
            &db,
            ProfilePatch {
                accent: Some("rouge".to_string()),
                ..Default::default()
            },
        ),
        "Couleur d’accent invalide",
    );
    expect_invalid(
        community::update_profile(
            &db,
            ProfilePatch {
                socials: Some(vec![community::SocialLink {
                    id: String::new(),
                    label: "Site".to_string(),
                    url: "javascript:alert(1)".to_string(),
                }]),
                ..Default::default()
            },
        ),
        "http:// ou https://",
    );
    expect_invalid(
        community::update_profile(&db, privacy_patch("library", "amis")),
        "confidentialité invalide",
    );

    // Les champs valides sont bien enregistrés.
    community::update_profile(
        &db,
        ProfilePatch {
            display_name: Some("Alice la joueuse".to_string()),
            bio: Some("  Bio valide  ".to_string()),
            accent: Some("#AABBCC".to_string()),
            socials: Some(vec![community::SocialLink {
                id: "site".to_string(),
                label: "Site".to_string(),
                url: "https://example.com/alice".to_string(),
            }]),
            ..Default::default()
        },
    )
    .unwrap();
    let snapshot = community::load(&db).unwrap();
    assert_eq!(snapshot.me.display_name, "Alice la joueuse");
    assert_eq!(snapshot.me.bio, "Bio valide");
    assert_eq!(snapshot.me.accent, "#aabbcc");
    assert_eq!(snapshot.me.socials.len(), 1);
    assert_eq!(snapshot.me.socials[0].url, "https://example.com/alice");
}

#[test]
fn public_profile_projection_never_leaks_account_pseudo_or_private_fields() {
    let mut db = Database::open_in_memory().unwrap();
    insert_game(&mut db, "g1", 10, false);
    setup_two_accounts(&db);
    let alice = community::load(&db).unwrap();
    let json = serde_json::to_value(&alice).unwrap();
    assert!(json["me"]["accountPseudo"].is_null());
    assert!(json["profiles"][0].get("accountPseudo").is_none());
    assert!(json["profiles"][0]["libraryGameIds"].is_array());
    assert!(json["profiles"][0]["friendship"].is_string());
    assert!(json["profiles"][0]["online"].is_null() || json["profiles"][0]["online"].is_boolean());
}

#[test]
fn activity_never_leaks_private_library_or_hidden_and_revoked_badges() {
    let mut db = Database::open_in_memory().unwrap();
    insert_game(&mut db, "jeu-1", 3600, true);
    setup_two_accounts(&db);
    let initial = community::load(&db).unwrap();
    let alice_id = initial.me.id.clone();
    let bob_id = initial
        .profiles
        .iter()
        .find(|profile| profile.username == "bob")
        .unwrap()
        .id
        .clone();

    // Bob garde une activité publique mais rend sa bibliothèque privée.
    login_as(&db, "bob", "Bob", "2026-12-02T10:00:00Z", "player");
    community::load(&db).unwrap();
    community::update_profile(
        &db,
        ProfilePatch {
            privacy: Some(PrivacyPatch {
                library: Some("private".to_string()),
                activity: Some("public".to_string()),
                ..Default::default()
            }),
            ..Default::default()
        },
    )
    .unwrap();
    community::set_library(&db, strings(&["jeu-1", "jeu-secret"])).unwrap();
    let bob_own = community::load(&db).unwrap();
    assert!(bob_own
        .me
        .badges
        .iter()
        .any(|award| award.badge_id == "premier-jeu"));

    // Alice voit l'activité publique de Bob, mais aucun ajout de jeu.
    login_as(&db, "alice", "Alice", "2026-12-01T10:00:00Z", "player");
    let alice_view = community::load(&db).unwrap();
    let bob_events: Vec<_> = alice_view
        .activity
        .iter()
        .filter(|event| event.profile_id == bob_id)
        .collect();
    assert!(bob_events.iter().any(|event| event.kind == "profile_created"));
    assert!(bob_events.iter().all(|event| event.kind != "game_added"));
    assert!(!serde_json::to_string(&alice_view.activity)
        .unwrap()
        .contains("jeu-secret"));

    // Badge masqué : son événement disparaît pour Alice comme pour Bob.
    login_as(&db, "bob", "Bob", "2026-12-02T10:00:00Z", "player");
    community::set_badge_hidden(&db, "premier-jeu", true).unwrap();
    let bob_hidden = community::load(&db).unwrap();
    assert!(bob_hidden.activity.iter().all(|event| {
        !(event.kind == "badge_earned" && event.target_id.as_deref() == Some("premier-jeu"))
    }));
    login_as(&db, "alice", "Alice", "2026-12-01T10:00:00Z", "player");
    let alice_view = community::load(&db).unwrap();
    assert!(alice_view.activity.iter().all(|event| {
        !(event.profile_id == bob_id
            && event.kind == "badge_earned"
            && event.target_id.as_deref() == Some("premier-jeu"))
    }));
    assert!(alice_view.activity.iter().any(|event| {
        event.profile_id == bob_id
            && event.kind == "badge_earned"
            && event.target_id.as_deref() == Some("premiere-partie")
    }));

    // Badges privés : plus aucun événement de badge pour Alice.
    login_as(&db, "bob", "Bob", "2026-12-02T10:00:00Z", "player");
    community::update_profile(&db, privacy_patch("badges", "private")).unwrap();
    login_as(&db, "alice", "Alice", "2026-12-01T10:00:00Z", "player");
    let alice_view = community::load(&db).unwrap();
    assert!(alice_view
        .activity
        .iter()
        .filter(|event| event.profile_id == bob_id)
        .all(|event| event.kind != "badge_earned"));

    // Bibliothèque « amis uniquement » : ajouts masqués aux inconnus, visibles entre amis.
    login_as(&db, "bob", "Bob", "2026-12-02T10:00:00Z", "player");
    community::update_profile(&db, privacy_patch("badges", "public")).unwrap();
    community::update_profile(&db, privacy_patch("library", "friends")).unwrap();
    login_as(&db, "alice", "Alice", "2026-12-01T10:00:00Z", "player");
    let alice_view = community::load(&db).unwrap();
    assert!(alice_view
        .activity
        .iter()
        .filter(|event| event.profile_id == bob_id)
        .all(|event| event.kind != "game_added"));
    community::friend_request(&db, &bob_id).unwrap();
    login_as(&db, "bob", "Bob", "2026-12-02T10:00:00Z", "player");
    community::friend_respond(&db, &alice_id, true).unwrap();
    login_as(&db, "alice", "Alice", "2026-12-01T10:00:00Z", "player");
    let alice_view = community::load(&db).unwrap();
    assert!(alice_view.activity.iter().any(|event| {
        event.profile_id == bob_id
            && event.kind == "game_added"
            && event.target_id.as_deref() == Some("jeu-secret")
    }));

    // Badge manuel attribué puis révoqué : l'événement disparaît pour tous.
    let admin = account("admin", "Admin", "2026-12-03T10:00:00Z", "super-admin");
    seed_accounts(&db, &[default_alice(), default_bob(), admin]);
    login_as(&db, "admin", "Admin", "2026-12-03T10:00:00Z", "super-admin");
    community::load(&db).unwrap();
    community::award_badge(&db, &bob_id, "fondateur", "Distinction de test").unwrap();
    login_as(&db, "alice", "Alice", "2026-12-01T10:00:00Z", "player");
    let alice_view = community::load(&db).unwrap();
    assert!(alice_view.activity.iter().any(|event| {
        event.profile_id == bob_id
            && event.kind == "badge_earned"
            && event.target_id.as_deref() == Some("fondateur")
    }));
    login_as(&db, "admin", "Admin", "2026-12-03T10:00:00Z", "super-admin");
    community::revoke_badge(&db, &bob_id, "fondateur").unwrap();
    login_as(&db, "alice", "Alice", "2026-12-01T10:00:00Z", "player");
    let alice_view = community::load(&db).unwrap();
    assert!(alice_view.activity.iter().all(|event| {
        !(event.kind == "badge_earned" && event.target_id.as_deref() == Some("fondateur"))
    }));
    login_as(&db, "bob", "Bob", "2026-12-02T10:00:00Z", "player");
    let bob_view = community::load(&db).unwrap();
    assert!(bob_view.activity.iter().all(|event| {
        !(event.kind == "badge_earned" && event.target_id.as_deref() == Some("fondateur"))
    }));
}
