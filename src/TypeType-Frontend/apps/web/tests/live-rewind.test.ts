import { expect, test } from "bun:test";
import { liveRewindRange, liveRewindTarget, secondsBehindLive } from "../src/lib/live-rewind";

const live = { start: 1_000, end: 4_605, current: 4_598 };

test("the bar covers the window in whole steps, and a short playlist has none", () => {
  expect(liveRewindRange(live)).toBe(3_600);
  expect(liveRewindRange({ ...live, start: 4_545 })).toBeNull();
  expect(liveRewindRange({ ...live, end: Number.POSITIVE_INFINITY })).toBeNull();
});

test("playing a few seconds before the end is the live itself", () => {
  expect(secondsBehindLive(live)).toBe(0);
  expect(secondsBehindLive({ ...live, current: 4_005 })).toBe(600);
  expect(secondsBehindLive({ ...live, current: 900 })).toBe(3_605);
});

test("the position is unknown while a new source is attached", () => {
  expect(secondsBehindLive({ ...live, current: 0 })).toBeNull();
});

test("one step back leaves the live, less than that returns to it", () => {
  expect(liveRewindTarget(30, live)).toBe(4_575);
  expect(liveRewindTarget(0, live)).toBeNull();
  expect(liveRewindTarget(9_000, live)).toBe(1_000);
});
