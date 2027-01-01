import { Pin } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { useCommentTranslation } from "../hooks/use-comment-translation";
import { useInterfaceLocale } from "../hooks/use-interface-locale";
import { formatCommentPublishedTime } from "../lib/comment-time";
import { formatLikes } from "../lib/format";
import { m } from "../paraglide/messages.js";
import type { Comment } from "../types/comment";
import { CommentMedia } from "./comment-media";
import { RichText } from "./rich-text";
import { WatchCommentReplies } from "./watch-comment-replies";
import { WatchCommentTranslate } from "./watch-comment-translate";

type Props = {
  comment: Comment;
  videoUrl: string;
  onSeekTimestamp?: (seconds: number) => void;
};

export function WatchComment({ comment, videoUrl, onSeekTimestamp }: Props) {
  const { locale } = useInterfaceLocale();
  const [showReplies, setShowReplies] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [overflows, setOverflows] = useState(false);
  const textRef = useRef<HTMLParagraphElement>(null);
  const translation = useCommentTranslation(comment.text, videoUrl);
  const publishedTime = formatCommentPublishedTime(
    comment.publishedAt,
    comment.publishedTime,
    locale,
  );

  useLayoutEffect(() => {
    const el = textRef.current;
    if (!el || expanded || !translation.text) return;
    setOverflows(el.scrollHeight > el.clientHeight);
  }, [translation.text, expanded]);

  const repliesLabel =
    comment.replyCount > 0
      ? `${formatLikes(comment.replyCount)} ${m.watch_replies({}, { locale })}`
      : m.watch_show_replies({}, { locale });

  const likeDisplay = comment.textualLikeCount?.trim() || formatLikes(comment.likeCount);

  return (
    <div className="flex gap-3">
      {comment.authorAvatarUrl ? (
        <img
          src={comment.authorAvatarUrl}
          alt={comment.author}
          className="w-9 h-9 rounded-full flex-shrink-0 mt-0.5 bg-surface-soft"
          loading="lazy"
          decoding="async"
        />
      ) : (
        <div className="w-9 h-9 rounded-full flex-shrink-0 mt-0.5 bg-surface-soft" />
      )}
      <div className="flex flex-col gap-1 flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-sm font-medium text-fg-muted">{comment.author}</span>
          {comment.uploaderVerified && (
            <span className="text-xs text-fg-soft border border-border-strong rounded px-1">
              {m.watch_verified({}, { locale })}
            </span>
          )}
          {comment.isPinned && (
            <span className="inline-flex text-fg-muted" title={m.watch_pinned({}, { locale })}>
              <Pin className="size-3.5" aria-hidden="true" />
              <span className="sr-only">{m.watch_pinned({}, { locale })}</span>
            </span>
          )}
          {publishedTime && <span className="text-sm text-fg-soft">{publishedTime}</span>}
        </div>
        <p
          ref={textRef}
          className={`max-w-[100ch] text-base text-fg leading-relaxed whitespace-pre-wrap${expanded ? "" : " line-clamp-5"}`}
        >
          <RichText text={translation.text} videoUrl={videoUrl} onSeekTimestamp={onSeekTimestamp} />
        </p>
        {(overflows || expanded) && (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="text-sm text-fg-muted hover:text-fg text-left w-fit"
          >
            {expanded ? m.watch_show_less({}, { locale }) : m.watch_show_more({}, { locale })}
          </button>
        )}
        <CommentMedia image={comment.image} voiceReply={comment.voiceReply} locale={locale} />
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
          {comment.likeCount >= 0 && (
            <span className="text-fg-soft">
              {likeDisplay} {m.watch_likes({}, { locale })}
            </span>
          )}
          <WatchCommentTranslate translation={translation} />
        </div>
        {comment.repliesPage !== null && (
          <button
            type="button"
            onClick={() => setShowReplies((v) => !v)}
            className="text-sm text-accent hover:text-accent-strong text-left w-fit mt-1"
          >
            {showReplies ? m.watch_hide_replies({}, { locale }) : repliesLabel}
          </button>
        )}
        {showReplies && comment.repliesPage !== null && (
          <WatchCommentReplies
            videoUrl={videoUrl}
            repliesPage={comment.repliesPage}
            locale={locale}
            onSeekTimestamp={onSeekTimestamp}
          />
        )}
      </div>
    </div>
  );
}
