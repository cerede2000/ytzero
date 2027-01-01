import { expect, test } from "bun:test";
import {
  isYoutubeShortShareUrl,
  toPublicWatchParam,
  toWatchSourceUrl,
  watchServiceId,
  youtubeThumbnailUrl,
} from "../src/lib/watch-url";

test("builds a YouTube thumbnail URL from watch values", () => {
  expect(youtubeThumbnailUrl("Z05XGDSTe7U")).toBe("https://i.ytimg.com/vi/Z05XGDSTe7U/hq720.jpg");
  expect(youtubeThumbnailUrl("https://www.youtube.com/watch?v=Z05XGDSTe7U")).toBe(
    "https://i.ytimg.com/vi/Z05XGDSTe7U/hq720.jpg",
  );
  expect(youtubeThumbnailUrl("https://youtu.be/RjdGmIUbYIQ?is=zpKL5N9GylwAIBHO")).toBe(
    "https://i.ytimg.com/vi/RjdGmIUbYIQ/hq720.jpg",
  );
  expect(youtubeThumbnailUrl("sm46525483")).toBeNull();
});

test("normalizes a YouTube short URL while ignoring share parameters", () => {
  const sourceUrl = "https://youtu.be/RjdGmIUbYIQ?is=zpKL5N9GylwAIBHO";
  expect(toPublicWatchParam(sourceUrl)).toBe("RjdGmIUbYIQ");
  expect(toWatchSourceUrl(sourceUrl)).toBe(sourceUrl);
});

test("normalizes YouTube Shorts links without a protocol", () => {
  const sourceUrl = "youtube.com/shorts/2-J9d2VbA6o?si=abc";
  expect(toPublicWatchParam(sourceUrl)).toBe("2-J9d2VbA6o");
  expect(toWatchSourceUrl(sourceUrl)).toBe("https://youtube.com/shorts/2-J9d2VbA6o?si=abc");
});

test("identifies youtu.be share links as Shorts candidates without guessing their type", () => {
  expect(isYoutubeShortShareUrl("youtu.be/2-J9d2VbA6o?si=abc")).toBe(true);
  expect(isYoutubeShortShareUrl("https://www.youtube.com/shorts/2-J9d2VbA6o")).toBe(false);
  expect(isYoutubeShortShareUrl("https://youtu.be/not-video")).toBe(false);
});

test("shortens and expands NicoNico watch URLs", () => {
  expect(toPublicWatchParam("https://www.nicovideo.jp/watch/sm46525483")).toBe("sm46525483");
  expect(toWatchSourceUrl("sm46525483")).toBe("https://www.nicovideo.jp/watch/sm46525483");
});

test("handles NicoNico channel and official video ids like user uploads", () => {
  expect(toPublicWatchParam("https://www.nicovideo.jp/watch/so47007615")).toBe("so47007615");
  expect(toWatchSourceUrl("so47007615")).toBe("https://www.nicovideo.jp/watch/so47007615");
  expect(toWatchSourceUrl("nm2829323")).toBe("https://www.nicovideo.jp/watch/nm2829323");
});

test("shortens and expands BiliBili watch URLs", () => {
  expect(toPublicWatchParam("https://www.bilibili.com/video/BV1UbX3B2EZQ?p=1")).toBe(
    "BV1UbX3B2EZQ",
  );
  expect(toPublicWatchParam("https://www.bilibili.com/video/BV1UbX3B2EZQ?p=3")).toBe(
    "BV1UbX3B2EZQ?p=3",
  );
  expect(toPublicWatchParam("BV1UbX3B2EZQ?p=1")).toBe("BV1UbX3B2EZQ");
  expect(toPublicWatchParam("BV1UbX3B2EZQ?p=3")).toBe("BV1UbX3B2EZQ?p=3");
  expect(toPublicWatchParam("BV1UbX3B2EZQ")).toBe("BV1UbX3B2EZQ");
  expect(toWatchSourceUrl("BV1UbX3B2EZQ?p=3")).toBe(
    "https://www.bilibili.com/video/BV1UbX3B2EZQ?p=3",
  );
});

test("keeps recommendation fallback on the watched provider", () => {
  expect(watchServiceId("Z05XGDSTe7U", 2)).toBe(0);
  expect(watchServiceId("sm46525483", 0)).toBe(1);
  expect(watchServiceId("BV1UbX3B2EZQ?p=3", 0)).toBe(2);
  expect(watchServiceId("https://example.com/video", 1)).toBe(1);
});

