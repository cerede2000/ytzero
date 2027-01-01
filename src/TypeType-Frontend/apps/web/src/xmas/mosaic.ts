export type MosaicBlock = { x: number; y: number; w: number; h: number; delay: number };

const SIZES_CSS = [16, 24, 32];

export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function buildMosaic(
  width: number,
  height: number,
  scale: number,
  random: () => number,
): MosaicBlock[] {
  const sizes = SIZES_CSS.map((size) => Math.max(2, Math.round(size / scale)));
  const pick = (): number => sizes[Math.floor(random() * sizes.length)] ?? 4;
  const blocks: MosaicBlock[] = [];
  let y = 0;
  while (y < height) {
    const h = pick();
    let x = 0;
    while (x < width) {
      const w = pick();
      const diagonal = (x / width + y / height) / 2;
      blocks.push({ x, y, w, h, delay: random() * 0.75 + diagonal * 0.22 });
      x += w;
    }
    y += h;
  }
  return blocks;
}

export function blockFilled(block: MosaicBlock, progress: number): boolean {
  return progress >= block.delay;
}
