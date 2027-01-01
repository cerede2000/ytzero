import type { TwitchFollowState } from "../types/twitch";

export type TwitchFollowStatus = "checking" | "following" | "not-following" | "unknown";

// A lookup that failed is "unknown", never "not following": offering Follow there would follow the channel again and
// close follower-only chats for nothing.
export function twitchFollowStatus(
  linked: boolean | undefined,
  data: TwitchFollowState | undefined,
  failed: boolean,
): TwitchFollowStatus {
  if (linked === undefined) return "checking";
  if (!linked) return "not-following";
  if (data) return data.following ? "following" : "not-following";
  return failed ? "unknown" : "checking";
}

export function followersOnlyNeedsFollow(
  followersOnly: number | null,
  status: TwitchFollowStatus,
): boolean {
  return followersOnly !== null && followersOnly >= 0 && status === "not-following";
}
