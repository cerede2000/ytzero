import { describe, expect, test } from "bun:test";
import {
  CROSSING_GAP,
  crossingPlan,
  hasLeft,
  launchSanta,
  panFor,
  SLEIGH_W,
  sleighPose,
  stepSanta,
} from "../src/xmas/flight";
import { hitsSleigh } from "../src/xmas/hit-test";

describe("xmas flight", () => {
  test("the first crossing lasts 4.5 seconds and the next ones get faster", () => {
    expect(crossingPlan(0).duration).toBe(4.5);
    const durations = [0, 1, 2, 3].map((i) => crossingPlan(i).duration);
    expect(durations).toEqual([...durations].sort((a, b) => b - a));
    expect(Math.min(...durations)).toBeGreaterThanOrEqual(3);
    expect(CROSSING_GAP).toBe(1.5);
  });

  test("after four crossings Santa slows down", () => {
    expect(crossingPlan(4).duration).toBeGreaterThan(crossingPlan(0).duration);
    expect(crossingPlan(4).slow).toBe(true);
    expect(crossingPlan(3).slow).toBe(false);
  });

  test("it comes back from the other side at another height", () => {
    expect(crossingPlan(0).fromLeft).toBe(true);
    expect(crossingPlan(1).fromLeft).toBe(false);
    expect(crossingPlan(1).height).not.toBe(crossingPlan(0).height);
  });

  test("the sleigh crosses the whole screen", () => {
    const plan = crossingPlan(0);
    const start = sleighPose(plan, 0, 640, 360);
    const end = sleighPose(plan, plan.duration, 640, 360);
    expect(start.x).toBe(-SLEIGH_W);
    expect(end.x).toBe(640);
    expect(hasLeft(plan, plan.duration)).toBe(true);
    const back = crossingPlan(1);
    expect(sleighPose(back, 0, 640, 360).x).toBe(640);
    expect(sleighPose(back, back.duration, 640, 360).x).toBe(-SLEIGH_W);
  });

  test("the path waves around its height", () => {
    const plan = crossingPlan(0);
    const ys = [0.1, 0.3, 0.5, 0.7].map((p) => sleighPose(plan, p * plan.duration, 640, 360).y);
    expect(new Set(ys.map((y) => Math.round(y))).size).toBeGreaterThan(1);
  });

  test("the bells pan follows the sleigh", () => {
    const plan = crossingPlan(0);
    expect(panFor(sleighPose(plan, 0.2, 640, 360), 640)).toBeLessThan(-0.5);
    expect(panFor(sleighPose(plan, plan.duration - 0.2, 640, 360), 640)).toBeGreaterThan(0.5);
  });

  test("the hit box is generous and wider once he slows down", () => {
    const pose = sleighPose(crossingPlan(0), 2, 640, 360);
    const cx = pose.x + SLEIGH_W / 2;
    const cy = pose.y + 40;
    expect(hitsSleigh(pose, cx, cy, false)).toBe(true);
    expect(hitsSleigh(pose, cx + SLEIGH_W / 2 + 5, cy, false)).toBe(true);
    expect(hitsSleigh(pose, cx + SLEIGH_W / 2 + 12, cy, false)).toBe(false);
    expect(hitsSleigh(pose, cx + SLEIGH_W / 2 + 12, cy, true)).toBe(true);
    expect(hitsSleigh(pose, cx, cy + 200, true)).toBe(false);
  });

  test("Santa is thrown out and falls", () => {
    const santa = launchSanta(sleighPose(crossingPlan(0), 2, 640, 360));
    const startY = santa.y;
    for (let i = 0; i < 20; i++) stepSanta(santa, 1 / 60);
    expect(santa.y).toBeLessThan(startY);
    for (let i = 0; i < 120; i++) stepSanta(santa, 1 / 60);
    expect(santa.y).toBeGreaterThan(startY);
    expect(santa.x).toBeGreaterThan(sleighPose(crossingPlan(0), 2, 640, 360).x);
  });
});
