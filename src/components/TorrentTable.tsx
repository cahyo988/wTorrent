import { useEffect, useMemo, useState } from "react";
import type { TorrentStatus, TorrentSummary } from "../types/torrent";
import {
  STATUS_LABEL,
  canPause,
  canResume,
  formatBytes,
  formatEta,
  formatProgress,
  formatSpeed,
} from "../lib/format";

type SortKey =
  | "name"
  | "totalBytes"
  | "progress"
  | "status"
  | "downloadSpeedBps"
  | "uploadSpeedBps"
  | "etaSeconds"
  | "peersConnected";

const COLUMNS: { key: SortKey; label: string; className: string }[] = [
  { key: "name", label: "Name", className: "text-left" },
  { key: "totalBytes", label: "Size", className: "w-24 text-right" },
  { key: "progress", label: "Progress", className: "w-40 text-left" },
  { key: "status", label: "Status", className: "w-28 text-left" },
  { key: "downloadSpeedBps", label: "Down Speed", className: "w-28 text-right" },
  { key: "uploadSpeedBps", label: "Up Speed", className: "w-28 text-right" },
  { key: "etaSeconds", label: "ETA", className: "w-20 text-right" },
  { key: "peersConnected", label: "Peers", className: "w-20 text-right" },
];

export const STATUS_COLOR: Record<TorrentStatus, string> = {
  downloading: "text-sky-600 dark:text-sky-400",
  seeding: "text-green-600 dark:text-green-400",
  completed: "text-emerald-700 dark:text-emerald-400",
  paused: "text-zinc-500 dark:text-zinc-400",
  checking: "text-amber-600 dark:text-amber-400",
  error: "text-red-600 dark:text-red-400",
};

export const BAR_COLOR: Record<TorrentStatus, string> = {
  downloading: "bg-sky-500",
  seeding: "bg-green-500",
  completed: "bg-emerald-500",
  paused: "bg-zinc-400",
  checking: "bg-amber-500",
  error: "bg-red-500",
};

function sortValue(t: TorrentSummary, key: SortKey): string | number {
  if (key === "etaSeconds") return t.etaSeconds ?? Number.POSITIVE_INFINITY;
  return t[key];
}

export function ProgressBar({ progress, color }: { progress: number; color: string }) {
  return (
    <div className="relative h-4 overflow-hidden rounded-sm bg-zinc-200 dark:bg-zinc-700">
      <div
        className={`h-full ${color}`}
        style={{ width: `${Math.min(100, Math.max(0, progress || 0))}%` }}
      />
      <span className="absolute inset-0 text-center text-[11px] leading-4 font-medium tabular-nums text-zinc-900 dark:text-white">
        {formatProgress(progress)}
      </span>
    </div>
  );
}

interface Props {
  torrents: TorrentSummary[];
  selectedId: number | null;
  onSelect: (id: number) => void;
  onPause: (t: TorrentSummary) => void;
  onResume: (t: TorrentSummary) => void;
  onRemove: (t: TorrentSummary) => void;
  onOpenFolder: (t: TorrentSummary) => void;
}

interface Menu {
  torrent: TorrentSummary;
  x: number;
  y: number;
}

