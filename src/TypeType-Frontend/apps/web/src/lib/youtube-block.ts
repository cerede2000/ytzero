import { ApiError } from "./api";

const YOUTUBE_WATCH = "https://www.youtube.com/watch?v=";

// The server sends the video's YouTube page with a video YouTube refuses to everyone, and says whether this instance
// can connect a Google account, which is what plays age-restricted and members-only videos.
export function youtubeBlockLink(error: unknown): string | null {
  if (!(error instanceof ApiError) || error.status >= 500) return null;
  const url = error.details?.youtubeUrl;
  return typeof url === "string" && url.startsWith(YOUTUBE_WATCH) ? url : null;
}

export function isYoutubeLoginUnavailable(error: unknown): boolean {
  return error instanceof ApiError && error.details?.youtubeLoginAvailable === false;
}
