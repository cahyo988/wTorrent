import { useEffect, useId, type ButtonHTMLAttributes, type ReactNode } from "react";
import { FolderOpen } from "lucide-react";
import { pickDownloadFolder } from "../lib/tauri";

export function Modal({
  title,
  children,
  footer,
  onClose,
  wide,
}: {
  title: string;
  children: ReactNode;
  footer: ReactNode;
  onClose: () => void;
  wide?: boolean;
}) {
  const titleId = useId();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={`flex max-h-full w-full flex-col rounded-lg border border-zinc-200 bg-white shadow-xl dark:border-zinc-700 dark:bg-zinc-900 ${
          wide ? "max-w-2xl" : "max-w-md"
        }`}
      >
        <h2 id={titleId} className="border-b border-zinc-200 px-4 py-2.5 font-semibold dark:border-zinc-700">
          {title}
        </h2>
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-auto px-4 py-3">{children}</div>
        <div className="flex justify-end gap-2 border-t border-zinc-200 px-4 py-2.5 dark:border-zinc-700">
          {footer}
        </div>
      </div>
    </div>
  );
}

const VARIANTS = {
  primary: "bg-sky-600 text-white hover:bg-sky-700",
  danger: "bg-red-600 text-white hover:bg-red-700",
  secondary:
    "border border-zinc-300 bg-white hover:bg-zinc-100 dark:border-zinc-600 dark:bg-zinc-800 dark:hover:bg-zinc-700",
};

export function Button({
  variant = "secondary",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof VARIANTS }) {
  return (
    <button
      type="button"
      {...props}
      className={`flex items-center gap-1.5 rounded px-3 py-1.5 disabled:cursor-default disabled:opacity-50 ${VARIANTS[variant]} ${className}`}
    />
  );
}

export const inputClass =
  "rounded border border-zinc-300 bg-white px-2 py-1.5 outline-none select-text focus:border-sky-500 dark:border-zinc-600 dark:bg-zinc-950";

export function FolderField({
  value,
  onChange,
  label = "Save to",
}: {
  value: string;
  onChange: (v: string) => void;
  label?: string;
}) {
  const id = useId();
  const browse = async () => {
    const picked = await pickDownloadFolder(value || undefined);
    if (picked) onChange(picked);
  };
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-xs text-zinc-500">
        {label}
      </label>
      <div className="flex gap-2">
        <input
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={`${inputClass} min-w-0 flex-1`}
        />
        <Button onClick={browse}>
          <FolderOpen size={14} />
          Browse…
        </Button>
      </div>
    </div>
  );
}
