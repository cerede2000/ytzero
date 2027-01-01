export const PORTRAIT_RATIO = 9 / 16;
const WIDEST_RATIO = 16 / 9;

// The frame takes the shape of the video, as on YouTube: a square or wide clip gets a wider frame instead of being
// cut on both sides.
export function shortsFrameRatio(width: number, height: number): number {
  if (!(width > 0) || !(height > 0)) return PORTRAIT_RATIO;
  return Math.min(WIDEST_RATIO, Math.max(PORTRAIT_RATIO, width / height));
}
