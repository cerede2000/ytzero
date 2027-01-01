import { expect, test } from "bun:test";
import { shortsPosterUrl } from "../src/lib/shorts-poster";
import { PORTRAIT_RATIO, shortsFrameRatio } from "../src/lib/shorts-ratio";

test("the frame takes the shape of the video, between portrait and wide", () => {
  expect(shortsFrameRatio(1080, 1920)).toBe(PORTRAIT_RATIO);
  expect(shortsFrameRatio(1000, 1000)).toBe(1);
  expect(shortsFrameRatio(1920, 1080)).toBe(16 / 9);
  expect(shortsFrameRatio(720, 3000)).toBe(PORTRAIT_RATIO);
  expect(shortsFrameRatio(4000, 1000)).toBe(16 / 9);
  expect(shortsFrameRatio(0, 0)).toBe(PORTRAIT_RATIO);
});

test("only YouTube Shorts have a full height picture", () => {
  const poster = shortsPosterUrl("https://www.youtube.com/watch?v=k5Z7sFwFF7Q");
  expect(decodeURIComponent(poster ?? "")).toContain("i.ytimg.com/vi/k5Z7sFwFF7Q/oar2.jpg");
  expect(shortsPosterUrl("https://www.bilibili.com/video/BV1xx411c7mD")).toBeNull();
  expect(shortsPosterUrl("not an address")).toBeNull();
});
