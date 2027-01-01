export const XMAS_ASSET_BASE = "/xmas/";

export const FRAMES = {
  sleigh: { w: 224, h: 80, count: 4 },
  "sleigh-empty": { w: 224, h: 80, count: 4 },
  "santa-fall": { w: 56, h: 56, count: 4 },
  "santa-laugh": { w: 64, h: 64, count: 2 },
  bulbs: { w: 12, h: 16, count: 5 },
  flake: { w: 7, h: 7, count: 3 },
} as const;

export type SpriteName = keyof typeof FRAMES;

export type Sprites = Readonly<Record<SpriteName, HTMLImageElement | null>>;

function loadImage(name: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = `${XMAS_ASSET_BASE}${name}.png`;
  });
}

export async function loadSprites(): Promise<Sprites> {
  const names = Object.keys(FRAMES) as SpriteName[];
  const images = await Promise.all(names.map(loadImage));
  const entries = names.map((name, i) => [name, images[i] ?? null] as const);
  return Object.fromEntries(entries) as Sprites;
}
