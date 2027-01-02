/** Everything of SABR playback but the player's own code, loaded only by a video that asks for it. */
import { http } from "./apiHttp";
import type { SabrResume } from "./sabrDeferred";
import { deleteSabrSession, loadSabrEngine } from "./sabrEngine";
import type { SabrOptions } from "./sabrFormats";
import { createSabrSession, type SabrSessionEnvironment } from "./sabrSession";

// Kick off the engine chunk download as soon as this module loads, so it
// runs in parallel with fetchOptions instead of waiting for it.
let engineWarm: ReturnType<typeof loadSabrEngine> | null = null;
function warmEngine(video: HTMLVideoElement) {
  if (!engineWarm) engineWarm = loadSabrEngine(video);
  return engineWarm;
}

// iOS Safari exposes only the managed variant.
function canPlay(mimeType: string): boolean {
  const source: typeof MediaSource | undefined = Reflect.get(window, "ManagedMediaSource") ?? Reflect.get(window, "MediaSource");
  return source?.isTypeSupported(mimeType) === true;
}

type BrowserEnvironment = Pick<SabrSessionEnvironment, "videoId" | "maxQuality" | "preferAv1" | "forceMute" | "onView" | "onBusy" | "onFallback">;

export function startSabrSession(video: HTMLVideoElement, environment: BrowserEnvironment, start: SabrResume, deadlineAt: number) {
  return createSabrSession({
    ...environment,
    video,
    start,
    endpoint: `${location.origin}/api`,
    canPlay,
    fetchOptions: (signal) => http<SabrOptions>(`/videos/${encodeURIComponent(environment.videoId)}/sabr/options`, { signal }, { suppressAuthenticationNavigation: true }),
    loadEngine: () => warmEngine(video),
    deleteSession: deleteSabrSession,
    // The deadline has been running since the player asked for this code.
    schedule: (callback) => {
      const timer = setTimeout(callback, Math.max(0, deadlineAt - Date.now()));
      return () => clearTimeout(timer);
    },
  });
}
