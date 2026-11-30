use serde::Serialize;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum TorrentStatus {
    Downloading,
    Seeding,
    Paused,
    Completed,
    Checking,
    Error,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TorrentSummary {
    pub id: usize,
    pub name: String,
    pub info_hash: String,
    pub total_bytes: u64,
    pub downloaded_bytes: u64,
    pub uploaded_bytes: u64,
    pub progress: f64,
    pub status: TorrentStatus,
    pub download_speed_bps: u64,
    pub upload_speed_bps: u64,
    pub eta_seconds: Option<u64>,
    pub peers_connected: usize,
    pub peers_seen: usize,
    pub save_path: String,
    pub error: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TorrentFileInfo {
    pub index: usize,
    pub name: String,
    pub length: u64,
    pub downloaded_bytes: u64,
    pub progress: f64,
    pub included: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TorrentDetails {
    pub summary: TorrentSummary,
    pub files: Vec<TorrentFileInfo>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TorrentPreviewFile {
    pub index: usize,
    pub name: String,
    pub length: u64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TorrentPreview {
    pub name: String,
    pub info_hash: String,
    pub total_bytes: u64,
    pub files: Vec<TorrentPreviewFile>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GlobalStats {
    pub download_speed_bps: u64,
    pub upload_speed_bps: u64,
    pub active_count: usize,
    pub total_count: usize,
    pub dht_enabled: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TorrentListResponse {
    pub torrents: Vec<TorrentSummary>,
    pub global: GlobalStats,
}

/// Percent in 0..=100; 0 when total is unknown (metadata pending).
pub fn compute_progress(downloaded: u64, total: u64) -> f64 {
    if total == 0 {
        return 0.0;
    }
    (downloaded as f64 / total as f64 * 100.0).min(100.0)
}

/// Seconds left, rounded up; None when stalled.
pub fn compute_eta(remaining_bytes: u64, speed_bps: u64) -> Option<u64> {
    if remaining_bytes == 0 {
        return Some(0);
    }
    if speed_bps == 0 {
        return None;
    }
    Some(remaining_bytes.div_ceil(speed_bps))
}

pub fn derive_status(
    is_paused: bool,
    is_finished: bool,
    has_error: bool,
    is_initializing: bool,
    upload_speed_bps: u64,
) -> TorrentStatus {
    if has_error {
        TorrentStatus::Error
    } else if is_paused {
        TorrentStatus::Paused
    } else if is_initializing {
        TorrentStatus::Checking
    } else if is_finished {
        if upload_speed_bps > 0 {
            TorrentStatus::Seeding
        } else {
            TorrentStatus::Completed
        }
    } else {
        TorrentStatus::Downloading
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_compute_progress_handles_zero_total_and_clamps() {
        assert_eq!(compute_progress(0, 0), 0.0);
        assert_eq!(compute_progress(50, 100), 50.0);
        assert_eq!(compute_progress(150, 100), 100.0);
    }

    #[test]
    fn test_compute_eta_handles_zero_speed_and_zero_remaining() {
        assert_eq!(compute_eta(1000, 0), None);
        assert_eq!(compute_eta(0, 500), Some(0));
        assert_eq!(compute_eta(0, 0), Some(0));
        assert_eq!(compute_eta(1000, 250), Some(4));
        assert_eq!(compute_eta(1001, 250), Some(5));
    }

    #[test]
    fn test_derive_status_priority() {
        use TorrentStatus::*;
        // args: is_paused, is_finished, has_error, is_initializing, upload_speed_bps
        assert_eq!(derive_status(true, true, true, true, 10), Error);
        assert_eq!(derive_status(true, true, false, true, 10), Paused);
        assert_eq!(derive_status(false, true, false, true, 10), Checking);
        assert_eq!(derive_status(false, true, false, false, 10), Seeding);
        assert_eq!(derive_status(false, true, false, false, 0), Completed);
        assert_eq!(derive_status(false, false, false, false, 0), Downloading);
    }

    #[test]
    fn test_status_serializes_camel_case() {
        assert_eq!(serde_json::to_string(&TorrentStatus::Downloading).unwrap(), "\"downloading\"");
    }
}
