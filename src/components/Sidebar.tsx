import type { ReactNode } from "react";
import { ArrowDown, ArrowUp, CircleCheck, List, Pause, Search } from "lucide-react";
import type { StatusFilter } from "../types/torrent";

const FILTERS: { key: StatusFilter; label: string; icon: ReactNode }[] = [
  { key: "all", label: "All", icon: <List size={15} /> },
  { key: "downloading", label: "Downloading", icon: <ArrowDown size={15} /> },
  { key: "completed", label: "Completed", icon: <CircleCheck size={15} /> },
  { key: "paused", label: "Paused", icon: <Pause size={15} /> },
  { key: "seeding", label: "Seeding", icon: <ArrowUp size={15} /> },
];

interface Props {
  activeFilter: StatusFilter;
  counts: Record<StatusFilter, number>;
  searchQuery: string;
  onFilterChange: (f: StatusFilter) => void;
  onSearchChange: (q: string) => void;
}

export default function Sidebar({
  activeFilter,
  counts,
  searchQuery,
  onFilterChange,
  onSearchChange,
}: Props) {
  return (
    <aside className="flex w-48 shrink-0 flex-col gap-2 border-r border-zinc-200 bg-zinc-50 p-2 dark:border-zinc-800 dark:bg-zinc-900">
      <label className="flex items-center gap-1.5 rounded border border-zinc-300 bg-white px-2 py-1 focus-within:border-sky-500 dark:border-zinc-700 dark:bg-zinc-950">
        <Search size={14} className="text-zinc-400" />
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Search"
          aria-label="Search torrents"
          className="w-full bg-transparent outline-none select-text"
        />
      </label>
      <nav className="flex flex-col">
        {FILTERS.map((f) => {
          const active = f.key === activeFilter;
          return (
            <button
              key={f.key}
              type="button"
              aria-pressed={active}
              onClick={() => onFilterChange(f.key)}
              className={`flex items-center gap-2 rounded px-2 py-1.5 text-left ${
                active
                  ? "bg-sky-100 font-medium text-sky-800 dark:bg-sky-900/50 dark:text-sky-200"
                  : "text-zinc-700 hover:bg-zinc-200 dark:text-zinc-300 dark:hover:bg-zinc-800"
              }`}
            >
              {f.icon}
              <span className="flex-1">{f.label}</span>
              <span className="text-xs tabular-nums text-zinc-500">{counts[f.key]}</span>
            </button>
          );
        })}
      </nav>
    </aside>
  );
}
