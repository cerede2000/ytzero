import { describe, expect, test } from "bun:test";
import type { Sfx } from "../src/xmas/audio";
import { SLEIGH_H, SLEIGH_W } from "../src/xmas/flight";
import { createShow, type Show } from "../src/xmas/show";
import { currentPose } from "../src/xmas/show-hunt";
import { shoot } from "../src/xmas/show-input";
import { beginClose, updateShow } from "../src/xmas/show-update";

function fixture() {
  const sounds: string[] = [];
  const calls = { dark: 0, closed: 0, shots: 0 };
  const sfx: Sfx = {
    play: (name) => {
      sounds.push(name);
    },
    bells: () => undefined,
    resume: () => undefined,
    fadeOut: () => undefined,
    dispose: () => undefined,
  };
  const show = createShow({
    width: 640,
    height: 360,
    scale: 3,
    navBottom: 19,
    reduced: false,
    hooks: {
      sfx,
      onShot: () => {
        calls.shots += 1;
      },
      onDark: () => {
        calls.dark += 1;
      },
      onClosed: () => {
        calls.closed += 1;
      },
    },
  });
  return { show, sounds, calls };
}

function run(show: Show, seconds: number): void {
  for (let i = 0; i < seconds * 60; i++) updateShow(show, 1 / 60);
}

function runUntilSleigh(show: Show): void {
  for (let i = 0; i < 60 * 12 && !currentPose(show); i++) updateShow(show, 1 / 60);
  run(show, 1);
}

describe("xmas show", () => {
  test("ignores shots before the crosshair is ready", () => {
    const { show, calls } = fixture();
    shoot(show, 100, 100);
    expect(calls.shots).toBe(0);
  });

  test("a shot on Santa freezes, drops him and ends in the dark exactly once", () => {
    const { show, sounds, calls } = fixture();
    runUntilSleigh(show);
    const pose = currentPose(show);
    expect(pose).not.toBeNull();
    if (!pose) return;
    shoot(show, pose.x + SLEIGH_W / 2, pose.y + SLEIGH_H / 2);
    expect(show.phase).toBe("freeze");
    run(show, 0.2);
    expect(show.phase).toBe("fall");
    expect(sounds).toContain("fall");
    expect(show.santa).not.toBeNull();
    run(show, 8);
    expect(show.phase).toBe("dark");
    expect(calls.dark).toBe(1);
    run(show, 2);
    expect(calls.dark).toBe(1);
    expect(show.garlands.every((g) => g.bulbs.every((b) => b.off))).toBe(true);
  });

  test("the first miss ricochets and the second one makes Santa laugh", () => {
    const { show, sounds } = fixture();
    run(show, 1);
    shoot(show, 5, 300);
    expect(sounds).toContain("miss");
    expect(sounds).not.toContain("laugh");
    expect(show.laugh).toBeNull();
    shoot(show, 6, 300);
    expect(sounds).toContain("laugh");
    expect(show.laugh).not.toBeNull();
  });

  test("a shot on a bulb turns it off with a clink", () => {
    const { show, sounds } = fixture();
    run(show, 6);
    const bulb = show.garlands[0]?.bulbs[2];
    if (!bulb) throw new Error("no bulb");
    shoot(show, bulb.x, bulb.y);
    expect(bulb.off).toBe(true);
    expect(sounds).toContain("clink");
    expect(show.misses).toBe(0);
  });

  test("Santa comes back from the other side when he gets away", () => {
    const { show } = fixture();
    run(show, 2.6 + 1.1 + 4.5 + 0.2);
    expect(show.crossingIndex).toBe(1);
    run(show, 1.6);
    expect(show.crossing?.plan.fromLeft).toBe(false);
  });

  test("closing pulls the garlands up and then reports it once", () => {
    const { show, calls } = fixture();
    run(show, 3);
    beginClose(show);
    expect(show.phase).toBe("closing");
    run(show, 1);
    expect(show.phase).toBe("done");
    expect(calls.closed).toBe(1);
    run(show, 1);
    expect(calls.closed).toBe(1);
  });
});
