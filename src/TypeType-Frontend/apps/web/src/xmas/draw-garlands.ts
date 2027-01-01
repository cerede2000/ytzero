import type { Sprites } from "./assets";
import { type Bulb, bulbLit, type Garland } from "./garland";
import type { Show } from "./show";

const BULB_COLORS = ["#ff4a4a", "#ffd34a", "#4adf7a", "#4a9aff", "#ff7ad0"];
const ROPE_A = "#2f7d4b";
const ROPE_B = "#c8423a";
const ANGLE_STEP = Math.PI / 12;

function plot(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  tick: { n: number },
  color: number,
): void {
  let x = Math.round(x0);
  let y = Math.round(y0);
  const tx = Math.round(x1);
  const ty = Math.round(y1);
  const dx = Math.abs(tx - x);
  const dy = -Math.abs(ty - y);
  const sx = x < tx ? 1 : -1;
  const sy = y < ty ? 1 : -1;
  let err = dx + dy;
  for (let guard = 0; guard < 600; guard++) {
    if (Math.floor(tick.n / 3) % 2 === color) ctx.fillRect(x, y, 1, 1);
    tick.n += 1;
    if (x === tx && y === ty) break;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y += sy;
    }
  }
}

function drawGlow(ctx: CanvasRenderingContext2D, bulb: Bulb): void {
  const x = Math.round(bulb.x);
  const y = Math.round(bulb.y) + 3;
  ctx.fillStyle = BULB_COLORS[bulb.hue % 5] ?? "#fff";
  ctx.globalAlpha = 0.1;
  ctx.fillRect(x - 10, y - 6, 20, 12);
  ctx.fillRect(x - 6, y - 10, 12, 20);
  ctx.globalAlpha = 0.16;
  ctx.fillRect(x - 7, y - 4, 14, 8);
  ctx.fillRect(x - 4, y - 7, 8, 14);
  ctx.globalAlpha = 1;
}

function drawBulb(
  ctx: CanvasRenderingContext2D,
  sprites: Sprites,
  garland: Garland,
  bulb: Bulb,
  index: number,
  now: number,
): void {
  const anchor = garland.rope.points[bulb.index];
  const image = sprites.bulbs;
  if (!anchor || !image) return;
  const lit = bulbLit(bulb, index, now);
  const angle =
    Math.round(Math.atan2(bulb.x - anchor.x, bulb.y - anchor.y) / ANGLE_STEP) * ANGLE_STEP;
  if (lit) drawGlow(ctx, bulb);
  ctx.save();
  ctx.translate(Math.round(anchor.x), Math.round(anchor.y));
  ctx.rotate(-angle);
  ctx.drawImage(image, bulb.hue * 12, lit ? 0 : 16, 12, 16, -6, 0, 12, 16);
  ctx.restore();
}

export function drawGarlands(ctx: CanvasRenderingContext2D, sprites: Sprites, show: Show): void {
  for (const garland of show.garlands) {
    if (garland.age < garland.delay) continue;
    const pts = garland.rope.points;
    [ROPE_A, ROPE_B].forEach((style, color) => {
      ctx.fillStyle = style;
      const tick = { n: 0 };
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i];
        const b = pts[i + 1];
        if (a && b) plot(ctx, a.x, a.y, b.x, b.y, tick, color);
      }
    });
    garland.bulbs.forEach((bulb, i) => {
      drawBulb(ctx, sprites, garland, bulb, i, show.time);
    });
  }
}
