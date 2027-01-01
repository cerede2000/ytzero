import { useMemo } from "react";
import { useAfterFirstFrame } from "../hooks/use-after-first-frame";
import { useBlockedFilter } from "../hooks/use-blocked-filter";
import { useCurrentSettings } from "../hooks/use-current-settings";
import { useGrowingCount } from "../hooks/use-growing-count";
import { useLatestValue } from "../hooks/use-latest-value";
import { useVideoProgressMap } from "../hooks/use-progress";
import { videoProgressUrl } from "../lib/video-progress";
import type { VideoStream } from "../types/stream";
import { AutoplayToggle } from "./autoplay-toggle";
import { RelatedCard } from "./related-card";
import { RelatedCardSkeleton } from "./related-card-skeleton";

const SKELETON_KEYS = Array.from({ length: 4 }, (_, i) => `rs-${i}`);

type Props = {
  streams: VideoStream[];
  isLoading?: boolean;
  videoUrl?: string;
};

function uniqueStreams(streams: VideoStream[]): VideoStream[] {
  const seen = new Set<string>();
  const unique: VideoStream[] = [];
  for (const stream of streams) {
    if (seen.has(stream.id)) continue;
    seen.add(stream.id);
    unique.push(stream);
  }
  return unique;
}

export function RelatedVideos({ streams, isLoading = false, videoUrl = "" }: Props) {
  const { settings } = useCurrentSettings();
  const { filter } = useBlockedFilter();
  const afterFirstFrame = useAfterFirstFrame(videoUrl);
  const visible = useMemo(
    () => (afterFirstFrame ? uniqueStreams(filter(streams)) : []),
    [afterFirstFrame, filter, streams],
  );
  const progressByUrl = useVideoProgressMap(visible);
  const related = useLatestValue(visible);
  const drawn = useGrowingCount(visible.length);
  return (
    <div className="watch-related-list flex flex-col gap-3">
      <div className="watch-related-header">
        <AutoplayToggle />
      </div>
      {isLoading || !afterFirstFrame
        ? SKELETON_KEYS.map((k) => <RelatedCardSkeleton key={k} size={settings.relatedVideoSize} />)
        : visible.slice(0, drawn).map((stream, index) => (
            <div
              key={stream.id}
              className="animate-card-pop-in"
              style={{ animationDelay: `${Math.min(index * 35, 210)}ms` }}
            >
              <RelatedCard
                stream={stream}
                related={related}
                size={settings.relatedVideoSize}
                progressMs={progressByUrl.get(videoProgressUrl(stream))?.position}
              />
            </div>
          ))}
    </div>
  );
}
