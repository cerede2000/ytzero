import { Bookmark, EyeOff, Forward, MessageSquareText, ThumbsDown, ThumbsUp } from "lucide-react";
import { useRef, useState } from "react";
import { useAuth } from "../hooks/use-auth";
import { useShareUrl } from "../hooks/use-share-url";
import { useVideoReaction, type VideoReaction } from "../hooks/use-video-reaction";
import { useWatchLaterPlaylist } from "../hooks/use-watch-later-playlist";
import { formatLikes } from "../lib/format";
import { shortsRouteKey, toPublicShortsUrl } from "../lib/shorts-route";
import { toWatchLaterPayload } from "../lib/watch-later-mappers";
import { m } from "../paraglide/messages.js";
import type { VideoStream } from "../types/stream";
import { ShareSheet } from "./share-sheet";
import { ShortsActionButton } from "./shorts-action-button";

type Props = {
  stream: VideoStream;
  commentsOpen: boolean;
  onToggleComments?: () => void;
  refused: boolean;
  onToggleRefused: () => void;
};

export function ShortsActions({
  stream,
  commentsOpen,
  onToggleComments,
  refused,
  onToggleRefused,
}: Props) {
  const { isAuthed } = useAuth();
  const { copied, share } = useShareUrl();
  const [shareOpen, setShareOpen] = useState(false);
  const shareAnchorRef = useRef<HTMLButtonElement>(null);
  const { reaction, press, isPending: reactionPending } = useVideoReaction(stream.id);
  const watchLater = useWatchLaterPlaylist();

  const savedForLater = watchLater.isInWatchLater(stream.id);

  function requireAuth(): boolean {
    if (isAuthed) return true;
    const redirect = `/shorts?v=${encodeURIComponent(shortsRouteKey(stream.id))}`;
    window.location.assign(`/login?redirect=${encodeURIComponent(redirect)}`);
    return false;
  }

  function pressThumb(thumb: VideoReaction) {
    if (requireAuth()) void press(thumb);
  }

  async function toggleWatchLater() {
    if (!requireAuth()) return;
    await watchLater.toggle(toWatchLaterPayload(stream));
  }

  return (
    <div className="shorts-actions">
      <ShortsActionButton
        icon={ThumbsUp}
        label={m.watch_like()}
        caption={stream.likes && stream.likes > 0 ? formatLikes(stream.likes) : undefined}
        active={reaction === "like"}
        disabled={reactionPending}
        onClick={() => pressThumb("like")}
      />
      <ShortsActionButton
        icon={ThumbsDown}
        label={m.watch_dislike()}
        active={reaction === "dislike"}
        disabled={reactionPending}
        onClick={() => pressThumb("dislike")}
      />
      {onToggleComments && (
        <ShortsActionButton
          icon={MessageSquareText}
          label={m.watch_comments()}
          expanded={commentsOpen}
          onClick={onToggleComments}
        />
      )}
      <ShortsActionButton
        icon={Bookmark}
        label={m.portability_category_watch_later()}
        caption={savedForLater ? m.watch_saved_later() : m.watch_save()}
        active={savedForLater}
        disabled={watchLater.isPending}
        onClick={() => void toggleWatchLater()}
      />
      <ShortsActionButton
        buttonRef={shareAnchorRef}
        icon={Forward}
        label={m.watch_share()}
        caption={copied ? m.ui_copied() : undefined}
        onClick={() => setShareOpen(true)}
      />
      <ShortsActionButton
        icon={EyeOff}
        label={m.shorts_not_interested()}
        caption={refused ? m.shorts_not_interested_on() : m.shorts_not_interested_short()}
        active={refused}
        onClick={onToggleRefused}
      />
      {shareOpen && (
        <ShareSheet
          anchorEl={shareAnchorRef.current}
          sourceUrl={stream.id}
          typetypeUrl={toPublicShortsUrl(stream.id, window.location.origin)}
          title={stream.title}
          onShare={(url, title) => void share(url, title)}
          onClose={() => setShareOpen(false)}
        />
      )}
    </div>
  );
}
