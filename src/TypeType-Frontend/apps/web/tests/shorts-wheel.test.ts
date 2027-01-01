import { expect, test } from "bun:test";
import { createShortsWheel } from "../src/lib/shorts-wheel";

const turns = (deltas: Array<[deltaY: number, at: number]>) => {
  const wheel = createShortsWheel();
  return deltas.map(([deltaY, at]) => wheel(deltaY, at)).filter((step) => step !== 0);
};

test("one mouse notch moves by one Short, in its direction", () => {
  expect(turns([[120, 0]])).toEqual([1]);
  expect(turns([[-120, 0]])).toEqual([-1]);
});

test("a trackpad flick and its long tail move by one Short", () => {
  const flick = Array.from({ length: 60 }, (_, index): [number, number] => [
    90 * 0.93 ** index,
    index * 16,
  ]);
  expect(turns(flick)).toEqual([1]);
});

test("a second flick during the tail of the first one moves again", () => {
  const first = Array.from({ length: 30 }, (_, index): [number, number] => [
    90 * 0.9 ** index,
    index * 16,
  ]);
  const second = first.map(([deltaY, at]): [number, number] => [deltaY, at + 480]);
  expect(turns([...first, ...second])).toEqual([1, 1]);
});

test("a held notched wheel keeps moving, but not on every event", () => {
  const notches = Array.from({ length: 10 }, (_, index): [number, number] => [120, index * 100]);
  expect(turns(notches).length).toBe(3);
});

test("a touch of the trackpad does nothing", () => {
  expect(
    turns([
      [6, 0],
      [9, 16],
      [4, 32],
    ]),
  ).toEqual([]);
});
