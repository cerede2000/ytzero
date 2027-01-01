import { type RefObject, useEffect } from "react";
import { pausePlayerIn } from "../lib/pause-player";
import { usePagePlayerStore } from "../stores/page-player-store";

/** Lets what sits under the player read its position, seek in it and pause it. */
export function usePagePlayer(
  videoUrl: string,
  seekRef: RefObject<((seconds: number) => void) | null>,
  positionReaderRef: RefObject<(() => number | null) | null>,
): void {
  const setPlayer = usePagePlayerStore((state) => state.setPlayer);
  useEffect(() => {
    setPlayer({
      videoUrl,
      positionMs: () => positionReaderRef.current?.() ?? 0,
      seek: (seconds) => seekRef.current?.(seconds),
      pause: () => pausePlayerIn(document.querySelector(".typetype-persistent-player-frame")),
    });
    return () => setPlayer(null);
  }, [videoUrl, seekRef, positionReaderRef, setPlayer]);
}
