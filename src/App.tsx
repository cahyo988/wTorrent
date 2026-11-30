import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Toolbar from "./components/Toolbar";
import Sidebar from "./components/Sidebar";
import TorrentTable from "./components/TorrentTable";
import StatusBar from "./components/StatusBar";
import DetailPanel from "./components/DetailPanel";
import AddTorrentModal from "./components/AddTorrentModal";
import AddMagnetModal from "./components/AddMagnetModal";
import RemoveTorrentModal from "./components/RemoveTorrentModal";
import SettingsModal from "./components/SettingsModal";
import { Loader2 } from "lucide-react";
import { countByFilter, filterTorrents, magnetLabel } from "./lib/format";
import { onTorrentFileDrop, pickTorrentFile, torrentApi } from "./lib/tauri";
import type {
  AppSettings,
  StatusFilter,
  TorrentDetails,
  TorrentListResponse,
  TorrentPreview,
  TorrentSummary,
} from "./types/torrent";

type ModalState =
  | { kind: "addFile"; path: string; preview: TorrentPreview }
  | { kind: "addMagnet" }
  | { kind: "remove"; torrent: TorrentSummary }
  | { kind: "settings" }
  | null;

interface Toast {
  id: number;
  text: string;
  error: boolean;
}

const POLL_MS = 1000;

function errorText(e: unknown): string {
  if (typeof e === "string") return e;
  if (e instanceof Error) return e.message;
  return String(e);
}

