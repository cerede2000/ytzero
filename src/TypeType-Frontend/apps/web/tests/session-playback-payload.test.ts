import { expect, test } from "bun:test";
import { sessionPlaybackPayload } from "../src/lib/session-playback-payload";

const device = { clientName: "TypeType Web" };
const video = {
  id: "https://www.twitch.tv/someone",
  title: "A live",
  thumbnail: "https://example.org/preview.jpg",
  channelName: "Someone",
  channelUrl: "https://www.twitch.tv/someone",
  duration: 0,
};

test("a live is reported with its channel and no duration", () => {
  const payload = sessionPlaybackPayload(video, true, 12_345.6, false, 1, device);

  expect(payload).toMatchObject({
    clientName: "TypeType Web",
    videoUrl: "https://www.twitch.tv/someone",
    channelUrl: "https://www.twitch.tv/someone",
    positionMs: 12_346,
    durationMs: null,
    isLive: true,
    paused: false,
  });
});

test("a video keeps its duration and a missing channel link stays null", () => {
  const payload = sessionPlaybackPayload(
    { ...video, channelUrl: undefined, duration: 90.5 },
    false,
    -5,
    true,
    1.5,
    device,
  );

  expect(payload.durationMs).toBe(90_500);
  expect(payload.channelUrl).toBeNull();
  expect(payload.positionMs).toBe(0);
  expect(payload.isLive).toBe(false);
  expect(payload.playbackSpeed).toBe(1.5);
});
