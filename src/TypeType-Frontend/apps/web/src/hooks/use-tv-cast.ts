import { useEffect } from "react";
import { followTv } from "../lib/api-remote";
import {
  castAfter,
  endedCast,
  TV_LOST_LIMIT_MS,
  TV_OPEN_LIMIT_MS,
  type TvCast,
  type TvCastEnd,
} from "../lib/tv-cast";
import { useTvCastStore } from "../stores/tv-cast-store";

const RETRY_MS = 1_000;

/** Keeps the cast in step with the TV until it ends. */
export function useTvCast(cast: TvCast): void {
  const setCast = useTvCastStore((state) => state.setCast);
  const { startedAt } = cast;
  const deviceId = cast.tv.deviceId;
  const running = cast.ended === null;
  const opening = running && cast.showing === null;

  useEffect(() => {
    if (!running) return;
    const controller = new AbortController();
    const { signal } = controller;
    const follow = async () => {
      let lostAt: number | null = null;
      while (!signal.aborted) {
        try {
          await followTv(
            deviceId,
            (tv) => {
              lostAt = null;
              const last = currentCast(startedAt);
              if (last && !signal.aborted) setCast(castAfter(last, tv, Date.now()));
            },
            signal,
          );
        } catch {
          // Same as a TV that left: it does so while it opens the app.
        }
        if (signal.aborted) return;
        lostAt ??= Date.now();
        const lost = Date.now() - lostAt >= TV_LOST_LIMIT_MS;
        if (lost && currentCast(startedAt)?.showing) return end(startedAt, "gone");
        await new Promise((resolve) => setTimeout(resolve, RETRY_MS));
      }
    };
    void follow();
    return () => controller.abort();
  }, [running, startedAt, deviceId, setCast]);

  useEffect(() => {
    if (!opening) return;
    const left = Math.max(0, startedAt + TV_OPEN_LIMIT_MS - Date.now());
    const timer = setTimeout(() => end(startedAt, "unreachable"), left);
    return () => clearTimeout(timer);
  }, [opening, startedAt]);
}

function currentCast(startedAt: number): TvCast | null {
  const { cast } = useTvCastStore.getState();
  return cast?.startedAt === startedAt && cast.ended === null ? cast : null;
}

function end(startedAt: number, reason: TvCastEnd): void {
  const cast = currentCast(startedAt);
  if (cast) useTvCastStore.getState().setCast(endedCast(cast, reason, Date.now()));
}
