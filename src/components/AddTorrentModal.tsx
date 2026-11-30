import { useState } from "react";
import type { TorrentPreview } from "../types/torrent";
import { formatBytes } from "../lib/format";
import { Button, FolderField, Modal } from "./Modal";

interface Props {
  preview: TorrentPreview;
  defaultFolder: string;
  /** onlyFiles is undefined when every file is selected. */
  onConfirm: (folder: string, onlyFiles: number[] | undefined) => void;
  onCancel: () => void;
}

export default function AddTorrentModal({ preview, defaultFolder, onConfirm, onCancel }: Props) {
  const [folder, setFolder] = useState(defaultFolder);
  const [selected, setSelected] = useState(() => new Set(preview.files.map((f) => f.index)));

  const allSelected = selected.size === preview.files.length;
  const selectedBytes = preview.files
    .filter((f) => selected.has(f.index))
    .reduce((sum, f) => sum + f.length, 0);

  const toggle = (index: number) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });

  const submit = () =>
    onConfirm(folder.trim(), allSelected ? undefined : [...selected].sort((a, b) => a - b));

  return (
    <Modal
      title="Add Torrent"
      wide
      onClose={onCancel}
      footer={
        <>
          <Button onClick={onCancel}>Cancel</Button>
          <Button
            variant="primary"
            onClick={submit}
            disabled={selected.size === 0 || folder.trim() === ""}
          >
            Add
          </Button>
        </>
      }
    >
      <div>
        <p className="font-medium break-all">{preview.name}</p>
        <p className="text-xs text-zinc-500">
          {preview.files.length} file{preview.files.length === 1 ? "" : "s"} ·{" "}
          {formatBytes(preview.totalBytes)}
        </p>
      </div>

      <div className="flex items-center gap-2">
        <Button onClick={() => setSelected(new Set(preview.files.map((f) => f.index)))}>
          Select All
        </Button>
        <Button onClick={() => setSelected(new Set())}>Deselect All</Button>
        <span className="ml-auto text-xs text-zinc-500 tabular-nums">
          Selected: {selected.size} of {preview.files.length} ({formatBytes(selectedBytes)})
        </span>
      </div>

      <ul className="max-h-64 min-h-16 overflow-auto rounded border border-zinc-200 dark:border-zinc-700">
        {preview.files.map((f) => (
          <li
            key={f.index}
            className="flex items-center gap-2 border-b border-zinc-100 px-2 py-1 last:border-b-0 dark:border-zinc-800"
          >
            <input
              type="checkbox"
              aria-label={f.name}
              checked={selected.has(f.index)}
              onChange={() => toggle(f.index)}
            />
            <span className="min-w-0 flex-1 truncate" title={f.name}>
              {f.name}
            </span>
            <span className="text-xs text-zinc-500 tabular-nums">{formatBytes(f.length)}</span>
          </li>
        ))}
      </ul>

      <FolderField value={folder} onChange={setFolder} />
      {preview.files.length > 1 && (
        <p className="text-xs text-zinc-500">
          Files are saved in a subfolder named after the torrent.
        </p>
      )}
    </Modal>
  );
}
