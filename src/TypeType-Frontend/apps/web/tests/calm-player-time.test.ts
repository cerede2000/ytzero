import { expect, test } from "bun:test";
import { movesTheBar, withCalmTime } from "../src/lib/calm-player-time";

type Context = { get: () => Record<string, unknown>; set: (partial: object) => void };

function updatesDuring(seconds: number, duration: number): number {
  let state: Record<string, unknown> = { currentTime: 0, duration };
  let updates = 0;
  const time = {
    name: "time",
    attach: ({ set }: Context) => {
      for (let frame = 1; frame <= seconds * 60; frame++) set({ currentTime: frame / 60 });
    },
  };
  const [calm] = withCalmTime([time]);
  calm.attach({
    get: () => state,
    set: (partial) => {
      updates++;
      state = { ...state, ...partial };
    },
  });
  return updates;
}

test("a long video moves its time about four times a second, a very short one on every frame", () => {
  expect(updatesDuring(10, 3600)).toBeWithin(36, 41);
  expect(updatesDuring(10, 15)).toBe(600);
});

test("going back always shows, and so does everything that is not the passing time", () => {
  expect(movesTheBar(20, 19.99, 3600)).toBe(true);
  const seen: object[] = [];
  const time = {
    name: "time",
    attach: ({ set }: Context) => set({ currentTime: 0.01, seeking: false }),
  };
  withCalmTime([time])[0].attach({
    get: () => ({ currentTime: 0, duration: 3600 }),
    set: (partial) => seen.push(partial),
  });
  expect(seen).toHaveLength(1);
});
