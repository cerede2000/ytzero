import { queryOptions } from "@tanstack/react-query";
import type { SubscriptionFeedProgress } from "../types/api";
import type { SubscriptionItem } from "../types/user";
import { proxyImage } from "./proxy";

const GREY_CARDS_MS = 3_000;
const WORTH_SHOWING_MS = 2_000;

export type FeedWait = { channels: number; seconds: number; held: boolean };

/** Where the server is with the first feed, written by the request that waits for it. */
export function subscriptionFeedProgressQueryOptions() {
  return queryOptions<SubscriptionFeedProgress | null>({
    queryKey: ["subscription-feed-progress"],
    queryFn: () => null,
    enabled: false,
    initialData: null,
  });
}

/** What to say of the wait, or null while it is too short to say anything. */
export function feedWait(progress: SubscriptionFeedProgress | null): FeedWait | null {
  if (!progress) return null;
  const { channels, elapsedMs, remainingMs, held } = progress;
  if (!held && elapsedMs < GREY_CARDS_MS) return null;
  if (!held && elapsedMs < GREY_CARDS_MS + WORTH_SHOWING_MS && remainingMs < WORTH_SHOWING_MS)
    return null;
  return { channels, seconds: Math.ceil(remainingMs / 5_000) * 5, held };
}

/** The channels the TV shows: those with a picture, since a new import has few, and all of them when none has one. */
export function waitingTvChannels(
  subscriptions: SubscriptionItem[],
): { name: string; avatar: string }[] {
  const pictured = subscriptions.filter((item) => item.avatarUrl);
  return (pictured.length > 0 ? pictured : subscriptions).map((item) => ({
    name: item.name,
    avatar: proxyImage(item.avatarUrl),
  }));
}
