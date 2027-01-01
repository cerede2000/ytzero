import { Link } from "@tanstack/react-router";
import { memo } from "react";
import { useClientLocale } from "../hooks/use-client-locale";
import { useDeArrowBranding } from "../hooks/use-dearrow";
import { useFocusVisualFilter } from "../hooks/use-focus-visual-filter";
import { useWatchedThreshold } from "../hooks/use-watched-threshold";
import { formatDuration, formatPublishedDate, formatViews } from "../lib/format";
import { relatedVideoThumbnailClassName } from "../lib/layout-preferences";
import { liveStatus } from "../lib/live-status";
import { isVideoWatched } from "../lib/watch-progress";
import { watchRouteSearch } from "../lib/watch-url";
import { useWatchNavigationStore } from "../stores/watch-navigation-store";
import type { VideoStream } from "../types/stream";
import { ChannelAvatar } from "./channel-avatar";
import { ChannelRouteLink } from "./channel-route-link";
import { VideoCardFeedbackMenu } from "./video-card-feedback-menu";
import { VideoMembershipBadge } from "./video-membership-badge";
import { VideoProgressBar } from "./video-progress-bar";
import { VideoStatusBadge } from "./video-status-badge";
import { VerifiedBadgeIcon } from "./watch-icons";
import { WatchedBadge } from "./watched-badge";

type Props = {
  stream: VideoStream;
  related?: () => VideoStream[];
  size?: "default" | "large";
  progressMs?: number;
};

function RelatedCardComponent({ stream, related, size = "default", progressMs = 0 }: Props) {
  const locale = useClientLocale();
  const watchedThreshold = useWatchedThreshold();
  const thumbnailClassName = relatedVideoThumbnailClassName(size);
  const setNavigation = useWatchNavigationStore((state) => state.setNavigation);
  const { title, thumbnail } = useDeArrowBranding(
    stream.id,
    stream.title,
    stream.thumbnail,
    stream.duration,
  );
  const publishedText = formatPublishedDate(stream.publishedAt, undefined, locale);
  const metadata = [formatViews(stream.views), publishedText].filter(Boolean).join(" · ");
  const progressSeconds = Math.max(0, progressMs / 1_000);
  const watched =
    !stream.isLive && isVideoWatched(progressSeconds, stream.duration, watchedThreshold);
  const { shouldGrayscaleChannel } = useFocusVisualFilter();
  const focusGrayscale = shouldGrayscaleChannel(stream.channelUrl);

  return (
    <article className="watch-related-card relative flex gap-2 group">
      <Link
        to="/watch"
        search={watchRouteSearch(stream.id)}
        preload="intent"
        className={`relative ${thumbnailClassName} aspect-video rounded-md overflow-hidden bg-surface-strong flex-shrink-0`}
        onClick={() => setNavigation(stream, related?.())}
      >
        <img
          src={thumbnail}
          alt={title}
          className={`w-full h-full object-cover group-hover:scale-105 transition-transform duration-200 ${
            watched ? "grayscale opacity-60" : focusGrayscale ? "grayscale" : ""
          }`}
          loading="lazy"
          decoding="async"
        />
        {stream.requiresMembership && (
          <span className="absolute left-1.5 top-1.5">
            <VideoMembershipBadge compact />
          </span>
        )}
        {liveStatus(stream) && (
          <span className="absolute bottom-1 left-1">
            <VideoStatusBadge stream={stream} compact />
          </span>
        )}
        {watched && (
          <span className="absolute right-1.5 top-1.5">
            <WatchedBadge />
          </span>
        )}
        {!stream.isLive && stream.duration > 0 && (
          <span className="absolute bottom-1 right-1 watch-related-duration bg-black/80 text-white text-[10px] px-1 rounded">
            {formatDuration(stream.duration)}
          </span>
        )}
        {!stream.isLive && (
          <VideoProgressBar progress={progressSeconds} duration={stream.duration} />
        )}
      </Link>
      <div className="watch-related-info flex flex-col gap-0.5 min-w-0 flex-1">
        <Link
          to="/watch"
          search={watchRouteSearch(stream.id)}
          preload="intent"
          className="watch-related-title text-sm font-medium text-fg line-clamp-2 leading-snug [overflow-wrap:anywhere] hover:text-fg-strong"
          onClick={() => setNavigation(stream, related?.())}
        >
          {title}
        </Link>
        {stream.channelUrl ? (
          <ChannelRouteLink
            url={stream.channelUrl}
            className="flex min-w-0 max-w-full items-center gap-1.5 mt-0.5 w-fit group/channel"
          >
            <ChannelAvatar
              src={stream.channelAvatar}
              name={stream.channelName}
              className="w-4 h-4"
            />
            <span className="watch-related-channel min-w-0 text-sm text-fg-muted group-hover/channel:text-fg truncate flex items-center gap-1">
              {stream.channelName}
              {stream.uploaderVerified && <VerifiedBadgeIcon />}
            </span>
          </ChannelRouteLink>
        ) : (
          <div className="flex min-w-0 max-w-full items-center gap-1.5 mt-0.5">
            <ChannelAvatar
              src={stream.channelAvatar}
              name={stream.channelName}
              className="w-4 h-4"
            />
            <span className="watch-related-channel min-w-0 text-sm text-fg-muted truncate flex items-center gap-1">
              {stream.channelName}
              {stream.uploaderVerified && <VerifiedBadgeIcon />}
            </span>
          </div>
        )}
        <p className="watch-related-meta text-xs text-fg-soft">{metadata}</p>
      </div>
      <div className="watch-related-menu shrink-0">
        <VideoCardFeedbackMenu stream={stream} />
      </div>
    </article>
  );
}

export const RelatedCard = memo(RelatedCardComponent);
