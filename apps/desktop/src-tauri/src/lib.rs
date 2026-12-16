mod commands;
mod host_test;

use commands::LauncherState;
use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .setup(|app| {
            let data_dir = app.path().app_data_dir()?;
            std::fs::create_dir_all(&data_dir)?;
            let database = launcher_core::Database::open(data_dir.join("launcher.db"))?;
            app.manage(LauncherState::new(database));
            #[cfg(feature = "host-test")]
            host_test::setup(app)?;
            Ok(())
        })
        .on_window_event(|window, event| {
            #[cfg(feature = "host-test")]
            host_test::handle_window_event(window, event);
            #[cfg(not(feature = "host-test"))]
            let _ = (window, event);
        })
        .invoke_handler(tauri::generate_handler![
            commands::launcher_bootstrap,
            commands::launcher_add_game,
            commands::launcher_list_games,
            commands::launcher_remove_game,
            commands::launcher_set_favorite,
            commands::launcher_set_game_cover,
            commands::launcher_launch_game,
            commands::launcher_record_playtime,
            commands::launcher_scan_start,
            commands::launcher_scan_cancel,
            commands::launcher_scan_list,
            commands::launcher_scan_action,
            commands::launcher_get_palette,
            commands::launcher_get_cover_pixels,
            commands::launcher_set_profile,
            commands::launcher_list_accounts,
            commands::launcher_login,
            commands::launcher_login_account,
            commands::launcher_open_release,
            commands::launcher_get_settings,
            commands::launcher_set_settings,
            commands::launcher_community_load,
            commands::launcher_community_update_profile,
            commands::launcher_community_set_library,
            commands::launcher_community_set_favorites,
            commands::launcher_community_set_featured_badges,
            commands::launcher_community_set_badge_hidden,
            commands::launcher_community_friend_request,
            commands::launcher_community_friend_respond,
            commands::launcher_community_friend_cancel,
            commands::launcher_community_friend_remove,
            commands::launcher_community_award_badge,
            commands::launcher_community_revoke_badge,
            host_test::host_start,
            host_test::host_stop,
            host_test::host_status,
            host_test::host_open,
        ])
        .run(tauri::generate_context!())
        .expect("Erreur critique au lancement de Game Launcher");
}
