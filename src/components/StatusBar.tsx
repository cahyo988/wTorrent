import { ArrowDown, ArrowUp } from "lucide-react";
import type { GlobalStats } from "../types/torrent";
import { formatSpeed } from "../lib/format";

export default function StatusBar({ global }: { global: GlobalStats | null }) {
  const g = global ?? {
    downloadSpeedBps: 0,
    uploadSpeedBps: 0,
    activeCount: 0,
    totalCount: 0,
    dhtEnabled: false,
  };
  return (
    <footer className="flex items-center gap-4 border-t border-zinc-200 bg-zinc-50 px-3 py-1 text-xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
      <span className="flex items-center gap-1 tabular-nums">
        <ArrowDown size={13} className="text-sky-500" />
        {formatSpeed(g.downloadSpeedBps)}
      </span>
      <span className="flex items-center gap-1 tabular-nums">
        <ArrowUp size={13} className="text-green-500" />
        {formatSpeed(g.uploadSpeedBps)}
      </span>
      <span className="tabular-nums">
        Active: {g.activeCount} / {g.totalCount}
      </span>
      <div className="flex-1" />
      <span className="flex items-center gap-1.5">
        <span
          className={`h-2 w-2 rounded-full ${g.dhtEnabled ? "bg-green-500" : "bg-zinc-400"}`}
        />
        DHT: {g.dhtEnabled ? "On" : "Off"}
      </span>
    </footer>
  );
}
