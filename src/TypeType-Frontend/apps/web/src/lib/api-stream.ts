import { useAuthStore } from "../stores/auth-store";
import type { StreamResponse } from "../types/api";
import { ApiError, request } from "./api";
import { recordClientEvent } from "./client-debug-log";
import { sanitizeVideoContext } from "./debug-sanitize";
import { takeEarlyStreamResponse } from "./early-stream-response";
import { beginPlaybackTrace } from "./playback-trace";
import { requestWithSession } from "./session-request";
import { type BootstrapStart, sabrBootstrapEndpoint, streamEndpoint } from "./stream-request";

type StreamFetchMode = "anonymous_first" | "authenticated_first";

function streamInit(signal?: AbortSignal): RequestInit {
  return { cache: "no-store", signal };
}

export async function fetchStream(
  url: string,
  mode: StreamFetchMode = "anonymous_first",
  signal?: AbortSignal,
  knownLive = false,
  preview = false,
): Promise<StreamResponse> {
  const endpoint = streamEndpoint(url, knownLive, preview);
  return fetchStreamEndpoint(url, endpoint, mode, signal);
}

export async function fetchSabrBootstrap(
  url: string,
  mode: StreamFetchMode = "anonymous_first",
  signal?: AbortSignal,
  quality?: number,
  start?: BootstrapStart,
): Promise<StreamResponse> {
  const endpoint = sabrBootstrapEndpoint(url, quality, start);
  if (!endpoint) throw new Error("SABR bootstrap is only available for YouTube");
  return fetchStreamEndpoint(url, endpoint, mode, signal);
}

async function fetchStreamEndpoint(
  url: string,
  endpoint: string,
  mode: StreamFetchMode,
  signal?: AbortSignal,
): Promise<StreamResponse> {
  beginPlaybackTrace(url, "stream_resolve");
  const token = useAuthStore.getState().token;
  const video = sanitizeVideoContext(url) ?? "unknown";
  if (token && mode === "authenticated_first") {
    recordClientEvent("stream.fetch_start", { authed: true, video });
    try {
      const result = await requestWithSession<StreamResponse>(endpoint, streamInit(signal));
      recordClientEvent("stream.fetch_success", {
        authed: true,
        video,
        videoStreams: result.videoOnlyStreams?.length ?? 0,
        audioStreams: result.audioStreams?.length ?? 0,
      });
      return result;
    } catch (error) {
      logStreamFailure("stream.fetch_failed_authenticated", error, video);
      throw error;
    }
  }
  recordClientEvent("stream.fetch_start", { authed: false, video });
  try {
    const result = await request<StreamResponse>(
      endpoint,
      streamInit(signal),
      takeEarlyStreamResponse(endpoint),
    );
    recordClientEvent("stream.fetch_success", { authed: false, video, hasHls: !!result.hlsUrl });
    return result;
  } catch (error) {
    logStreamFailure("stream.fetch_failed_anonymous", error, video);
    if (!token || !(error instanceof ApiError)) {
      throw error;
    }
    recordClientEvent("stream.fetch_authenticated_fallback", { status: error.status, video });
    let result: StreamResponse;
    try {
      result = await requestWithSession<StreamResponse>(endpoint, streamInit(signal));
    } catch (authError) {
      logStreamFailure("stream.fetch_failed_authenticated", authError, video);
      throw authError;
    }
    recordClientEvent("stream.fetch_success", { authed: true, video, hasHls: !!result.hlsUrl });
    return result;
  }
}

function logStreamFailure(event: string, error: unknown, video: string): void {
  if (error instanceof ApiError) {
    recordClientEvent(event, {
      video,
      status: error.status,
      code: error.code,
      requestId: error.requestId,
      message: error.message.slice(0, 200),
    });
    return;
  }
  recordClientEvent(event, {
    video,
    message: error instanceof Error ? error.message.slice(0, 200) : String(error).slice(0, 200),
  });
}
