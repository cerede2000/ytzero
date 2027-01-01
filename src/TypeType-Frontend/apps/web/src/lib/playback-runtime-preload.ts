import { LazyPersistentWatchPlayerHost } from "../components/lazy-persistent-watch-player-host";
import { PreloadableVideoJsVideoPlayer } from "../components/lazy-videojs-video-player";
import { LazyWatchLayout } from "../components/lazy-watch-layout";
import { useAuthStore } from "../stores/auth-store";
import { detectProvider } from "./provider";
import { readSettingsCache } from "./settings-cache";
import { PreloadableDashMedia, PreloadableHlsMedia } from "./videojs-media-loaders";

const runtimes = new Map<string, Promise<unknown>>();

export function preloadPlaybackRuntime(sourceUrl: string): Promise<unknown> {
  const cacheKey = detectProvider(sourceUrl) ?? "default";
  const existing = runtimes.get(cacheKey);
  if (existing) return existing;

  const tasks: Promise<unknown>[] = [
    LazyWatchLayout.preload(),
    LazyPersistentWatchPlayerHost.preload(),
  ];
  if (readSettingsCache(useAuthStore.getState().me?.id)?.playerEngine !== "vidstack")
    tasks.push(PreloadableVideoJsVideoPlayer.preload());
  if (cacheKey === "nicovideo") tasks.push(PreloadableHlsMedia.preload());
  if (cacheKey === "bilibili") tasks.push(PreloadableDashMedia.preload());

  const runtime = Promise.all(tasks);
  runtimes.set(cacheKey, runtime);
  return runtime;
}
