import { expect, test } from "bun:test";
import { SabrYoutubeRepair } from "../src/lib/sabr-youtube-repair";
import type { YoutubeAccess } from "../src/lib/server-status";

const refused = Object.assign(new Error("503"), { status: 503 });

function lab(youtube: YoutubeAccess) {
  const state = { youtube };
  const failures: (number | undefined)[] = [];
  let restarts = 0;
  const repair = new SabrYoutubeRepair({
    youtube: () => state.youtube,
    fail: (_error, positionMs) => failures.push(positionMs),
    restart: () => {
      restarts += 1;
    },
  });
  repair.follow(() => ({ positionMs: 45_000, play: true }));
  return { state, repair, failures, restarts: () => restarts };
}

test("an engine that gives up during the repair starts again at the same place", () => {
  const { state, repair, failures, restarts } = lab("recovering");
  repair.failed(refused);
  repair.answered(true);
  expect([failures.length, restarts()]).toEqual([0, 0]);
  state.youtube = "ok";
  repair.answered(true);
  expect(restarts()).toBe(1);
  expect(repair.begin()).toEqual({ positionMs: 45_000, play: true });
  expect(repair.begin()).toBeNull();
});

test("a refused seek resumes at the place asked for, and a paused video stays paused", () => {
  const { state, repair } = lab("recovering");
  repair.follow(() => ({ positionMs: 45_000, play: false }));
  repair.failed(refused, 90_000);
  state.youtube = "ok";
  repair.answered(false);
  expect(repair.begin()).toEqual({ positionMs: 90_000, play: false });
});

test("a player that still has buffer is left alone", () => {
  const { repair, restarts } = lab("ok");
  repair.answered(false);
  expect(restarts()).toBe(0);
});

test("a repair that fails reports the error once the buffer is empty", () => {
  const { repair, failures } = lab("blocked");
  repair.answered(false);
  expect(failures).toEqual([]);
  repair.answered(true);
  expect(failures).toEqual([45_000]);
});

test("a real restriction is told at once, even during a repair", () => {
  const { repair, failures } = lab("recovering");
  repair.failed(Object.assign(new Error("403"), { status: 403 }));
  expect(failures.length).toBe(1);
});
