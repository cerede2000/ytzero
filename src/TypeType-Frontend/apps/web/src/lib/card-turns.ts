import { afterNextFrame } from "./after-next-frame";

const CARDS_PER_FRAME = 4;

const waiting = new Set<() => void>();
let planned = false;

function plan() {
  if (planned || waiting.size === 0) return;
  planned = true;
  afterNextFrame(() => {
    planned = false;
    for (const draw of [...waiting].slice(0, CARDS_PER_FRAME)) {
      waiting.delete(draw);
      draw();
    }
    plan();
  });
}

/** Calls draw when the turn of this card comes: a few cards per frame, in the order they asked. */
export function waitForTurn(draw: () => void): () => void {
  waiting.add(draw);
  plan();
  return () => {
    waiting.delete(draw);
  };
}
