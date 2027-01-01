import { afterEach, beforeEach, expect, test } from "bun:test";
import { waitForTurn } from "../src/lib/card-turns";

const realRequest = globalThis.requestAnimationFrame;
let frames: FrameRequestCallback[] = [];

beforeEach(() => {
  frames = [];
  globalThis.requestAnimationFrame = (callback) => frames.push(callback);
});

afterEach(() => {
  globalThis.requestAnimationFrame = realRequest;
});

async function nextFrame() {
  for (const callback of frames.splice(0)) callback(0);
  await new Promise((resolve) => setTimeout(resolve, 1));
}

test("cards are drawn a few per frame, in order, and a removed card loses its turn", async () => {
  const drawn: number[] = [];
  const leave = Array.from({ length: 10 }, (_, card) => waitForTurn(() => drawn.push(card)));
  leave[1]();
  expect(drawn).toEqual([]);
  await nextFrame();
  expect(drawn).toEqual([0, 2, 3, 4]);
  await nextFrame();
  await nextFrame();
  expect(drawn).toEqual([0, 2, 3, 4, 5, 6, 7, 8, 9]);
  expect(frames).toHaveLength(0);
});
