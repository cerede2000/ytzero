import { useMemo } from "react";
import { useLatestValue } from "../hooks/use-latest-value";
import { useVideoProgressMap } from "../hooks/use-progress";
import { videoProgressUrl } from "../lib/video-progress";
import type { ChannelResultItem } from "../types/api";
import type { PublicPlaylistInfo } from "../types/playlist";
import type { VideoStream } from "../types/stream";
import { PublicPlaylistCard } from "./public-playlist-card";
import { SearchChannelCard } from "./search-channel-card";
import { VideoCard } from "./video-card";

export type SearchResultItem =
  | { kind: "video"; stream: VideoStream }
  | { kind: "channel"; channel: ChannelResultItem }
  | { kind: "playlist"; playlist: PublicPlaylistInfo };

function itemKey(item: SearchResultItem): string {
  if (item.kind === "video") return item.stream.id;
  if (item.kind === "channel") return item.channel.url;
  return item.playlist.url;
}

function ItemCard({
  item,
  related,
  progressMs,
}: {
  item: SearchResultItem;
  related: () => VideoStream[];
  progressMs?: number;
}) {
  if (item.kind === "video")
    return <VideoCard stream={item.stream} related={related} progressMs={progressMs} />;
  if (item.kind === "channel") return <SearchChannelCard channel={item.channel} />;
  return <PublicPlaylistCard playlist={item.playlist} />;
}

type Props = {
  items: SearchResultItem[];
};

export function SearchResultsGrid({ items }: Props) {
  const relatedStreams = useMemo(
    () => items.flatMap((item) => (item.kind === "video" ? [item.stream] : [])),
    [items],
  );
  const related = useLatestValue(relatedStreams);
  const progressByUrl = useVideoProgressMap(relatedStreams);

  const hasTopChannelBanner =
    items.length > 0 &&
    items[0]?.kind === "channel" &&
    items.some((item) => item.kind === "video" || item.kind === "playlist");

  const topChannel = hasTopChannelBanner && items[0]?.kind === "channel" ? items[0].channel : null;
  const remainingItems = hasTopChannelBanner ? items.slice(1) : items;

  const isChannelOnlyList =
    remainingItems.length > 0 && remainingItems.every((item) => item.kind === "channel");

  return (
    <div className="space-y-6">
      {topChannel && (
        <div className="animate-card-pop-in">
          <SearchChannelCard channel={topChannel} />
        </div>
      )}
      {remainingItems.length > 0 &&
        (isChannelOnlyList ? (
          <div className="space-y-3 max-w-4xl">
            {remainingItems.map((item, index) => (
              <div
                key={itemKey(item)}
                className="animate-card-pop-in"
                style={{ animationDelay: `${Math.min(index * 45, 270)}ms` }}
              >
                <ItemCard item={item} related={related} />
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-x-4 gap-y-6 sm:grid-cols-2 sm:gap-y-8 md:grid-cols-3 lg:grid-cols-4">
            {remainingItems.map((item, index) => (
              <div
                key={itemKey(item)}
                className={`animate-card-pop-in ${item.kind === "channel" ? "col-span-full" : ""}`}
                style={{ animationDelay: `${Math.min(index * 45, 270)}ms` }}
              >
                <ItemCard
                  item={item}
                  related={related}
                  progressMs={
                    item.kind === "video"
                      ? progressByUrl.get(videoProgressUrl(item.stream))?.position
                      : undefined
                  }
                />
              </div>
            ))}
          </div>
        ))}
    </div>
  );
}
