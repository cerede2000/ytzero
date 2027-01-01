import { afterEach, expect, mock, test } from "bun:test";
import type { RemoteTv } from "../src/lib/api-remote";

const { castAfter, castCommanded, castPosition, endedCast, openCast } = await import(
  "../src/lib/tv-cast"
);
const { useTvCastStore } = await import("../src/stores/tv-cast-store");
const { useAuthStore } = await import("../src/stores/auth-store");

const video = "https://www.youtube.com/watch?v=sent";
const other = "https://www.youtube.com/watch?v=other";
const originalFetch = globalThis.fetch;

function tv(state: Partial<RemoteTv> = {}): RemoteTv {
  return { deviceId: "tv-1234567890", name: "Living room", screen: "home", ...state };
}

function showing(url: string, state: Partial<RemoteTv> = {}): RemoteTv {
  return tv({
    screen: "player",
    video: { url, title: "A video" },
    positionMs: 60_000,
    durationMs: 600_000,
    playing: true,
    ...state,
  });
}

function answer(status: number) {
  const bodies: unknown[] = [];
  globalThis.fetch = mock(async (_: RequestInfo | URL, init?: RequestInit) => {
    bodies.push(JSON.parse(String(init?.body)));
    return new Response(null, { status });
  }) as unknown as typeof fetch;
  return bodies;
}

afterEach(() => {
  globalThis.fetch = originalFetch;
  useTvCastStore.getState().takeBack();
  useAuthStore.getState().setSignedOut();
});

test("a closed TV opens, then shows the video", () => {
  const opening = openCast(video, tv({ screen: "standby" }), 60_000, 1_000);
  expect(opening.showing).toBeNull();
  const waiting = castAfter(opening, tv({ screen: "home" }), 2_000);
  expect(waiting).toMatchObject({ showing: null, ended: null, positionMs: 60_000 });
  const playing = castAfter(waiting, showing(video), 9_000);
  expect(playing).toMatchObject({ showing: video, positionMs: 60_000, heardAt: 9_000 });
});

test("a TV that opens on its last video still gets to the one it was sent", () => {
  const opening = openCast(video, tv({ screen: "standby" }), 60_000, 0);
  const onTheOldOne = castAfter(opening, showing(other), 500);
  const between = castAfter(onTheOldOne, tv({ screen: "player" }), 900);
  expect(between.ended).toBeNull();
  expect(castAfter(between, showing(video), 1_400)).toMatchObject({ showing: video, ended: null });
});

test("the video the TV is leaving is not the one it was sent", () => {
  const opening = openCast(video, showing(other), undefined, 0);
  expect(castAfter(opening, showing(other), 500).showing).toBeNull();
  // The TV may write the address of the same video its own way.
  const own = "https://youtu.be/sent";
  expect(castAfter(opening, showing(own), 900).showing).toBe(own);
});

test("the cast ends once the TV moves on, where the video was", () => {
  const playing = castAfter(openCast(video, tv(), undefined, 0), showing(video), 10_000);
  expect(castAfter(playing, showing(other), 15_000)).toMatchObject({
    ended: "stopped",
    positionMs: 65_000,
  });
  expect(castAfter(playing, tv(), 15_000).ended).toBe("stopped");
});

test("the place moves on between two reports, and stops with the TV", () => {
  const playing = castAfter(openCast(video, tv(), undefined, 0), showing(video), 10_000);
  expect(castPosition(playing, 14_000)).toBe(64_000);
  expect(castPosition(playing, 10_000_000)).toBe(600_000);
  const paused = castAfter(playing, showing(video, { playing: false }), 20_000);
  expect(castPosition(paused, 90_000)).toBe(60_000);
  expect(castPosition(endedCast(playing, "gone", 14_000), 90_000)).toBe(64_000);
});

test("a command shows before the TV reports it", () => {
  const playing = castAfter(openCast(video, tv(), undefined, 0), showing(video), 10_000);
  const paused = castCommanded(playing, { kind: "pause" }, 12_000);
  expect(paused.tv.playing).toBe(false);
  expect(castPosition(paused, 50_000)).toBe(62_000);
  expect(
    castPosition(castCommanded(playing, { kind: "skip", skipMs: -90_000 }, 10_000), 10_000),
  ).toBe(0);
  expect(
    castPosition(castCommanded(playing, { kind: "seek", positionMs: 300_000 }, 12_000), 13_000),
  ).toBe(301_000);
});

test("a TV that cannot be reached ends the cast and says which way", async () => {
  useAuthStore.getState().setSession("user-token", {
    id: "user-1",
    role: "USER",
    publicUsername: "tester",
    bio: null,
    avatarUrl: null,
    avatarType: null,
    avatarCode: null,
  });
  const { start, command } = useTvCastStore.getState();
  answer(404);
  await start(video, tv(), 60_000);
  expect(useTvCastStore.getState().cast).toMatchObject({ ended: "gone", positionMs: 60_000 });
  answer(500);
  await start(video, tv(), undefined);
  expect(useTvCastStore.getState().cast?.ended).toBe("unreachable");
  const sent = answer(204);
  await command({ kind: "pause" });
  await start(video, tv(), 60_000);
  await command({ kind: "pause" });
  expect(useTvCastStore.getState().cast?.ended).toBeNull();
  expect(sent).toEqual([{ kind: "open", url: video, positionMs: 60_000 }, { kind: "pause" }]);
});
