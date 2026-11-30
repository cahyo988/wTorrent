pub mod commands;
pub mod engine;
pub mod models;
pub mod settings;

use std::path::PathBuf;

use tauri::{Manager, WindowEvent};

use commands::AppState;
use engine::TorrentEngine;
use settings::SettingsStore;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            let data_dir = app.path().app_data_dir()?;
            let settings = SettingsStore::new(data_dir.join("settings.json"));
            let current = settings.load();
            let engine = tauri::async_runtime::block_on(TorrentEngine::new(
                PathBuf::from(&current.default_download_dir),
                data_dir.join("session"),
                &current,
            ))?;
            app.manage(AppState { engine, settings });
            Ok(())
        })
        .on_window_event(|window, event| {
            // Stop the session (flushes persistence) before the process exits.
            if let WindowEvent::CloseRequested { api, .. } = event {
                api.prevent_close();
                let app = window.app_handle().clone();
                tauri::async_runtime::spawn(async move {
                    app.state::<AppState>().engine.shutdown().await;
                    app.exit(0);
                });
            }
        })
        .invoke_handler(tauri::generate_handler![
            commands::preview_torrent_file,
            commands::add_torrent_file,
            commands::add_magnet,
            commands::list_torrents,
            commands::get_torrent_details,
            commands::pause_torrent,
            commands::resume_torrent,
            commands::delete_torrent,
            commands::update_only_files,
            commands::open_folder,
            commands::get_settings,
            commands::save_settings,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
