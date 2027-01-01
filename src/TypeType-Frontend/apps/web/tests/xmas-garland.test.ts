import { describe, expect, test } from "bun:test";
import {
  bulbLit,
  createGarland,
  type Garland,
  nearestBulb,
  stepGarland,
} from "../src/xmas/garland";
import { ROPE_STEP } from "../src/xmas/rope";

const SPEC = { ax: 40, ay: -3, bx: 290, by: 0, length: 340, count: 24 };

function drop(seconds: number) {
  const garland = createGarland(SPEC, 0, 0);
  const clinks: { at: number; volume: number }[] = [];
  const middle = garland.rope.points[12];
  if (!middle) throw new Error("rope has no middle");
  const ys: number[] = [];
  let now = 0;
  for (let i = 0; i < seconds / ROPE_STEP; i++) {
    stepGarland(garland, now, { clink: (volume) => clinks.push({ at: now, volume }) });
    ys.push(middle.y);
    now += ROPE_STEP;
  }
  return { garland, clinks, ys };
}

function lowestPoint(garland: Garland): number {
  return Math.max(...garland.rope.points.map((p) => p.y));
}

describe("xmas garland", () => {
  test("is fully above the top edge before it drops", () => {
    const garland = createGarland(SPEC, 0, 0);
    expect(Math.max(...garland.rope.points.map((p) => p.y))).toBeLessThan(0);
    expect(garland.bulbs.length).toBeGreaterThan(6);
  });

  test("falls taut, overshoots and bounces several times before it settles", () => {
    const { garland, ys } = drop(5);
    const settled = ys[ys.length - 1] ?? 0;
    expect(Math.max(...ys)).toBeGreaterThan(settled + 5);
    let reversals = 0;
    for (let i = 2; i < ys.length; i++) {
      const before = (ys[i - 1] ?? 0) - (ys[i - 2] ?? 0);
      const after = (ys[i] ?? 0) - (ys[i - 1] ?? 0);
      if (before > 0 && after <= 0) reversals += 1;
    }
    expect(reversals).toBeGreaterThanOrEqual(3);
    expect(garland.rope.points[0]?.y).toBe(-3);
    expect(garland.rope.points[23]?.y).toBe(0);
    expect(lowestPoint(garland)).toBeGreaterThan(40);
  });

  test("clinks when the rope snaps tight and louder on the first snap", () => {
    const { clinks } = drop(4);
    expect(clinks.length).toBeGreaterThanOrEqual(2);
    const first = clinks[0];
    expect(first?.at ?? 0).toBeLessThan(1.5);
    expect(first?.volume ?? 0).toBeGreaterThanOrEqual(
      Math.max(...clinks.map((c) => c.volume)) - 0.01,
    );
    expect(clinks.every((c) => c.volume > 0 && c.volume <= 1)).toBe(true);
  });

  test("bulbs hang from the rope and swing", () => {
    const { garland } = drop(2);
    const xs = new Set(
      garland.bulbs.map((b) => Math.round(b.x - (garland.rope.points[b.index]?.x ?? 0))),
    );
    expect(xs.size).toBeGreaterThan(1);
    for (const bulb of garland.bulbs) {
      const anchor = garland.rope.points[bulb.index];
      expect(Math.hypot(bulb.x - (anchor?.x ?? 0), bulb.y - (anchor?.y ?? 0))).toBeCloseTo(8, 3);
    }
  });

  test("a shot bulb goes dark and the others blink in sequence", () => {
    const { garland } = drop(3);
    const first = garland.bulbs[0];
    if (!first) throw new Error("no bulb");
    const target = nearestBulb([garland], first.x, first.y, 4);
    expect(target).toBe(first);
    first.off = true;
    expect(bulbLit(first, 0, 1)).toBe(false);
    expect(nearestBulb([garland], first.x, first.y, 4)).not.toBe(first);
    const lit = [0, 1, 2, 3].map((i) => bulbLit({ ...first, off: false }, i, 0.1));
    expect(lit.filter(Boolean).length).toBe(3);
  });
});
