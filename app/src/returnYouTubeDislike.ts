import { log } from "./logger";

const RYDAPI = "https://returnyoutubedislikeapi.com";
const cache = new Map<string, { at: number; likes: number; dislikes: number; viewCount: number }>();
const TTL = 30 * 60_000; // 30 min
const SWEEP_INTERVAL = 5 * 60_000;

setInterval(() => {
  const now = Date.now();
  for (const [k, v] of cache) if (now - v.at >= TTL) cache.delete(k);
}, SWEEP_INTERVAL).unref();

export async function fetchDislikeCount(videoId: string): Promise<{ likes: number; dislikes: number; viewCount: number } | null> {
  const cached = cache.get(videoId);
  if (cached && Date.now() - cached.at < TTL) return cached;
  try {
    const res = await fetch(`${RYDAPI}/votes?videoId=${encodeURIComponent(videoId)}`, {
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return null;
    const data = await res.json() as { likes: number; dislikes: number; viewCount: number };
    const entry = { at: Date.now(), likes: data.likes, dislikes: data.dislikes, viewCount: data.viewCount };
    cache.set(videoId, entry);
    if (cache.size > 1000) cache.clear();
    return entry;
  } catch (error) {
    log.warn("ryd.fetch_failed", { videoId, error: error instanceof Error ? error.message : String(error) });
    return null;
  }
}
