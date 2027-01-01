import { type KeyboardEvent, type PointerEvent, useEffect, useRef, useState } from "react";
import { formatDuration } from "../lib/format";
import { usePlayerEngine } from "../lib/player-engine";
import { usePlayerMedia } from "../lib/player-media";
import { percentFromMediaSeconds, secondsFromMediaSliderPercent } from "../lib/sabr-player-seek";
import { m } from "../paraglide/messages.js";

const KEY_JUMP = 5;
const CLOCK_EVENTS = ["timeupdate", "seeking", "seeked", "loadedmetadata"] as const;

// Four moves a second joined by a CSS transition: a bar restyled on every frame made WebKit's memory grow.
export function ShortsProgress() {
  const engine = usePlayerEngine();
  const { root } = usePlayerMedia();
  const bar = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement | null>(null);
  const percent = useRef(0);
  const dragging = useRef(false);
  const [scrub, setScrub] = useState<number | null>(null);

  const paint = (next: number, jump: boolean) => {
    const element = bar.current;
    if (!element) return;
    element.toggleAttribute("data-jump", jump || next < percent.current);
    percent.current = next;
    element.style.setProperty("--shorts-progress", `${next}%`);
  };
  const paintRef = useRef(paint);
  paintRef.current = paint;

  useEffect(() => {
    if (!root) return;
    const onClock = (event: Event) => {
      if (!(event.target instanceof HTMLVideoElement)) return;
      video.current = event.target;
      if (dragging.current) return;
      const media = event.target;
      const next = percentFromMediaSeconds(media, media.currentTime);
      if (next !== null) paintRef.current(next, event.type !== "timeupdate");
      bar.current?.setAttribute("aria-valuenow", String(Math.floor(media.currentTime)));
      if (Number.isFinite(media.duration))
        bar.current?.setAttribute("aria-valuemax", String(Math.floor(media.duration)));
    };
    for (const name of CLOCK_EVENTS) root.addEventListener(name, onClock, true);
    return () => {
      for (const name of CLOCK_EVENTS) root.removeEventListener(name, onClock, true);
    };
  }, [root]);

  const secondsAt = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const next = Math.min(100, Math.max(0, ((event.clientX - box.left) / box.width) * 100));
    paint(next, true);
    return video.current ? secondsFromMediaSliderPercent(video.current, next) : null;
  };

  const release = (event: PointerEvent<HTMLDivElement>, commit: boolean) => {
    if (!dragging.current) return;
    const seconds = commit ? secondsAt(event) : null;
    dragging.current = false;
    setScrub(null);
    if (seconds !== null) engine.seek(seconds);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    const jump = { ArrowLeft: -KEY_JUMP, ArrowRight: KEY_JUMP }[event.key];
    if (!jump) return;
    event.preventDefault();
    engine.seek(Math.min(engine.duration(), Math.max(0, engine.currentTime() + jump)));
  };

  return (
    <div
      ref={bar}
      role="slider"
      tabIndex={0}
      aria-label={m.ui_seek()}
      aria-valuemin={0}
      aria-valuemax={0}
      aria-valuenow={0}
      data-dragging={scrub !== null || undefined}
      className="shorts-progress"
      onKeyDown={onKeyDown}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        dragging.current = true;
        setScrub(secondsAt(event) ?? 0);
      }}
      onPointerMove={(event) => {
        if (dragging.current) setScrub(secondsAt(event) ?? 0);
      }}
      onPointerUp={(event) => release(event, true)}
      onPointerCancel={(event) => release(event, false)}
    >
      {scrub !== null && (
        <span className="shorts-progress-time">
          {formatDuration(Math.floor(scrub))}
          <span className="text-white/60"> / {formatDuration(Math.floor(engine.duration()))}</span>
        </span>
      )}
      <span className="shorts-progress-track">
        <span className="shorts-progress-fill" />
      </span>
      <span className="shorts-progress-head">
        <span />
      </span>
    </div>
  );
}
