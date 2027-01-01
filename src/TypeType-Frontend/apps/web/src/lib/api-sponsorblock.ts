import type { SponsorBlockSegmentItem } from "../types/api";
import { ApiError } from "./api";
import { authedJson } from "./authed";
import { API_BASE as BASE } from "./env";

export async function fetchSponsorBlockSegments(
  videoId: string,
  fresh = false,
): Promise<SponsorBlockSegmentItem[]> {
  const params = new URLSearchParams({ videoId, ...(fresh && { fresh: "true" }) });
  const answer = await authedJson<{ segments?: SponsorBlockSegmentItem[] }>(
    `${BASE}/sponsorblock/segments?${params}`,
  );
  if (!Array.isArray(answer.segments)) throw new ApiError("Invalid segments payload", 500);
  return answer.segments;
}

function userIdOf(answer: { userId?: string }): string {
  if (!answer.userId) throw new ApiError("Invalid SponsorBlock identity payload", 500);
  return answer.userId;
}

export async function fetchSponsorBlockUserId(): Promise<string> {
  return userIdOf(await authedJson<{ userId?: string }>(`${BASE}/sponsorblock/identity`));
}

export async function saveSponsorBlockUserId(userId: string): Promise<string> {
  return userIdOf(
    await authedJson<{ userId?: string }>(`${BASE}/sponsorblock/identity`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId }),
    }),
  );
}
