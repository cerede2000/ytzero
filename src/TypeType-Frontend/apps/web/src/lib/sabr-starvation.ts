import { positionMs } from "./sabr-player-seek";
import { isSabrSeeking } from "./sabr-vidstack-bridge";

const HAVE_FUTURE_DATA = 3;
// A drained player stops right where two segments meet, and the first picture of the next one can be a few frames
// later: resuming exactly there would wait for ever in that gap.
const PAST_THE_SEAM_MS = 100;

export function isSabrStarved(video: HTMLVideoElement): boolean {
  return !video.ended && (video.readyState < HAVE_FUTURE_DATA || isSabrSeeking(video));
}

export function sabrResumePositionMs(video: HTMLVideoElement): number | null {
  return video.currentTime > 0 ? positionMs(video) + PAST_THE_SEAM_MS : null;
}
