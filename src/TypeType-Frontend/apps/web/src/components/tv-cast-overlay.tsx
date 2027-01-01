import { FastForward, Pause, Play, Rewind, TvMinimalPlay } from "lucide-react";
import { useEffect, useState } from "react";
import { useTvCast } from "../hooks/use-tv-cast";
import { useTvCastKeys } from "../hooks/use-tv-cast-keys";
import { formatDuration } from "../lib/format";
import { castPosition, type TvCast } from "../lib/tv-cast";
import { m } from "../paraglide/messages.js";
import { useTvCastStore } from "../stores/tv-cast-store";
import { ThinSlider } from "./thin-slider";

const SKIP_MS = 10_000;
const ROUND =
  "flex shrink-0 items-center justify-center rounded-full bg-white/15 text-white transition-colors hover:bg-white/30 focus-visible:outline-2 focus-visible:outline-white";
const PILL =
  "rounded-full px-4 py-2 font-medium text-sm transition-colors focus-visible:outline-2 focus-visible:outline-white";

type Props = {
  cast: TvCast;
  live: boolean;
  onPlayHere: (positionMs: number) => void;
};

/** Laid over the frozen picture while a TV plays the video. */
export function TvCastOverlay({ cast, live, onPlayHere }: Props) {
  useTvCast(cast);
  useTvCastKeys(live);
  const start = useTvCastStore((state) => state.start);
  const command = useTvCastStore((state) => state.command);
  const now = useClock(cast.ended === null && Boolean(cast.tv.playing));
  const position = castPosition(cast, Math.max(now, cast.heardAt));
  const playing = cast.showing !== null && cast.ended === null;

  return (
    <div className="@container absolute inset-0 z-[60] cursor-default select-none bg-black/75 text-white">
      {/* The controls of this player stay on the frozen picture: nothing of them shows under the ones of the TV. */}
      <div className="absolute inset-x-0 bottom-0 h-24 bg-linear-to-t from-60% from-black to-transparent" />
      <div className="relative flex h-full flex-col items-center justify-center gap-3 px-4 text-center @lg:gap-5">
        <div role="status" className="flex max-w-full flex-col items-center gap-1 @lg:gap-2">
          <TvMinimalPlay
            className={`h-6 w-6 @lg:h-10 @lg:w-10 ${playing || cast.ended ? "" : "animate-pulse"}`}
            aria-hidden="true"
          />
          <p className="line-clamp-2 font-semibold text-sm @lg:text-xl">{castTitle(cast)}</p>
          {cast.ended === "unreachable" && (
            <p className="hidden text-sm text-white/70 @lg:block">{m.tv_check()}</p>
          )}
        </div>
        {playing && (
          <div className="flex items-center gap-3 @lg:gap-5">
            {!live && (
              <button
                type="button"
                onClick={() => void command({ kind: "skip", skipMs: -SKIP_MS })}
                aria-label={m.player_seek_backward_10()}
                className={`${ROUND} h-9 w-9 @lg:h-12 @lg:w-12`}
              >
                <Rewind className="h-4 w-4 @lg:h-5 @lg:w-5" aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              onClick={() => void command({ kind: cast.tv.playing ? "pause" : "play" })}
              aria-label={cast.tv.playing ? m.player_pause() : m.player_play()}
              className={`${ROUND} h-11 w-11 @lg:h-16 @lg:w-16`}
            >
              {cast.tv.playing ? (
                <Pause className="h-5 w-5 fill-current @lg:h-7 @lg:w-7" aria-hidden="true" />
              ) : (
                <Play className="h-5 w-5 fill-current @lg:h-7 @lg:w-7" aria-hidden="true" />
              )}
            </button>
            {!live && (
              <button
                type="button"
                onClick={() => void command({ kind: "skip", skipMs: SKIP_MS })}
                aria-label={m.player_seek_forward_10()}
                className={`${ROUND} h-9 w-9 @lg:h-12 @lg:w-12`}
              >
                <FastForward className="h-4 w-4 @lg:h-5 @lg:w-5" aria-hidden="true" />
              </button>
            )}
          </div>
        )}
        <div className="flex flex-wrap items-center justify-center gap-2">
          {cast.ended && cast.ended !== "stopped" && (
            <button
              type="button"
              onClick={() => void start(cast.videoUrl, cast.tv, cast.positionMs || undefined)}
              className={`${PILL} bg-white text-black hover:bg-white/85`}
            >
              {m.ui_retry()}
            </button>
          )}
          <button
            type="button"
            onClick={() => onPlayHere(position)}
            className={`${PILL} bg-white/15 text-white hover:bg-white/30`}
          >
            {m.tv_play_here()}
          </button>
        </div>
      </div>
      {playing && !live && <CastBar position={position} duration={cast.tv.durationMs ?? 0} />}
    </div>
  );
}

function CastBar({ position, duration }: { position: number; duration: number }) {
  const command = useTvCastStore((state) => state.command);
  const [held, setHeld] = useState<number | null>(null);
  if (duration <= 0) return null;
  const shown = held ?? position;
  const clock = (ms: number) => formatDuration(Math.floor(ms / 1000));

  function release() {
    if (held === null) return;
    void command({ kind: "seek", positionMs: Math.round(held) });
    setHeld(null);
  }

  return (
    <div className="absolute inset-x-0 bottom-0 hidden items-center gap-3 px-4 pb-3 text-xs tabular-nums @lg:flex">
      <span>{clock(shown)}</span>
      <ThinSlider
        label={m.player_seek()}
        value={shown}
        max={duration}
        step={1000}
        valueText={`${clock(shown)} / ${clock(duration)}`}
        onChange={setHeld}
        onCommit={release}
        fill="bg-accent"
        className="flex-1"
      />
      <span>{clock(duration)}</span>
    </div>
  );
}

function castTitle(cast: TvCast): string {
  const name = cast.tv.name || m.tv_unnamed();
  if (cast.ended === "stopped") return m.tv_stopped({ name });
  if (cast.ended === "gone") return m.tv_gone({ name });
  if (cast.ended === "unreachable") return m.tv_failed({ name });
  return cast.showing === null ? m.tv_opening({ name }) : m.tv_playing_on({ name });
}

function useClock(running: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, [running]);
  return now;
}
