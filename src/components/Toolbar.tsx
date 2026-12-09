import type { ReactNode } from "react";
import { FilePlus2, FolderOpen, Magnet, Pause, Play, Settings, Trash2 } from "lucide-react";
import type { TorrentSummary } from "../types/torrent";
import { canPause, canResume } from "../lib/format";

interface Props {
  selectedTorrent: TorrentSummary | null;
  onAddFile: () => void;
  onAddMagnet: () => void;
  onPause: () => void;
  onResume: () => void;
  onRemove: () => void;
  onOpenFolder: () => void;
  onOpenSettings: () => void;
}

export default function Toolbar({
  selectedTorrent: t,
  onAddFile,
  onAddMagnet,
  onPause,
  onResume,
  onRemove,
  onOpenFolder,
  onOpenSettings,
}: Props) {
  return (
    <header className="flex items-center gap-1 border-b border-zinc-200 bg-zinc-50 px-2 py-1.5 dark:border-zinc-800 dark:bg-zinc-900">
      <div className="flex items-center gap-2 pr-1">
        <img
          src="/wtorrent-logo.svg"
          alt="wTorrent logo"
          className="h-6 w-6 shrink-0"
          draggable={false}
        />
        <span className="text-sm font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
          wTorrent
        </span>
      </div>
      <Divider />
      <ToolButton icon={<FilePlus2 size={16} />} label="Add .torrent" onClick={onAddFile} />
      <ToolButton icon={<Magnet size={16} />} label="Add Magnet" onClick={onAddMagnet} />
      <Divider />
      <ToolButton
        icon={<Pause size={16} />}
        label="Pause"
        onClick={onPause}
        disabled={!t || !canPause(t)}
      />
      <ToolButton
        icon={<Play size={16} />}
        label="Resume"
        onClick={onResume}
        disabled={!t || !canResume(t)}
      />
      <ToolButton icon={<Trash2 size={16} />} label="Remove" onClick={onRemove} disabled={!t} />
      <Divider />
      <ToolButton
        icon={<FolderOpen size={16} />}
        label="Open Folder"
        onClick={onOpenFolder}
        disabled={!t}
      />
      <div className="flex-1" />
      <ToolButton icon={<Settings size={16} />} label="Settings" onClick={onOpenSettings} />
    </header>
  );
}

function Divider() {
  return <div className="mx-1 h-5 w-px bg-zinc-300 dark:bg-zinc-700" />;
}

function ToolButton({
  icon,
  label,
  onClick,
  disabled,
}: {
  icon: ReactNode;
  label: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={label}
      className="flex items-center gap-1.5 rounded px-2 py-1 text-zinc-700 hover:bg-zinc-200 disabled:cursor-default disabled:opacity-40 disabled:hover:bg-transparent dark:text-zinc-200 dark:hover:bg-zinc-800"
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}
