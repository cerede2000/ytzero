import { describe, expect, test } from "bun:test";
import { createStationaryPointerFilter } from "../src/lib/stationary-pointer";

function move(type: string, clientX: number, clientY: number) {
  const event = { type, clientX, clientY, stopped: false, stopPropagation: () => undefined };
  event.stopPropagation = () => {
    event.stopped = true;
  };
  return event;
}

describe("stationary pointer filter", () => {
  test("stops a move that repeats the last position of its type", () => {
    const filter = createStationaryPointerFilter();
    const first = move("pointermove", 10, 20);
    const repeat = move("pointermove", 10, 20);
    filter(first);
    filter(repeat);
    expect(first.stopped).toBe(false);
    expect(repeat.stopped).toBe(true);
  });

  test("lets the mousemove of a real move through after its pointermove", () => {
    const filter = createStationaryPointerFilter();
    const pointer = move("pointermove", 10, 20);
    const mouse = move("mousemove", 10, 20);
    filter(pointer);
    filter(mouse);
    expect(pointer.stopped).toBe(false);
    expect(mouse.stopped).toBe(false);
  });

  test("lets every move that changes position through", () => {
    const filter = createStationaryPointerFilter();
    const events = [
      move("pointermove", 1, 1),
      move("pointermove", 2, 1),
      move("pointermove", 2, 3),
    ];
    for (const event of events) filter(event);
    expect(events.some((event) => event.stopped)).toBe(false);
  });
});
