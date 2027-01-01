import { describe, expect, test } from "bun:test";
import { type AudioOnlyResponse, toAudioOnlyMediaSrc } from "../src/lib/api-audio-only";
import { videoJsSourceFor } from "../src/lib/video-js-source";

const bilibili: AudioOnlyResponse = {
  kind: "progressive",
  src: "/streams/audio-only/source?token=abc",
  mimeType: "audio/mp4",
  codec: "mp4a",
  bitrate: 84,
  contentLength: null,
  duration: 3095,
};

describe("audio-only source", () => {
  test("an extensionless mp4 audio source stays in Video.js", () => {
    const source = toAudioOnlyMediaSrc(bilibili);
    expect(source).toMatchObject({ type: "audio/mp4" });
    const choice = { engine: "videojs", source, sabr: false, audioOnly: true };
    expect(videoJsSourceFor(choice)).toMatchObject({ kind: "file", type: "audio/mp4" });
  });

  test("an HLS audio track plays natively where the browser can, through hls.js elsewhere", () => {
    const hls: AudioOnlyResponse = {
      ...bilibili,
      kind: "hls",
      src: "/streams/audio-only/hls?token=abc",
      mimeType: "application/vnd.apple.mpegurl",
    };
    const source = toAudioOnlyMediaSrc(hls);
    const choice = { engine: "videojs", source, sabr: false, audioOnly: true };
    expect(videoJsSourceFor(choice, () => true)).toMatchObject({ kind: "file" });
    expect(videoJsSourceFor(choice, () => false)).toMatchObject({ kind: "hls" });
    expect(videoJsSourceFor({ ...choice, audioOnly: false }, () => true)).toMatchObject({
      kind: "hls",
    });
  });
});
