import { expect, test } from "bun:test";
import { normalizeInstanceCapabilities } from "../src/lib/api-instance";
import { dislikesAreEstimated } from "../src/lib/return-youtube-dislike";

const youtube = "https://www.youtube.com/watch?v=aqz-KE-bpKQ";
const on = { returnYoutubeDislike: { enabled: true } };

test("names the estimate only for a YouTube count the instance asked for", () => {
  expect(dislikesAreEstimated({ id: youtube, dislikes: 18764 }, on)).toBe(true);
  expect(dislikesAreEstimated({ id: youtube, dislikes: -1 }, on)).toBe(false);
  expect(dislikesAreEstimated({ id: youtube, dislikes: 3 }, undefined)).toBe(false);
  expect(
    dislikesAreEstimated({ id: "https://www.bilibili.com/video/BV1xx411c7mD", dislikes: 3 }, on),
  ).toBe(false);
});

test("reads a server without the setting as turned off", () => {
  const old = normalizeInstanceCapabilities({ guestAllowed: true });
  expect(old?.returnYoutubeDislike.enabled).toBe(false);
  const current = normalizeInstanceCapabilities({ guestAllowed: true, ...on });
  expect(current?.returnYoutubeDislike.enabled).toBe(true);
});
