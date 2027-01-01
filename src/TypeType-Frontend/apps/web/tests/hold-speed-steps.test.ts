import { describe, expect, test } from "bun:test";
import { HoldSpeedSteps } from "../src/lib/hold-speed-steps";

describe("hold speed steps", () => {
  test("up is faster, down is slower, a quarter per step", () => {
    const steps = new HoldSpeedSteps(2);
    expect(steps.update(-10)).toBe(2);
    expect(steps.update(-24)).toBe(2.25);
    expect(steps.update(-72)).toBe(2.75);
    expect(steps.update(0)).toBe(2);
    expect(steps.update(48)).toBe(1.5);
  });

  test("the rate stays between 0.25x and 4x", () => {
    const steps = new HoldSpeedSteps(2);
    expect(steps.update(-24 * 20)).toBe(4);
    expect(steps.update(24 * 40)).toBe(0.25);
  });
});
