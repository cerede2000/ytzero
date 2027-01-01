// Twitch cuts replays into 10 s segments and lives into 2 s ones; the other services stay below 10 s. The budget is
// what the first segment may take: a live reaches a better quality within seconds, so it waits less.
const REPLAY = { segmentSeconds: 10, budgetSeconds: 0.4 };
const LIVE = { segmentSeconds: 2, budgetSeconds: 0.2 };
// The player is not measured yet, and hls.js never limits it below this size.
const HIGHEST_START = 720;

type Level = { bitrate: number; height: number };

/**
 * The first quality to play. hls.js can only change it at the next segment, so starting from the lowest one shows
 * ten seconds of 160p at the start of a replay, whatever the connection.
 */
export function hlsStartLevel(
  levels: readonly Level[],
  bytesPerSecond: number | null,
  shortSegments: boolean,
): number {
  if (bytesPerSecond === null) return 0;
  const { segmentSeconds, budgetSeconds } = shortSegments ? LIVE : REPLAY;
  const affordable = (bytesPerSecond * 8 * budgetSeconds) / segmentSeconds;
  let start = 0;
  for (const [index, { bitrate, height }] of levels.entries()) {
    if (bitrate > 0 && bitrate <= affordable && height <= HIGHEST_START) start = index;
  }
  return start;
}
