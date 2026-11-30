import type { TorrentSummary } from "../types/torrent";

export function makeTorrent(overrides: Partial<TorrentSummary> = {}): TorrentSummary {
  return {
    id: 1,
    name: "ubuntu-24.04-desktop-amd64.iso",
    infoHash: "a".repeat(40),
    totalBytes: 1073741824,
    downloadedBytes: 536870912,
    uploadedBytes: 0,
    progress: 50,
    status: "downloading",
    downloadSpeedBps: 2048,
    uploadSpeedBps: 0,
    etaSeconds: 65,
    peersConnected: 3,
    peersSeen: 10,
    savePath: "C:/Users/me/Downloads",
    error: null,
    ...overrides,
  };
}
