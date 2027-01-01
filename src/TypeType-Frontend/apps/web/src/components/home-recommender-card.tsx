import { ThumbsDown } from "lucide-react";
import { memo, useCallback } from "react";
import { useCardTurn } from "../hooks/use-card-turn";
import { HiddenVideoPlaceContext } from "../lib/hidden-video-place";
import { m } from "../paraglide/messages.js";
import type { VideoStream } from "../types/stream";
import { VideoCard } from "./video-card";
import { VideoCardSkeleton } from "./video-card-skeleton";

type Props = {
  index: number;
  stream: VideoStream;
  rowId: string;
  relatedIn: (rowId: string) => VideoStream[];
  progressMs?: number;
  inProgress: boolean;
  seenLabel?: string;
  onNotForMe: (stream: VideoStream) => void;
};

export const HomeRecommenderCard = memo(function HomeRecommenderCard({
  index,
  stream,
  rowId,
  relatedIn,
  progressMs,
  inProgress,
  seenLabel,
  onNotForMe,
}: Props) {
  const related = useCallback(() => relatedIn(rowId), [relatedIn, rowId]);
  const { drawn } = useCardTurn(index);
  if (!drawn) return <VideoCardSkeleton still />;
  return (
    <div className="group/card flex flex-col gap-1.5">
      <HiddenVideoPlaceContext value={inProgress ? "continue" : null}>
        <VideoCard stream={stream} related={related} progressMs={progressMs} />
      </HiddenVideoPlaceContext>
      {seenLabel && <span className="text-xs font-medium text-fg-muted">{seenLabel}</span>}
      <button
        type="button"
        onClick={() => onNotForMe(stream)}
        className="flex w-fit items-center gap-1.5 text-xs text-fg-soft transition-[color,opacity] duration-200 hover:text-fg focus-visible:opacity-100 group-focus-within/card:opacity-100 group-hover/card:opacity-100 disabled:cursor-not-allowed [@media(hover:hover)]:opacity-0"
      >
        <ThumbsDown className="size-3.5" aria-hidden="true" />
        {m.home_algo_not_for_me()}
      </button>
    </div>
  );
});
