export function artScale(viewportHeight: number): number {
  if (viewportHeight < 900) return 2;
  if (viewportHeight < 1300) return 3;
  return 4;
}

export function artSize(
  viewportWidth: number,
  viewportHeight: number,
): {
  scale: number;
  width: number;
  height: number;
} {
  const scale = artScale(viewportHeight);
  return {
    scale,
    width: Math.ceil(viewportWidth / scale),
    height: Math.ceil(viewportHeight / scale),
  };
}
