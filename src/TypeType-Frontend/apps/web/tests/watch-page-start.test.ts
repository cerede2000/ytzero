import { afterEach, expect, jest, test } from "bun:test";
import type { ComponentProps } from "react";
import { sameRow, type WatchPlaylistRow } from "../src/components/watch-playlist-row";
import { formatCommentPublishedTime } from "../src/lib/comment-time";
import { formatExactDate, formatPublishedDate } from "../src/lib/format";
import { PreloadableDashMedia, PreloadableHlsMedia } from "../src/lib/videojs-media-loaders";
import { whenIdle } from "../src/lib/when-idle";

const DAY_MS = 24 * 60 * 60 * 1000;

afterEach(() => {
  jest.useRealTimers();
});

test("the HLS and DASH players render without suspending once loaded", async () => {
  await Promise.all([PreloadableHlsMedia.preload(), PreloadableDashMedia.preload()]);
  expect(typeof PreloadableHlsMedia.current()).toBe("function");
  expect(typeof PreloadableDashMedia.current()).toBe("function");
});

test("dates follow the language of each call", () => {
  const threeDaysAgo = Date.now() - 3 * DAY_MS;
  for (let i = 0; i < 2; i++) {
    expect(formatPublishedDate(threeDaysAgo, undefined, "en")).toBe("3 days ago");
    expect(formatPublishedDate(threeDaysAgo, undefined, "fr")).toBe("il y a 3 jours");
    expect(formatCommentPublishedTime(threeDaysAgo, "", "de")).toBe("vor 3 Tagen");
    expect(formatExactDate(Date.UTC(2026, 0, 15, 12), "en")).toBe("Jan 15, 2026");
    expect(formatExactDate(Date.UTC(2026, 0, 15, 12), "fr")).toBe("15 janv. 2026");
  }
});

test("a playlist row stays as it is when only its objects are new", () => {
  const video = { key: "1", url: "https://youtu.be/a", title: "A", thumbnail: "a.jpg" };
  const row = {
    video,
    index: 0,
    total: 2,
    isCurrent: false,
    showThumbnail: false,
    reorderable: false,
    isMobile: false,
    shuffle: undefined,
    onDragStart: () => {},
    onMove: () => {},
  } as ComponentProps<typeof WatchPlaylistRow>;
  expect(sameRow(row, { ...row, video: { ...video } })).toBe(true);
  expect(sameRow(row, { ...row, video: { ...video, title: "B" } })).toBe(false);
  expect(sameRow(row, { ...row, isCurrent: true })).toBe(false);
});

test("idle work runs in a browser that never says when it is idle, unless cancelled", () => {
  jest.useFakeTimers();
  let runs = 0;
  whenIdle(() => runs++, 2_000);
  whenIdle(() => runs++, 2_000)();
  jest.advanceTimersByTime(100);
  expect(runs).toBe(1);
});
