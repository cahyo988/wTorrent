import { useId, useState } from "react";
import { Button, FolderField, Modal, inputClass } from "./Modal";

// Hex (40) or base32 (32) BTv1 info hash; the backend validates again.
const MAGNET_RE = /^magnet:\?.*xt=urn:btih:([0-9a-f]{40}|[a-z2-7]{32})(&|$)/i;

interface Props {
  defaultFolder: string;
  onConfirm: (uri: string, folder: string) => void;
  onCancel: () => void;
}

export default function AddMagnetModal({ defaultFolder, onConfirm, onCancel }: Props) {
  const id = useId();
  const [uri, setUri] = useState("");
  const [folder, setFolder] = useState(defaultFolder);
  const trimmed = uri.trim();
  const valid = MAGNET_RE.test(trimmed);

  return (
    <Modal
      title="Add Magnet Link"
      onClose={onCancel}
      footer={
        <>
          <Button onClick={onCancel}>Cancel</Button>
          <Button
            variant="primary"
            disabled={!valid || folder.trim() === ""}
            onClick={() => onConfirm(trimmed, folder.trim())}
          >
            Add
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-1">
        <label htmlFor={id} className="text-xs text-zinc-500">
          Magnet link
        </label>
        <textarea
          id={id}
          autoFocus
          rows={4}
          value={uri}
          onChange={(e) => setUri(e.target.value)}
          placeholder="magnet:?xt=urn:btih:..."
          className={`${inputClass} resize-none font-mono text-xs break-all`}
        />
        {trimmed !== "" && !valid && (
          <p className="text-xs text-red-600 dark:text-red-400">
            Enter a valid magnet link (magnet:?xt=urn:btih:...).
          </p>
        )}
      </div>
      <FolderField value={folder} onChange={setFolder} />
    </Modal>
  );
}
