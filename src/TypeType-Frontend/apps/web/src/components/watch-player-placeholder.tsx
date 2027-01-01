import { WatchLoadingIndicator } from "./watch-loading-indicator";
import { YoutubeBlocked } from "./youtube-blocked";
import { YoutubeOpeningWait } from "./youtube-opening-wait";

export type WatchPlayerWait = {
  notice?: string;
  repairing?: boolean;
  poster?: string;
  onRetry?: () => void;
};

export function WatchPlayerPlaceholder({
  notice,
  repairing = false,
  poster,
  onRetry,
}: WatchPlayerWait) {
  if (onRetry) return <YoutubeBlocked poster={poster} onRetry={onRetry} />;
  if (notice) return <WatchLoadingIndicator notice={notice} />;
  return <YoutubeOpeningWait waiting={repairing} poster={poster} />;
}
