export type LiveWindow = { start: number; end: number; current: number };

// A shorter window is only the playlist of a live that cannot be rewound.
const MIN_RANGE_SECONDS = 120;

// Playback sits a few seconds before the end of the window, so anything closer than this is the live itself. It is
// also one arrow key press on the bar.
export const LIVE_REWIND_STEP_SECONDS = 30;

export function liveRewindRange({ start, end }: LiveWindow): number | null {
  const range = Math.floor((end - start) / LIVE_REWIND_STEP_SECONDS) * LIVE_REWIND_STEP_SECONDS;
  return Number.isFinite(range) && range >= MIN_RANGE_SECONDS ? range : null;
}

// Null while a new source is being attached: the position is not known then, and the bar keeps the last one.
export function secondsBehindLive(window: LiveWindow): number | null {
  if (!(window.current > 0)) return null;
  const behind = Math.min(window.end - window.start, window.end - window.current);
  return behind < LIVE_REWIND_STEP_SECONDS ? 0 : Math.round(behind);
}

export function liveRewindTarget(behind: number, window: LiveWindow): number | null {
  if (behind < LIVE_REWIND_STEP_SECONDS) return null;
  return Math.max(window.start, window.end - behind);
}
