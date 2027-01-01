import { detectProvider } from "./provider";
import { proxyImage } from "./proxy";
import { toPublicWatchParam } from "./watch-url";

const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;

// YouTube keeps a full height picture of every real Short next to the wide thumbnail; a normal video answers 404.
export function shortsPosterUrl(sourceUrl: string): string | null {
  if (detectProvider(sourceUrl) !== "youtube") return null;
  const id = toPublicWatchParam(sourceUrl);
  return YOUTUBE_ID.test(id) ? proxyImage(`https://i.ytimg.com/vi/${id}/oar2.jpg`) : null;
}
