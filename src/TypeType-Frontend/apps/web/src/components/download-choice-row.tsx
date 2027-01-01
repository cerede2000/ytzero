import { Check, Gauge } from "lucide-react";
import { m } from "../paraglide/messages.js";
import { formatSize } from "./download-options";

type Props = {
  title: string;
  detail: string;
  bytes: number | null;
  estimated: boolean;
  seconds: number | null;
  selected: boolean;
  auto?: boolean;
  onSelect: () => void;
};

export function DownloadChoiceRow({
  title,
  detail,
  bytes,
  estimated,
  seconds,
  selected,
  auto = false,
  onSelect,
}: Props) {
  return (
    <label
      className={`flex w-full cursor-pointer items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-fg ${
        selected
          ? "border-fg bg-surface-strong"
          : "border-border bg-surface hover:border-border-strong"
      }`}
    >
      <input
        type="radio"
        name="download-choice"
        checked={selected}
        onChange={onSelect}
        className="sr-only"
      />
      <span
        aria-hidden="true"
        className={`flex size-5 shrink-0 items-center justify-center rounded-full border ${
          selected ? "border-fg bg-fg text-app" : "border-border-strong"
        }`}
      >
        {selected && <Check size={12} strokeWidth={3} />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5 text-sm font-semibold text-fg">
          {auto && <Gauge size={14} aria-hidden="true" />}
          {title}
        </span>
        <span className="block truncate text-xs text-fg-muted">{detail}</span>
      </span>
      <span className="shrink-0 text-right">
        <span className="block text-sm tabular-nums text-fg">{formatSize(bytes, estimated)}</span>
        {seconds !== null && (
          <span className="block text-[11px] tabular-nums text-fg-soft">
            {m.ui_download_about_seconds({ count: seconds })}
          </span>
        )}
      </span>
    </label>
  );
}
