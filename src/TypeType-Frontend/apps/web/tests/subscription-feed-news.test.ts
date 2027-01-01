import { expect, test } from "bun:test";
import { QueryClient } from "@tanstack/react-query";
import { hideFromCache } from "../src/lib/hidden-video-cache";
import {
  FEED_NEWS_CHECK_MS,
  FEED_NEWS_POLL_MS,
  feedNews,
  newestFeedPageQueryOptions,
  subscriptionFeedQueryOptions,
} from "../src/lib/subscription-queries";
import { video } from "./helpers/subscription-feed";

function feed(ids: string[], nextpage: string | null = null, refreshing = false) {
  return { pages: [{ videos: ids.map(video), nextpage, refreshing }], pageParams: [null] };
}

const url = (id: string) => video(id).url;

test("only videos the reader does not have are news", () => {
  const shown = {
    pages: [...feed(["c", "d"]).pages, ...feed(["e"]).pages],
    pageParams: [null, "2"],
  };
  expect(feedNews(shown, feed(["a", "c", "b", "e"]))).toEqual({
    urls: [url("a"), url("b")],
    more: false,
  });
  expect(feedNews(shown, feed(["c", "d"]))).toBeNull();
  expect(feedNews(undefined, feed(["a"]))).toBeNull();
});

test("a page made only of news says there may be more", () => {
  expect(feedNews(feed(["z"]), feed(["a", "b"], "next"))?.more).toBe(true);
  expect(feedNews(feed(["z"]), feed(["a", "b"]))?.more).toBe(false);
});

test("a video hidden from the feed does not come back as news", () => {
  const client = new QueryClient();
  client.setQueryData(subscriptionFeedQueryOptions().queryKey, feed(["a", "b"]));
  client.setQueryData(newestFeedPageQueryOptions().queryKey, feed(["a", "b"]));
  hideFromCache(client, "subscriptions", url("a"));
  expect(
    feedNews(
      client.getQueryData(subscriptionFeedQueryOptions().queryKey),
      client.getQueryData(newestFeedPageQueryOptions().queryKey),
    ),
  ).toBeNull();
  client.clear();
});

test("the newest page is asked often only while Server refreshes it", () => {
  const { refetchInterval } = newestFeedPageQueryOptions();
  if (typeof refetchInterval !== "function") throw new Error("expected a function");
  type Query = Parameters<typeof refetchInterval>[0];
  const asked = (refreshing: boolean) =>
    refetchInterval({ state: { data: feed(["a"], null, refreshing) } } as unknown as Query);
  expect(asked(true)).toBe(FEED_NEWS_POLL_MS);
  expect(asked(false)).toBe(FEED_NEWS_CHECK_MS);
});