export default function App() {
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [list, setList] = useState<TorrentListResponse | null>(null);
  const [details, setDetails] = useState<TorrentDetails | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [filter, setFilter] = useState<StatusFilter>("all");
  const [query, setQuery] = useState("");
  const [modal, setModal] = useState<ModalState>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [pendingMagnets, setPendingMagnets] = useState<{ key: number; label: string }[]>([]);
  const toastSeq = useRef(0);
  const pendingSeq = useRef(0);
  const selectedRef = useRef<number | null>(null);
  selectedRef.current = selectedId;

  const toast = useCallback((text: string, error = false) => {
    const id = ++toastSeq.current;
    setToasts((t) => [...t, { id, text, error }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), error ? 6000 : 3500);
  }, []);

  const refresh = useCallback(async () => {
    try {
      setList(await torrentApi.listTorrents());
    } catch (e) {
      console.error("list_torrents failed", e);
    }
    const id = selectedRef.current;
    if (id === null) {
      setDetails(null);
      return;
    }
    try {
      const d = await torrentApi.getTorrentDetails(id);
      // Ignore a late answer for a torrent that is no longer selected.
      if (selectedRef.current === id) setDetails(d);
    } catch {
      if (selectedRef.current === id) setDetails(null);
    }
  }, []);

  useEffect(() => {
    torrentApi
      .getSettings()
      .then(setSettings)
      .catch((e) => toast(`Could not load settings: ${errorText(e)}`, true));
  }, [toast]);

  useEffect(() => {
    const theme = settings?.theme ?? "dark";
    document.documentElement.classList.toggle("dark", theme === "dark");
    document.documentElement.style.colorScheme = theme;
  }, [settings?.theme]);

  useEffect(() => {
    void refresh();
    const handle = setInterval(refresh, POLL_MS);
    return () => clearInterval(handle);
  }, [refresh]);

  // Load details right away when the selection changes instead of waiting for the next tick.
  useEffect(() => {
    void refresh();
  }, [selectedId, refresh]);

  // Drop the selection when its torrent leaves the list.
  useEffect(() => {
    if (selectedId !== null && list && !list.torrents.some((t) => t.id === selectedId)) {
      setSelectedId(null);
    }
  }, [list, selectedId]);

  // Desktop feel: no browser context menu except in text fields (paste a magnet link).
  useEffect(() => {
    const onMenu = (e: MouseEvent) => {
      const el = e.target as HTMLElement;
      if (!el.closest("input, textarea")) e.preventDefault();
    };
    document.addEventListener("contextmenu", onMenu);
    return () => document.removeEventListener("contextmenu", onMenu);
  }, []);

  const run = useCallback(
    async (action: () => Promise<unknown>) => {
      try {
        await action();
      } catch (e) {
        toast(errorText(e), true);
      }
      void refresh();
    },
    [refresh, toast],
  );

  const openAddFile = useCallback(
    async (path: string) => {
      try {
        const preview = await torrentApi.previewTorrentFile(path);
        setModal({ kind: "addFile", path, preview });
      } catch (e) {
        toast(errorText(e), true);
      }
    },
    [toast],
  );

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    let cancelled = false;
    onTorrentFileDrop((paths) => {
      const file = paths.find((p) => p.toLowerCase().endsWith(".torrent"));
      if (file) void openAddFile(file);
      else toast("Only .torrent files can be dropped here.", true);
    })
      .then((fn) => (cancelled ? fn() : (unlisten = fn)))
      .catch((e) => console.error("drag-and-drop unavailable", e));
    return () => {
      cancelled = true;
      unlisten?.();
    };
  }, [openAddFile, toast]);

  const torrents = list?.torrents ?? [];
  const visible = useMemo(() => filterTorrents(torrents, filter, query), [torrents, filter, query]);
  const counts = useMemo(() => countByFilter(torrents), [torrents]);
  const selected = torrents.find((t) => t.id === selectedId) ?? null;
  const defaultFolder = settings?.defaultDownloadDir ?? "";
  const closeModal = useCallback(() => setModal(null), []);

  const pause = (t: TorrentSummary) => run(() => torrentApi.pauseTorrent(t.id));
  const resume = (t: TorrentSummary) => run(() => torrentApi.resumeTorrent(t.id));
  const openFolder = (t: TorrentSummary) => run(() => torrentApi.openFolder(t.savePath));
  const askRemove = (t: TorrentSummary) => setModal({ kind: "remove", torrent: t });

  const addFile = async () => {
    try {
      const path = await pickTorrentFile();
      if (path) await openAddFile(path);
    } catch (e) {
      toast(errorText(e), true);
    }
  };

  const confirmAddFile = (path: string) => (folder: string, onlyFiles: number[] | undefined) => {
    setModal(null);
    void run(async () => {
      const t = await torrentApi.addTorrentFile(path, folder, onlyFiles);
      setSelectedId(t.id);
    });
  };

  const confirmMagnet = (uri: string, folder: string) => {
    setModal(null);
    const pending = { key: ++pendingSeq.current, label: magnetLabel(uri) };
    setPendingMagnets((p) => [...p, pending]);
    // Not awaited: metadata lookup can take minutes and must not block the UI.
    void run(async () => {
      try {
        const t = await torrentApi.addMagnet(uri, folder);
        toast(`Added ${t.name}`);
        setSelectedId(t.id);
      } finally {
        setPendingMagnets((p) => p.filter((x) => x.key !== pending.key));
      }
    });
  };

  const confirmRemove = (t: TorrentSummary) => (deleteFiles: boolean) => {
    setModal(null);
    void run(async () => {
      await torrentApi.deleteTorrent(t.id, deleteFiles);
      if (selectedRef.current === t.id) setSelectedId(null);
    });
  };

  const saveSettings = async (next: AppSettings) => {
    try {
      await torrentApi.saveSettings(next);
      setSettings(next);
      setModal(null);
    } catch (e) {
      toast(errorText(e), true);
    }
  };

  const updateFiles = (indices: number[]) => {
    if (selectedId !== null) void run(() => torrentApi.updateOnlyFiles(selectedId, indices));
  };

  return (
    <div className="flex h-full flex-col bg-white text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      <Toolbar
        selectedTorrent={selected}
        onAddFile={addFile}
        onAddMagnet={() => setModal({ kind: "addMagnet" })}
        onPause={() => selected && pause(selected)}
        onResume={() => selected && resume(selected)}
        onRemove={() => selected && askRemove(selected)}
        onOpenFolder={() => selected && openFolder(selected)}
        onOpenSettings={() => setModal({ kind: "settings" })}
      />
      <div className="flex min-h-0 flex-1">
        <Sidebar
          activeFilter={filter}
          counts={counts}
          searchQuery={query}
          onFilterChange={setFilter}
          onSearchChange={setQuery}
        />
        <main className="flex min-w-0 flex-1 flex-col">
          {pendingMagnets.length > 0 && (
            <ul
              role="status"
              className="border-b border-zinc-200 bg-amber-50 px-3 py-1 text-amber-800 dark:border-zinc-800 dark:bg-amber-950/40 dark:text-amber-300"
            >
              {pendingMagnets.map((m) => (
                <li key={m.key} className="flex items-center gap-2 truncate">
                  <Loader2 size={13} className="shrink-0 animate-spin" />
                  <span>Fetching metadata:</span>
                  <span className="truncate font-medium">{m.label}</span>
                </li>
              ))}
            </ul>
          )}
          <TorrentTable
            torrents={visible}
            selectedId={selectedId}
            onSelect={setSelectedId}
            onPause={pause}
            onResume={resume}
            onRemove={askRemove}
            onOpenFolder={openFolder}
          />
          {details && <DetailPanel details={details} onUpdateFiles={updateFiles} />}
        </main>
      </div>
      <StatusBar global={list?.global ?? null} />

      {modal?.kind === "addFile" && (
        <AddTorrentModal
          preview={modal.preview}
          defaultFolder={defaultFolder}
          onConfirm={confirmAddFile(modal.path)}
          onCancel={closeModal}
        />
      )}
      {modal?.kind === "addMagnet" && (
        <AddMagnetModal defaultFolder={defaultFolder} onConfirm={confirmMagnet} onCancel={closeModal} />
      )}
      {modal?.kind === "remove" && (
        <RemoveTorrentModal
          torrent={modal.torrent}
          onConfirm={confirmRemove(modal.torrent)}
          onCancel={closeModal}
        />
      )}
      {modal?.kind === "settings" && settings && (
        <SettingsModal settings={settings} onSave={saveSettings} onCancel={closeModal} />
      )}

      <div className="pointer-events-none fixed right-3 bottom-9 z-50 flex max-w-sm flex-col gap-2">
        {toasts.map((t) => (
          <div
            key={t.id}
            role={t.error ? "alert" : "status"}
            className={`pointer-events-auto rounded px-3 py-2 shadow-lg select-text ${
              t.error ? "bg-red-600 text-white" : "bg-zinc-800 text-white dark:bg-zinc-700"
            }`}
          >
            {t.text}
          </div>
        ))}
      </div>
    </div>
  );
}
