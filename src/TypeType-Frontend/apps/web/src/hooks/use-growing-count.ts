import { useEffect, useState } from "react";
import { whenIdle } from "../lib/when-idle";

const STEP = 8;
const LONGEST_WAIT_MS = 2_000;

/** How many items of a long list to draw: the first ones at once, the others a few at a time; an emptied list restarts. */
export function useGrowingCount(total: number): number {
  const [count, setCount] = useState(STEP);
  if (total === 0 && count !== STEP) setCount(STEP);
  useEffect(() => {
    if (count >= total) return;
    return whenIdle(() => setCount((current) => current + STEP), LONGEST_WAIT_MS);
  }, [count, total]);
  return Math.min(count, total);
}
