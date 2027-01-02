import type { HlsConfig } from "hls.js";

/** Ride out a short outage: 12 retries, backing off from 1 to 4 seconds. */
const OUTAGE_RETRY = { maxNumRetry: 12, retryDelayMs: 1_000, maxRetryDelayMs: 4_000 };

export const HLS_LOAD_POLICY: Pick<HlsConfig, "fragLoadPolicy" | "playlistLoadPolicy"> = {
  fragLoadPolicy: {
    default: { maxTimeToFirstByteMs: 8_000, maxLoadTimeMs: 30_000, timeoutRetry: OUTAGE_RETRY, errorRetry: OUTAGE_RETRY },
  },
  playlistLoadPolicy: {
    default: { maxTimeToFirstByteMs: 8_000, maxLoadTimeMs: 15_000, timeoutRetry: OUTAGE_RETRY, errorRetry: OUTAGE_RETRY },
  },
};
