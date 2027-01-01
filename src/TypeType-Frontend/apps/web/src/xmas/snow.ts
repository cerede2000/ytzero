type Flake = {
  x: number;
  y: number;
  vy: number;
  drift: number;
  phase: number;
  kind: number;
};

export type Snowfall = {
  flakes: Flake[];
  pile: number[];
  ledge: number;
  width: number;
  height: number;
};

const COUNT = 46;
const MAX_PILE = 3;

export function createSnowfall(
  width: number,
  height: number,
  ledge: number,
  random: () => number,
): Snowfall {
  const flakes: Flake[] = [];
  for (let i = 0; i < COUNT; i++) flakes.push(newFlake(width, random, random() * -height));
  return { flakes, pile: new Array<number>(width).fill(0), ledge, width, height };
}

function newFlake(width: number, random: () => number, y: number): Flake {
  return {
    x: random() * width,
    y,
    vy: 14 + random() * 16,
    drift: 4 + random() * 8,
    phase: random() * Math.PI * 2,
    kind: Math.floor(random() * 3),
  };
}

export function stepSnowfall(snow: Snowfall, dt: number, time: number, random: () => number): void {
  for (let i = 0; i < snow.flakes.length; i++) {
    const flake = snow.flakes[i];
    if (!flake) continue;
    flake.y += flake.vy * dt;
    flake.x += Math.sin(time * 1.3 + flake.phase) * flake.drift * dt;
    const column = Math.min(Math.max(Math.floor(flake.x), 0), snow.width - 1);
    const rest = snow.ledge - (snow.pile[column] ?? 0);
    if (flake.y >= rest && flake.y < rest + 4) {
      settle(snow, column);
      snow.flakes[i] = newFlake(snow.width, random, -8);
    } else if (flake.y > snow.height) {
      snow.flakes[i] = newFlake(snow.width, random, -8);
    }
  }
}

function settle(snow: Snowfall, column: number): void {
  for (let c = column - 1; c <= column + 1; c++) {
    const height = snow.pile[c];
    if (height === undefined || height >= MAX_PILE) continue;
    if (c === column || (snow.pile[column] ?? 0) > height) snow.pile[c] = height + 1;
  }
}
