import { nearestBulb } from "./garland";
import { hitsSleigh } from "./hit-test";
import { kickRope } from "./rope";
import type { Show } from "./show";
import { startHit } from "./show-finale";
import { currentPose } from "./show-hunt";

const BULB_RADIUS = 8;
const KICK_RADIUS = 38;
const SHOT_SHAKE = 0.14;

export function moveCursor(show: Show, x: number, y: number): void {
  show.cursor.x = x;
  show.cursor.y = y;
  show.cursor.inside = true;
}

export function leaveCursor(show: Show): void {
  show.cursor.inside = false;
}

function panAt(show: Show, x: number): number {
  return Math.max(-1, Math.min(1, (x / show.width) * 2 - 1));
}

export function shoot(show: Show, x: number, y: number): void {
  if (show.phase !== "hunt" || show.time < 0.5) return;
  const { sfx } = show.hooks;
  show.hooks.onShot();
  show.muzzleAt = show.time;
  if (!show.reduced) show.shakeUntil = show.time + SHOT_SHAKE;
  sfx.play("shot", { pan: panAt(show, x), volume: 0.8 });
  for (const g of show.garlands) kickRope(g.rope, { x, y }, KICK_RADIUS, 2.4);
  const pose = currentPose(show);
  if (pose && show.crossing && hitsSleigh(pose, x, y, show.crossing.plan.slow)) {
    show.hitPose = pose;
    startHit(show);
    return;
  }
  const bulb = nearestBulb(show.garlands, x, y, BULB_RADIUS);
  if (bulb) {
    bulb.off = true;
    sfx.play("clink", { volume: 0.85, pan: panAt(show, x) });
    return;
  }
  registerMiss(show, x);
}

function registerMiss(show: Show, x: number): void {
  const { sfx } = show.hooks;
  show.misses += 1;
  sfx.play("miss", { pan: panAt(show, x), volume: 0.7 });
  if (show.misses < 2) return;
  show.laugh = { at: show.time, corner: show.misses % 2 };
  sfx.play("laugh", { volume: 0.8 });
}
