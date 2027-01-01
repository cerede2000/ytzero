export type Bitmap = readonly string[];
export type Palette = Readonly<Record<string, string>>;

export const CROSSHAIR: Bitmap = [
  "......www......",
  "......wrw......",
  "..wwwwwrwwwww..",
  "..wrrrrrrrrrw..",
  ".ww.........ww.",
  ".wr....w....rw.",
  "wwr...www...rww",
  "wrr..wwrww..rrw",
  "wwr...www...rww",
  ".wr....w....rw.",
  ".ww.........ww.",
  "..wrrrrrrrrrw..",
  "..wwwwwrwwwww..",
  "......wrw......",
  "......www......",
];

export const CROSSHAIR_PALETTE: Palette = { w: "#fff6e0", r: "#e8323a" };

export const MUZZLE: readonly Bitmap[] = [
  ["....y....", "..y.y.y..", "...yyy...", "yyyywyyyy", "...yyy...", "..y.y.y..", "....y...."],
  [
    ".........",
    "....o....",
    "..o.y.o..",
    "...yyy...",
    ".oyywyyo.",
    "...yyy...",
    "..o.y.o..",
    "....o....",
  ],
];

export const MUZZLE_PALETTE: Palette = { y: "#ffd34a", w: "#ffffff", o: "#ff8a2a" };

export const CLOSE_X: Bitmap = [
  "ww...ww",
  "www.www",
  ".wwwww.",
  "..www..",
  ".wwwww.",
  "www.www",
  "ww...ww",
];

export const STAR_DUST: readonly Bitmap[] = [
  ["..y..", ".yyy.", "yywyy", ".yyy.", "..y.."],
  ["..y..", "..y..", "yywyy", "..y..", "..y.."],
  [".....", "..y..", ".ywy.", "..y..", "....."],
];

export const DUST_PALETTE: Palette = { y: "#ffe27a", w: "#ffffff" };

export const LETTERS: Readonly<Record<"H" | "O", Bitmap>> = {
  H: ["#...#", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
  O: [".###.", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
};

export function drawBitmap(
  ctx: CanvasRenderingContext2D,
  bitmap: Bitmap,
  palette: Palette,
  x: number,
  y: number,
  pixel = 1,
): void {
  for (let row = 0; row < bitmap.length; row++) {
    const line = bitmap[row] ?? "";
    for (let col = 0; col < line.length; col++) {
      const color = palette[line.charAt(col)];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(x + col * pixel, y + row * pixel, pixel, pixel);
    }
  }
}
