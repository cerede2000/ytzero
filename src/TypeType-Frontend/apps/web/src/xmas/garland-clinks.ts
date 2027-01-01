import type { Garland, GarlandEvents } from "./garland";
import { ROPE_STEP } from "./rope";

const KNOCK_GAP = 10;
const SNAP_SPEED = 60;
const BOUNCE_SPEED = 45;

export function detectSnap(g: Garland, now: number, events: GarlandEvents): void {
  const mid = g.rope.points[Math.floor(g.rope.points.length / 2)];
  if (!mid) return;
  const speed = (mid.y - mid.py) / ROPE_STEP;
  const before = g.midSpeed;
  g.midSpeed = speed;
  if (before > SNAP_SPEED && speed < before * 0.4 && now - g.snapAt > 0.22) {
    events.clink(Math.min(1, 0.2 + before / 520));
    g.snapAt = now;
  }
  g.peak = Math.max(g.peak, speed);
  if (before > 0 && speed <= 0) {
    if (g.peak > BOUNCE_SPEED && now - g.snapAt > 0.22) {
      events.clink(Math.min(0.8, 0.12 + g.peak / 600));
      g.snapAt = now;
    }
    g.peak = 0;
  }
}

export function knockBulbs(g: Garland, now: number, events: GarlandEvents): void {
  for (let i = 0; i < g.bulbs.length - 1; i++) {
    const a = g.bulbs[i];
    const b = g.bulbs[i + 1];
    if (!a || !b) continue;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dist = Math.hypot(dx, dy);
    if (dist >= KNOCK_GAP || dist === 0) continue;
    const closing =
      (a.x - a.px - (b.x - b.px)) * (dx / dist) + (a.y - a.py - (b.y - b.py)) * (dy / dist);
    const push = (KNOCK_GAP - dist) / 2;
    a.x -= (dx / dist) * push;
    a.y -= (dy / dist) * push;
    b.x += (dx / dist) * push;
    b.y += (dy / dist) * push;
    const speed = closing / ROPE_STEP;
    if (speed > 18 && now - a.knockAt > 0.14) {
      a.knockAt = now;
      b.knockAt = now;
      events.clink(Math.min(0.7, 0.12 + speed / 400));
    }
  }
}
