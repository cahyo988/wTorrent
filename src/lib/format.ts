import type { StatusFilter, TorrentStatus, TorrentSummary } from "../types/torrent";

const UNITS = ["KB", "MB", "GB", "TB"];

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < UNITS.length - 1) {
    value /= 1024;
    unit++;
  }
  return `${value.toFixed(unit === 0 ? 1 : 2)} ${UNITS[unit]}`;
}

export function formatSpeed(bps: number): string {
  return `${formatBytes(bps)}/s`;
}

export function formatEta(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds) || seconds < 0) return "∞";
  const s = Math.floor(seconds);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s % 60}s`;
  return `${s}s`;
}

export function formatProgress(progress: number): string {
  const p = Number.isFinite(progress) ? Math.min(100, Math.max(0, progress)) : 0;
  return `${p.toFixed(1)}%`;
}

// "completed" follows uTorrent: every finished torrent, seeding or not.
const FILTER_STATUSES: Record<Exclude<StatusFilter, "all">, TorrentStatus[]> = {
  downloading: ["downloading", "checking"],
  completed: ["completed", "seeding"],
  seeding: ["seeding"],
  paused: ["paused"],
};

function matchesFilter(t: TorrentSummary, filter: StatusFilter): boolean {
  return filter === "all" || FILTER_STATUSES[filter].includes(t.status);
}

export function filterTorrents(
  torrents: TorrentSummary[],
  filter: StatusFilter,
  query: string,
): TorrentSummary[] {
  const q = query.trim().toLowerCase();
  return torrents.filter(
    (t) => matchesFilter(t, filter) && (q === "" || t.name.toLowerCase().includes(q)),
  );
}

export function countByFilter(torrents: TorrentSummary[]): Record<StatusFilter, number> {
  const count = (f: StatusFilter) => torrents.filter((t) => matchesFilter(t, f)).length;
  return {
    all: torrents.length,
    downloading: count("downloading"),
    completed: count("completed"),
    seeding: count("seeding"),
    paused: count("paused"),
  };
}

/** Display name (dn=) of a magnet link, else its info hash. */
export function magnetLabel(uri: string): string {
  const params = new URLSearchParams(uri.slice(uri.indexOf("?") + 1));
  return params.get("dn") || (params.get("xt") ?? uri).replace(/^urn:btih:/i, "");
}

export const STATUS_LABEL: Record<TorrentStatus, string> = {
  downloading: "Downloading",
  seeding: "Seeding",
  paused: "Paused",
  completed: "Completed",
  checking: "Checking",
  error: "Error",
};

export const canResume = (t: TorrentSummary) => t.status === "paused" || t.status === "error";
export const canPause = (t: TorrentSummary) => !canResume(t);
