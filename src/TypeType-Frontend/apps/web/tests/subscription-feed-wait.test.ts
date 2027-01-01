import { describe, expect, test } from "bun:test";
import { QueryClient } from "@tanstack/react-query";
import {
  feedWait,
  subscriptionFeedProgressQueryOptions,
  waitingTvChannels,
} from "../src/lib/subscription-feed-wait";
import { subscriptionFeedQueryOptions } from "../src/lib/subscription-queries";
import { useAuthStore } from "../src/stores/auth-store";

const progress = { channels: 187, left: 120, elapsedMs: 8_000, remainingMs: 21_000, held: false };

describe("waiting for the first subscription feed", () => {
  test("a short wait keeps the grey cards", () => {
    expect(feedWait(null)).toBeNull();
    expect(feedWait({ ...progress, elapsedMs: 1_000 })).toBeNull();
    expect(feedWait({ ...progress, elapsedMs: 3_500, remainingMs: 900 })).toBeNull();
  });

  test("a long wait says how many channels and about how long", () => {
    expect(feedWait(progress)).toEqual({ channels: 187, seconds: 25, held: false });
    expect(feedWait({ ...progress, elapsedMs: 29_000, remainingMs: 800 })?.seconds).toBe(5);
  });

  test("a refusal is said at once", () => {
    expect(feedWait({ ...progress, elapsedMs: 0, remainingMs: 0, held: true })?.held).toBe(true);
  });

  test("the TV prefers the channels that have a picture", () => {
    const item = (name: string, avatarUrl: string) => ({
      channelUrl: name,
      name,
      avatarUrl,
      subscribedAt: 0,
    });
    const names = (items: ReturnType<typeof item>[]) =>
      waitingTvChannels(items).map((channel) => channel.name);
    expect(names([item("a", ""), item("b", "https://yt3.ggpht.com/b")])).toEqual(["b"]);
    expect(names([item("a", ""), item("c", "")])).toEqual(["a", "c"]);
  });

  test("the request that waits keeps the progress up to date", async () => {
    const answers = [
      { status: 202, body: { code: "subscription_feed_preparing", retryAfterMs: 100, progress } },
      { status: 200, body: { videos: [], nextpage: null } },
    ];
    const seen: unknown[] = [];
    const client = new QueryClient();
    const { queryKey } = subscriptionFeedProgressQueryOptions();
    const original = globalThis.fetch;
    useAuthStore.getState().setToken("subscription-wait-test");
    globalThis.fetch = (async () => {
      seen.push(client.getQueryData(queryKey));
      const answer = answers.shift();
      return Response.json(answer?.body, { status: answer?.status });
    }) as unknown as typeof fetch;
    try {
      await client.fetchInfiniteQuery(subscriptionFeedQueryOptions());
    } finally {
      globalThis.fetch = original;
      useAuthStore.getState().setSignedOut();
    }
    expect(seen).toEqual([null, progress]);
  });
});
