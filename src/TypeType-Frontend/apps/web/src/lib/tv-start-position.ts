const BARELY_STARTED_MS = 3_000;
const NEARLY_OVER_MS = 5_000;

/** Where the TV starts the video, or nothing when it should decide by itself: a live, the very start or the very end. */
export function tvStartPosition(
  positionMs: number,
  durationSeconds: number,
  isLive: boolean,
): number | undefined {
  if (isLive || !Number.isFinite(positionMs) || positionMs < BARELY_STARTED_MS) return undefined;
  if (durationSeconds > 0 && positionMs > durationSeconds * 1000 - NEARLY_OVER_MS) return undefined;
  return Math.round(positionMs);
}
