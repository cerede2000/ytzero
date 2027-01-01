import type { TypeTypeMseConfig, TypeTypeMsePlayer } from "@typetype/mse";

export type SabrEngine = Pick<
  TypeTypeMsePlayer,
  "load" | "play" | "pause" | "seek" | "setQuality" | "on" | "snapshot" | "destroy" | "isApplyingTransientMediaState"
>;

export type SabrEngineFactory = (config: TypeTypeMseConfig, onSession: (sessionId: string) => void) => SabrEngine;

type Create = (request: unknown, signal?: AbortSignal) => Promise<{ sessionId: string }>;

/**
 * Reports every server session the player opens. The player only names the
 * session once its first segments are buffered, and forgets the ones it
 * replaced, so a video left during start-up would leave one open. The create
 * call is also no longer aborted: its answer is the only place the id exists.
 */
export function trackCreatedSessions(engine: unknown, onSession: (sessionId: string) => void): void {
  const playback = (engine as { deps?: { playback?: { create?: Create } } }).deps?.playback;
  if (!playback?.create) return;
  const create = playback.create.bind(playback);
  playback.create = async (request) => {
    const response = await create(request);
    onSession(response.sessionId);
    return response;
  };
}

/** The player's code is its own chunk: nothing loads it until a video actually asks for SABR. */
export async function loadSabrEngine(video: HTMLVideoElement): Promise<SabrEngineFactory> {
  const { TypeTypeMsePlayer } = await import("@typetype/mse");
  return (config, onSession) => {
    const engine = new TypeTypeMsePlayer(video, config);
    trackCreatedSessions(engine, onSession);
    return engine;
  };
}

export function deleteSabrSession(sessionId: string): void {
  void fetch(`/api/sabr/playback/${encodeURIComponent(sessionId)}`, { method: "DELETE", keepalive: true }).catch(() => {});
}
