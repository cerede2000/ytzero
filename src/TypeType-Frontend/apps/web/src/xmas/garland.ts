import { detectSnap, knockBulbs } from "./garland-clinks";
import {
  createRope,
  ROPE_GRAVITY,
  ROPE_STEP,
  type Rope,
  type RopeSpec,
  ropeSag,
  stepRope,
} from "./rope";

export type Bulb = {
  index: number;
  hue: number;
  x: number;
  y: number;
  px: number;
  py: number;
  off: boolean;
  outAt: number;
  knockAt: number;
};

export type Garland = {
  rope: Rope;
  bulbs: Bulb[];
  delay: number;
  age: number;
  midSpeed: number;
  peak: number;
  snapAt: number;
  fall: { vy: number; targets: [number, number]; landed: boolean };
};

export type GarlandEvents = { clink: (volume: number) => void };

const BULB_ROD = 8;
const BULB_EVERY = 2;
const BULB_DAMPING = 0.996;

export function createGarland(spec: RopeSpec, delay: number, hueShift: number): Garland {
  const drop = ropeSag(spec) + 40;
  const rope = createRope({ ...spec, ay: spec.ay - drop, by: spec.by - drop });
  const bulbs: Bulb[] = [];
  for (let i = 2; i < spec.count - 2; i += BULB_EVERY) {
    const p = rope.points[i];
    if (!p) continue;
    bulbs.push({
      index: i,
      hue: (bulbs.length + hueShift) % 5,
      x: p.x,
      y: p.y + BULB_ROD,
      px: p.x,
      py: p.y + BULB_ROD,
      off: false,
      outAt: Number.POSITIVE_INFINITY,
      knockAt: 0,
    });
  }
  return {
    rope,
    bulbs,
    delay,
    age: 0,
    midSpeed: 0,
    peak: 0,
    snapAt: -1,
    fall: { vy: 0, targets: [spec.ay, spec.by], landed: false },
  };
}

export function stepGarland(g: Garland, now: number, events: GarlandEvents): void {
  g.age += ROPE_STEP;
  if (g.age < g.delay) return;
  dropEnds(g);
  stepRope(g.rope);
  detectSnap(g, now, events);
  for (const bulb of g.bulbs) stepBulb(g, bulb);
  knockBulbs(g, now, events);
}

function dropEnds(g: Garland): void {
  const { fall, rope } = g;
  if (fall.landed) return;
  fall.vy += ROPE_GRAVITY * ROPE_STEP;
  const ends = [rope.points[0], rope.points[rope.points.length - 1]];
  let landed = 0;
  ends.forEach((end, i) => {
    const target = fall.targets[i];
    if (!end || target === undefined) return;
    end.y = Math.min(end.y + fall.vy * ROPE_STEP, target);
    if (end.y >= target) landed += 1;
  });
  fall.landed = landed === 2;
}

function stepBulb(g: Garland, bulb: Bulb): void {
  const anchor = g.rope.points[bulb.index];
  if (!anchor) return;
  const vx = (bulb.x - bulb.px) * BULB_DAMPING;
  const vy = (bulb.y - bulb.py) * BULB_DAMPING;
  bulb.px = bulb.x;
  bulb.py = bulb.y;
  bulb.x += vx;
  bulb.y += vy + ROPE_GRAVITY * ROPE_STEP * ROPE_STEP;
  const dx = bulb.x - anchor.x;
  const dy = bulb.y - anchor.y;
  const dist = Math.hypot(dx, dy) || 1;
  bulb.x = anchor.x + (dx / dist) * BULB_ROD;
  bulb.y = anchor.y + (dy / dist) * BULB_ROD;
}

export function bulbLit(bulb: Bulb, index: number, now: number): boolean {
  if (bulb.off) return false;
  return (Math.floor(now * 5) + index) % 4 !== 0;
}

export function nearestBulb(
  garlands: Garland[],
  x: number,
  y: number,
  radius: number,
): Bulb | null {
  let best: Bulb | null = null;
  let bestDist = radius;
  for (const g of garlands) {
    if (g.age < g.delay) continue;
    for (const bulb of g.bulbs) {
      if (bulb.off) continue;
      const d = Math.hypot(bulb.x - x, bulb.y - y);
      if (d < bestDist) {
        best = bulb;
        bestDist = d;
      }
    }
  }
  return best;
}
