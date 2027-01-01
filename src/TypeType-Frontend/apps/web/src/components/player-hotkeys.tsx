import { usePlayerGestures } from "../hooks/use-player-gestures";
import { usePlayerKeyboard } from "../hooks/use-player-keyboard";
import { PlayerFastForwardIndicator } from "./player-fast-forward-indicator";

export function PlayerHotkeys({
  canSeek,
  compact = false,
}: {
  canSeek: boolean;
  compact?: boolean;
}) {
  const pointer = usePlayerGestures(canSeek, !compact);
  const keyboardHolding = usePlayerKeyboard(canSeek, compact);
  if (pointer.holding) return <PlayerFastForwardIndicator rate={pointer.rate} />;
  return keyboardHolding ? <PlayerFastForwardIndicator /> : null;
}
