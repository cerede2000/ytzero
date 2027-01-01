import {
  CROSSING_GAP,
  crossingPlan,
  entryEdge,
  FIRST_LEAD,
  hasLeft,
  panFor,
  SLEIGH_H,
  SLEIGH_W,
  type SleighPose,
  sleighPose,
} from "./flight";
import type { Show } from "./show";

const LEAD = 0.7;

export function currentPose(show: Show): SleighPose | null {
  const crossing = show.crossing;
  if (!crossing) return null;
  const elapsed = show.time - crossing.startAt;
  if (elapsed < 0 || hasLeft(crossing.plan, elapsed)) return null;
  return sleighPose(crossing.plan, elapsed, show.width, show.height);
}

export function stepHunt(show: Show, dt: number): void {
  const { sfx } = show.hooks;
  if (!show.crossing && show.time >= show.nextCrossAt) beginCrossing(show);
  const crossing = show.crossing;
  if (!crossing) return;
  const elapsed = show.time - crossing.startAt;
  if (hasLeft(crossing.plan, elapsed)) {
    show.crossing = null;
    show.crossingIndex += 1;
    show.nextCrossAt = show.time + CROSSING_GAP;
    sfx.bells(false);
    return;
  }
  const edge = entryEdge(crossing.plan, show.width) === 0 ? -1 : 1;
  const pose = currentPose(show);
  if (!pose) {
    sfx.bells(true, edge, 0.3);
    return;
  }
  sfx.bells(true, panFor(pose, show.width), 0.8);
  spawnDust(show, pose, dt);
}

function beginCrossing(show: Show): void {
  const plan = crossingPlan(show.crossingIndex);
  const lead = show.crossingIndex === 0 ? FIRST_LEAD : LEAD;
  show.crossing = { plan, startAt: show.time + lead };
  const edge = plan.fromLeft ? -1 : 1;
  if (show.crossingIndex === 0) {
    show.hooks.sfx.play("hohoho", { pan: edge * 0.9, volume: 0.9 });
    show.letters = { at: show.time, fromLeft: plan.fromLeft };
  }
  show.hooks.sfx.bells(true, edge, 0.3);
}

function spawnDust(show: Show, pose: SleighPose, dt: number): void {
  show.dustAt -= dt;
  if (show.dustAt > 0) return;
  show.dustAt = 0.045;
  const dir = pose.fromLeft ? -1 : 1;
  show.dust.push({
    x: pose.x + SLEIGH_W / 2 + dir * (SLEIGH_W / 2 - 8),
    y: pose.y + SLEIGH_H / 2 + (show.random() - 0.5) * 30,
    vx: dir * (6 + show.random() * 14),
    vy: 6 + show.random() * 10,
    age: 0,
    kind: Math.floor(show.random() * 3),
  });
}

export function stepDust(show: Show, dt: number): void {
  for (const d of show.dust) {
    d.age += dt;
    d.x += d.vx * dt;
    d.y += d.vy * dt;
  }
  show.dust = show.dust.filter((d) => d.age < 0.8);
}
