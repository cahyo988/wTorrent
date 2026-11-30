use serde::{Deserialize, Serialize};
use std::path::PathBuf;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct AppSettings {
    pub default_download_dir: String,
    pub theme: String,
    pub download_limit_kbps: Option<u64>,
    pub upload_limit_kbps: Option<u64>,
}

impl Default for AppSettings {
    fn default() -> Self {
        let dir = dirs::download_dir()
            .or_else(dirs::home_dir)
            .unwrap_or_else(|| PathBuf::from("."));
        Self {
            default_download_dir: dir.to_string_lossy().into_owned(),
            theme: "dark".into(),
            download_limit_kbps: None,
            upload_limit_kbps: None,
        }
    }
}

pub struct SettingsStore {
    path: PathBuf,
}

impl SettingsStore {
    pub fn new(path: PathBuf) -> Self {
        Self { path }
    }

    /// Never fails: a missing or corrupt file yields defaults so startup always succeeds.
    pub fn load(&self) -> AppSettings {
        let mut s: AppSettings = std::fs::read_to_string(&self.path)
            .ok()
            .and_then(|text| serde_json::from_str(&text).ok())
            .unwrap_or_default();
        if s.theme != "dark" && s.theme != "light" {
            s.theme = "dark".into();
        }
        if s.default_download_dir.trim().is_empty() {
            s.default_download_dir = AppSettings::default().default_download_dir;
        }
        s
    }

    pub fn save(&self, settings: &AppSettings) -> Result<(), String> {
        if let Some(parent) = self.path.parent() {
            std::fs::create_dir_all(parent)
                .map_err(|e| format!("Cannot create settings folder: {e}"))?;
        }
        let json = serde_json::to_string_pretty(settings).map_err(|e| e.to_string())?;
        std::fs::write(&self.path, json).map_err(|e| format!("Cannot write settings file: {e}"))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::TempDir;

    #[test]
    fn test_load_missing_file_returns_defaults() {
        let dir = TempDir::new().unwrap();
        let store = SettingsStore::new(dir.path().join("settings.json"));
        let s = store.load();
        assert_eq!(s.theme, "dark");
        assert_eq!(s.download_limit_kbps, None);
        assert_eq!(s.upload_limit_kbps, None);
        assert!(!s.default_download_dir.is_empty());
    }

    #[test]
    fn test_load_corrupt_json_falls_back_to_defaults() {
        let dir = TempDir::new().unwrap();
        let path = dir.path().join("settings.json");
        std::fs::write(&path, "{not valid json").unwrap();
        let s = SettingsStore::new(path).load();
        assert_eq!(s, AppSettings::default());
    }

    #[test]
    fn test_save_and_reload_roundtrip() {
        let dir = TempDir::new().unwrap();
        // Nested path proves save() creates missing parent directories.
        let store = SettingsStore::new(dir.path().join("nested").join("settings.json"));
        let custom = AppSettings {
            default_download_dir: "D:/Torrents".into(),
            theme: "light".into(),
            download_limit_kbps: Some(500),
            upload_limit_kbps: None,
        };
        store.save(&custom).unwrap();
        assert_eq!(store.load(), custom);
    }

    #[test]
    fn test_invalid_theme_normalized_to_dark() {
        let dir = TempDir::new().unwrap();
        let path = dir.path().join("settings.json");
        std::fs::write(
            &path,
            r#"{"defaultDownloadDir":"C:/x","theme":"purple","downloadLimitKbps":null,"uploadLimitKbps":null}"#,
        )
        .unwrap();
        assert_eq!(SettingsStore::new(path).load().theme, "dark");
    }
}
