import { useId } from "react";
import { formatSegmentTime } from "../lib/sponsorblock-time";
import { m } from "../paraglide/messages.js";
import { usePagePlayerStore } from "../stores/page-player-store";

type Props = { label: string; value: string; onChange: (value: string) => void };

export function SponsorBlockTimeField({ label, value, onChange }: Props) {
  const id = useId();
  const player = usePagePlayerStore((state) => state.player);
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-xs text-fg-muted">
        {label}
      </label>
      <div className="flex">
        <input
          id={id}
          value={value}
          onChange={(event) => onChange(event.currentTarget.value)}
          placeholder={formatSegmentTime(0)}
          inputMode="text"
          autoComplete="off"
          className="w-24 rounded-l-lg border border-border-strong bg-surface-strong px-3 py-1.5 text-sm tabular-nums text-fg placeholder:text-fg-soft focus:outline-none focus:ring-1 focus:ring-accent"
        />
        <button
          type="button"
          title={m.sponsorblock_edit_now_hint()}
          aria-label={`${label}: ${m.sponsorblock_edit_now_hint()}`}
          onClick={() => player && onChange(formatSegmentTime(player.positionMs()))}
          className="rounded-r-lg border border-l-0 border-border-strong px-3 text-xs text-fg-muted transition-colors hover:bg-surface-strong hover:text-fg"
        >
          {m.sponsorblock_edit_now()}
        </button>
      </div>
    </div>
  );
}
