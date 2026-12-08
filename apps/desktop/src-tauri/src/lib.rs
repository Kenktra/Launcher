mod commands;
mod supabase;

use commands::LauncherState;
use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let data_dir = app.path().app_data_dir()?;
            std::fs::create_dir_all(&data_dir)?;
            let database = launcher_core::Database::open(data_dir.join("launcher.db"))?;
            let supabase = supabase::SupabaseConfig::from_env()
                .map(|config| supabase::SupabaseClient::new(config, data_dir.join("session.json")));
            app.manage(LauncherState::new(
                database,
                supabase,
                data_dir.join("session.json"),
            ));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::launcher_bootstrap,
            commands::launcher_configure_supabase,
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
            commands::launcher_curation,
            commands::launcher_get_palette,
            commands::launcher_set_profile,
            commands::launcher_get_settings,
            commands::launcher_set_settings,
            commands::launcher_sync_register,
            commands::launcher_sync_login,
            commands::launcher_sync_recover,
            commands::launcher_sync_logout,
            commands::launcher_sync_account,
            commands::launcher_sync_update_profile,
            commands::launcher_sync_delete_account,
            commands::launcher_sync_push,
            commands::launcher_sync_pull,
            commands::launcher_sync_devices,
            commands::launcher_sync_revoke_device,
            commands::launcher_sync_curation,
            commands::launcher_social_friends,
            commands::launcher_social_search,
            commands::launcher_social_profile,
            commands::launcher_social_request,
            commands::launcher_social_respond,
            commands::launcher_social_block,
        ])
        .run(tauri::generate_context!())
        .expect("Erreur critique au lancement de Game Launcher");
}
