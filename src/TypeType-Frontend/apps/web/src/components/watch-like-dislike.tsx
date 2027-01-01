import { useState } from "react";
import { useAuth } from "../hooks/use-auth";
import { useInstance } from "../hooks/use-instance";
import { reactionMessage, useVideoReaction, type VideoReaction } from "../hooks/use-video-reaction";
import { formatLikes } from "../lib/format";
import { dislikesAreEstimated } from "../lib/return-youtube-dislike";
import { m } from "../paraglide/messages.js";
import type { VideoStream } from "../types/stream";
import { Toast } from "./toast";
import { ThumbsDownIcon, ThumbsUpIcon } from "./watch-icons";

const THUMB =
  "inline-flex min-h-8 items-center gap-1.5 px-3 py-1.5 text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-60";

type Props = {
  stream: Pick<VideoStream, "id" | "likes" | "dislikes">;
};

/** Likes and dislikes of the provider next to the thumbs, which stay on this server. */
export function WatchLikeDislike({ stream }: Props) {
  const { isAuthed } = useAuth();
  const instance = useInstance();
  const estimated = dislikesAreEstimated(stream, instance.data);
  const { reaction, press, isPending } = useVideoReaction(stream.id);
  const [toast, setToast] = useState<string | null>(null);

  async function onPress(thumb: VideoReaction) {
    const next = await press(thumb);
    if (next !== null || thumb === "like") {
      setToast(reactionMessage(next));
      window.setTimeout(() => setToast(null), 2000);
    }
  }

  function thumb(kind: VideoReaction, label: string, count: number | undefined, shape: string) {
    const on = reaction === kind;
    const Icon = kind === "like" ? ThumbsUpIcon : ThumbsDownIcon;
    return (
      <button
        type="button"
        onClick={() => void onPress(kind)}
        disabled={isPending || !isAuthed}
        aria-pressed={on}
        aria-label={label}
        title={label}
        className={`${THUMB} ${shape} ${on ? "text-fg" : "text-fg-muted hover:bg-surface-soft hover:text-fg"}`}
      >
        <Icon filled={on} />
        {count !== undefined && count >= 0 && formatLikes(count)}
      </button>
    );
  }

  return (
    <div className="inline-flex shrink-0 items-center rounded-lg bg-surface-strong">
      {thumb("like", m.watch_like(), stream.likes, "rounded-l-lg")}
      <span aria-hidden="true" className="h-5 w-px bg-border-strong" />
      {thumb(
        "dislike",
        estimated ? m.watch_dislike_estimate() : m.watch_dislike(),
        stream.dislikes,
        "rounded-r-lg",
      )}
      <Toast message={toast} />
    </div>
  );
}