test("restricts v parameter extraction to valid IDs matching the host", () => {
  // A URL from another host is a plugin video: it only loses its scheme, its own v stays inside
  expect(toPublicWatchParam("https://example.com/watch?v=abc")).toBe("example.com/watch?v=abc");
  expect(toWatchSourceUrl("example.com/watch?v=abc")).toBe("https://example.com/watch?v=abc");
  expect(toWatchSourceUrl("https://example.com/watch?v=abc")).toBe(
    "https://example.com/watch?v=abc",
  );

  // YouTube URLs with invalid IDs are not rewritten
  expect(toPublicWatchParam("https://www.youtube.com/watch?v=invalid")).toBe(
    "https://www.youtube.com/watch?v=invalid",
  );
  expect(toWatchSourceUrl("https://www.youtube.com/watch?v=invalid")).toBe(
    "https://www.youtube.com/watch?v=invalid",
  );

  // YouTube URLs with valid IDs are correctly extracted
  expect(toPublicWatchParam("https://www.youtube.com/watch?v=Z05XGDSTe7U")).toBe("Z05XGDSTe7U");
  expect(toWatchSourceUrl("https://www.youtube.com/watch?v=Z05XGDSTe7U")).toBe(
    "https://www.youtube.com/watch?v=Z05XGDSTe7U",
  );

  // Relative /watch?v= URLs are correctly handled
  expect(toPublicWatchParam("/watch?v=Z05XGDSTe7U")).toBe("Z05XGDSTe7U");
});

test("opens legacy Bilibili AV links under their BV ID", () => {
  expect(toWatchSourceUrl("https://www.bilibili.com/video/av170001")).toBe(
    "https://www.bilibili.com/video/BV17x411w7KC",
  );
  expect(toWatchSourceUrl("https://www.bilibili.com/video/av170001/?p=2")).toBe(
    "https://www.bilibili.com/video/BV17x411w7KC?p=2",
  );
  expect(toWatchSourceUrl("av170001")).toBe("https://www.bilibili.com/video/BV17x411w7KC");
  expect(toPublicWatchParam("https://www.bilibili.com/video/av170001")).toBe("BV17x411w7KC");
  expect(toPublicWatchParam("av170001?p=2")).toBe("BV17x411w7KC?p=2");
  expect(watchServiceId("av170001", 0)).toBe(2);
});

test("gives NicoNico and Bilibili lives a short watch param and maps it back", () => {
  expect(toPublicWatchParam("https://live.nicovideo.jp/watch/lv345123")).toBe("nicolive.lv345123");
  expect(toPublicWatchParam("https://live.nicovideo.jp/watch/ch2646485")).toBe(
    "nicolive.ch2646485",
  );
  expect(toPublicWatchParam("https://live.bilibili.com/7734200")).toBe("bililive.7734200");
  expect(toWatchSourceUrl("nicolive.lv345123")).toBe("https://live.nicovideo.jp/watch/lv345123");
  expect(toWatchSourceUrl("nicolive.ch2646485")).toBe("https://live.nicovideo.jp/watch/ch2646485");
  expect(toWatchSourceUrl("bililive.7734200")).toBe("https://live.bilibili.com/7734200");
  expect(watchServiceId("https://live.nicovideo.jp/watch/lv345123", -1)).toBe(1);
  expect(watchServiceId("https://live.bilibili.com/7734200", -1)).toBe(2);
  expect(watchServiceId("https://live.bilibili.com/7734200/extra", -1)).toBe(-1);
  expect(toPublicWatchParam("https://live.nicovideo.jp/watch/lv345678912")).toBe(
    "nicolive.lv345678912",
  );
  expect(toWatchSourceUrl("nicolive.lv345678912")).toBe(
    "https://live.nicovideo.jp/watch/lv345678912",
  );
});

test("shortens a plugin watch URL to its address without the scheme and expands it back", () => {
  const source = "https://framatube.org/w/eJnnfc8qq5LkqM6vFuHWPe";
  expect(toPublicWatchParam(source)).toBe("framatube.org/w/eJnnfc8qq5LkqM6vFuHWPe");
  expect(toWatchSourceUrl("framatube.org/w/eJnnfc8qq5LkqM6vFuHWPe")).toBe(source);
  expect(toWatchSourceUrl(source)).toBe(source);
  expect(toPublicWatchParam("https://peertube.example:8443/videos/watch/9c9de5e8")).toBe(
    "peertube.example:8443/videos/watch/9c9de5e8",
  );
});

test("keeps the built-in short params ahead of the plugin form", () => {
  expect(toPublicWatchParam("https://www.youtube.com/watch?v=Z05XGDSTe7U")).toBe("Z05XGDSTe7U");
  expect(toPublicWatchParam("https://www.nicovideo.jp/watch/sm9")).toBe("sm9");
  expect(toPublicWatchParam("http://insecure.example/w/abc")).toBe("http://insecure.example/w/abc");
});
