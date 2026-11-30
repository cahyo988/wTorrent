use std::path::Path;

use tauri::State;

use crate::engine::TorrentEngine;
use crate::models::{TorrentDetails, TorrentListResponse, TorrentPreview, TorrentSummary};
use crate::settings::{AppSettings, SettingsStore};

pub struct AppState {
    pub engine: TorrentEngine,
    pub settings: SettingsStore,
}

impl AppState {
    /// An explicit folder wins; otherwise use the current default from settings.
    fn folder_or_default(&self, output_folder: Option<String>) -> Option<String> {
        output_folder
            .filter(|f| !f.trim().is_empty())
            .or_else(|| Some(self.settings.load().default_download_dir))
    }
}

#[tauri::command(async)]
pub fn preview_torrent_file(state: State<'_, AppState>, path: String) -> Result<TorrentPreview, String> {
    state.engine.preview_torrent_file(&path)
}

#[tauri::command]
pub async fn add_torrent_file(
    state: State<'_, AppState>,
    path: String,
    output_folder: Option<String>,
    only_files: Option<Vec<usize>>,
) -> Result<TorrentSummary, String> {
    let folder = state.folder_or_default(output_folder);
    state.engine.add_torrent_file(&path, folder, only_files).await
}

#[tauri::command]
pub async fn add_magnet(
    state: State<'_, AppState>,
    uri: String,
    output_folder: Option<String>,
) -> Result<TorrentSummary, String> {
    let folder = state.folder_or_default(output_folder);
    state.engine.add_magnet(&uri, folder).await
}

#[tauri::command(async)]
pub fn list_torrents(state: State<'_, AppState>) -> TorrentListResponse {
    state.engine.list_torrents()
}

#[tauri::command(async)]
pub fn get_torrent_details(state: State<'_, AppState>, id: usize) -> Result<TorrentDetails, String> {
    state.engine.get_torrent_details(id)
}

#[tauri::command]
pub async fn pause_torrent(state: State<'_, AppState>, id: usize) -> Result<(), String> {
    state.engine.pause_torrent(id).await
}

#[tauri::command]
pub async fn resume_torrent(state: State<'_, AppState>, id: usize) -> Result<(), String> {
    state.engine.resume_torrent(id).await
}

#[tauri::command]
pub async fn delete_torrent(
    state: State<'_, AppState>,
    id: usize,
    delete_files: bool,
) -> Result<(), String> {
    state.engine.delete_torrent(id, delete_files).await
}

#[tauri::command]
pub async fn update_only_files(
    state: State<'_, AppState>,
    id: usize,
    file_indices: Vec<usize>,
) -> Result<(), String> {
    state.engine.update_only_files(id, file_indices).await
}

#[tauri::command(async)]
pub fn open_folder(path: String) -> Result<(), String> {
    let dir = existing_dir(&path)?;
    // Absolute path: a bare "explorer" is looked up in the app folder before System32.
    let windir = std::env::var_os("WINDIR").unwrap_or_else(|| "C:\\Windows".into());
    std::process::Command::new(Path::new(&windir).join("explorer.exe"))
        .arg(dir)
        .spawn()
        .map(|_| ())
        .map_err(|e| format!("Cannot open folder: {e}"))
}

#[tauri::command(async)]
pub fn get_settings(state: State<'_, AppState>) -> AppSettings {
    state.settings.load()
}

#[tauri::command(async)]
pub fn save_settings(state: State<'_, AppState>, settings: AppSettings) -> Result<(), String> {
    state.settings.save(&settings)?;
    state.engine.apply_rate_limits(&settings);
    Ok(())
}

/// Only directories may reach explorer.exe: passing it a file path would launch that file.
fn existing_dir(path: &str) -> Result<&Path, String> {
    let p = Path::new(path);
    if p.is_dir() {
        Ok(p)
    } else {
        Err(format!("Folder does not exist yet: {path}"))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::TempDir;

    #[test]
    fn test_existing_dir_rejects_missing_paths_and_files() {
        let dir = TempDir::new().unwrap();
        let file = dir.path().join("setup.exe");
        std::fs::write(&file, b"x").unwrap();
        assert!(existing_dir(dir.path().to_str().unwrap()).is_ok());
        assert!(existing_dir(file.to_str().unwrap()).is_err());
        assert!(existing_dir(dir.path().join("missing").to_str().unwrap()).is_err());
    }
}
