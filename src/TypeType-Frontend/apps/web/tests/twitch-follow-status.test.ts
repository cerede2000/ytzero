import { describe, expect, test } from "bun:test";
import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { twitchFollowQuery } from "../src/hooks/use-twitch-follow";
import { followersOnlyNeedsFollow, twitchFollowStatus } from "../src/lib/twitch-follow-status";

const followed = { channelId: "42", following: true, followedAt: "2025-01-02T03:04:05Z" };
const notFollowed = { channelId: "42", following: false };

describe("Twitch follow status", () => {
  test("a failed lookup is unknown, never not following", () => {
    expect(twitchFollowStatus(true, undefined, true)).toBe("unknown");
  });

  test("an answer wins over a later failed refresh", () => {
    expect(twitchFollowStatus(true, followed, true)).toBe("following");
    expect(twitchFollowStatus(true, notFollowed, false)).toBe("not-following");
  });

  test("waits for the account and the first answer", () => {
    expect(twitchFollowStatus(undefined, undefined, false)).toBe("checking");
    expect(twitchFollowStatus(true, undefined, false)).toBe("checking");
  });

  test("an unlinked viewer does not follow", () => {
    expect(twitchFollowStatus(false, undefined, false)).toBe("not-following");
  });

  test("a follower-only chat asks for a follow only when the viewer surely does not follow", () => {
    expect(followersOnlyNeedsFollow(0, "not-following")).toBe(true);
    expect(followersOnlyNeedsFollow(10, "unknown")).toBe(false);
    expect(followersOnlyNeedsFollow(0, "checking")).toBe(false);
    expect(followersOnlyNeedsFollow(0, "following")).toBe(false);
    expect(followersOnlyNeedsFollow(-1, "not-following")).toBe(false);
    expect(followersOnlyNeedsFollow(null, "not-following")).toBe(false);
  });
});

describe("Twitch follow query", () => {
  test("a failed lookup is asked again at once, an answer is kept", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    let calls = 0;
    const options = {
      ...twitchFollowQuery("somechannel"),
      queryFn: () => (calls++ === 0 ? Promise.reject(new Error("502")) : Promise.resolve(followed)),
    };
    await expect(client.fetchQuery(options)).rejects.toThrow("502");
    expect(await client.fetchQuery(options)).toEqual(followed);
    expect(await client.fetchQuery(options)).toEqual(followed);
    expect(calls).toBe(2);
  });
});

describe("Twitch follow button lookups", () => {
  function watch(client: QueryClient, queryFn: () => Promise<typeof followed>) {
    const observer = new QueryObserver(client, { ...twitchFollowQuery("somechannel"), queryFn });
    return new Promise<ReturnType<typeof observer.getCurrentResult>>((resolve) => {
      const stop = observer.subscribe((result) => {
        if (result.isFetching) return;
        stop();
        resolve(result);
      });
    });
  }

  test("the next page asks again after a failure and keeps an answer", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    let calls = 0;
    const queryFn = () =>
      calls++ === 0 ? Promise.reject(new Error("502")) : Promise.resolve(followed);
    const first = await watch(client, queryFn);
    expect(first.isError).toBe(true);
    expect(first.data).toBeUndefined();
    const second = await watch(client, queryFn);
    expect(second.data).toEqual(followed);
    expect(calls).toBe(2);
    const third = new QueryObserver(client, { ...twitchFollowQuery("somechannel"), queryFn });
    expect(third.getCurrentResult().data).toEqual(followed);
    expect(third.getCurrentResult().isStale).toBe(false);
    expect(calls).toBe(2);
  });
});
