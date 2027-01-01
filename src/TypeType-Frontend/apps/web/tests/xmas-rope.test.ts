import { describe, expect, test } from "bun:test";
import {
  createRope,
  kickRope,
  pushRope,
  ROPE_STEP,
  releaseEnd,
  ropeStretch,
  runFixedSteps,
  stepRope,
} from "../src/xmas/rope";

const SPEC = { ax: 40, ay: -4, bx: 290, by: -4, length: 330, count: 24 };

function middle(rope: ReturnType<typeof createRope>) {
  const point = rope.points[12];
  if (!point) throw new Error("rope has no middle");
  return point;
}

describe("xmas rope", () => {
  test("starts hanging between its fixed ends", () => {
    const rope = createRope(SPEC);
    expect(middle(rope).y).toBeGreaterThan(40);
    expect(rope.points[0]?.pinned).toBe(true);
    expect(rope.points[23]?.pinned).toBe(true);
  });

  test("settles to a stable length", () => {
    const rope = createRope(SPEC);
    for (let i = 0; i < 120 * 6; i++) stepRope(rope);
    expect(Math.abs(ropeStretch(rope) - 1)).toBeLessThan(0.05);
    expect(middle(rope).y).toBeGreaterThan(40);
  });

  test("keeps its ends where they are pinned", () => {
    const rope = createRope(SPEC);
    for (let i = 0; i < 240; i++) stepRope(rope);
    expect(rope.points[0]?.x).toBe(40);
    expect(rope.points[23]?.x).toBe(290);
  });

  test("a released end falls", () => {
    const rope = createRope(SPEC);
    for (let i = 0; i < 360; i++) stepRope(rope);
    releaseEnd(rope);
    for (let i = 0; i < 240; i++) stepRope(rope);
    expect(rope.points[23]?.y ?? 0).toBeGreaterThan(80);
  });

  test("pushing and kicking only move points in reach", () => {
    const rope = createRope(SPEC);
    for (let i = 0; i < 480; i++) stepRope(rope);
    const near = middle(rope);
    const far = rope.points[3];
    const farBefore = far ? far.px : 0;
    const nearBefore = near.px;
    pushRope(rope, { x: near.x, y: near.y }, { x: 2, y: 0 }, 10, 1);
    kickRope(rope, { x: near.x, y: near.y + 4 }, 10, 1);
    expect(near.px).not.toBe(nearBefore);
    expect(far?.px).toBe(farBefore);
  });

  test("fixed steps carry the remainder", () => {
    let runs = 0;
    const carry = runFixedSteps(0, 0.0251, ROPE_STEP, () => {
      runs += 1;
    });
    expect(runs).toBe(3);
    expect(carry).toBeCloseTo(0.0251 - 3 * ROPE_STEP, 6);
    expect(runFixedSteps(0, 5, ROPE_STEP, () => undefined)).toBeLessThan(ROPE_STEP);
  });
});
