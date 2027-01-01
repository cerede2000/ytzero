import { useCallback, useMemo, useState } from "react";
import { useInfiniteComments } from "../hooks/use-infinite-comments";
import { m } from "../paraglide/messages.js";
import { ScrollSentinel } from "./scroll-sentinel";
import { ShortsCommentsSkeleton } from "./shorts-comments-skeleton";
import { WatchComment } from "./watch-comment";
import { WatchCommentSkeleton } from "./watch-comment-skeleton";

const INITIAL_RENDER_COUNT = 20;
const RENDER_STEP = 14;

export function ShortsCommentsList({ videoUrl }: { videoUrl: string }) {
  const [root, setRoot] = useState<HTMLDivElement | null>(null);
  const [renderCount, setRenderCount] = useState(INITIAL_RENDER_COUNT);
  const { data, isError, isFetchingNextPage, hasNextPage, fetchNextPage, isLoading, refetch } =
    useInfiniteComments(videoUrl);
  const comments = useMemo(
    () =>
      data?.pages
        .flatMap((page) => page.comments)
        .filter((comment) => comment.text && comment.author) ?? [],
    [data],
  );
  const hidden = renderCount < comments.length;
  const revealMore = useCallback(() => setRenderCount((count) => count + RENDER_STEP), []);

  if (isLoading) return <ShortsCommentsSkeleton />;
  if (isError && !data)
    return (
      <div className="flex flex-col items-start gap-3 px-4 py-3 text-fg-soft text-sm" role="alert">
        <p>{m.watch_comments_error()}</p>
        <button
          type="button"
          onClick={() => void refetch()}
          className="h-9 rounded-full bg-surface-strong px-4 font-medium text-fg transition-colors hover:bg-surface-soft"
        >
          {m.ui_retry()}
        </button>
      </div>
    );
  if (data?.pages[0]?.commentsDisabled)
    return <p className="px-4 py-3 text-fg-soft text-sm">{m.watch_comments_disabled()}</p>;

  return (
    <div
      ref={setRoot}
      className="h-full space-y-5 overflow-y-auto overscroll-y-contain px-4 pt-1 pb-4 [touch-action:pan-y]"
    >
      {comments.slice(0, renderCount).map((comment, index) => (
        <WatchComment
          key={comment.id || `short-comment-${index}`}
          comment={comment}
          videoUrl={videoUrl}
        />
      ))}
      {/* A new one after each step: still in view, the same one would never call again. */}
      <ScrollSentinel key={renderCount} onIntersect={revealMore} enabled={hidden} root={root} />
      {isFetchingNextPage && <WatchCommentSkeleton />}
      <ScrollSentinel
        onIntersect={() => void fetchNextPage()}
        enabled={!hidden && hasNextPage && !isFetchingNextPage}
        root={root}
      />
    </div>
  );
}
