import { stepGarland } from "./garland";
import { pushRope, ROPE_STEP, runFixedSteps } from "./rope";
import type { Show } from "./show";
import { stepFinale, thaw } from "./show-finale";
import { stepDust, stepHunt } from "./show-hunt";
import { stepSnowfall } from "./snow";

const CLOSE_PULL = 520;
const CLOSE_LENGTH = 0.6;

export function updateShow(show: Show, dt: number): void {
  if (show.phase === "done") return;
  show.time += dt;
  if (show.phase === "freeze") {
    if (show.time >= show.freezeEnd && show.hitPose) thaw(show, show.hitPose);
    return;
  }
  if (!show.gunReady && show.time >= 0.9) {
    show.gunReady = true;
    show.hooks.sfx.play("gun-ready", { volume: 0.7 });
  }
  show.carry = runFixedSteps(show.carry, dt, ROPE_STEP, () => stepGarlands(show));
  pushWithCursor(show, dt);
  stepSnowfall(show.snow, dt, show.time, show.random);
  stepDust(show, dt);
  if (show.phase === "hunt") stepHunt(show, dt);
  if (show.phase === "fall" || show.phase === "mosaic" || show.phase === "dark") {
    stepFinale(show, dt);
  }
  if (show.phase === "closing") stepClosing(show, dt);
}

function stepGarlands(show: Show): void {
  const events = {
    clink: (volume: number) => show.hooks.sfx.play("clink", { volume }),
  };
  for (const g of show.garlands) stepGarland(g, show.time, events);
}

function pushWithCursor(show: Show, dt: number): void {
  const c = show.cursor;
  const vx = ((c.x - c.lastX) / Math.max(dt, 0.001)) * ROPE_STEP;
  const vy = ((c.y - c.lastY) / Math.max(dt, 0.001)) * ROPE_STEP;
  c.lastX = c.x;
  c.lastY = c.y;
  if (!c.inside || (vx === 0 && vy === 0)) return;
  const cap = 2.5;
  const velocity = { x: Math.max(-cap, Math.min(cap, vx)), y: Math.max(-cap, Math.min(cap, vy)) };
  for (const g of show.garlands) pushRope(g.rope, c, velocity, 14, 0.5);
}

export function beginClose(show: Show): void {
  if (show.phase === "closing" || show.phase === "done") return;
  show.phase = "closing";
  show.closeAt = show.time;
  show.crossing = null;
  show.hooks.sfx.bells(false);
  show.hooks.sfx.fadeOut(0.45);
}

function stepClosing(show: Show, dt: number): void {
  for (const g of show.garlands) {
    for (const p of g.rope.points) if (p.pinned) p.y -= CLOSE_PULL * dt;
  }
  if (show.time - show.closeAt >= CLOSE_LENGTH) {
    show.phase = "done";
    show.hooks.onClosed();
  }
}
