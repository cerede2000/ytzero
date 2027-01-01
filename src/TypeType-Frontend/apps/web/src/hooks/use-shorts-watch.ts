import { useEffect, useRef } from "react";
import type { ShortPlayed } from "../types/shorts";
import type { VideoStream } from "../types/stream";

// Between two time updates the picture moves by less than this, even at triple speed: anything more is a jump.
const JUMP_S = 2;
// A Short that showed its first picture was seen, even when it left before its first time update.
const SEEN_S = 0.2;

// Counts the seconds a Short really played, loops included, and tells them once it is no longer the active one.
export function useShortsWatch(
  slide: HTMLElement | null,
  active: boolean,
  short: VideoStream,
  onLeft: (played: ShortPlayed) => void,
): void {
  const latest = useRef({ short, onLeft });
  latest.current = { short, onLeft };
  const url = short.id;

  useEffect(() => {
    if (!slide || !active) return;
    let watched = 0;
    let duration = 0;
    let last: number | null = null;
    const played = (event: Event) => {
      const video = event.target;
      if (!(video instanceof HTMLVideoElement)) return;
      if (event.type === "playing") watched = Math.max(watched, SEEN_S);
      if (Number.isFinite(video.duration)) duration = video.duration;
      const step = last === null ? 0 : video.currentTime - last;
      if (step > 0 && step < JUMP_S) watched += step;
      last = video.currentTime;
    };
    slide.addEventListener("playing", played, true);
    slide.addEventListener("timeupdate", played, true);
    return () => {
      slide.removeEventListener("playing", played, true);
      slide.removeEventListener("timeupdate", played, true);
      const { short: item, onLeft: tell } = latest.current;
      if (watched === 0) return;
      tell({
        url,
        title: item.title,
        channelUrl: item.channelUrl ?? "",
        duration: duration || Math.max(0, item.duration),
        watched: Math.round(watched * 10) / 10,
      });
    };
  }, [slide, active, url]);
}
