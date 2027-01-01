import {
  type InfiniteData,
  infiniteQueryOptions,
  type QueryClient,
  queryOptions,
} from "@tanstack/react-query";
import type { SubscriptionFeedOrder, SubscriptionFeedPage } from "../types/api";
import type { SubscriptionItem } from "../types/user";
import { fetchSubscriptionFeed, fetchSubscriptions } from "./api-user";
import { subscriptionFeedProgressQueryOptions } from "./subscription-feed-wait";

const SUBSCRIPTIONS_KEY = ["subscriptions"];
export const SUBSCRIPTION_FEED_KEY = ["subscription-feed"];
export const SUBSCRIPTION_GROUPS_KEY = ["subscription-groups"];
export const SUBSCRIPTION_GROUP_MEMBERSHIPS_KEY = ["subscription-group-memberships"];
const SUBSCRIPTION_STALE_MS = 5 * 60 * 1000;

export function subscriptionsQueryOptions(
  filter = "all",
): ReturnType<typeof queryOptions<SubscriptionItem[]>> {
  return queryOptions<SubscriptionItem[]>({
    queryKey: filter === "all" ? SUBSCRIPTIONS_KEY : [...SUBSCRIPTIONS_KEY, filter],
    queryFn: ({ signal }) => fetchSubscriptions(filter, signal),
    staleTime: SUBSCRIPTION_STALE_MS,
  });
}

function subscriptionFeedKey(filter: string, order: SubscriptionFeedOrder): string[] {
  if (order === "oldest") return [...SUBSCRIPTION_FEED_KEY, filter, order];
  return filter === "all" ? SUBSCRIPTION_FEED_KEY : [...SUBSCRIPTION_FEED_KEY, filter];
}

export function subscriptionFeedQueryOptions(
  filter = "all",
  order: SubscriptionFeedOrder = "newest",
): ReturnType<
  typeof infiniteQueryOptions<
    SubscriptionFeedPage,
    Error,
    InfiniteData<SubscriptionFeedPage>,
    string[],
    string | null
  >
> {
  return infiniteQueryOptions({
    queryKey: subscriptionFeedKey(filter, order),
    queryFn: ({ pageParam, signal, client }) => {
      const { queryKey } = subscriptionFeedProgressQueryOptions();
      if (pageParam === null) client.setQueryData(queryKey, null);
      return fetchSubscriptionFeed(pageParam, signal, filter, order, (progress) =>
        client.setQueryData(queryKey, progress),
      );
    },
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextpage ?? undefined,
    staleTime: SUBSCRIPTION_STALE_MS,
  });
}

export const FEED_NEWS_POLL_MS = 3_000;
export const FEED_NEWS_CHECK_MS = 12 * 60 * 1000;

/**
 * The newest page of a feed, kept beside the feed a reader is in. It has the shape of the feed and its key starts
 * alike, so hiding a video or changing a subscription updates both, and it can take the feed's place as it is.
 */
export function newestFeedPageQueryOptions(filter = "all") {
  return infiniteQueryOptions({
    ...subscriptionFeedQueryOptions(filter),
    queryKey: [...SUBSCRIPTION_FEED_KEY, "newest-page", filter],
    staleTime: 60 * 1000,
    gcTime: 0,
    refetchInterval: (query) =>
      query.state.data?.pages[0]?.refreshing ? FEED_NEWS_POLL_MS : FEED_NEWS_CHECK_MS,
  });
}

export type FeedNews = { urls: string[]; more: boolean };

export function feedNews(
  shown: InfiniteData<SubscriptionFeedPage> | undefined,
  newest: InfiniteData<SubscriptionFeedPage> | undefined,
): FeedNews | null {
  const page = newest?.pages[0];
  if (!shown || !page) return null;
  const known = new Set(shown.pages.flatMap((each) => each.videos.map((video) => video.url)));
  const urls = page.videos.map((video) => video.url).filter((url) => !known.has(url));
  if (urls.length === 0) return null;
  return { urls, more: urls.length === page.videos.length && page.nextpage !== null };
}

export async function invalidateSubscriptionQueries(
  client: QueryClient,
  change: "subscriptions" | "groups" | "memberships" = "subscriptions",
): Promise<void> {
  const keys =
    change === "groups"
      ? [SUBSCRIPTION_GROUPS_KEY]
      : [
          SUBSCRIPTIONS_KEY,
          SUBSCRIPTION_FEED_KEY,
          SUBSCRIPTION_GROUPS_KEY,
          SUBSCRIPTION_GROUP_MEMBERSHIPS_KEY,
        ];
  await Promise.all(
    keys.map((queryKey) => {
      const deferred =
        change === "memberships" &&
        (queryKey === SUBSCRIPTIONS_KEY || queryKey === SUBSCRIPTION_FEED_KEY);
      // Membership edits leave global views unchanged; filtered views refresh when opened.
      return client.invalidateQueries({
        queryKey,
        refetchType: deferred ? "none" : "active",
        predicate: (query) => !deferred || query.queryKey.length > 1,
      });
    }),
  );
}
