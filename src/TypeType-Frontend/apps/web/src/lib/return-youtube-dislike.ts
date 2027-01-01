import type { VideoStream } from "../types/stream";
import type { InstanceCapabilities } from "./api-instance";
import { detectProvider } from "./provider";

export const RETURN_YOUTUBE_DISLIKE = {
  name: "Return YouTube Dislike",
  url: "https://returnyoutubedislike.com",
  api: "https://returnyoutubedislikeapi.com",
  logo: "/brand/return-youtube-dislike.svg",
} as const;

export function dislikesAreEstimated(
  stream: Pick<VideoStream, "id" | "dislikes">,
  instance: Pick<InstanceCapabilities, "returnYoutubeDislike"> | undefined,
): boolean {
  return (
    instance?.returnYoutubeDislike.enabled === true &&
    (stream.dislikes ?? -1) >= 0 &&
    detectProvider(stream.id) === "youtube"
  );
}
