import { WatchCommentSkeleton } from "./watch-comment-skeleton";

const KEYS = Array.from({ length: 6 }, (_, index) => `scs-${index}`);

export function ShortsCommentsSkeleton() {
  return (
    <div className="space-y-5 px-4 pt-1">
      {KEYS.map((key) => (
        <WatchCommentSkeleton key={key} />
      ))}
    </div>
  );
}
