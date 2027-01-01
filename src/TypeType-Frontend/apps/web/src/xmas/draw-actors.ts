import type { Sprites } from "./assets";
import { DUST_PALETTE, drawBitmap, LETTERS, STAR_DUST } from "./bitmaps";
import { drawFrame } from "./draw-sprite";
import { sleighPose } from "./flight";
import type { Show } from "./show";
import { currentPose } from "./show-hunt";

const LETTER_COLOR = { fill: "#ff3b3b", edge: "#1a0a20" };
const WORD = ["H", "O"] as const;
const GROUP_GAP = 0.35;
const LETTERS_LIFE = 1.7;

export function drawSleigh(ctx: CanvasRenderingContext2D, sprites: Sprites, show: Show): void {
  const frame = Math.floor(show.time * 9);
  const pose = show.phase === "freeze" ? show.hitPose : currentPose(show);
  if (pose && (show.crossing || show.phase === "freeze")) {
    drawFrame(ctx, sprites, "sleigh", frame, pose.x, pose.y, !pose.fromLeft);
    return;
  }
  const empty = show.empty;
  if (!empty) return;
  const lone = sleighPose(empty.plan, show.time - empty.startAt, show.width, show.height);
  if (lone.progress < 1)
    drawFrame(ctx, sprites, "sleigh-empty", frame, lone.x, lone.y, !lone.fromLeft);
}

export function drawSanta(ctx: CanvasRenderingContext2D, sprites: Sprites, show: Show): void {
  const santa = show.santa;
  if (!santa || santa.y > show.height + 60) return;
  drawFrame(
    ctx,
    sprites,
    "santa-fall",
    Math.floor(santa.age * 10),
    santa.x - 28,
    santa.y - 28,
    santa.vx < 0,
  );
}

export function drawDust(ctx: CanvasRenderingContext2D, show: Show): void {
  for (const d of show.dust) {
    const bitmap = STAR_DUST[d.age > 0.45 ? 2 : d.kind % 2];
    if (!bitmap) continue;
    ctx.globalAlpha = Math.max(0, 1 - d.age / 0.8);
    drawBitmap(ctx, bitmap, DUST_PALETTE, Math.round(d.x - 2), Math.round(d.y - 2));
  }
  ctx.globalAlpha = 1;
}

export function drawLetters(ctx: CanvasRenderingContext2D, show: Show): void {
  const letters = show.letters;
  if (!letters) return;
  const age = show.time - letters.at;
  if (age > LETTERS_LIFE) return;
  if (age > LETTERS_LIFE - 0.4 && Math.floor(age * 16) % 2 === 0) return;
  const glyph = 3;
  const groupWidth = 12 * glyph;
  const total = groupWidth * 3 + glyph * 4;
  const x0 = letters.fromLeft ? 14 : show.width - 14 - total;
  const y0 = Math.round(show.height * 0.2);
  for (let g = 0; g < 3; g++) {
    const since = age - g * GROUP_GAP;
    if (since < 0) continue;
    const pixel = since < 0.07 ? 5 : since < 0.14 ? 4 : glyph;
    const base = x0 + g * (groupWidth + glyph * 2);
    WORD.forEach((letter, i) => {
      const bitmap = LETTERS[letter];
      const x = base + i * 6 * glyph;
      drawBitmap(ctx, bitmap, { "#": LETTER_COLOR.edge }, x + 1, y0 + 1, pixel + 1);
      drawBitmap(ctx, bitmap, { "#": LETTER_COLOR.fill }, x, y0, pixel);
    });
  }
}

export function drawLaugh(ctx: CanvasRenderingContext2D, sprites: Sprites, show: Show): void {
  const laugh = show.laugh;
  if (!laugh) return;
  const age = show.time - laugh.at;
  if (age > 1.6) return;
  const size = age < 0.08 ? 32 : 64;
  const x = laugh.corner === 0 ? 10 : show.width - 74;
  const y = show.height - 74 + (64 - size);
  drawFrame(ctx, sprites, "santa-laugh", Math.floor(age * 8), x, y, false, size);
}
