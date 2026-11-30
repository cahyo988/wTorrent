use std::collections::HashSet;
use std::num::NonZeroU32;
use std::path::{Component, Path, PathBuf};
use std::sync::Arc;

use librqbit::api::TorrentIdOrHash;
use librqbit::dht::DhtPersistenceConfig;
use librqbit::limits::LimitsConfig;
use librqbit::{
    AddTorrent, AddTorrentOptions, AddTorrentResponse, DhtSessionConfig, ListenerOptions, Magnet,
    ManagedTorrent, Session, SessionOptions, SessionPersistenceConfig, TorrentStats,
    TorrentStatsState,
};

use crate::models::{
    compute_eta, compute_progress, derive_status, GlobalStats, TorrentDetails, TorrentFileInfo,
    TorrentListResponse, TorrentPreview, TorrentPreviewFile, TorrentStatus, TorrentSummary,
};
use crate::settings::AppSettings;

pub struct TorrentEngine {
    session: Arc<Session>,
    default_output_dir: PathBuf,
}

impl TorrentEngine {
    pub async fn new(
        default_output_dir: PathBuf,
        persistence_dir: PathBuf,
        settings: &AppSettings,
    ) -> Result<Self, String> {
        Self::with_options(default_output_dir, persistence_dir, settings, true).await
    }

    /// `enable_network: false` skips DHT, listening and LSD so tests run offline.
    pub(crate) async fn with_options(
        default_output_dir: PathBuf,
        persistence_dir: PathBuf,
        settings: &AppSettings,
        enable_network: bool,
    ) -> Result<Self, String> {
        std::fs::create_dir_all(&persistence_dir)
            .map_err(|e| format!("Cannot create app data folder: {e}"))?;
        let dht = enable_network.then(|| DhtSessionConfig {
            persistence: Some(DhtPersistenceConfig {
                config_filename: Some(persistence_dir.join("dht.json")),
                ..Default::default()
            }),
            ..Default::default()
        });
        let opts = SessionOptions {
            dht,
            listen: enable_network.then(|| ListenerOptions {
                enable_upnp_port_forwarding: true,
                ..Default::default()
            }),
            disable_local_service_discovery: !enable_network,
            fastresume: true,
            persistence: Some(SessionPersistenceConfig::Json {
                folder: Some(persistence_dir),
            }),
            ratelimits: LimitsConfig {
                download_bps: kbps_to_bps(settings.download_limit_kbps),
                upload_bps: kbps_to_bps(settings.upload_limit_kbps),
            },
            ..Default::default()
        };
        let session = Session::new_with_opts(default_output_dir.clone(), opts)
            .await
            .map_err(|e| format!("Failed to start torrent engine: {e:#}"))?;
        Ok(Self {
            session,
            default_output_dir,
        })
    }

    pub fn preview_torrent_file(&self, path: &str) -> Result<TorrentPreview, String> {
        read_torrent_preview(path)
    }

    pub async fn add_torrent_file(
        &self,
        path: &str,
        output_folder: Option<String>,
        only_files: Option<Vec<usize>>,
    ) -> Result<TorrentSummary, String> {
        if only_files.as_ref().is_some_and(|f| f.is_empty()) {
            return Err("Select at least one file to download".into());
        }
        let bytes = read_torrent_bytes(path)?;
        let preview = parse_preview(&bytes)?;
        let folder = output_dir_for(
            &self.base_folder(output_folder),
            Some(&preview.name),
            preview.files.len(),
        );
        let opts = AddTorrentOptions {
            output_folder: Some(folder.to_string_lossy().into_owned()),
            only_files,
            overwrite: true,
            ..Default::default()
        };
        self.add(AddTorrent::from_bytes(bytes), opts).await
    }

