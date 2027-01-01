import { describe, expect, test } from "bun:test";
import { buildSabrMenu, type SabrAudioFormat, type SabrOptions, type SabrVideoFormat } from "./sabrFormats";

const video = (itag: number, codec: "avc1" | "vp9" | "av01", height: number, extra: Partial<SabrVideoFormat> = {}): SabrVideoFormat => ({
  itag,
  mimeType: codec === "vp9" ? 'video/webm; codecs="vp9"' : `video/mp4; codecs="${codec}.64001f"`,
  qualityLabel: `${height}p`,
  width: Math.round(height * 16 / 9),
  height,
  bitrate: height * 1000,
  hdr: false,
  ...extra,
});
const audio = (itag: number, extra: Partial<SabrAudioFormat> = {}): SabrAudioFormat => ({
  itag, mimeType: 'audio/mp4; codecs="mp4a.40.2"', bitrate: 128_000, trackId: null, trackName: "", original: true, drc: false, ...extra,
});
const options = (extra: Partial<SabrOptions> = {}): SabrOptions => ({
  videoId: "abc", title: "t", durationMs: 600_000, isLive: false,
  video: [
    video(313, "vp9", 2160), video(401, "av01", 2160),
    video(248, "vp9", 1080), video(137, "avc1", 1080), video(399, "av01", 1080),
    video(136, "avc1", 720), video(247, "vp9", 720),
    video(134, "avc1", 360),
  ],
  audio: [audio(140)],
  defaultAudioItag: 140,
  defaultAudioTrackId: null,
  ...extra,
});
const anything = () => true;
const itags = (menu: ReturnType<typeof buildSabrMenu>) => menu!.rows.map((row) => `${row.id}:${row.codec}`);

describe("buildSabrMenu", () => {
  test("offers one row per resolution: H.264 up to 1080p, then VP9, then AV1", () => {
    const menu = buildSabrMenu(options(), { preferAv1: false, canPlay: anything });
    expect(itags(menu)).toEqual(["313:vp9", "137:avc1", "136:avc1", "134:avc1"]);
    expect(menu!.canChooseCodec).toBe(true);
    expect(itags(buildSabrMenu(options(), { preferAv1: false, canPlay: (mime) => !mime.includes("vp9") }))[0]).toBe("401:av01");
  });

  test("moves AV1 first when the viewer prefers it", () => {
    expect(itags(buildSabrMenu(options(), { preferAv1: true, canPlay: anything }))).toEqual(["401:av01", "399:av01", "136:avc1", "134:avc1"]);
  });

  test("prefers SDR at a resolution and keeps an HDR-only one", () => {
    const menu = buildSabrMenu(options({
      video: [video(337, "vp9", 2160, { hdr: true }), video(334, "vp9", 1080, { hdr: true, bitrate: 9_000_000 }), video(137, "avc1", 1080)],
    }), { preferAv1: false, canPlay: anything });
    expect(itags(menu)).toEqual(["337:vp9", "137:avc1"]);
  });

  test("picks the default quality from the profile setting", () => {
    const pick = (maxQuality?: string) => buildSabrMenu(options(), { preferAv1: false, maxQuality, canPlay: anything })!.defaultQuality.resolution;
    expect(pick()).toBe(1080);
    expect(pick("auto")).toBe(1080);
    expect(pick("hd2160")).toBe(2160);
    expect(pick("hd1440")).toBe(1080);
    expect(pick("large")).toBe(360);
    expect(pick("medium")).toBe(360);
  });

  test("keeps the server's default track, original and without dynamic range compression", () => {
    const menu = buildSabrMenu(options({
      audio: [
        audio(140, { trackId: "en.4", original: true, drc: true, bitrate: 200_000 }),
        audio(140, { trackId: "en.4", original: true }),
        audio(251, { trackId: "fr.3", original: false, bitrate: 160_000 }),
        audio(139, { trackId: "fr.3", original: false, bitrate: 48_000 }),
      ],
      defaultAudioTrackId: "fr.3",
    }), { preferAv1: false, canPlay: anything })!;
    expect(menu.defaultAudio.itag).toBe(251);
    expect(menu.audioTracks).toEqual([
      { id: "fr", original: false, default: true },
      { id: "en", original: true, default: false },
    ]);
    expect(menu.audioByTrack.get("en")!.drc).toBe(false);
  });

  test("is empty when the browser can play no picture or no sound", () => {
    expect(buildSabrMenu(options(), { preferAv1: false, canPlay: () => false })).toBe(null);
    expect(buildSabrMenu(options(), { preferAv1: false, canPlay: (mime) => !mime.startsWith("audio/") })).toBe(null);
  });
});
