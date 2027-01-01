import type { SponsorBlockDraft } from "./sponsorblock-direct";
import { parseSegmentTime } from "./sponsorblock-time";

// SponsorBlock takes these as skipped segments, and the highlight as one point. Whole-video labels and chapters
// follow other rules and are not sent from here.
export const SUBMITTED_CATEGORIES = [
  "sponsor",
  "selfpromo",
  "interaction",
  "intro",
  "outro",
  "preview",
  "filler",
  "music_offtopic",
  "poi_highlight",
];

export function readSponsorBlockDraft(
  start: string,
  end: string,
  category: string,
  durationSeconds: number,
): SponsorBlockDraft | null {
  const startMs = parseSegmentTime(start);
  const endMs = category === "poi_highlight" ? startMs : parseSegmentTime(end);
  if (startMs === null || endMs === null) return null;
  // The length the page shows is rounded to the second.
  const limitMs = durationSeconds > 0 ? (durationSeconds + 1) * 1000 : Number.POSITIVE_INFINITY;
  if (endMs > limitMs || (category !== "poi_highlight" && endMs <= startMs)) return null;
  return { startMs, endMs, category };
}