    pub async fn add_magnet(
        &self,
        uri: &str,
        output_folder: Option<String>,
    ) -> Result<TorrentSummary, String> {
        let uri = validate_magnet_uri(uri)?;
        // list_only skips librqbit's duplicate check, so do it before the (slow) metadata lookup.
        let hash = Magnet::parse(uri).ok().and_then(|m| m.as_id20());
        if hash.is_some_and(|h| self.session.get(TorrentIdOrHash::Hash(h)).is_some()) {
            return Err(ALREADY_ADDED.into());
        }
        // Resolve metadata first so multi-file torrents get their own subfolder, same as .torrent adds.
        let lookup = async {
            self.session
                .add_torrent(
                    AddTorrent::from_url(uri),
                    Some(AddTorrentOptions {
                        list_only: true,
                        ..Default::default()
                    }),
                )
                .await
                .map_err(|e| format!("Failed to fetch magnet metadata: {e:#}"))
        };
        let resolved = with_timeout(
            lookup,
            MAGNET_METADATA_TIMEOUT,
            "Timed out fetching magnet metadata: no peers answered. Try again later.",
        )
        .await?;
        let lo = match resolved {
            AddTorrentResponse::ListOnly(lo) => lo,
            AddTorrentResponse::AlreadyManaged(..) => return Err(ALREADY_ADDED.into()),
            AddTorrentResponse::Added(..) => return Err("Unexpected engine response".into()),
        };
        ensure_safe_file_paths(&lo.info)?;
        let name = lo.info.name().map(|n| n.into_owned());
        let file_count = lo
            .info
            .iter_file_details()
            .filter(|f| !f.attrs().padding)
            .count();
        let folder = output_dir_for(&self.base_folder(output_folder), name.as_deref(), file_count);
        let opts = AddTorrentOptions {
            output_folder: Some(folder.to_string_lossy().into_owned()),
            only_files: lo.only_files,
            overwrite: true,
            initial_peers: Some(lo.seen_peers),
            ..Default::default()
        };
        self.add(AddTorrent::from_bytes(lo.torrent_bytes), opts).await
    }

    pub fn list_torrents(&self) -> TorrentListResponse {
        let mut torrents: Vec<TorrentSummary> = self.session.with_torrents(|it| {
            it.map(|(id, h)| summarize(id, h, &h.stats())).collect()
        });
        torrents.sort_by_key(|t| t.id);
        let global = GlobalStats {
            download_speed_bps: torrents.iter().map(|t| t.download_speed_bps).sum(),
            upload_speed_bps: torrents.iter().map(|t| t.upload_speed_bps).sum(),
            active_count: torrents
                .iter()
                .filter(|t| {
                    matches!(
                        t.status,
                        TorrentStatus::Downloading | TorrentStatus::Seeding | TorrentStatus::Checking
                    )
                })
                .count(),
            total_count: torrents.len(),
            dht_enabled: self.session.get_dht().is_some(),
        };
        TorrentListResponse { torrents, global }
    }

    pub fn get_torrent_details(&self, id: usize) -> Result<TorrentDetails, String> {
        let h = self.handle(id)?;
        let stats = h.stats();
        let only = h.only_files();
        let files = h
            .metadata
            .load()
            .as_ref()
            .map(|m| {
                m.info
                    .iter_file_details()
                    .enumerate()
                    .filter(|(_, d)| !d.attrs().padding)
                    .map(|(index, d)| {
                        let done = stats.file_progress.get(index).copied().unwrap_or(0);
                        TorrentFileInfo {
                            index,
                            name: d.filename.to_string(),
                            length: d.len,
                            downloaded_bytes: done,
                            progress: compute_progress(done, d.len),
                            included: only.as_ref().is_none_or(|o| o.contains(&index)),
                        }
                    })
                    .collect()
            })
            .unwrap_or_default();
        Ok(TorrentDetails {
            summary: summarize(id, &h, &stats),
            files,
        })
    }

    pub async fn pause_torrent(&self, id: usize) -> Result<(), String> {
        let h = self.handle(id)?;
        self.session
            .pause(&h)
            .await
            .map_err(|e| format!("Cannot pause torrent: {e:#}"))
    }

    pub async fn resume_torrent(&self, id: usize) -> Result<(), String> {
        let h = self.handle(id)?;
        self.session
            .unpause(&h)
            .await
            .map_err(|e| format!("Cannot resume torrent: {e:#}"))
    }

