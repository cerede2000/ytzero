import type { Sprites } from "./assets";
import { drawDust, drawLaugh, drawLetters, drawSanta, drawSleigh } from "./draw-actors";
import { drawGarlands } from "./draw-garlands";
import { drawCrosshair, drawMosaic, drawSnowfall, drawWaiting } from "./draw-hud";
import type { Show } from "./show";

export function drawShow(ctx: CanvasRenderingContext2D, sprites: Sprites, show: Show): void {
  ctx.imageSmoothingEnabled = false;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, show.width, show.height);
  if (show.phase === "done") return;
  const shaking = show.time < show.shakeUntil;
  if (shaking)
    ctx.translate((Math.floor(show.time * 90) % 3) - 1, (Math.floor(show.time * 70) % 3) - 1);
  drawSnowfall(ctx, sprites, show);
  drawGarlands(ctx, sprites, show);
  drawDust(ctx, show);
  drawSleigh(ctx, sprites, show);
  drawSanta(ctx, sprites, show);
  drawLetters(ctx, show);
  drawLaugh(ctx, sprites, show);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  drawMosaic(ctx, show);
  drawWaiting(ctx, sprites, show);
  drawCrosshair(ctx, show);
}
