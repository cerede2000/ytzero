import type { HomeRecommendationRow } from "../types/recommender";

// Signals sends its own row of videos in progress; the "Continue watching" setting hides it like the web's own block,
// and a video finished or marked as watched since leaves it at once.
export function visibleHomeRows(
  rows: HomeRecommendationRow[],
  hideContinueWatching: boolean,
  isFinished: (url: string) => boolean,
): HomeRecommendationRow[] {
  if (hideContinueWatching) return rows.filter((row) => row.reason !== "continue");
  return rows.map((row) =>
    row.reason === "continue" && row.videoUrls.some(isFinished)
      ? { ...row, videoUrls: row.videoUrls.filter((url) => !isFinished(url)) }
      : row,
  );
}

const SEEN_REASONS = new Set(["continue", "watch_again"]);

// The one grid drops the row titles: without its own label, a video already watched looks like a new suggestion.
export function seenVideoLabels(rows: HomeRecommendationRow[]): Map<string, string> {
  const seen = rows.filter((row) => SEEN_REASONS.has(row.reason));
  return new Map(seen.flatMap((row) => row.videoUrls.map((url) => [url, row.title] as const)));
}