    pub async fn delete_torrent(&self, id: usize, delete_files: bool) -> Result<(), String> {
        self.handle(id)?;
        self.session
            .delete(TorrentIdOrHash::Id(id), delete_files)
            .await
            .map_err(|e| format!("Cannot remove torrent: {e:#}"))
    }

    pub async fn update_only_files(&self, id: usize, file_indices: Vec<usize>) -> Result<(), String> {
        if file_indices.is_empty() {
            return Err("Select at least one file to download".into());
        }
        let h = self.handle(id)?;
        let set: HashSet<usize> = file_indices.into_iter().collect();
        self.session
            .update_only_files(&h, &set)
            .await
            .map_err(|e| format!("Cannot update file selection: {e:#}"))
    }

    pub fn apply_rate_limits(&self, settings: &AppSettings) {
        self.session
            .ratelimits
            .set_download_bps(kbps_to_bps(settings.download_limit_kbps));
        self.session
            .ratelimits
            .set_upload_bps(kbps_to_bps(settings.upload_limit_kbps));
    }

    pub async fn shutdown(&self) {
        self.session.stop().await;
    }

    fn handle(&self, id: usize) -> Result<Arc<ManagedTorrent>, String> {
        self.session
            .get(TorrentIdOrHash::Id(id))
            .ok_or_else(|| format!("Torrent #{id} not found"))
    }

    fn base_folder(&self, output_folder: Option<String>) -> PathBuf {
        output_folder
            .filter(|f| !f.trim().is_empty())
            .map(PathBuf::from)
            .unwrap_or_else(|| self.default_output_dir.clone())
    }

    async fn add(&self, add: AddTorrent<'_>, opts: AddTorrentOptions) -> Result<TorrentSummary, String> {
        let resp = self
            .session
            .add_torrent(add, Some(opts))
            .await
            .map_err(|e| format!("Failed to add torrent: {e:#}"))?;
        match resp {
            AddTorrentResponse::Added(id, h) => Ok(summarize(id, &h, &h.stats())),
            AddTorrentResponse::AlreadyManaged(..) => Err(ALREADY_ADDED.into()),
            AddTorrentResponse::ListOnly(_) => Err("Unexpected engine response".into()),
        }
    }
}

const ALREADY_ADDED: &str = "This torrent is already in your list";
const MAGNET_METADATA_TIMEOUT: std::time::Duration = std::time::Duration::from_secs(5 * 60);

fn summarize(id: usize, h: &ManagedTorrent, stats: &TorrentStats) -> TorrentSummary {
    let info_hash = h.info_hash().as_string();
    summary_from_stats(
        id,
        h.name().unwrap_or_else(|| info_hash.clone()),
        info_hash,
        h.output_folder().to_string_lossy().into_owned(),
        stats,
    )
}

fn summary_from_stats(
    id: usize,
    name: String,
    info_hash: String,
    save_path: String,
    stats: &TorrentStats,
) -> TorrentSummary {
    let (down, up, peers_connected, peers_seen) = stats
        .live
        .as_ref()
        .map(|l| {
            let p = &l.snapshot.peer_stats;
            (
                l.download_speed.as_bytes(),
                l.upload_speed.as_bytes(),
                p.live as usize,
                p.seen as usize,
            )
        })
        .unwrap_or_default();
    let is_paused = matches!(
        stats.state,
        TorrentStatsState::Paused | TorrentStatsState::Initializing { paused: true }
    );
    let is_initializing = matches!(stats.state, TorrentStatsState::Initializing { .. });
    let has_error = matches!(stats.state, TorrentStatsState::Error) || stats.error.is_some();
    // While initializing, librqbit's progress_bytes counts bytes hash-checked, not bytes we have.
    let downloaded = if is_initializing { 0 } else { stats.progress_bytes };
    TorrentSummary {
        id,
        name,
        info_hash,
        total_bytes: stats.total_bytes,
        downloaded_bytes: downloaded,
        uploaded_bytes: stats.uploaded_bytes,
        progress: compute_progress(stats.progress_bytes, stats.total_bytes),
        status: derive_status(is_paused, stats.finished, has_error, is_initializing, up),
        download_speed_bps: down,
        upload_speed_bps: up,
        eta_seconds: compute_eta(stats.total_bytes.saturating_sub(downloaded), down),
        peers_connected,
        peers_seen,
        save_path,
        error: stats.error.clone(),
    }
}

