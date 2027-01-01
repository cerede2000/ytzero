import { useEffect, useState } from "react";
import { waitForTurn } from "../lib/card-turns";

const FIRST_CARDS = 30;

/**
 * Whether the card at this place of a list is drawn. The first page is drawn at once; the next cards take their turn,
 * so the arrival of dozens of them does not stop the scroll. Each one waits by itself: the page is not drawn again.
 */
export function useCardTurn(index: number): { drawn: boolean; first: boolean } {
  const [first] = useState(index < FIRST_CARDS);
  const [drawn, setDrawn] = useState(first);
  useEffect(() => {
    if (!drawn) return waitForTurn(() => setDrawn(true));
  }, [drawn]);
  return { drawn, first };
}
