import { describe, expect, test } from "bun:test";
import { hlsStartLevel } from "../src/lib/hls-start-level";

const twitch = [
  { height: 160, bitrate: 242_000 },
  { height: 360, bitrate: 642_000 },
  { height: 480, bitrate: 1_318_000 },
  { height: 720, bitrate: 3_145_000 },
  { height: 1080, bitrate: 7_371_000 },
];
const mbps = (value: number) => (value * 1_000_000) / 8;

describe("hlsStartLevel", () => {
  test("starts from the lowest quality while the connection is unknown or slow", () => {
    expect(hlsStartLevel(twitch, null, false)).toBe(0);
    expect(hlsStartLevel(twitch, mbps(2), false)).toBe(0);
    expect(hlsStartLevel(twitch, mbps(5), false)).toBe(0);
  });

  test("starts a replay with the quality its connection can bring at once", () => {
    expect(hlsStartLevel(twitch, mbps(20), false)).toBe(1);
    expect(hlsStartLevel(twitch, mbps(50), false)).toBe(2);
  });

  test("goes higher on a live, whose segments are short, when the connection is fast", () => {
    expect(hlsStartLevel(twitch, mbps(2), true)).toBe(0);
    expect(hlsStartLevel(twitch, mbps(5), true)).toBe(0);
    expect(hlsStartLevel(twitch, mbps(20), true)).toBe(2);
    expect(hlsStartLevel(twitch, mbps(50), true)).toBe(3);
  });

  test("never starts above 720p and ignores unknown bitrates", () => {
    expect(hlsStartLevel(twitch, mbps(300), false)).toBe(3);
    expect(hlsStartLevel([{ height: 360, bitrate: 0 }], mbps(300), false)).toBe(0);
    expect(hlsStartLevel([], mbps(300), false)).toBe(0);
  });
});
