import { ThumbsDown, ThumbsUp } from "lucide-react";
import type { SponsorBlockVote } from "../lib/sponsorblock-direct";
import {
  getSponsorBlockCategoryColor,
  getSponsorBlockCategoryLabel,
} from "../lib/sponsorblock-settings";
import { formatSegmentTime } from "../lib/sponsorblock-time";
import { m } from "../paraglide/messages.js";
import { usePagePlayerStore } from "../stores/page-player-store";
import type { SponsorBlockSegmentItem } from "../types/api";

type Props = {
  segment: SponsorBlockSegmentItem;
  choice: SponsorBlockVote;
  onVote?: (choice: SponsorBlockVote) => void;
};

export function SponsorBlockSegmentRow({ segment, choice, onVote }: Props) {
  const player = usePagePlayerStore((state) => state.player);
  const start = formatSegmentTime(segment.startTime);
  const buttons = [
    { vote: "up", label: m.sponsorblock_edit_vote_up(), Icon: ThumbsUp },
    { vote: "down", label: m.sponsorblock_edit_vote_down(), Icon: ThumbsDown },
  ] as const;
  return (
    <li className="flex min-h-9 items-center gap-3 rounded-lg px-2 py-1 hover:bg-surface-strong">
      <span
        aria-hidden="true"
        className="size-2.5 shrink-0 rounded-full"
        style={{ backgroundColor: getSponsorBlockCategoryColor(segment.category) }}
      />
      <span className="min-w-0 flex-1 truncate text-sm text-fg">
        {getSponsorBlockCategoryLabel(segment.category)}
      </span>
      <button
        type="button"
        onClick={() => player?.seek(segment.startTime / 1000)}
        className="shrink-0 text-xs tabular-nums text-fg-muted hover:text-fg hover:underline"
      >
        {segment.action === "poi" ? start : `${start} - ${formatSegmentTime(segment.endTime)}`}
      </button>
      {onVote && (
        <span className="flex shrink-0 items-center">
          {buttons.map(({ vote, label, Icon }) => (
            <button
              key={vote}
              type="button"
              aria-label={label}
              aria-pressed={choice === vote}
              title={label}
              onClick={() => onVote(choice === vote ? "none" : vote)}
              className={`rounded-full p-1.5 transition-colors hover:bg-surface-soft ${
                choice === vote ? "text-fg" : "text-fg-soft hover:text-fg"
              }`}
            >
              <Icon
                className={`size-4 ${choice === vote ? "fill-current" : ""}`}
                aria-hidden="true"
              />
            </button>
          ))}
        </span>
      )}
    </li>
  );
}
