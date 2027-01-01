import { expect, mock, test } from "bun:test";
import { attachDashFailure } from "../src/lib/dash-failure";
import { isDeadMediaLink } from "../src/lib/dead-media-link";
import { isHlsFailure } from "../src/lib/hls-failure";

type Dash = Parameters<typeof attachDashFailure>[0];

function fakeDash() {
  const handlers = new Map<string, (event: unknown) => void>();
  const interceptors = new Set<(response: unknown) => Promise<unknown>>();
  const player = {
    on: (event: string, handler: (event: unknown) => void) => handlers.set(event, handler),
    off: (event: string) => handlers.delete(event),
    addResponseInterceptor: (run: (response: unknown) => Promise<unknown>) => interceptors.add(run),
    removeResponseInterceptor: (run: (response: unknown) => Promise<unknown>) =>
      interceptors.delete(run),
  };
  return {
    player: player as unknown as Dash,
    emit: (event: string, detail?: unknown) => handlers.get(event)?.(detail),
    answer: (url: string, status: number) =>
      Promise.all([...interceptors].map((run) => run({ request: { url }, status }))),
    listeners: () => handlers.size + interceptors.size,
  };
}

const LINK = "https://tv.example/api/media/m1_abc";

test("only a 404 on a media link means that its address has expired", () => {
  expect(isDeadMediaLink(LINK, 404)).toBe(true);
  expect(isDeadMediaLink(`${LINK}?x=1`, 404)).toBe(true);
  expect(isDeadMediaLink(LINK, 503)).toBe(false);
  expect(isDeadMediaLink("https://tv.example/live/hls/abc", 404)).toBe(false);
  expect(isDeadMediaLink(undefined, 404)).toBe(false);
});

test("DASH reports an expired link at once, and once per source", async () => {
  const dash = fakeDash();
  const onFailure = mock(() => {});
  const detach = attachDashFailure(dash.player, onFailure);
  await dash.answer(LINK, 206);
  expect(onFailure).toHaveBeenCalledTimes(0);
  await dash.answer(LINK, 404);
  await dash.answer(LINK, 404);
  expect(onFailure).toHaveBeenCalledTimes(1);
  dash.emit("manifestLoadingStarted");
  await dash.answer(LINK, 404);
  expect(onFailure).toHaveBeenCalledTimes(2);
  detach();
  expect(dash.listeners()).toBe(0);
});

test("DASH lets two lost pieces pass, and reports a third in a row or any other error", () => {
  const lostPiece = { error: { code: 27 } };
  const dash = fakeDash();
  const onFailure = mock(() => {});
  attachDashFailure(dash.player, onFailure);
  dash.emit("error", lostPiece);
  dash.emit("error", lostPiece);
  dash.emit("playbackTimeUpdated");
  dash.emit("error", lostPiece);
  dash.emit("error", lostPiece);
  expect(onFailure).toHaveBeenCalledTimes(0);
  dash.emit("error", lostPiece);
  expect(onFailure).toHaveBeenCalledTimes(1);

  const broken = fakeDash();
  attachDashFailure(broken.player, onFailure);
  broken.emit("error", { error: { code: 10 } });
  expect(onFailure).toHaveBeenCalledTimes(2);
});

test("HLS reports expired links and fatal errors, not the pieces it fetches anew", () => {
  const response = { url: LINK, data: undefined, code: 404 };
  expect(isHlsFailure({ fatal: false, details: "fragLoadError", response })).toBe(true);
  expect(isHlsFailure({ fatal: false, details: "fragLoadError" })).toBe(false);
  expect(isHlsFailure({ fatal: true, details: "fragLoadError" })).toBe(true);
  expect(isHlsFailure({ fatal: true, details: "fragParsingError" })).toBe(false);
});
