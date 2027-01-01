import { useCallback, useEffect, useRef, useState } from "react";
import { isSabrStarved } from "../lib/sabr-starvation";
import { SabrYoutubeRepair } from "../lib/sabr-youtube-repair";
import { useServerStatusStore } from "../stores/server-status-store";
import { useLatestValue } from "./use-latest-value";

export function useSabrYoutubeRepair(
  video: HTMLVideoElement | null,
  onError: (error: unknown, positionMs?: number) => void,
) {
  const [restarts, setRestarts] = useState(0);
  const latestOnError = useLatestValue(onError);
  const repairRef = useRef<SabrYoutubeRepair | null>(null);
  repairRef.current ??= new SabrYoutubeRepair({
    youtube: () => useServerStatusStore.getState().youtube,
    fail: (error, positionMs) => latestOnError()(error, positionMs),
    restart: () => setRestarts((count) => count + 1),
  });
  const repair = repairRef.current;

  useEffect(() => {
    if (!video) return;
    const stop = useServerStatusStore.subscribe((state, previous) => {
      if (state.youtube !== previous.youtube) repair.answered(isSabrStarved(video));
    });
    const dried = () => {
      const blocked = useServerStatusStore.getState().youtube === "blocked";
      if (blocked && video.played.length > 0) repair.answered(isSabrStarved(video));
    };
    video.addEventListener("waiting", dried);
    return () => {
      stop();
      video.removeEventListener("waiting", dried);
    };
  }, [repair, video]);

  const reportError = useCallback(
    (error: unknown, positionMs?: number) => repair.failed(error, positionMs),
    [repair],
  );

  return { repair, restarts, reportError };
}
