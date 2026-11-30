import { useState } from "react";
import type { TorrentSummary } from "../types/torrent";
import { Button, Modal } from "./Modal";

interface Props {
  torrent: TorrentSummary;
  onConfirm: (deleteFiles: boolean) => void;
  onCancel: () => void;
}

export default function RemoveTorrentModal({ torrent, onConfirm, onCancel }: Props) {
  // Safety default: never delete user data unless explicitly asked.
  const [deleteFiles, setDeleteFiles] = useState(false);
  return (
    <Modal
      title="Remove Torrent"
      onClose={onCancel}
      footer={
        <>
          <Button onClick={onCancel}>Cancel</Button>
          <Button variant="danger" onClick={() => onConfirm(deleteFiles)}>
            Remove
          </Button>
        </>
      }
    >
      <p>Are you sure you want to remove this torrent from the list?</p>
      <p className="font-medium break-all">{torrent.name}</p>
      <label className="flex items-center gap-2">
        <input
          type="checkbox"
          checked={deleteFiles}
          onChange={(e) => setDeleteFiles(e.target.checked)}
        />
        Also delete downloaded files from disk
      </label>
      {deleteFiles && (
        <p className="text-xs text-red-600 dark:text-red-400">
          Downloaded files will be permanently deleted.
        </p>
      )}
    </Modal>
  );
}
