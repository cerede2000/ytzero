import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowUp } from "lucide-react";
import { useCallback, useEffect, useRef } from "react";
import { useBlockedFilter } from "../hooks/use-blocked-filter";
import { mapVideoItem } from "../lib/mappers";
import {
  feedNews,
  newestFeedPageQueryOptions,
  subscriptionFeedQueryOptions,
} from "../lib/subscription-queries";
import { m } from "../paraglide/messages.js";

const JUST_OPENED_MS = 15_000;
const AT_TOP_PX = 80;

/** Mounted once the feed is there: it starts from the feed's own first page and only then looks for a newer one. */
export function FeedNewsPill({ filter }: { filter: string }) {
  const client = useQueryClient();
  const { filter: withoutBlocked } = useBlockedFilter();
  const feedKey = subscriptionFeedQueryOptions(filter).queryKey;
  const { data: shown } = useInfiniteQuery({
    ...subscriptionFeedQueryOptions(filter),
    enabled: false,
  });
  const { data: newest } = useInfiniteQuery({
    ...newestFeedPageQueryOptions(filter),
    initialData: () => {
      const feed = client.getQueryData(feedKey);
      return feed && { pages: feed.pages.slice(0, 1), pageParams: [null] };
    },
    initialDataUpdatedAt: () => client.getQueryState(feedKey)?.dataUpdatedAt,
  });
  const openedAt = useRef(Date.now());
  const news = feedNews(shown, newest);
  const fresh = new Set(news?.urls);
  const count = withoutBlocked(
    (newest?.pages[0]?.videos ?? []).filter((video) => fresh.has(video.url)).map(mapVideoItem),
  ).length;

  const show = useCallback(() => {
    if (newest) client.setQueryData(feedKey, newest);
  }, [client, feedKey, newest]);

  useEffect(() => {
    if (count === 0) return;
    if (Date.now() - openedAt.current < JUST_OPENED_MS && window.scrollY < AT_TOP_PX) show();
  }, [count, show]);

  return (
    <div
      className="pointer-events-none sticky top-18 z-30 -mb-5 flex h-0 justify-center"
      role="status"
    >
      {count > 0 && (
        <button
          type="button"
          onClick={() => {
            show();
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
          className="pointer-events-auto inline-flex h-10 items-center gap-2 rounded-full bg-accent px-4 text-sm font-medium text-white shadow-lg transition-transform hover:scale-[1.03] [animation:toast-fade-in_0.2s_ease-out]"
        >
          <ArrowUp className="size-4" aria-hidden="true" />
          {count === 1 && !news?.more
            ? m.subscriptions_new_video()
            : m.subscriptions_new_videos({ count: news?.more ? `${count}+` : count })}
        </button>
      )}
    </div>
  );
}
