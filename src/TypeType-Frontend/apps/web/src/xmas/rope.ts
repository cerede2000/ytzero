type RopePoint = { x: number; y: number; px: number; py: number; pinned: boolean };

export type Rope = { points: RopePoint[]; rest: number; length: number };

export type RopeSpec = {
  ax: number;
  ay: number;
  bx: number;
  by: number;
  length: number;
  count: number;
};

export const ROPE_STEP = 1 / 120;
export const ROPE_GRAVITY = 900;
const PASSES = 8;
const DAMPING = 0.9972;

export function ropeSag(spec: RopeSpec): number {
  const span = Math.hypot(spec.bx - spec.ax, spec.by - spec.ay);
  return Math.sqrt((3 * Math.max(span, 1) * Math.max(spec.length - span, 0)) / 8);
}

export function createRope(spec: RopeSpec): Rope {
  const { ax, ay, bx, by, length, count } = spec;
  const sag = ropeSag(spec);
  const points: RopePoint[] = [];
  for (let i = 0; i < count; i++) {
    const u = i / (count - 1);
    const x = ax + (bx - ax) * u;
    const y = ay + (by - ay) * u + sag * 4 * u * (1 - u);
    points.push({ x, y, px: x, py: y, pinned: i === 0 || i === count - 1 });
  }
  return { points, rest: length / (count - 1), length };
}

export function stepRope(rope: Rope, dt: number = ROPE_STEP): void {
  const gravity = ROPE_GRAVITY * dt * dt;
  for (const p of rope.points) {
    if (p.pinned) continue;
    const vx = (p.x - p.px) * DAMPING;
    const vy = (p.y - p.py) * DAMPING;
    p.px = p.x;
    p.py = p.y;
    p.x += vx;
    p.y += vy + gravity;
  }
  for (let pass = 0; pass < PASSES; pass++) satisfy(rope);
}

function satisfy(rope: Rope): void {
  const { points, rest } = rope;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    if (!a || !b) continue;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dist = Math.hypot(dx, dy);
    if (dist <= rest || dist === 0) continue;
    const diff = (dist - rest) / dist;
    const wa = a.pinned ? 0 : b.pinned ? 1 : 0.5;
    const wb = b.pinned ? 0 : a.pinned ? 1 : 0.5;
    a.x += dx * diff * wa;
    a.y += dy * diff * wa;
    b.x -= dx * diff * wb;
    b.y -= dy * diff * wb;
  }
}

export function ropeStretch(rope: Rope): number {
  let total = 0;
  for (let i = 0; i < rope.points.length - 1; i++) {
    const a = rope.points[i];
    const b = rope.points[i + 1];
    if (a && b) total += Math.hypot(b.x - a.x, b.y - a.y);
  }
  return total / rope.length;
}

export function pushRope(
  rope: Rope,
  at: { x: number; y: number },
  velocity: { x: number; y: number },
  radius: number,
  strength: number,
): void {
  for (const p of rope.points) {
    if (p.pinned) continue;
    const d = Math.hypot(p.x - at.x, p.y - at.y);
    if (d >= radius) continue;
    const weight = (1 - d / radius) * strength;
    p.px -= velocity.x * weight;
    p.py -= velocity.y * weight;
  }
}

export function kickRope(
  rope: Rope,
  at: { x: number; y: number },
  radius: number,
  power: number,
): void {
  for (const p of rope.points) {
    if (p.pinned) continue;
    const dx = p.x - at.x;
    const dy = p.y - at.y;
    const d = Math.hypot(dx, dy);
    if (d >= radius) continue;
    const weight = (1 - d / radius) * power;
    const norm = d || 1;
    p.px -= (dx / norm) * weight;
    p.py -= (dy / norm) * weight - weight * 0.6;
  }
}

export function releaseEnd(rope: Rope): void {
  const last = rope.points[rope.points.length - 1];
  if (!last) return;
  last.pinned = false;
  last.px = last.x + 1.5;
}

export function runFixedSteps(
  carry: number,
  elapsed: number,
  step: number,
  run: () => void,
): number {
  let acc = carry + Math.min(elapsed, 0.1);
  while (acc >= step) {
    run();
    acc -= step;
  }
  return acc;
}
