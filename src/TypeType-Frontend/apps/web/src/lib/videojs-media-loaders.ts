import { preloadableLazy } from "./preloadable-lazy";

// hls.js and dash.js weigh more than the rest of the player: a YouTube video over SABR never loads them. Once loaded,
// they render without suspending: a lazy component always does the first time, and React then drops the whole player
// around it to start over.
export const PreloadableHlsMedia = preloadableLazy(() =>
  import("../components/videojs-hls-media").then((module) => module.default),
);
export const PreloadableDashMedia = preloadableLazy(() =>
  import("../components/videojs-dash-media").then((module) => module.default),
);

// YouTube plays over SABR unless the stream is live: the HLS player is fetched as soon as the stream says so.
export function preloadLiveMedia(stream: { isLive: boolean; hlsUrl: string }): void {
  if (stream.isLive && stream.hlsUrl) void PreloadableHlsMedia.preload().catch(() => undefined);
}
