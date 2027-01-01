import { describe, expect, test } from "bun:test";
import type { SabrResume } from "./sabrDeferred";
import { createSabrTransport, fallbackSource, playOrMute } from "./sabrFallback";

const ordinary = { src: "/direct-stream", hls: false, hlsSrc: "/direct-hls/index.m3u8" };

describe("fallbackSource", () => {
  test("leaves the player alone before a fallback, so no HLS options are asked for", () => {
    expect(fallbackSource(null, ordinary)).toEqual({ src: "/direct-stream", hls: false });
    expect(fallbackSource(null, { ...ordinary, hls: true })).toEqual({ src: "/direct-stream", hls: true });
  });

  test("goes to the direct HLS stream, then once to the progressive one", () => {
    expect(fallbackSource("hls", ordinary)).toEqual({ src: "/direct-hls/index.m3u8", hls: true });
    expect(fallbackSource("progressive", ordinary)).toEqual({ src: "/direct-stream", hls: false });
  });
});

describe("transport after a hand-over", () => {
  const abort = () => Object.assign(new Error("interrupted by pause"), { name: "AbortError" });

  test("a pause while the next source loads stays a pause, with sound", async () => {
    let interrupt = (_error: Error) => {};
    let plays = 0;
    let muted = 0;
    const media = {
      currentTime: 0, paused: true, ended: false,
      play: () => { plays++; return new Promise<void>((_resolve, reject) => { interrupt = reject; }); },
      pause: () => interrupt(abort()),
    };
    const resume = { current: { position: 42, playing: true } as SabrResume | null };
    const transport = createSabrTransport({ session: { current: null }, resume, media: { current: media } });
    const resumed = playOrMute(media, () => { muted++; });
    transport.pause();
    await resumed;
    expect([plays, muted]).toEqual([1, 0]);
    expect(transport.isPaused()).toBe(true);
    expect(transport.mediaTime()).toBe(42);
    expect(transport.takeResume()).toEqual({ position: 42, playing: false });
    expect(transport.takeResume()).toBe(null);
  });

  test("only a refused autoplay mutes and retries", async () => {
    let plays = 0;
    let muted = 0;
    const play = () => (++plays === 1 ? Promise.reject(Object.assign(new Error("refused"), { name: "NotAllowedError" })) : Promise.resolve());
    await playOrMute({ play }, () => { muted++; });
    expect([plays, muted]).toEqual([2, 1]);
  });
});