pub fn validate_magnet_uri(uri: &str) -> Result<&str, String> {
    let uri = uri.trim();
    if uri.is_empty() {
        return Err("Magnet link is empty".into());
    }
    if !uri.starts_with("magnet:") {
        return Err("Link must start with \"magnet:\"".into());
    }
    let magnet = Magnet::parse(uri).map_err(|e| format!("Invalid magnet link: {e:#}"))?;
    if magnet.as_id20().is_none() {
        return Err("Magnet link has no BitTorrent info hash (xt=urn:btih:...)".into());
    }
    Ok(uri)
}

/// Multi-file torrents go into `<base>/<torrent name>` like uTorrent; single files go straight into `base`.
pub fn output_dir_for(base: &Path, name: Option<&str>, file_count: usize) -> PathBuf {
    match name.filter(|n| !n.is_empty() && file_count > 1) {
        Some(name) => base.join(safe_folder_name(name)),
        None => base.to_path_buf(),
    }
}

/// Torrent names are untrusted: turn one into a single Windows-valid path component.
fn safe_folder_name(name: &str) -> String {
    const RESERVED: [&str; 22] = [
        "CON", "PRN", "AUX", "NUL", "COM1", "COM2", "COM3", "COM4", "COM5", "COM6", "COM7", "COM8",
        "COM9", "LPT1", "LPT2", "LPT3", "LPT4", "LPT5", "LPT6", "LPT7", "LPT8", "LPT9",
    ];
    let mut s: String = name
        .chars()
        .map(|c| if c.is_control() || "<>:\"/\\|?*".contains(c) { '_' } else { c })
        .collect();
    // Windows drops trailing dots and spaces, which also turns "." and ".." into "".
    s.truncate(s.trim_end_matches(['.', ' ']).len());
    if s.is_empty() {
        return "_".into();
    }
    let stem_len = s.find('.').unwrap_or(s.len());
    if RESERVED.iter().any(|r| r.eq_ignore_ascii_case(&s[..stem_len])) {
        s.insert(stem_len, '_');
    }
    s
}

/// librqbit only rejects ".." and separators; a drive prefix such as "C:x" would still
/// make Windows write outside the download folder.
fn ensure_safe_file_paths<B: AsRef<[u8]>>(
    info: &librqbit::ValidatedTorrentMetaV1Info<B>,
) -> Result<(), String> {
    for d in info.iter_file_details().filter(|d| !d.attrs().padding) {
        let path = d.filename.to_pathbuf();
        if !path.components().all(|c| matches!(c, Component::Normal(_))) {
            return Err(format!("Unsafe file path in torrent rejected: {}", path.display()));
        }
    }
    Ok(())
}

async fn with_timeout<T>(
    fut: impl std::future::Future<Output = Result<T, String>>,
    limit: std::time::Duration,
    message: &str,
) -> Result<T, String> {
    tokio::time::timeout(limit, fut)
        .await
        .unwrap_or_else(|_| Err(message.to_string()))
}

pub fn kbps_to_bps(kbps: Option<u64>) -> Option<NonZeroU32> {
    let bps = kbps?.saturating_mul(1024).min(u64::from(u32::MAX));
    NonZeroU32::new(bps as u32)
}

pub fn read_torrent_preview(path: &str) -> Result<TorrentPreview, String> {
    parse_preview(&read_torrent_bytes(path)?)
}

fn read_torrent_bytes(path: &str) -> Result<Vec<u8>, String> {
    std::fs::read(path).map_err(|e| format!("Cannot read .torrent file: {e}"))
}

