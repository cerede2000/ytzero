import type { SessionVideo } from "../lib/session-playback-payload";
import { useWatchSessionReporting } from "./use-watch-session-reporting";

const noop = () => undefined;

// Twitch pages report what plays the way the watch page does, lives included: the server shows it in active
// sessions and presence, and hands it to the plugins a user turned on.
export function useTwitchSessionReporting(video: SessionVideo, isLive: boolean) {
  return useWatchSessionReporting({
    stream: video,
    isLive,
    onTimeUpdate: noop,
    onPause: noop,
    onSeeked: noop,
    onEnded: noop,
  });
}
