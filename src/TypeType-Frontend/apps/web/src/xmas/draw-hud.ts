import type { Sprites } from "./assets";
import { CROSSHAIR, CROSSHAIR_PALETTE, drawBitmap, MUZZLE, MUZZLE_PALETTE } from "./bitmaps";
import { drawFrame } from "./draw-sprite";
import { blockFilled } from "./mosaic";
import type { Show } from "./show";
import { mosaicProgress } from "./show-finale";

const NIGHT = "#000";
const RECOIL = 0.14;
const SLOW_AFTER = 0.8;

export function drawSnowfall(ctx: CanvasRenderingContext2D, sprites: Sprites, show: Show): void {
  const { snow } = show;
  ctx.fillStyle = "#f4f8ff";
  snow.pile.forEach((height, x) => {
    if (height > 0) ctx.fillRect(x, snow.ledge - height, 1, height);
  });
  for (const flake of snow.flakes) {
    drawFrame(ctx, sprites, "flake", flake.kind, flake.x - 3, flake.y - 3);
  }
}

export function drawMosaic(ctx: CanvasRenderingContext2D, show: Show): void {
  const progress = mosaicProgress(show);
  if (progress <= 0) return;
  ctx.fillStyle = NIGHT;
  if (progress >= 1) {
    ctx.fillRect(0, 0, show.width, show.height);
    return;
  }
  for (const block of show.mosaic) {
    if (!blockFilled(block, progress)) continue;
    const young = progress - block.delay < 0.05;
    const inset = young ? 1 : 0;
    ctx.fillRect(block.x + inset, block.y + inset, block.w - inset * 2, block.h - inset * 2);
  }
}

export function drawWaiting(ctx: CanvasRenderingContext2D, sprites: Sprites, show: Show): void {
  const image = sprites.bulbs;
  if (show.phase !== "dark" || !image) return;
  if (show.time < show.mosaicAt + show.mosaicLength + SLOW_AFTER) return;
  const cx = Math.round(show.width / 2);
  const cy = Math.round(show.height / 2) - 14;
  ctx.fillStyle = "#3a3a3a";
  ctx.fillRect(cx - 60, cy, 120, 1);
  for (let i = 0; i < 5; i++) {
    const lit = Math.floor(show.time * 4) % 5 === i;
    ctx.drawImage(image, i * 12, lit ? 0 : 16, 12, 16, cx - 60 + i * 24 + 6, cy + 1, 12, 16);
  }
}

export function drawCrosshair(ctx: CanvasRenderingContext2D, show: Show): void {
  const c = show.cursor;
  if (!c.inside || (show.phase !== "hunt" && show.phase !== "fall") || show.time < 0.9) return;
  const since = show.time - show.muzzleAt;
  const kick = since < RECOIL ? Math.round(5 * (1 - since / RECOIL)) : 0;
  const x = Math.round(c.x);
  const y = Math.round(c.y);
  drawBitmap(ctx, CROSSHAIR, CROSSHAIR_PALETTE, x - 7, y - 7 - kick);
  const frame = since < 0.05 ? 0 : since < 0.1 ? 1 : -1;
  const muzzle = MUZZLE[frame];
  if (muzzle) drawBitmap(ctx, muzzle, MUZZLE_PALETTE, x - 4, y - 4 - kick - 2);
}
