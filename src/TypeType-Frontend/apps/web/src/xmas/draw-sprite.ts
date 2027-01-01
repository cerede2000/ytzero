import { FRAMES, type SpriteName, type Sprites } from "./assets";

export function drawFrame(
  ctx: CanvasRenderingContext2D,
  sprites: Sprites,
  name: SpriteName,
  frame: number,
  x: number,
  y: number,
  flip = false,
  size?: number,
): void {
  const image = sprites[name];
  if (!image) return;
  const { w, h, count } = FRAMES[name];
  const sx = (frame % count) * w;
  const dw = size ?? w;
  const dh = size ? (size * h) / w : h;
  const dx = Math.round(x);
  const dy = Math.round(y);
  if (!flip) {
    ctx.drawImage(image, sx, 0, w, h, dx, dy, dw, dh);
    return;
  }
  ctx.save();
  ctx.translate(dx + dw, dy);
  ctx.scale(-1, 1);
  ctx.drawImage(image, sx, 0, w, h, 0, 0, dw, dh);
  ctx.restore();
}
