import type { InfiniteData, QueryClient } from "@tanstack/react-query";
import type { HomeRecommendationsResponse, SubscriptionFeedPage } from "../types/api";
import type { HiddenVideoPlace, HistoryItem } from "../types/user";
import { SUBSCRIPTION_FEED_KEY } from "./subscription-queries";

type HistoryPages = InfiniteData<{ items: HistoryItem[]; total: number }>;

const CONTINUE_KEYS = [["history"], ["home-recommendations"]];

function mapPages<P>(data: InfiniteData<P> | undefined, map: (page: P) => P) {
  return data?.pages ? { ...data, pages: data.pages.map(map) } : data;
}

/** Takes the video out of the cached row at once, and returns what puts it back. */
export function hideFromCache(
  client: QueryClient,
  place: HiddenVideoPlace,
  url: string,
): () => void {
  const keys = place === "continue" ? CONTINUE_KEYS : [SUBSCRIPTION_FEED_KEY];
  const before = keys.flatMap((queryKey) => client.getQueriesData({ queryKey }));
  if (place === "subscriptions") {
    client.setQueriesData<InfiniteData<SubscriptionFeedPage>>(
      { queryKey: SUBSCRIPTION_FEED_KEY },
      (data) =>
        mapPages(data, (page) => ({
          ...page,
          videos: page.videos.filter((video) => video.url !== url),
        })),
    );
  } else {
    client.setQueriesData<HistoryPages>({ queryKey: ["history"] }, (data) =>
      mapPages(data, (page) => ({
        ...page,
        items: page.items.map((item) =>
          item.url === url ? { ...item, hiddenFromContinue: true } : item,
        ),
      })),
    );
    client.setQueriesData<InfiniteData<HomeRecommendationsResponse>>(
      { queryKey: ["home-recommendations"] },
      (data) =>
        mapPages(data, (page) => ({
          ...page,
          rows:
            page.rows?.map((row) =>
              row.reason === "continue"
                ? { ...row, videoUrls: row.videoUrls.filter((entry) => entry !== url) }
                : row,
            ) ?? page.rows,
        })),
    );
  }
  return () => {
    for (const [queryKey, data] of before) client.setQueryData(queryKey, data);
  };
}
