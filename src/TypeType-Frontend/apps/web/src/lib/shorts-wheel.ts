const THRESHOLD = 48;
const QUIET_MS = 180;
const NEXT_GESTURE_MS = 380;
const NOTCH = 100;

type Step = -1 | 0 | 1;

// One notch or one trackpad flick moves by one Short. A flick keeps sending smaller and smaller deltas for a second:
// they stay ignored until the wheel is quiet, unless a delta grows again or a mouse sends a new full notch.
export function createShortsWheel(): (deltaY: number, now: number) => Step {
  let total = 0;
  let lastAt = Number.NEGATIVE_INFINITY;
  let lastSize = 0;
  let movedAt = Number.NEGATIVE_INFINITY;
  let locked = false;
  return (deltaY, now) => {
    const size = Math.abs(deltaY);
    const quiet = now - lastAt > QUIET_MS;
    const again =
      now - movedAt > NEXT_GESTURE_MS &&
      (size > lastSize * 1.4 || (size >= NOTCH && size === lastSize));
    lastAt = now;
    lastSize = size;
    if (quiet || again) {
      locked = false;
      total = 0;
    }
    if (locked) return 0;
    total += deltaY;
    if (Math.abs(total) < THRESHOLD) return 0;
    const step = total > 0 ? 1 : -1;
    total = 0;
    locked = true;
    movedAt = now;
    return step;
  };
}