fn parse_preview(bytes: &[u8]) -> Result<TorrentPreview, String> {
    const INVALID: &str = "Not a valid .torrent file";
    let torrent = librqbit::torrent_from_bytes(bytes).map_err(|e| format!("{INVALID}: {e}"))?;
    let info_hash = torrent.info_hash.as_string();
    let info = torrent
        .info
        .data
        .validate()
        .map_err(|e| format!("{INVALID}: {e}"))?;
    ensure_safe_file_paths(&info)?;
    let files: Vec<TorrentPreviewFile> = info
        .iter_file_details()
        .enumerate()
        .filter(|(_, d)| !d.attrs().padding)
        .map(|(index, d)| TorrentPreviewFile {
            index,
            name: d.filename.to_string(),
            length: d.len,
        })
        .collect();
    Ok(TorrentPreview {
        name: info.name().map(|n| n.into_owned()).unwrap_or_else(|| info_hash.clone()),
        info_hash,
        total_bytes: files.iter().map(|f| f.length).sum(),
        files,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::settings::AppSettings;
    use librqbit::spawn_utils::BlockingSpawner;
    use std::path::Path;
    use std::time::Duration;
    use tempfile::TempDir;

    const VALID_MAGNET: &str = "magnet:?xt=urn:btih:0123456789abcdef0123456789abcdef01234567";

    /// Writes dir/<name>/{a.txt,b.txt} and a .torrent for it; returns the .torrent path.
    async fn make_multi_file_torrent(dir: &Path, name: &str) -> std::path::PathBuf {
        let content = dir.join(name);
        std::fs::create_dir_all(&content).unwrap();
        std::fs::write(content.join("a.txt"), vec![1u8; 1000]).unwrap();
        std::fs::write(content.join("b.txt"), vec![2u8; 3000]).unwrap();
        let created = librqbit::create_torrent(&content, Default::default(), &BlockingSpawner::new(1))
            .await
            .unwrap();
        let tf = dir.join(format!("{name}.torrent"));
        std::fs::write(&tf, created.as_bytes().unwrap()).unwrap();
        tf
    }

    async fn offline_engine(dir: &Path) -> TorrentEngine {
        TorrentEngine::with_options(
            dir.join("dl"),
            dir.join("session"),
            &AppSettings::default(),
            false,
        )
        .await
        .unwrap()
    }

    #[test]
    fn test_validate_magnet_uri_rejects_empty_and_non_magnet() {
        for bad in ["", "   ", "http://example.com", "magnet:invalid"] {
            let err = validate_magnet_uri(bad).unwrap_err();
            assert!(!err.is_empty(), "no message for {bad:?}");
        }
        assert_eq!(validate_magnet_uri(VALID_MAGNET).unwrap(), VALID_MAGNET);
        assert_eq!(validate_magnet_uri(&format!("  {VALID_MAGNET}\n")).unwrap(), VALID_MAGNET);
    }

    #[test]
    fn test_output_dir_for_puts_multi_file_torrents_in_named_subfolder() {
        let base = Path::new("D:/Downloads");
        assert_eq!(output_dir_for(base, Some("Show S01"), 3), base.join("Show S01"));
        assert_eq!(output_dir_for(base, Some("movie.mkv"), 1), base);
        assert_eq!(output_dir_for(base, None, 3), base);
    }

    #[test]
    fn test_output_dir_for_keeps_hostile_names_inside_base() {
        let base = Path::new("D:/Downloads");
        for name in ["../evil", "C:/Windows", "a/../../b", "..", "C:evil"] {
            let dir = output_dir_for(base, Some(name), 2);
            assert_eq!(dir.parent(), Some(base), "{name:?} escaped to {dir:?}");
            let leaf = dir.file_name().unwrap().to_string_lossy();
            assert!(leaf != "." && leaf != "..", "{name:?} became {leaf:?}");
        }
    }

    #[test]
    fn test_output_dir_for_sanitizes_windows_forbidden_characters() {
        let base = Path::new("D:/Downloads");
        assert_eq!(output_dir_for(base, Some("Show: S01"), 2), base.join("Show_ S01"));
        assert_eq!(output_dir_for(base, Some("a<b>c\"d|e?f*g"), 2), base.join("a_b_c_d_e_f_g"));
        assert_eq!(output_dir_for(base, Some("Name. "), 2), base.join("Name"));
        assert_eq!(output_dir_for(base, Some("CON"), 2), base.join("CON_"));
    }

    /// Minimal single-piece torrent; `info_body` is the bencoded info-dict content before "12:piece length".
    fn crafted_torrent(dir: &Path, info_body: &str) -> String {
        let mut bytes = format!("d4:infod{info_body}12:piece lengthi16384e6:pieces20:").into_bytes();
        bytes.extend_from_slice(&[0u8; 20]);
        bytes.extend_from_slice(b"ee");
        let path = dir.join("crafted.torrent");
        std::fs::write(&path, bytes).unwrap();
        path.to_string_lossy().into_owned()
    }

    #[test]
    fn test_preview_rejects_drive_prefixed_file_paths() {
        let dir = TempDir::new().unwrap();
        let ok = crafted_torrent(dir.path(), "6:lengthi10e4:name6:ok.txt");
        assert!(read_torrent_preview(&ok).is_ok(), "control torrent must parse");

        let single = crafted_torrent(dir.path(), "6:lengthi10e4:name10:C:evil.txt");
        assert!(read_torrent_preview(&single).unwrap_err().contains("Unsafe"));

        let multi = crafted_torrent(
            dir.path(),
            "5:filesld6:lengthi10e4:pathl3:sub10:C:evil.txteee4:name4:Pack",
        );
        assert!(read_torrent_preview(&multi).unwrap_err().contains("Unsafe"));
    }

    #[tokio::test]
    async fn test_with_timeout_gives_up_on_a_stuck_future() {
        let stuck = std::future::pending::<Result<u8, String>>();
        let err = with_timeout(stuck, Duration::from_millis(10), "timed out").await.unwrap_err();
        assert_eq!(err, "timed out");
        assert_eq!(with_timeout(async { Ok(7) }, Duration::from_secs(1), "x").await, Ok(7));
    }

    #[test]
    fn test_summary_while_checking_shows_check_progress_but_no_downloaded_bytes() {
        let stats = TorrentStats {
            state: TorrentStatsState::Initializing { paused: false },
            file_progress: vec![],
            error: None,
            progress_bytes: 750, // librqbit puts checked bytes here while initializing
            uploaded_bytes: 0,
            total_bytes: 1000,
            finished: false,
            live: None,
        };
        let s = summary_from_stats(1, "n".into(), "h".into(), "p".into(), &stats);
        assert_eq!(s.status, TorrentStatus::Checking);
        assert_eq!(s.progress, 75.0);
        assert_eq!(s.downloaded_bytes, 0);
        assert_eq!(s.eta_seconds, None);
    }

    #[test]
    fn test_kbps_to_bps_treats_none_and_zero_as_unlimited() {
        assert_eq!(kbps_to_bps(None), None);
        assert_eq!(kbps_to_bps(Some(0)), None);
        assert_eq!(kbps_to_bps(Some(500)).unwrap().get(), 512_000);
        assert_eq!(kbps_to_bps(Some(u64::MAX)).unwrap().get(), u32::MAX);
    }

    #[test]
    fn test_preview_missing_or_corrupt_torrent_file_returns_err() {
        let dir = TempDir::new().unwrap();
        let missing = dir.path().join("nope.torrent");
        assert!(read_torrent_preview(missing.to_str().unwrap()).is_err());
        let corrupt = dir.path().join("bad.torrent");
        std::fs::write(&corrupt, b"this is not bencode").unwrap();
        assert!(read_torrent_preview(corrupt.to_str().unwrap()).is_err());
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn test_preview_valid_multi_file_torrent_lists_files() {
        let dir = TempDir::new().unwrap();
        let tf = make_multi_file_torrent(dir.path(), "Pack").await;
        let p = read_torrent_preview(tf.to_str().unwrap()).unwrap();
        assert_eq!(p.name, "Pack");
        assert_eq!(p.total_bytes, 4000);
        assert_eq!(p.files.len(), 2);
        assert_eq!(p.info_hash.len(), 40);
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn test_engine_init_list_unknown_id_and_shutdown() {
        let dir = TempDir::new().unwrap();
        let engine = offline_engine(dir.path()).await;
        let list = engine.list_torrents();
        assert!(list.torrents.is_empty());
        assert!(!list.global.dht_enabled);
        assert!(engine.get_torrent_details(999).is_err());
        assert!(engine.delete_torrent(999, false).await.is_err());
        assert!(engine.pause_torrent(999).await.is_err());
        engine.shutdown().await;
    }

    /// Networked smoke test against a real, legal torrent (e.g. an Ubuntu ISO .torrent):
    /// `E2E_TORRENT=path/to/file.torrent cargo test -- --ignored e2e`
    /// Resolves it as a DHT-only magnet, waits for verified bytes, then removes it with its files.
    #[tokio::test(flavor = "multi_thread")]
    #[ignore = "needs network and E2E_TORRENT"]
    async fn e2e_magnet_from_real_torrent_downloads_data() {
        let path = std::env::var("E2E_TORRENT").expect("set E2E_TORRENT to a .torrent path");
        let preview = read_torrent_preview(&path).unwrap();
        let magnet = format!("magnet:?xt=urn:btih:{}", preview.info_hash);
        let dir = TempDir::new().unwrap();
        let engine =
            TorrentEngine::new(dir.path().join("dl"), dir.path().join("session"), &AppSettings::default())
                .await
                .unwrap();

        let added = tokio::time::timeout(Duration::from_secs(180), engine.add_magnet(&magnet, None))
            .await
            .expect("magnet metadata not resolved in time")
            .unwrap();
        assert_eq!(added.name, preview.name);
        assert_eq!(added.total_bytes, preview.total_bytes);

        let mut downloaded = 0;
        for _ in 0..180 {
            let s = engine.get_torrent_details(added.id).unwrap().summary;
            downloaded = s.downloaded_bytes;
            if downloaded > 0 {
                println!("verified {downloaded} bytes, {} peers, {} B/s", s.peers_connected, s.download_speed_bps);
                break;
            }
            tokio::time::sleep(Duration::from_secs(1)).await;
        }
        assert!(downloaded > 0, "no data downloaded");
        assert!(engine.list_torrents().global.dht_enabled);

        engine.delete_torrent(added.id, true).await.unwrap();
        engine.shutdown().await;
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn test_add_existing_content_then_details_and_remove_keeps_files() {
        let dir = TempDir::new().unwrap();
        let dl = dir.path().join("dl");
        let tf = make_multi_file_torrent(&dl, "Pack").await;
        let engine = offline_engine(dir.path()).await;

        let added = engine
            .add_torrent_file(tf.to_str().unwrap(), Some(dl.to_string_lossy().into_owned()), None)
            .await
            .unwrap();
        assert_eq!(added.name, "Pack");
        assert_eq!(Path::new(&added.save_path), dl.join("Pack"));

        // Re-adding the same torrent is reported, not silently duplicated.
        assert!(engine.add_torrent_file(tf.to_str().unwrap(), None, None).await.is_err());
        // A magnet for it is rejected up front, before any metadata lookup.
        let magnet = format!("magnet:?xt=urn:btih:{}", added.info_hash);
        assert_eq!(engine.add_magnet(&magnet, None).await.unwrap_err(), ALREADY_ADDED);

        // Existing data is hash-checked; wait for it to finish initializing.
        let mut status = TorrentStatus::Checking;
        for _ in 0..100 {
            status = engine.list_torrents().torrents[0].status;
            if status != TorrentStatus::Checking {
                break;
            }
            tokio::time::sleep(Duration::from_millis(100)).await;
        }
        assert_eq!(status, TorrentStatus::Completed);

        let details = engine.get_torrent_details(added.id).unwrap();
        assert_eq!(details.files.len(), 2);
        assert!(details.files.iter().all(|f| f.included && f.progress == 100.0));
        assert!(engine.update_only_files(added.id, vec![]).await.is_err());

        engine.delete_torrent(added.id, false).await.unwrap();
        assert!(engine.list_torrents().torrents.is_empty());
        assert!(dl.join("Pack").join("a.txt").exists());
        engine.shutdown().await;
    }
}
