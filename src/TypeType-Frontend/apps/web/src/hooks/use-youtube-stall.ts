import { useEffect, useState } from "react";
import { isSabrStarved } from "../lib/sabr-starvation";
import { subscribeSabrSeekTarget } from "../lib/sabr-vidstack-bridge";
import { useServerStatusStore } from "../stores/server-status-store";

const CHECK_EVERY_MS = 250;
const EVENTS = ["emptied", "loadstart", "pause", "playing", "seeking", "waiting"] as const;

// Once a stall starts while YouTube refuses the server, it lasts until the picture can move again, even though
// YouTube answers a little before that.
export function useYoutubeStall(video: HTMLVideoElement | null): boolean {
  const refused = useServerStatusStore((state) => state.youtube !== "ok");
  const [stalled, setStalled] = useState(false);

  useEffect(() => {
    if (!video || !refused) return;
    const check = () => {
      if (isSabrStarved(video)) setStalled(true);
    };
    check();
    // The engine marks its seek just after the target is announced.
    const stopSeeks = subscribeSabrSeekTarget(video, () => queueMicrotask(check));
    for (const name of EVENTS) video.addEventListener(name, check);
    return () => {
      stopSeeks();
      for (const name of EVENTS) video.removeEventListener(name, check);
    };
  }, [refused, video]);

  useEffect(() => {
    if (!stalled || !video) return;
    const timer = setInterval(() => {
      if (!isSabrStarved(video)) setStalled(false);
    }, CHECK_EVERY_MS);
    return () => clearInterval(timer);
  }, [stalled, video]);

  useEffect(() => {
    if (video) return () => setStalled(false);
  }, [video]);

  return stalled;
}
