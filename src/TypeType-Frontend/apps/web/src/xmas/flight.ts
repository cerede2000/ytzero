export const SLEIGH_W = 224;
export const SLEIGH_H = 80;
export const CROSSING_GAP = 1.5;
export const FIRST_LEAD = 1.1;
const SLOW_AFTER = 4;
const DURATIONS = [4.5, 4, 3.5, 3];
const SLOW_DURATION = 6.5;
const HEIGHTS = [0.4, 0.56, 0.34, 0.5, 0.44, 0.6];
const WAVE = 9;

export type CrossingPlan = {
  index: number;
  fromLeft: boolean;
  duration: number;
  height: number;
  slow: boolean;
};

export type SleighPose = { x: number; y: number; progress: number; fromLeft: boolean };

export function crossingPlan(index: number): CrossingPlan {
  const slow = index >= SLOW_AFTER;
  return {
    index,
    fromLeft: index % 2 === 0,
    duration: slow ? SLOW_DURATION : (DURATIONS[index] ?? SLOW_DURATION),
    height: HEIGHTS[index % HEIGHTS.length] ?? 0.45,
    slow,
  };
}

export function sleighPose(
  plan: CrossingPlan,
  elapsed: number,
  width: number,
  height: number,
): SleighPose {
  const progress = Math.min(Math.max(elapsed / plan.duration, 0), 1);
  const travel = progress * (width + SLEIGH_W);
  const x = plan.fromLeft ? -SLEIGH_W + travel : width - travel;
  const wave = Math.sin(progress * Math.PI * 3 + plan.index) * WAVE;
  return { x, y: plan.height * height + wave - SLEIGH_H / 2, progress, fromLeft: plan.fromLeft };
}

export function hasLeft(plan: CrossingPlan, elapsed: number): boolean {
  return elapsed >= plan.duration;
}

export function entryEdge(plan: CrossingPlan, width: number): number {
  return plan.fromLeft ? 0 : width;
}

export function panFor(pose: SleighPose, width: number): number {
  const center = pose.x + SLEIGH_W / 2;
  return Math.max(-1, Math.min(1, (center - width / 2) / (width / 2)));
}

export type FallingSanta = { x: number; y: number; vx: number; vy: number; age: number };

const SANTA_GRAVITY = 520;

export function launchSanta(pose: SleighPose): FallingSanta {
  const dir = pose.fromLeft ? 1 : -1;
  return {
    x: pose.x + SLEIGH_W / 2 + dir * 18,
    y: pose.y + 18,
    vx: dir * 48,
    vy: -150,
    age: 0,
  };
}

export function stepSanta(santa: FallingSanta, dt: number): void {
  santa.age += dt;
  santa.vy += SANTA_GRAVITY * dt;
  santa.x += santa.vx * dt;
  santa.y += santa.vy * dt;
}
