import { launchSanta, stepSanta } from "./flight";
import { releaseEnd } from "./rope";
import type { Show } from "./show";

const FREEZE = 0.09;
const OUT_START = 0.3;
const OUT_GAP = 0.11;
const DARK_AFTER = 0.5;

export function startHit(show: Show): void {
  const crossing = show.crossing;
  if (!crossing) return;
  show.phase = "freeze";
  show.hitAt = show.time;
  show.freezeEnd = show.time + FREEZE;
  show.empty = crossing;
  show.crossing = null;
  show.hooks.sfx.bells(false);
}

export function thaw(
  show: Show,
  pose: { x: number; y: number; progress: number; fromLeft: boolean },
): void {
  const { sfx } = show.hooks;
  show.phase = "fall";
  show.santa = launchSanta(pose);
  sfx.play("fall", { pan: Math.max(-1, Math.min(1, (pose.x / show.width) * 2 - 1)) });
  let last = 0;
  show.garlands.forEach((g, gi) => {
    releaseEnd(g.rope);
    g.bulbs.forEach((bulb, k) => {
      bulb.outAt = show.time + OUT_START + k * OUT_GAP + gi * 0.04;
      last = Math.max(last, bulb.outAt - show.time);
    });
  });
  show.mosaicAt = show.time + last + DARK_AFTER;
}

export function stepFinale(show: Show, dt: number): void {
  if (show.santa) stepSanta(show.santa, dt);
  for (const g of show.garlands) {
    for (const bulb of g.bulbs) {
      if (!bulb.off && show.time >= bulb.outAt) {
        bulb.off = true;
        show.hooks.sfx.play("clink", { volume: 0.22 });
      }
    }
  }
  if (show.phase === "fall" && show.time >= show.mosaicAt) show.phase = "mosaic";
  if (show.phase === "mosaic" && show.time >= show.mosaicAt + show.mosaicLength) {
    show.phase = "dark";
  }
  if (show.phase === "dark" && !show.darkNotified) {
    show.darkNotified = true;
    show.hooks.onDark();
  }
}

export function mosaicProgress(show: Show): number {
  if (show.phase === "dark") return 1;
  if (show.phase !== "mosaic") return 0;
  return Math.min(1, (show.time - show.mosaicAt) / show.mosaicLength);
}
