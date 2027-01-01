import { useEffect } from "react";
import { usePlayerMedia } from "../lib/player-media";
import { tvStartPosition } from "../lib/tv-start-position";
import { useTvCastStore } from "../stores/tv-cast-store";
import { TvCastOverlay } from "./tv-cast-overlay";

type Props = { streamId: string; live: boolean };

/** Keeps the player frozen while a TV plays its video, and takes the video back from there. */
export function PlayerTvCast({ streamId, live }: Props) {
  const cast = useTvCastStore((state) => (state.cast?.videoUrl === streamId ? state.cast : null));
  const setCast = useTvCastStore((state) => state.setCast);
  const takeBack = useTvCastStore((state) => state.takeBack);
  const command = useTvCastStore((state) => state.command);
  const { paused, play, pause, seek } = usePlayerMedia();
  const casting = cast !== null;

  useEffect(() => {
    if (casting && !paused) pause();
  }, [casting, paused, pause]);

  useEffect(() => {
    const opened = useTvCastStore.getState();
    if (!opened.cast && opened.elsewhere === streamId) takeBack();
    return () => {
      if (useTvCastStore.getState().cast?.videoUrl === streamId) setCast(null);
    };
  }, [streamId, setCast, takeBack]);

  if (!cast) return null;

  function playHere(positionMs: number) {
    if (!cast) return;
    void command({ kind: "pause" });
    takeBack();
    if (cast.showing !== null && !live) {
      const duration = (cast.tv.durationMs ?? 0) / 1000;
      seek((tvStartPosition(positionMs, duration, live) ?? 0) / 1000);
    }
    play();
  }

  return <TvCastOverlay cast={cast} live={live} onPlayHere={playHere} />;
}

/** The same screen when the video cannot play here: the TV may still show it. */
export function FailedPlayerTvCast({ streamId, live, onRetry }: Props & { onRetry: () => void }) {
  const cast = useTvCastStore((state) => (state.cast?.videoUrl === streamId ? state.cast : null));
  const takeBack = useTvCastStore((state) => state.takeBack);
  const command = useTvCastStore((state) => state.command);
  if (!cast) return null;

  function playHere() {
    void command({ kind: "pause" });
    takeBack();
    onRetry();
  }

  return <TvCastOverlay cast={cast} live={live} onPlayHere={playHere} />;
}
