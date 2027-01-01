const STEP = 0.25;
const MIN_RATE = 0.25;
const MAX_RATE = 4;
const HOLD_STEP_PX = 24;

// HoldSpeedSteps of the Android player: while the hold lasts, every step dragged up adds 0.25x and every step down
// takes 0.25x off, between 0.25x and 4x.
export class HoldSpeedSteps {
  rate: number;
  private anchorY = 0;
  private readonly stepPx: number;

  constructor(initialRate: number, stepPx = HOLD_STEP_PX) {
    this.rate = initialRate;
    this.stepPx = stepPx;
  }

  update(dragY: number): number {
    const distance = dragY - this.anchorY;
    const threshold = Math.max(this.stepPx, 1);
    if (Math.abs(distance) < threshold) return this.rate;
    const steps = Math.trunc(Math.abs(distance) / threshold);
    const direction = Math.sign(distance);
    this.rate = Math.min(MAX_RATE, Math.max(MIN_RATE, this.rate - direction * steps * STEP));
    this.anchorY += direction * steps * threshold;
    return this.rate;
  }
}
