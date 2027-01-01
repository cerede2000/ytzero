import { expect, test } from "bun:test";
import {
  createShortsRouteEntry,
  resolveShortsRouteTarget,
  shortsPathRedirectSearch,
  toPublicShortsUrl,
} from "../src/lib/shorts-route";

test("canonicalizes a YouTube Shorts URL to a public video id", () => {
  expect(resolveShortsRouteTarget("https://youtube.com/shorts/2-J9d2VbA6o")).toEqual({
    publicParam: "2-J9d2VbA6o",
    sourceUrl: "https://www.youtube.com/watch?v=2-J9d2VbA6o",
  });
  expect(toPublicShortsUrl("https://youtube.com/shorts/2-J9d2VbA6o", "https://example.com")).toBe(
    "https://example.com/shorts?v=2-J9d2VbA6o",
  );
});

test("redirects a Shorts path id to canonical route search", () => {
  expect(shortsPathRedirectSearch("2-J9d2VbA6o")).toEqual({ v: "2-J9d2VbA6o" });
  expect(shortsPathRedirectSearch("invalid")).toBeNull();
});

test("loads the direct route thumbnail through the instance proxy", () => {
  const direct = createShortsRouteEntry("2-J9d2VbA6o");
  if (!direct) throw new Error("Expected a direct route entry");

  expect(direct.rawThumbnail).toBe("https://i.ytimg.com/vi/2-J9d2VbA6o/hq720.jpg");
  expect(direct.thumbnail).toContain("/proxy?url=");
  expect(direct.thumbnail).not.toMatch(/^https:\/\/i\.ytimg\.com/);
});

test("rejects unsupported direct route values", () => {
  expect(resolveShortsRouteTarget("not a video")).toBeNull();
  expect(createShortsRouteEntry("https://example.com/video/2-J9d2VbA6o")).toBeNull();
});
