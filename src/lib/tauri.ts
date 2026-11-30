import { invoke } from "@tauri-apps/api/core";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { open } from "@tauri-apps/plugin-dialog";
import type {
  AppSettings,
  TorrentDetails,
  TorrentListResponse,
  TorrentPreview,
  TorrentSummary,
} from "../types/torrent";

// Tauri maps camelCase argument keys to the snake_case Rust parameters.
export const torrentApi = {
  previewTorrentFile: (path: string) => invoke<TorrentPreview>("preview_torrent_file", { path }),
  addTorrentFile: (path: string, outputFolder?: string, onlyFiles?: number[]) =>
    invoke<TorrentSummary>("add_torrent_file", { path, outputFolder, onlyFiles }),
  addMagnet: (uri: string, outputFolder?: string) =>
    invoke<TorrentSummary>("add_magnet", { uri, outputFolder }),
  listTorrents: () => invoke<TorrentListResponse>("list_torrents"),
  getTorrentDetails: (id: number) => invoke<TorrentDetails>("get_torrent_details", { id }),
  pauseTorrent: (id: number) => invoke<void>("pause_torrent", { id }),
  resumeTorrent: (id: number) => invoke<void>("resume_torrent", { id }),
  deleteTorrent: (id: number, deleteFiles: boolean) =>
    invoke<void>("delete_torrent", { id, deleteFiles }),
  updateOnlyFiles: (id: number, fileIndices: number[]) =>
    invoke<void>("update_only_files", { id, fileIndices }),
  openFolder: (path: string) => invoke<void>("open_folder", { path }),
  getSettings: () => invoke<AppSettings>("get_settings"),
  saveSettings: (settings: AppSettings) => invoke<void>("save_settings", { settings }),
};

export async function pickTorrentFile(): Promise<string | null> {
  const picked = await open({
    multiple: false,
    directory: false,
    filters: [{ name: "Torrent files", extensions: ["torrent"] }],
  });
  return typeof picked === "string" ? picked : null;
}

/** Subscribes to files dropped on the window; resolves to an unsubscribe function. */
export function onTorrentFileDrop(handler: (paths: string[]) => void): Promise<() => void> {
  return getCurrentWebview().onDragDropEvent((event) => {
    if (event.payload.type === "drop") handler(event.payload.paths);
  });
}

export async function pickDownloadFolder(defaultPath?: string): Promise<string | null> {
  const picked = await open({ multiple: false, directory: true, defaultPath });
  return typeof picked === "string" ? picked : null;
}
