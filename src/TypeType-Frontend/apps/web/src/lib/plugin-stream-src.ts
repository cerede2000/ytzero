import type { VideoStream } from "../types/stream";
import { toApiUrl } from "./env";
import { hasPlayableDirectUrl } from "./stream-delivery";
import type { MediaSrc } from "./vidstack";

// Plugin media links are already signed by the server for one plugin and one host: they play as they are.
export function isPluginMediaUrl(url: string): boolean {
  return url.startsWith("/plugins/media/");
}

// A plugin service often gives one muxed MP4 per height with no codec named, and the server builds no DASH manifest
// for plugins: play the tallest file within the height cap as it is, or the smallest one when all are taller.
export function pluginProgressiveSrc(stream: VideoStream, maxHeight: number): MediaSrc | null {
  const files = (stream.videoStreams ?? [])
    .filter(
      (file) =>
        isPluginMediaUrl(file.url) &&
        hasPlayableDirectUrl(file) &&
        file.mimeType.includes("video/mp4"),
    )
    .sort((a, b) => b.height - a.height);
  const best = files.find((file) => file.height <= maxHeight) ?? files.at(-1);
  return best ? { src: toApiUrl(best.url), type: "video/mp4" } : null;
}
