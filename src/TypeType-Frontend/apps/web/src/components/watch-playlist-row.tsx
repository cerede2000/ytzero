import { Link } from "@tanstack/react-router";
import { Play } from "lucide-react";
import { type DragEvent, memo } from "react";
import { shallow } from "zustand/shallow";
import { useDeArrowBranding } from "../hooks/use-dearrow";
import { useFocusVisualFilter } from "../hooks/use-focus-visual-filter";
import { proxyImage } from "../lib/proxy";
import { toPublicWatchParam } from "../lib/watch-url";
import type { WatchPlaylistItem } from "../types/playlist";
import { WatchPlaylistHandle } from "./watch-playlist-handle";

type Props = {
  video: WatchPlaylistItem;
  index: number;
  total: number;
  isCurrent: boolean;
  /** False until the current video's first frame: the covers wait so they do not compete with the video. */
  showThumbnail: boolean;
  reorderable: boolean;
  isMobile: boolean;
  listId?: string;
  shuffle: string | undefined;
  onDragStart: (event: DragEvent, index: number) => void;
  onMove: (index: number, direction: number) => void;
};

// The list is rebuilt each time the watch page renders, with new objects for the same videos.
export function sameRow(
  { video, ...row }: Props,
  { video: nextVideo, ...nextRow }: Props,
): boolean {
  return shallow(row, nextRow) && shallow(video, nextVideo);
}

export const WatchPlaylistRow = memo(function WatchPlaylistRow({
  video,
  index,
  total,
  isCurrent,
  showThumbnail,
  reorderable,
  isMobile,
  listId,
  shuffle,
  onDragStart,
  onMove,
}: Props) {
  const branding = useDeArrowBranding(video.url, video.title, proxyImage(video.thumbnail));
  const { shouldGrayscaleChannel } = useFocusVisualFilter();
  const focusGrayscale = shouldGrayscaleChannel(video.channelUrl);
  return (
    <>
      <WatchPlaylistHandle
        reorderable={reorderable}
        isMobile={isMobile}
        index={index}
        total={total}
        onDragStart={(event) => onDragStart(event, index)}
        onMove={(direction) => onMove(index, direction)}
      />
      <Link
        to="/watch"
        search={{
          v: toPublicWatchParam(video.url),
          ...(listId ? { list: listId } : {}),
          ...(shuffle ? { shuffle } : {}),
        }}
        className="flex min-w-0 flex-1 items-center gap-2 py-1.5"
      >
        <div className="relative aspect-video w-20 shrink-0 overflow-hidden rounded bg-surface-strong">
          {showThumbnail && branding.thumbnail && (
            <img
              src={branding.thumbnail}
              alt=""
              className={`h-full w-full object-cover ${focusGrayscale ? "grayscale" : ""}`}
              loading="lazy"
              decoding="async"
            />
          )}
          {isCurrent && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/50">
              <Play className="h-4 w-4 fill-white text-white" aria-hidden="true" />
            </div>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p
            className={`line-clamp-2 text-xs leading-snug ${
              isCurrent ? "font-medium text-fg" : "text-fg-muted"
            }`}
          >
            {branding.title}
          </p>
          {video.channelName && (
            <p className="mt-0.5 truncate text-[11px] text-fg-soft">{video.channelName}</p>
          )}
        </div>
      </Link>
    </>
  );
}, sameRow);
