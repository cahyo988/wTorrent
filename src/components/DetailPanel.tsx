import { useEffect, useState, type ReactNode } from "react";
import type { TorrentDetails } from "../types/torrent";
import { STATUS_LABEL, formatBytes, formatEta, formatSpeed } from "../lib/format";
import { BAR_COLOR, ProgressBar } from "./TorrentTable";

type Tab = "general" | "files" | "peers";

const TABS: { key: Tab; label: string }[] = [
  { key: "general", label: "General" },
  { key: "files", label: "Files" },
  { key: "peers", label: "Peers / Stats" },
];

interface Props {
  details: TorrentDetails;
  onUpdateFiles: (fileIndices: number[]) => void;
}

export default function DetailPanel({ details, onUpdateFiles }: Props) {
  const [tab, setTab] = useState<Tab>("general");
  const [warning, setWarning] = useState<string | null>(null);
  const s = details.summary;

  useEffect(() => setWarning(null), [s.id]);

  const toggleFile = (index: number, include: boolean) => {
    const next = details.files
      .filter((f) => (f.index === index ? include : f.included))
      .map((f) => f.index);
    if (next.length === 0) {
      setWarning("At least one file must stay selected. Remove the torrent instead to stop it.");
      return;
    }
    setWarning(null);
    onUpdateFiles(next);
  };

  return (
    <section className="flex h-56 shrink-0 flex-col border-t border-zinc-200 dark:border-zinc-800">
      <div role="tablist" className="flex gap-1 bg-zinc-50 px-2 pt-1 dark:bg-zinc-900">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={tab === t.key}
            onClick={() => setTab(t.key)}
            className={`rounded-t px-3 py-1 ${
              tab === t.key
                ? "bg-white font-medium dark:bg-zinc-950"
                : "text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div role="tabpanel" className="min-h-0 flex-1 overflow-auto p-3">
        {tab === "general" && (
          <div className="flex flex-col gap-2">
            {s.error && (
              <div className="rounded border border-red-300 bg-red-50 px-2 py-1 text-red-700 select-text dark:border-red-800 dark:bg-red-950 dark:text-red-300">
                {s.error}
              </div>
            )}
            <dl className="grid grid-cols-[8rem_1fr] gap-x-4 gap-y-1">
              <Field label="Name">{s.name}</Field>
              <Field label="Info Hash">
                <span className="font-mono text-xs">{s.infoHash}</span>
              </Field>
              <Field label="Save Path">{s.savePath}</Field>
              <Field label="Status">{STATUS_LABEL[s.status]}</Field>
              <Field label="Size">{formatBytes(s.totalBytes)}</Field>
              <Field label="Downloaded">{formatBytes(s.downloadedBytes)}</Field>
              <Field label="Uploaded">{formatBytes(s.uploadedBytes)}</Field>
            </dl>
          </div>
        )}

        {tab === "files" && (
          <div className="flex flex-col gap-2">
            {warning && <p className="text-amber-600 dark:text-amber-400">{warning}</p>}
            {details.files.length === 0 ? (
              <p className="text-zinc-500">File list is not available yet.</p>
            ) : (
              <table className="w-full table-fixed">
                <thead className="text-xs text-zinc-500">
                  <tr>
                    <th className="w-8" />
                    <th className="text-left font-medium">Name</th>
                    <th className="w-24 text-right font-medium">Size</th>
                    <th className="w-40 pl-3 text-left font-medium">Progress</th>
                  </tr>
                </thead>
                <tbody>
                  {details.files.map((f) => (
                    <tr key={f.index} className="border-b border-zinc-100 dark:border-zinc-800">
                      <td className="py-0.5">
                        <input
                          type="checkbox"
                          aria-label={f.name}
                          checked={f.included}
                          onChange={(e) => toggleFile(f.index, e.target.checked)}
                        />
                      </td>
                      <td className="truncate" title={f.name}>
                        {f.name}
                      </td>
                      <td className="text-right tabular-nums">{formatBytes(f.length)}</td>
                      <td className="pl-3">
                        <ProgressBar progress={f.progress} color={BAR_COLOR[s.status]} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {tab === "peers" && (
          <dl className="grid grid-cols-[8rem_1fr] gap-x-4 gap-y-1">
            <Field label="Connected Peers">{s.peersConnected}</Field>
            <Field label="Peers Seen">{s.peersSeen}</Field>
            <Field label="Down Speed">{formatSpeed(s.downloadSpeedBps)}</Field>
            <Field label="Up Speed">{formatSpeed(s.uploadSpeedBps)}</Field>
            <Field label="ETA">{formatEta(s.etaSeconds)}</Field>
          </dl>
        )}
      </div>
    </section>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-zinc-500">{label}</dt>
      <dd className="break-all select-text">{children}</dd>
    </>
  );
}
