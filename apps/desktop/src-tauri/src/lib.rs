pub mod commands;
pub mod downloader;
pub mod installer;
pub mod integrity;
pub mod models;
pub mod runtime_manager;

use commands::DesktopAppState;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(DesktopAppState::default())
        .invoke_handler(tauri::generate_handler![
            commands::check_launcher_runtime_env,
            commands::list_local_installations,
            commands::start_game_download,
            commands::pause_download,
            commands::resume_download,
            commands::cancel_download,
            commands::verify_or_repair_game,
            commands::uninstall_game,
            commands::launch_installed_game,
            commands::get_install_settings,
            commands::set_install_settings,
        ])
        .run(tauri::generate_context!())
        .expect("Erreur critique lors de l'exécution du client Desktop Tauri 2 GameLauncher");
}
