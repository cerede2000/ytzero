import type { SponsorBlockSegmentItem } from "../types/api";

// SponsorBlock counts votes and bans by IP address: sent through the server, one person's vote would hide everyone
// else's and one abuser would ban the whole instance. These deliberate actions go straight from the browser.
const API = "https://sponsor.ajay.app/api";

export type SponsorBlockVote = "up" | "down" | "none";

const VOTE_TYPES: Record<SponsorBlockVote, string> = { down: "0", up: "1", none: "20" };
const MAX_MESSAGE = 300;

export type SponsorBlockDraft = { startMs: number; endMs: number; category: string };

export class SponsorBlockError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function post(path: string, params: Record<string, string>): Promise<Response> {
  const answer = await fetch(`${API}/${path}?${new URLSearchParams(params)}`, {
    method: "POST",
    credentials: "omit",
    referrerPolicy: "no-referrer",
  });
  if (answer.ok) return answer;
  const text = await answer.text().catch(() => "");
  // A proxy in front of SponsorBlock answers with a page, which is no message for the viewer.
  const message = text.trimStart().startsWith("<") ? "" : text.trim().slice(0, MAX_MESSAGE);
  throw new SponsorBlockError(answer.status, message);
}

function seconds(ms: number): string {
  return (ms / 1000).toFixed(3);
}

type Submission = {
  videoId: string;
  userId: string;
  userAgent: string;
  durationSeconds: number;
  draft: SponsorBlockDraft;
};

/** Sends a segment and returns it as SponsorBlock names it, or null when it already had it. */
export async function submitSponsorBlockSegment({
  videoId,
  userId,
  userAgent,
  durationSeconds,
  draft,
}: Submission): Promise<SponsorBlockSegmentItem | null> {
  const highlight = draft.category === "poi_highlight";
  const endMs = highlight ? draft.startMs : draft.endMs;
  const action = highlight ? "poi" : "skip";
  let answer: Response;
  try {
    answer = await post("skipSegments", {
      videoID: videoId,
      userID: userId,
      userAgent,
      videoDuration: String(durationSeconds),
      startTime: seconds(draft.startMs),
      endTime: seconds(endMs),
      category: draft.category,
      actionType: action,
    });
  } catch (error) {
    if (error instanceof SponsorBlockError && error.status === 409) return null;
    throw error;
  }
  const saved = (await answer.json().catch(() => null)) as { UUID?: string }[] | null;
  return {
    startTime: draft.startMs,
    endTime: endMs,
    category: draft.category,
    action,
    uuid: saved?.[0]?.UUID,
  };
}

export async function voteSponsorBlockSegment(
  segment: { uuid: string; videoId: string },
  userId: string,
  vote: SponsorBlockVote,
): Promise<void> {
  await post("voteOnSponsorTime", {
    UUID: segment.uuid,
    videoID: segment.videoId,
    userID: userId,
    type: VOTE_TYPES[vote],
  });
}
