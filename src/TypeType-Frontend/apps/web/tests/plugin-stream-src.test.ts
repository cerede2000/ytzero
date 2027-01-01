import "./setup";
import { expect, test } from "bun:test";
import { resolveManifestSrc } from "../src/lib/stream-src";
import type { VideoStream, VideoStreamItem } from "../src/types/stream";

function muxed(height: number): VideoStreamItem {
  return {
    url: `/plugins/media/pm1.token/${height}.mp4`,
    format: "MPEG_4",
    resolution: `${height}p`,
    bitrate: null,
    codec: null,
    mimeType: "video/mp4",
    isVideoOnly: false,
    itag: -1,
    width: 0,
    height,
    fps: 24,
    contentLength: 0,
    initStart: 0,
    initEnd: 0,
    indexStart: 0,
    indexEnd: 0,
    deliveryMethod: "progressive",
  };
}

function peertube(heights: number[]): VideoStream {
  return {
    id: "https://framatube.org/w/2PcJe5aZqozRvH7MJ8BTmC",
    title: "Sintel",
    thumbnail: "",
    rawThumbnail: "",
    rawChannelAvatar: "",
    channelName: "Blender Open Movies",
    channelAvatar: "",
    views: 0,
    duration: 888,
    isLive: false,
    videoStreams: heights.map(muxed),
  };
}

function source(stream: VideoStream, qualityFailed = false) {
  const src = resolveManifestSrc(stream, false, qualityFailed);
  if (typeof src === "string") throw new Error(`expected a typed source, got "${src}"`);
  return src;
}

test("plays the tallest muxed plugin file within the height cap instead of asking for a server manifest", () => {
  const src = source(peertube([240, 720, 1440, 480]));

  expect(src.type).toBe("video/mp4");
  expect(src.src).toEndWith("/plugins/media/pm1.token/720.mp4");
  expect(src.src).not.toContain("/streams/manifest");
});

test("drops to 720p after a quality failure", () => {
  expect(source(peertube([1080, 720]), true).src).toEndWith("/720.mp4");
});

test("keeps the smallest file when every plugin file is taller than the cap", () => {
  expect(source(peertube([2160, 1440])).src).toEndWith("/1440.mp4");
});
