import { type RefObject, useEffect } from "react";
import { useServerStatusStore } from "../stores/server-status-store";

const HAVE_CURRENT_DATA = 2;
const MAX_WIDTH = 1280;
const EVERY_MS = 500;

function draw(video: HTMLVideoElement, canvas: HTMLCanvasElement): void {
  if (video.readyState < HAVE_CURRENT_DATA || video.videoWidth === 0 || video.currentTime === 0)
    return;
  const scale = Math.min(1, MAX_WIDTH / video.videoWidth);
  canvas.width = Math.round(video.videoWidth * scale);
  canvas.height = Math.round(video.videoHeight * scale);
  canvas.style.backgroundColor = "black";
  canvas.style.objectFit = getComputedStyle(video).objectFit;
  canvas.getContext("2d")?.drawImage(video, 0, 0, canvas.width, canvas.height);
}

// Reconnecting the player empties the video element, so its last picture is kept aside while YouTube refuses the
// server. Nothing is copied the rest of the time.
export function useLastFrame(
  video: HTMLVideoElement | null,
  canvasRef: RefObject<HTMLCanvasElement | null>,
): void {
  const refused = useServerStatusStore((state) => state.youtube !== "ok");
  useEffect(() => {
    if (!video || !refused) return;
    let drawnAt = Number.NEGATIVE_INFINITY;
    const keep = (event?: Event) => {
      const canvas = canvasRef.current;
      const now = performance.now();
      if (!canvas || (event?.type === "timeupdate" && now - drawnAt < EVERY_MS)) return;
      drawnAt = now;
      draw(video, canvas);
    };
    keep();
    for (const name of ["timeupdate", "waiting", "pause"]) video.addEventListener(name, keep);
    return () => {
      keep();
      for (const name of ["timeupdate", "waiting", "pause"]) video.removeEventListener(name, keep);
    };
  }, [canvasRef, refused, video]);
}
