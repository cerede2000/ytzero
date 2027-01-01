import { ThumbsDown, ThumbsUp } from "lucide-react";
import { useAuth } from "../hooks/use-auth";
import { usePersistentWatchPlayerStore } from "../hooks/use-persistent-watch-player";
import { useVideoReaction } from "../hooks/use-video-reaction";
import { m } from "../paraglide/messages.js";

const THUMBS = [
  { kind: "like", Icon: ThumbsUp, label: m.watch_like },
  { kind: "dislike", Icon: ThumbsDown, label: m.watch_dislike },
] as const;

/** The thumbs inside the player bar, for when it covers the page and its own thumbs. */
export function PlayerReactionButtons({
  className,
  iconClassName,
}: {
  className: string;
  iconClassName: string;
}) {
  const videoUrl = usePersistentWatchPlayerStore((state) => state.entry?.streamId ?? "");
  const { isAuthed } = useAuth();
  const { reaction, press, isPending } = useVideoReaction(videoUrl);
  if (!isAuthed || !videoUrl) return null;
  return (
    <span className="hidden in-[.watch-web-fullscreen]:contents in-[:fullscreen]:contents">
      {THUMBS.map(({ kind, Icon, label }) => (
        <button
          key={kind}
          type="button"
          onClick={() => void press(kind)}
          disabled={isPending}
          aria-label={label()}
          aria-pressed={reaction === kind}
          title={label()}
          className={className}
        >
          <Icon
            className={`${iconClassName} ${reaction === kind ? "fill-current" : ""}`}
            aria-hidden="true"
          />
        </button>
      ))}
    </span>
  );
}