export default function TorrentTable({
  torrents,
  selectedId,
  onSelect,
  onPause,
  onResume,
  onRemove,
  onOpenFolder,
}: Props) {
  const [sort, setSort] = useState<{ key: SortKey; asc: boolean } | null>(null);
  const [menu, setMenu] = useState<Menu | null>(null);

  const rows = useMemo(() => {
    if (!sort) return torrents;
    const dir = sort.asc ? 1 : -1;
    return [...torrents].sort((a, b) => {
      const va = sortValue(a, sort.key);
      const vb = sortValue(b, sort.key);
      const cmp =
        typeof va === "string" && typeof vb === "string"
          ? va.localeCompare(vb, undefined, { numeric: true, sensitivity: "base" })
          : Number(va) - Number(vb);
      return cmp * dir;
    });
  }, [torrents, sort]);

  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("click", close);
    window.addEventListener("blur", close);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("click", close);
      window.removeEventListener("blur", close);
      window.removeEventListener("keydown", onKey);
    };
  }, [menu]);

  const toggleSort = (key: SortKey) =>
    setSort((s) => (s?.key === key ? { key, asc: !s.asc } : { key, asc: true }));

  const menuAction = (fn: (t: TorrentSummary) => void) => () => {
    if (menu) fn(menu.torrent);
    setMenu(null);
  };

  return (
    <div className="relative min-h-0 flex-1 overflow-auto">
      <table className="w-full table-fixed border-collapse">
        <thead className="sticky top-0 z-10 bg-zinc-100 dark:bg-zinc-800">
          <tr>
            {COLUMNS.map((c) => (
              <th
                key={c.key}
                scope="col"
                onClick={() => toggleSort(c.key)}
                aria-sort={
                  sort?.key === c.key ? (sort.asc ? "ascending" : "descending") : undefined
                }
                className={`${c.className} cursor-pointer border-b border-r border-zinc-200 px-2 py-1 text-xs font-semibold text-zinc-600 hover:bg-zinc-200 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-700`}
              >
                {c.label}
                {sort?.key === c.key && (sort.asc ? " ▲" : " ▼")}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && (
            <tr>
              <td colSpan={COLUMNS.length} className="py-16 text-center text-zinc-500">
                No torrents yet. Add a .torrent file or magnet link, or drop a .torrent file here.
              </td>
            </tr>
          )}
          {rows.map((t) => {
            const selected = t.id === selectedId;
            return (
              <tr
                key={t.id}
                aria-selected={selected}
                onClick={() => onSelect(t.id)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  onSelect(t.id);
                  setMenu({ torrent: t, x: e.clientX, y: e.clientY });
                }}
                className={`cursor-default border-b border-zinc-100 dark:border-zinc-800 ${
                  selected
                    ? "bg-sky-100 dark:bg-sky-900/50"
                    : "hover:bg-zinc-50 dark:hover:bg-zinc-800/60"
                }`}
              >
                <td className="truncate px-2 py-1" title={t.error ?? t.name}>
                  {t.name}
                </td>
                <td className="px-2 py-1 text-right tabular-nums">{formatBytes(t.totalBytes)}</td>
                <td className="px-2 py-1">
                  <ProgressBar progress={t.progress} color={BAR_COLOR[t.status]} />
                </td>
                <td className={`px-2 py-1 ${STATUS_COLOR[t.status]}`}>{STATUS_LABEL[t.status]}</td>
                <td className="px-2 py-1 text-right tabular-nums">{formatSpeed(t.downloadSpeedBps)}</td>
                <td className="px-2 py-1 text-right tabular-nums">{formatSpeed(t.uploadSpeedBps)}</td>
                <td className="px-2 py-1 text-right tabular-nums">{formatEta(t.etaSeconds)}</td>
                <td className="px-2 py-1 text-right tabular-nums">
                  {t.peersConnected} ({t.peersSeen})
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {menu && (
        <div
          role="menu"
          style={{ left: menu.x, top: menu.y }}
          className="fixed z-50 min-w-36 rounded border border-zinc-200 bg-white py-1 shadow-lg dark:border-zinc-700 dark:bg-zinc-800"
        >
          {canPause(menu.torrent) && <MenuItem label="Pause" onClick={menuAction(onPause)} />}
          {canResume(menu.torrent) && <MenuItem label="Resume" onClick={menuAction(onResume)} />}
          <MenuItem label="Open Folder" onClick={menuAction(onOpenFolder)} />
          <div className="my-1 border-t border-zinc-200 dark:border-zinc-700" />
          <MenuItem label="Remove" onClick={menuAction(onRemove)} danger />
        </div>
      )}
    </div>
  );
}

function MenuItem({
  label,
  onClick,
  danger,
}: {
  label: string;
  onClick: () => void;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onClick}
      className={`block w-full px-3 py-1 text-left hover:bg-zinc-100 dark:hover:bg-zinc-700 ${
        danger ? "text-red-600 dark:text-red-400" : ""
      }`}
    >
      {label}
    </button>
  );
}
