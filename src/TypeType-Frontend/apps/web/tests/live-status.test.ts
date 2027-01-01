import { describe, expect, test } from "bun:test";
import { liveStatus } from "../src/lib/live-status";

const past = Date.now() - 3_600_000;

describe("live status of a video", () => {
  test("a running live is live", () => {
    expect(liveStatus({ isLive: true, isLiveContent: true, duration: -1 })).toBe("live");
  });

  test("an ended live is a recording, still processing or not", () => {
    expect(liveStatus({ isPostLive: true, duration: 0 })).toBe("recording");
    expect(liveStatus({ isLiveContent: true, duration: 2902, publishedAt: past })).toBe(
      "recording",
    );
  });

  test("a stream announced for later and a plain video are neither", () => {
    expect(liveStatus({ isLiveContent: true, duration: -1 })).toBeNull();
    expect(
      liveStatus({ isLiveContent: true, duration: 0, publishedAt: Date.now() + 3_600_000 }),
    ).toBeNull();
    expect(liveStatus({ duration: 600, publishedAt: past })).toBeNull();
  });
});
