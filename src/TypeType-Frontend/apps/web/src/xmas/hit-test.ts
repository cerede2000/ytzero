import { SLEIGH_H, SLEIGH_W, type SleighPose } from "./flight";

const BASE_PAD = 9;
const SLOW_PAD = 16;

export function hitsSleigh(pose: SleighPose, x: number, y: number, slow: boolean): boolean {
  const pad = slow ? SLOW_PAD : BASE_PAD;
  const cx = pose.x + SLEIGH_W / 2;
  const cy = pose.y + SLEIGH_H / 2;
  const nx = (x - cx) / (SLEIGH_W / 2 + pad);
  const ny = (y - cy) / (SLEIGH_H / 2 + pad);
  return nx * nx + ny * ny <= 1;
}
