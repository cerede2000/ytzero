export const NOTICE_STAR_ID = "release-notice-star";

const OPEN_MS = 280;
const CLOSE_MS = 240;
const GLOW_MS = 500;

export function prefersCalm(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

type Box = Pick<DOMRect, "left" | "top" | "width" | "height">;

/** The transform that shrinks a window onto the middle of its star. */
export function ontoStar(window: Box, star: Box): string {
  const x = star.left + star.width / 2 - (window.left + window.width / 2);
  const y = star.top + star.height / 2 - (window.top + window.height / 2);
  return `translate(${x}px, ${y}px) scale(0.03)`;
}

function away(dialog: HTMLElement, star: HTMLElement | null): Keyframe {
  if (prefersCalm()) return { opacity: 0 };
  if (!star) return { opacity: 0, transform: "scale(0.96)" };
  const transform = ontoStar(dialog.getBoundingClientRect(), star.getBoundingClientRect());
  return { opacity: 0, transform };
}

function fadeBackdrop(dialog: HTMLElement, frames: Keyframe[], duration: number): void {
  dialog.animate(frames, { duration, fill: "forwards", pseudoElement: "::backdrop" });
}

export function playOpening(dialog: HTMLElement): void {
  const timing = { duration: OPEN_MS, easing: "cubic-bezier(0.16, 1, 0.3, 1)" };
  dialog.animate([away(dialog, document.getElementById(NOTICE_STAR_ID)), {}], timing);
  fadeBackdrop(dialog, [{ opacity: 0 }, { opacity: 1 }], OPEN_MS);
}

/** Sends the window back to its star, which lights up when it lands: that is where it opens again. */
export async function playClosing(dialog: HTMLElement): Promise<void> {
  const star = document.getElementById(NOTICE_STAR_ID);
  const timing = { duration: CLOSE_MS, easing: "cubic-bezier(0.5, 0, 0.8, 0.4)" };
  fadeBackdrop(dialog, [{ opacity: 1 }, { opacity: 0 }], CLOSE_MS);
  await dialog.animate([{}, away(dialog, star)], { ...timing, fill: "forwards" }).finished;
  if (!prefersCalm()) {
    star?.animate([{}, { color: "#facc15", transform: "scale(1.35)" }, {}], GLOW_MS);
  }
}
