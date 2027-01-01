import type { SponsorBlockSegmentItem } from "../types/api";
import type { SponsorBlockDraft } from "./sponsorblock-direct";

function same(a: SponsorBlockSegmentItem, b: SponsorBlockSegmentItem): boolean {
  if (a.uuid && b.uuid) return a.uuid === b.uuid;
  return a.category === b.category && a.startTime === b.startTime && a.endTime === b.endTime;
}

/** The segments the server knows, with the ones just sent from here that it may not list yet. */
export function withSentSegments(
  segments: SponsorBlockSegmentItem[] | undefined,
  sent: SponsorBlockSegmentItem[] | undefined,
): SponsorBlockSegmentItem[] | undefined {
  const missing = sent?.filter((item) => !segments?.some((known) => same(known, item)));
  return missing?.length ? [...(segments ?? []), ...missing] : segments;
}

export function draftSegment(draft: SponsorBlockDraft): SponsorBlockSegmentItem {
  const highlight = draft.category === "poi_highlight";
  return {
    startTime: draft.startMs,
    endTime: highlight ? draft.startMs : draft.endMs,
    category: draft.category,
    action: highlight ? "poi" : "skip",
  };
}
