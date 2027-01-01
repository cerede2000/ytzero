import { Pause, Play, Volume1, Volume2, VolumeX } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { usePlayerEngine } from "../lib/player-engine";
import { usePlayerMedia } from "../lib/player-media";
import { volumeAfterWheel } from "../lib/volume-wheel";
import { m } from "../paraglide/messages.js";
import { ShortsProgress } from "./shorts-progress";

const BUTTON =
  "flex size-10 shrink-0 touch-manipulation items-center justify-center rounded-full text-white transition-[background-color,scale] duration-150 hover:bg-white/15 active:scale-95";

// The pointer, a pause or the keyboard brings the top row, and only the thin progress line stays while the
// Short plays.
export function ShortsControls({ children }: { children?: ReactNode }) {
  const engine = usePlayerEngine();
  const { paused, root } = usePlayerMedia();
  const [started, setStarted] = useState(false);

  useEffect(() => {
    if (!root) return;
    const start = () => setStarted(true);
    root.addEventListener("playing", start, true);
    return () => root.removeEventListener("playing", start, true);
  }, [root]);

  return (
    <div className="shorts-controls dark-surface" data-paused={paused || undefined}>
      <div className="shorts-controls-top">
        <button
          type="button"
          onClick={() => engine.togglePaused()}
          aria-label={paused ? m.player_play() : m.player_pause()}
          className={`${BUTTON} bg-black/30`}
        >
          {paused ? (
            <Play className="size-5 fill-current" aria-hidden="true" />
          ) : (
            <Pause className="size-5 fill-current" aria-hidden="true" />
          )}
        </button>
        <ShortsVolume />
        <span className="flex-1" />
        {children}
      </div>
      <span className="shorts-pause-mark" data-on={(paused && started) || undefined}>
        <Play className="size-9 translate-x-0.5 fill-current" aria-hidden="true" />
      </span>
      <ShortsProgress />
    </div>
  );
}

function ShortsVolume() {
  const media = usePlayerMedia();
  const pill = useRef<HTMLSpanElement>(null);
  const latest = useRef(media);
  latest.current = media;
  const level = media.muted ? 0 : media.volume;
  const Icon = level === 0 ? VolumeX : level < 0.5 ? Volume1 : Volume2;

  useEffect(() => {
    const element = pill.current;
    if (!element) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      latest.current.setVolume(volumeAfterWheel(latest.current.volume, event.deltaY));
    };
    element.addEventListener("wheel", onWheel, { passive: false });
    return () => element.removeEventListener("wheel", onWheel);
  }, []);

  return (
    <span ref={pill} data-shorts-wheel="" className="shorts-volume">
      <button
        type="button"
        onClick={() => media.setMuted(!media.muted)}
        aria-label={media.muted ? m.player_unmute() : m.player_mute()}
        className={BUTTON}
      >
        <Icon className="size-5" aria-hidden="true" />
      </button>
      <input
        type="range"
        min={0}
        max={1}
        step={0.02}
        value={level}
        aria-label={m.player_volume()}
        style={{ backgroundSize: `${level * 100}% 100%` }}
        onChange={(event) => {
          media.setMuted(false);
          media.setVolume(Number(event.target.value));
        }}
      />
    </span>
  );
}
