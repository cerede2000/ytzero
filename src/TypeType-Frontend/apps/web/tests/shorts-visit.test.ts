import { afterEach, beforeEach, expect, jest, test } from "bun:test";
import { resumedShort } from "../src/lib/shorts-resume";
import { useShortsVisitStore } from "../src/stores/shorts-visit-store";
import type { ShortPlayed, ShortsNextRequest } from "../src/types/shorts";

const realFetch = globalThis.fetch;
let asked: ShortsNextRequest[] = [];
let kept = true;
let served = 0;
let empty = 0;

const id = (n: number) => `short${String(n).padStart(6, "0")}`;
const url = (n: number) => `https://www.youtube.com/watch?v=${id(n)}`;
const visit = () => useShortsVisitStore.getState();
const settle = () => new Promise((resolve) => setTimeout(resolve, 5));
const played = (item: string, watched = 20): ShortPlayed => ({
  url: item,
  title: "Short",
  channelUrl: "",
  duration: 20,
  watched,
});

beforeEach(() => {
  asked = [];
  kept = true;
  served = 0;
  empty = 0;
  globalThis.fetch = (async (_: string, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body)) as ShortsNextRequest;
    asked.push(body);
    if (asked.length > 1 && empty > 0) {
      empty -= 1;
      return Response.json({ items: [], hasMore: false, preparing: false, kept });
    }
    const items = Array.from({ length: body.limit }, () => {
      const n = served++;
      return {
        id: url(n),
        url: `https://www.youtube.com/shorts/${id(n)}`,
        title: `Short ${n}`,
        thumbnailUrl: "",
      };
    });
    return Response.json({ items, hasMore: true, preparing: false, kept });
  }) as typeof fetch;
});

afterEach(() => {
  globalThis.fetch = realFetch;
});

test("what was watched goes with the next request, once", async () => {
  visit().start("anna");
  await settle();
  expect(visit().shorts).toHaveLength(10);
  visit().left(played(visit().shorts[0].id));
  visit().more();
  await settle();
  visit().more();
  await settle();
  expect(asked.map((body) => body.played.length)).toEqual([0, 1, 0]);
  expect(asked.map((body) => body.earlier.length)).toEqual([0, 0, 0]);
  expect(asked[1].pending).toHaveLength(10);
});

test("a visitor's visit is told again each time, since nothing of it is kept", async () => {
  kept = false;
  visit().start("");
  await settle();
  visit().left(played(visit().shorts[0].id));
  visit().more();
  await settle();
  visit().more();
  await settle();
  expect(asked[2].played).toHaveLength(0);
  expect(asked[2].earlier).toHaveLength(1);
  visit().left(played(visit().shorts[1].id));
  visit().flush();
  await settle();
  expect(asked).toHaveLength(3);
});

test("a refused Short replaces what was chosen before it, but not the next one", async () => {
  visit().start("anna");
  await settle();
  const before = visit().shorts.map((short) => short.id);
  visit().toggleRefused(before[2]);
  visit().left(played(before[2], 3));
  expect(visit().shorts.map((short) => short.id)).toEqual(before.slice(0, 4));
  await settle();
  expect(asked[1].played[0].notInterested).toBe(true);
  expect(visit().shorts).toHaveLength(10);
});

test("a refusal taken back is not told", async () => {
  visit().start("anna");
  await settle();
  const first = visit().shorts[0].id;
  visit().toggleRefused(first);
  visit().toggleRefused(first);
  visit().left(played(first));
  visit().more();
  await settle();
  expect(asked[1].played[0].notInterested).toBeUndefined();
});

test("the answer to an earlier visit is dropped", async () => {
  visit().start("anna");
  visit().start("ben");
  await settle();
  expect(visit().owner).toBe("ben");
  expect(visit().shorts).toHaveLength(10);
});

test("the end of the page tells what was watched", async () => {
  visit().start("anna");
  await settle();
  visit().left(played(visit().shorts[0].id));
  visit().flush();
  await settle();
  expect(asked[1].played).toHaveLength(1);
  visit().more();
  await settle();
  expect(asked[2].played).toHaveLength(0);
});

test("coming back to a hidden Short leads to the next one", async () => {
  visit().start("anna");
  await settle();
  const { shorts } = visit();
  const shown = shorts.filter((_, place) => place !== 4);
  expect(resumedShort(shorts, shown, shorts[4].id)).toBe(shorts[5].id);
  expect(resumedShort(shorts, shown, shorts[3].id)).toBe(shorts[3].id);
  expect(resumedShort(shorts, shown, "2-J9d2VbA6o")).toBeUndefined();
});

test("a server with nothing for now is asked again, and the feed goes on", async () => {
  jest.useFakeTimers();
  const flushed = async () => {
    for (let i = 0; i < 20; i += 1) await Promise.resolve();
  };
  try {
    empty = 2;
    visit().start("anna");
    await flushed();
    visit().more();
    await flushed();
    expect(visit().ended).toBe(false);
    expect(visit().shorts).toHaveLength(10);
    jest.advanceTimersByTime(2_000);
    await flushed();
    jest.advanceTimersByTime(2_000);
    await flushed();
    expect(asked).toHaveLength(4);
    expect(visit().shorts).toHaveLength(16);
    empty = 1;
    visit().more();
    await flushed();
    visit().rest();
    jest.advanceTimersByTime(60_000);
    await flushed();
    expect(asked).toHaveLength(5);
  } finally {
    jest.useRealTimers();
  }
});
