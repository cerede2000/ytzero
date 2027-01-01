// The download speed of this browser, read from the media it already loads (video segments, proxied pictures,
// downloaded files): no request of its own. Each large response is one sample; the estimate follows them with a
// moving average and is kept between visits.
const STORAGE_KEY = "typetype-connection-speed";
const MIN_SAMPLE_BYTES = 256 * 1024;
// A faster answer counts as this long: what it proves is at least that speed.
const MIN_SAMPLE_MS = 20;
const UNMEASURED_MBPS = 10;
const WEIGHT = 0.3;
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const MEDIA_PATHS = ["/sabr/", "/proxy", "/media/", "/streams/", "/downloader/"];

type Stored = { bytesPerSecond: number; at: number };

let estimate: number | null = null;
let observer: PerformanceObserver | null = null;

function load(now: number): number | null {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null") as Stored | null;
    if (!stored || !(stored.bytesPerSecond > 0) || now - stored.at > MAX_AGE_MS) return null;
    return stored.bytesPerSecond;
  } catch {
    return null;
  }
}

function save(bytesPerSecond: number, now: number): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ bytesPerSecond, at: now }));
  } catch {}
}

export type ResourceSample = {
  name: string;
  transferSize: number;
  responseStart: number;
  responseEnd: number;
};

export function sampleSpeed(entry: ResourceSample): number | null {
  if (!MEDIA_PATHS.some((path) => entry.name.includes(path))) return null;
  const ms = entry.responseEnd - entry.responseStart;
  if (entry.transferSize < MIN_SAMPLE_BYTES) return null;
  return entry.transferSize / (Math.max(ms, MIN_SAMPLE_MS) / 1000);
}

export function recordSpeed(bytesPerSecond: number, now = Date.now()): number {
  const previous = estimate ?? load(now);
  estimate = previous === null ? bytesPerSecond : previous + WEIGHT * (bytesPerSecond - previous);
  save(estimate, now);
  return estimate;
}

// Null until this browser has loaded enough to tell: the browser's own figure below stops at 10 Mbit/s.
export function measuredSpeed(now = Date.now()): number | null {
  if (estimate === null) estimate = load(now);
  return estimate;
}

export function connectionSpeed(now = Date.now()): number | null {
  const measured = measuredSpeed(now);
  if (measured !== null) return measured;
  const { downlink, rtt } =
    (navigator as Navigator & { connection?: { downlink?: number; rtt?: number } }).connection ??
    {};
  if (typeof downlink !== "number" || downlink <= 0) return null;
  // Chrome never measures a server on the local network: it reports no delay and a made-up low speed.
  const mbps = rtt === 0 ? Math.max(downlink, UNMEASURED_MBPS) : downlink;
  return (mbps * 1_000_000) / 8;
}

export function startConnectionSpeed(): void {
  if (observer || typeof PerformanceObserver === "undefined") return;
  observer = new PerformanceObserver((list) => {
    for (const entry of list.getEntries() as PerformanceResourceTiming[]) {
      const speed = sampleSpeed(entry);
      if (speed !== null) recordSpeed(speed);
    }
  });
  try {
    observer.observe({ type: "resource", buffered: true });
  } catch {
    observer = null;
  }
}

export function resetConnectionSpeed(): void {
  estimate = null;
}
