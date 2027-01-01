import { connectionSpeed } from "./connection-speed";

// The speed each size needs to start and keep playing: about one and a half times what YouTube sends for it.
const SPEED_NEEDED: ReadonlyArray<[number, number]> = [
  [2160, 25_000_000],
  [1440, 13_000_000],
  [1080, 6_500_000],
  [720, 3_500_000],
  [480, 1_800_000],
];

export function speedQuality(bytesPerSecond: number): number {
  const bits = bytesPerSecond * 8;
  return SPEED_NEEDED.find(([, needed]) => bits >= needed)?.[0] ?? 360;
}

export function automaticSabrQuality(
  screenShortSide: number,
  devicePixelRatio: number,
  saveData = false,
  effectiveType = "",
  bytesPerSecond: number | null = null,
): string {
  const constrained = saveData || effectiveType === "slow-2g" || effectiveType === "2g";
  if (constrained) return "360p";
  if (effectiveType === "3g") return "720p";
  const physicalHeight = Math.max(360, screenShortSide * Math.max(1, devicePixelRatio));
  const screenHeight =
    [2160, 1440, 1080, 720, 480, 360].find((candidate) => candidate <= physicalHeight) ?? 360;
  if (bytesPerSecond === null || bytesPerSecond <= 0) return `${screenHeight}p`;
  return `${Math.min(screenHeight, speedQuality(bytesPerSecond))}p`;
}

type NetworkInformation = {
  effectiveType?: string;
  saveData?: boolean;
};

export function resolvePreferredSabrQuality(
  defaultQuality: string | undefined,
): string | undefined {
  if (defaultQuality?.toLowerCase() !== "auto" || typeof window === "undefined") {
    return defaultQuality;
  }
  const connection = (navigator as Navigator & { connection?: NetworkInformation }).connection;
  return automaticSabrQuality(
    Math.min(window.screen.width, window.screen.height),
    window.devicePixelRatio,
    connection?.saveData,
    connection?.effectiveType,
    connectionSpeed(),
  );
}

/** The height a quality setting allows, 720 when it names none. */
export function qualityLimit(quality: string | undefined): number {
  const height = quality ? Number.parseInt(quality, 10) : 720;
  return Number.isFinite(height) ? height : 720;
}

// The server prepares the playback at the quality sent with the bootstrap. The measured speed moves in between: a player
// starting at another quality would open the video a second time.
const PREPARED_QUALITY_MS = 60_000;
const MAX_PREPARED_QUALITIES = 20;
const prepared = new Map<string, { quality: string | undefined; at: number }>();

/** The height the player starts at: sent with the bootstrap, so the server prepares that very playback. */
export function bootstrapQuality(
  videoUrl: string,
  defaultQuality: string | undefined,
  now = Date.now(),
): number {
  const quality = resolvePreferredSabrQuality(defaultQuality ?? "auto");
  prepared.delete(videoUrl);
  prepared.set(videoUrl, { quality, at: now });
  const oldest = prepared.size > MAX_PREPARED_QUALITIES ? prepared.keys().next().value : undefined;
  if (oldest !== undefined) prepared.delete(oldest);
  return qualityLimit(quality);
}

/** The quality a video starts at: the one the server prepared a moment ago when the setting is automatic. */
export function startingSabrQuality(
  videoUrl: string,
  defaultQuality: string | undefined,
  now = Date.now(),
): string | undefined {
  const kept = prepared.get(videoUrl);
  if (defaultQuality?.toLowerCase() === "auto" && kept && now - kept.at < PREPARED_QUALITY_MS)
    return kept.quality;
  return resolvePreferredSabrQuality(defaultQuality);
}
