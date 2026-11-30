// Mirrors the Rust IPC DTOs in src-tauri/src/models.rs and settings.rs (serde camelCase).

export type TorrentStatus =
  | "downloading"
  | "seeding"
  | "paused"
  | "completed"
  | "checking"
  | "error";

export type StatusFilter = "all" | "downloading" | "completed" | "paused" | "seeding";

export interface TorrentSummary {
  id: number;
  name: string;
  infoHash: string;
  totalBytes: number;
  downloadedBytes: number;
  uploadedBytes: number;
  progress: number;
  status: TorrentStatus;
  downloadSpeedBps: number;
  uploadSpeedBps: number;
  etaSeconds: number | null;
  peersConnected: number;
  peersSeen: number;
  savePath: string;
  error: string | null;
}

export interface TorrentFileInfo {
  index: number;
  name: string;
  length: number;
  downloadedBytes: number;
  progress: number;
  included: boolean;
}

export interface TorrentDetails {
  summary: TorrentSummary;
  files: TorrentFileInfo[];
}

export interface TorrentPreviewFile {
  index: number;
  name: string;
  length: number;
}

export interface TorrentPreview {
  name: string;
  infoHash: string;
  totalBytes: number;
  files: TorrentPreviewFile[];
}

export interface GlobalStats {
  downloadSpeedBps: number;
  uploadSpeedBps: number;
  activeCount: number;
  totalCount: number;
  dhtEnabled: boolean;
}

export interface TorrentListResponse {
  torrents: TorrentSummary[];
  global: GlobalStats;
}

export type Theme = "dark" | "light";

export interface AppSettings {
  defaultDownloadDir: string;
  theme: Theme;
  downloadLimitKbps: number | null;
  uploadLimitKbps: number | null;
}
