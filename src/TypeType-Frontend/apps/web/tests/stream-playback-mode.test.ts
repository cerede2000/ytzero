import { expect, test } from "bun:test";
import {
  sabrBootstrapEndpoint,
  sabrBootstrapQueryKey,
  streamEndpoint,
  streamQueryKey,
} from "../src/lib/stream-request";

const VIDEO_URL = "https://www.youtube.com/watch?v=test";

test("uses SABR for YouTube and provider-specific direct endpoints", () => {
  expect(streamEndpoint(VIDEO_URL)).toContain("/streams/youtube/sabr?url=");
  expect(streamQueryKey(VIDEO_URL, false)).toEqual(["stream", VIDEO_URL, "anon"]);
  expect(streamEndpoint(VIDEO_URL, true)).toContain("/streams/youtube/live?url=");
  expect(streamQueryKey(VIDEO_URL, false, null, true)).toEqual(["stream", VIDEO_URL, "live:anon"]);
  expect(streamQueryKey(VIDEO_URL, false, null, true)).not.toEqual(
    streamQueryKey(VIDEO_URL, false),
  );
  expect(streamEndpoint("https://www.nicovideo.jp/watch/test")).toContain("/streams/niconico?url=");
  expect(streamEndpoint("https://www.bilibili.com/video/test")).toContain("/streams/bilibili?url=");
  expect(streamEndpoint("https://framatube.org/w/abc")).toContain(
    "/streams/plugin?url=https%3A%2F%2Fframatube.org%2Fw%2Fabc",
  );
});

test("marks a request made before anyone watches, and only that one", () => {
  expect(streamEndpoint(VIDEO_URL, false, true)).toEndWith("&intent=preview");
  expect(streamEndpoint(VIDEO_URL, true, true)).toEndWith("&intent=preview");
  expect(streamEndpoint(VIDEO_URL)).not.toContain("intent=");
  expect(streamEndpoint(VIDEO_URL, true)).not.toContain("intent=");
});

test("uses an isolated YouTube SABR bootstrap request", () => {
  expect(sabrBootstrapEndpoint(VIDEO_URL)).toContain("/streams/youtube/sabr/bootstrap?url=");
  expect(sabrBootstrapQueryKey(VIDEO_URL, true)).toEqual(["stream-bootstrap", VIDEO_URL, "auth"]);
  expect(sabrBootstrapEndpoint("https://www.nicovideo.jp/watch/test")).toBeNull();
});

test("asks YouTube, and nobody else, for the live qualities HLS leaves out", () => {
  expect(streamEndpoint(VIDEO_URL)).toContain("&liveSabr=true");
  expect(streamEndpoint(VIDEO_URL, true)).toContain("&liveSabr=true");
  expect(sabrBootstrapEndpoint(VIDEO_URL)).toContain("&liveSabr=true");
  expect(streamEndpoint("https://www.bilibili.com/video/test")).not.toContain("liveSabr");
});

test("tells the bootstrap the quality the player will start at", () => {
  expect(sabrBootstrapEndpoint(VIDEO_URL, 720)).toEndWith("&liveSabr=true&quality=720");
  expect(sabrBootstrapEndpoint(VIDEO_URL)).not.toContain("quality=");
  expect(sabrBootstrapEndpoint(VIDEO_URL, 720, { linkSeconds: 65, savedMs: 9_000 })).toEndWith(
    "&quality=720&t=65",
  );
  expect(sabrBootstrapEndpoint(VIDEO_URL, 720, { savedMs: 9_000.4 })).toEndWith(
    "&quality=720&savedMs=9000",
  );
  expect(sabrBootstrapEndpoint(VIDEO_URL, 720, { without: ["avc", "aac"] })).toEndWith(
    "&quality=720&without=avc,aac",
  );
  expect(sabrBootstrapEndpoint(VIDEO_URL, 720, { without: [] })).toEndWith("&quality=720");
});
