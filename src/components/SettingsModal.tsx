import { useId, useState } from "react";
import type { AppSettings, Theme } from "../types/torrent";
import { Button, FolderField, Modal, inputClass } from "./Modal";

/** "" or 0 means unlimited (null); undefined means invalid input. */
function parseLimit(value: string): number | null | undefined {
  const v = value.trim();
  if (v === "") return null;
  if (!/^\d+$/.test(v)) return undefined;
  const n = Number(v);
  return n === 0 ? null : n;
}

interface Props {
  settings: AppSettings;
  onSave: (settings: AppSettings) => void;
  onCancel: () => void;
}

export default function SettingsModal({ settings, onSave, onCancel }: Props) {
  const [dir, setDir] = useState(settings.defaultDownloadDir);
  const [theme, setTheme] = useState<Theme>(settings.theme);
  const [down, setDown] = useState(settings.downloadLimitKbps?.toString() ?? "");
  const [up, setUp] = useState(settings.uploadLimitKbps?.toString() ?? "");
  const downLimit = parseLimit(down);
  const upLimit = parseLimit(up);
  const invalid = downLimit === undefined || upLimit === undefined || dir.trim() === "";

  return (
    <Modal
      title="Settings"
      onClose={onCancel}
      footer={
        <>
          <Button onClick={onCancel}>Cancel</Button>
          <Button
            variant="primary"
            disabled={invalid}
            onClick={() =>
              onSave({
                defaultDownloadDir: dir.trim(),
                theme,
                downloadLimitKbps: downLimit ?? null,
                uploadLimitKbps: upLimit ?? null,
              })
            }
          >
            Save
          </Button>
        </>
      }
    >
      <FolderField label="Default download folder" value={dir} onChange={setDir} />
      <SelectField label="Theme" value={theme} onChange={(v) => setTheme(v as Theme)} />
      <LimitField label="Download limit" value={down} onChange={setDown} invalid={downLimit === undefined} />
      <LimitField label="Upload limit" value={up} onChange={setUp} invalid={upLimit === undefined} />
    </Modal>
  );
}

function SelectField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-xs text-zinc-500">
        {label}
      </label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)} className={inputClass}>
        <option value="dark">Dark</option>
        <option value="light">Light</option>
      </select>
    </div>
  );
}

function LimitField({
  label,
  value,
  onChange,
  invalid,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  invalid: boolean;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-xs text-zinc-500">
        {label} (KB/s)
      </label>
      <input
        id={id}
        inputMode="numeric"
        value={value}
        placeholder="Unlimited"
        onChange={(e) => onChange(e.target.value)}
        className={inputClass}
      />
      {invalid && (
        <p className="text-xs text-red-600 dark:text-red-400">
          Enter a whole number, or leave empty for unlimited.
        </p>
      )}
    </div>
  );
}
