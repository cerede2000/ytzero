import { selectBuffer, selectTime, usePlayer } from "@videojs/react";
import { useEffect, useRef, useState } from "react";
import { useLatestValue } from "../hooks/use-latest-value";
import { formatDuration } from "../lib/format";
import {
  LIVE_REWIND_STEP_SECONDS,
  liveRewindRange,
  liveRewindTarget,
  secondsBehindLive,
} from "../lib/live-rewind";
import { m } from "../paraglide/messages.js";

const COMMIT_MS = 300;
const SETTLE_MS = 8_000;
const MAX_STALE_SECONDS = 45;

// The end of the window moves only when the server hears from YouTube, seldom while an old moment plays: without the
// clock, the time behind live would count down and then jump back.
function useMovingEnd(end: number): number {
  const known = useRef({ end, at: performance.now() });
  if (known.current.end !== end) known.current = { end, at: performance.now() };
  return end + Math.min(MAX_STALE_SECONDS, (performance.now() - known.current.at) / 1000);
}

// The whole rewind window of a live, the live edge at its right end.
export function VideoJsLiveTimeline() {
  const time = usePlayer(selectTime);
  const seekable = usePlayer(selectBuffer)?.seekable ?? [];
  const start = seekable[0]?.[0] ?? 0;
  const liveEnd = seekable[seekable.length - 1]?.[1] ?? 0;
  const live = { start, end: useMovingEnd(liveEnd), current: time?.currentTime ?? 0 };
  const [bar, setBar] = useState<HTMLInputElement | null>(null);
  const [dragged, setDragged] = useState<number | null>(null);
  const [asked, setAsked] = useState<number | null>(null);
  const [shown, setShown] = useState(0);
  const range = liveRewindRange({ ...live, end: liveEnd });
  const played = secondsBehindLive(live);

  useEffect(() => {
    if (played !== null) setShown(played);
  }, [played]);
  useEffect(() => {
    if (asked === null) return;
    const timer = setTimeout(() => setAsked(null), SETTLE_MS);
    return () => clearTimeout(timer);
  }, [asked]);
  useEffect(() => {
    if (asked !== null && played !== null && Math.abs(played - asked) < LIVE_REWIND_STEP_SECONDS)
      setAsked(null);
  }, [asked, played]);

  const latest = useLatestValue({ live, liveEnd, seek: time?.seek });
  useEffect(() => {
    if (!bar) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const commit = (target: number) => {
      const { live, liveEnd, seek } = latest();
      void seek?.(liveRewindTarget(target, live) ?? liveEnd);
    };
    // React's onChange is the input event; this one comes once, when the pointer is released or a key moved the bar.
    // Several key presses in a row make one seek.
    const choose = () => {
      const target = Math.abs(Number(bar.value));
      setAsked(target);
      setDragged(null);
      clearTimeout(timer);
      timer = setTimeout(() => commit(target), COMMIT_MS);
    };
    bar.addEventListener("change", choose);
    return () => {
      clearTimeout(timer);
      bar.removeEventListener("change", choose);
    };
  }, [bar, latest]);

  if (!time || range === null) return null;
  const behind = Math.min(range, dragged ?? asked ?? shown);
  return (
    <div
      data-live-rewind=""
      className="relative order-first flex min-w-0 basis-full items-center px-2 py-1"
    >
      <input
        ref={setBar}
        type="range"
        min={-range}
        max={0}
        step={LIVE_REWIND_STEP_SECONDS}
        value={-behind}
        aria-label={m.twitch_rewind()}
        aria-valuetext={
          behind > 0 ? m.twitch_rewind_behind({ time: formatDuration(behind) }) : m.ui_live()
        }
        onChange={(event) => setDragged(Math.abs(Number(event.currentTarget.value)))}
        className="h-1 w-full min-w-0 cursor-pointer accent-(--media-accent-color,#ef4444)"
      />
      {behind > 0 && (
        <span className="pointer-events-none absolute right-2 bottom-full text-white text-xs tabular-nums">
          -{formatDuration(behind)}
        </span>
      )}
    </div>
  );
}
