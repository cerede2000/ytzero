import type { Context, Hono } from "hono";
import { database } from "../database";
import { isChildUser } from "../childTime";
import { sabrClient, type SabrClient, type SabrRequest } from "../sabr/client";
import { createSabrSessions } from "../sabr/sessions";
import { sabrSupervisor, type SabrSupervisor } from "../sabr/supervisor";

type ApiEnvironment = { Variables: { userId: number; sessionAdmin?: boolean; profileAdmin?: boolean } };
type VideoState = { live_status: string; members_only: number; is_private: number; is_unavailable: number };

const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;
const SESSION = "([0-9a-f]{36})";
// The engine's playback routes and nothing else.
const PLAYBACK_ROUTES = [
  { method: "POST", path: /^([A-Za-z0-9_-]{11})$/, kind: "create" },
  { method: "POST", path: new RegExp(`^${SESSION}/seek$`), kind: "seek" },
  { method: "POST", path: new RegExp(`^${SESSION}/(?:window|prefetch|segments|position)$`), kind: "session" },
  { method: "DELETE", path: new RegExp(`^${SESSION}$`), kind: "delete" },
  { method: "GET", path: new RegExp(`^${SESSION}/state$`), kind: "session" },
  { method: "GET", path: new RegExp(`^${SESSION}/\\d{1,6}/(?:init|segment/\\d{1,10})$`), kind: "media" },
] as const;
const QUERY_PARAMETERS = [
  "videoItag", "audioItag", "audioTrackId", "startTimeMs", "playerTimeMs", "audioOnly", "isLive", "generation",
];
const RESPONSE_HEADERS = [
  "content-type", "content-length", "content-range", "accept-ranges", "cache-control", "retry-after",
];
const MAX_BODY_BYTES = 256 * 1024;

export type SabrRouteDependencies = { supervisor: SabrSupervisor; client: SabrClient };

export function registerSabrRoutes(
  api: Hono<ApiEnvironment>,
  currentUserId: (context: Context<ApiEnvironment>) => number,
  { supervisor, client }: SabrRouteDependencies = { supervisor: sabrSupervisor, client: sabrClient },
): void {
  const sessions = createSabrSessions();
  const unavailable = (context: Context<ApiEnvironment>) =>
    context.json({ error: "SABR playback unavailable", code: "sabr_unavailable" }, 409);

  async function state() {
    if (!supervisor.enabled()) return "off" as const;
    const processes = supervisor.state();
    return processes === "up" ? await client.state() : processes;
  }

  async function available(): Promise<boolean> {
    const current = await state();
    return current === "ready" || current === "refused";
  }

  async function refuseVideo(context: Context<ApiEnvironment>, videoId: string): Promise<Response | null> {
    const video = await database.prepare(
      "SELECT live_status, members_only, is_private, is_unavailable FROM videos WHERE video_id = ?",
    ).get<VideoState>(videoId);
    if (!video) return context.json({ error: "not found" }, 404);
    if (video.is_private || video.is_unavailable || video.members_only || ["live", "upcoming"].includes(video.live_status)) {
      return context.json({ error: "SABR playback unavailable for this video" }, 409);
    }
    return null;
  }

  async function forward(context: Context<ApiEnvironment>, path: string, init: SabrRequest): Promise<Response> {
    const signal = context.req.raw.signal;
    let upstream: Response;
    try {
      upstream = await client.request(path, { ...init, signal });
    } catch {
      return signal.aborted ? new Response(null, { status: 499 }) : unavailable(context);
    }
    const headers = new Headers();
    for (const name of RESPONSE_HEADERS) {
      const value = upstream.headers.get(name);
      if (value !== null) headers.set(name, value);
    }
    // A body of unknown length is a segment still arriving: one cut short must not reach the player as complete.
    const body = upstream.body && !headers.has("content-length")
      ? cutOnError(upstream.body, () => reset(context))
      : upstream.body;
    return new Response(body, { status: upstream.status, headers });
  }

  api.get("/sabr/status", async (context) => {
    return context.json({ enabled: supervisor.enabled(), state: await state() });
  });

  api.get("/videos/:id/sabr/options", async (context) => {
    if (await isChildUser(currentUserId(context))) return context.json({ error: "not allowed" }, 403);
    const videoId = context.req.param("id");
    const refused = await refuseVideo(context, videoId);
    if (refused) return refused;
    if (!VIDEO_ID.test(videoId) || !await available()) return unavailable(context);
    return forward(context, `/api/video?id=${videoId}`, { timeoutMs: 25_000 });
  });

  api.get("/videos/:id/sabr/sponsorblock", async (context) => {
    const videoId = context.req.param("id");
    if (!VIDEO_ID.test(videoId) || !await available()) return unavailable(context);
    return forward(context, `/api/sponsorblock?videoId=${videoId}`, { timeoutMs: 5_000 });
  });

  api.get("/videos/:id/sabr/download/formats", async (context) => {
    if (await isChildUser(currentUserId(context))) return context.json({ error: "not allowed" }, 403);
    const videoId = context.req.param("id");
    if (!VIDEO_ID.test(videoId) || !await available()) return unavailable(context);
    return forward(context, `/api/download/formats?v=${videoId}`, { timeoutMs: 15_000 });
  });

  api.get("/videos/:id/sabr/download/video", async (context) => {
    if (await isChildUser(currentUserId(context))) return context.json({ error: "not allowed" }, 403);
    const videoId = context.req.param("id");
    if (!VIDEO_ID.test(videoId) || !await available()) return unavailable(context);
    const url = new URL(context.req.url);
    const videoItag = url.searchParams.get("videoItag") ?? "";
    const audioItag = url.searchParams.get("audioItag") ?? "";
    if (!/^\d+$/.test(videoItag) || !/^\d+$/.test(audioItag)) return context.json({ error: "invalid itag" }, 400);
    return forward(context, `/api/download/video?v=${videoId}&videoItag=${videoItag}&audioItag=${audioItag}`, { timeoutMs: 660_000 });
  });

  api.all("/sabr/playback/*", async (context) => {
    const userId = currentUserId(context);
    if (await isChildUser(userId)) return context.json({ error: "not allowed" }, 403);
    // The raw path: anything still percent-encoded matches no route.
    const url = new URL(context.req.url);
    const rest = url.pathname.split("/sabr/playback/")[1] ?? "";
    const method = context.req.method;
    const route = PLAYBACK_ROUTES.find((candidate) => candidate.method === method && candidate.path.test(rest));
    if (!route) return context.json({ error: "not found" }, 404);
    const id = route.path.exec(rest)![1]!;

    if (route.kind === "create") {
      const refused = await refuseVideo(context, id);
      if (refused) return refused;
      if (!await available()) return unavailable(context);
    } else if (!sessions.owns(id, userId)) {
      return context.json({ error: "not found" }, 404);
    }

    const headers: Record<string, string> = {};
    for (const name of ["range", "content-type"]) {
      const value = context.req.header(name);
      if (value !== undefined) headers[name] = value;
    }
    let body: Uint8Array<ArrayBuffer> | undefined;
    if (method === "POST") {
      const read = await readLimited(context.req.raw, MAX_BODY_BYTES);
      if (read === null) return context.json({ error: "request body too large" }, 413);
      body = read;
    }
    const query = new URLSearchParams();
    for (const name of QUERY_PARAMETERS) {
      const value = url.searchParams.get(name);
      if (value !== null) query.set(name, value);
    }

    const response = await forward(context, `/api/sabr/playback/${rest}${query.size ? `?${query}` : ""}`, {
      method, headers, body, timeoutMs: route.kind === "media" ? 15_000 : 30_000,
    });
    if (route.kind === "delete" && response.ok) sessions.forget(id);
    if ((route.kind !== "create" && route.kind !== "seek") || !response.ok) return response;

    // A create opens a session, and a seek that changes formats moves to a new one: both belong to this profile.
    const text = await response.text();
    try {
      const { sessionId } = JSON.parse(text) as { sessionId?: unknown };
      if (typeof sessionId === "string") sessions.bind(sessionId, userId);
    } catch {
      // Not a session answer: pass it on as it came.
    }
    response.headers.delete("content-length");
    return new Response(text, { status: response.status, headers: response.headers });
  });
}

// Bun ends a response cleanly when its source stream fails, so the connection is reset through its idle timer.
function reset(context: Context<ApiEnvironment>): boolean {
  const server = context.env as { timeout?: (request: Request, seconds: number) => void } | undefined;
  if (!server?.timeout) return false;
  server.timeout(context.req.raw, 1);
  return true;
}

function cutOnError(source: ReadableStream<Uint8Array>, cut: () => boolean): ReadableStream<Uint8Array> {
  const reader = source.getReader();
  return new ReadableStream({
    async pull(controller) {
      try {
        const { done, value } = await reader.read();
        if (done) controller.close();
        else controller.enqueue(value);
      } catch (error) {
        // Left unfinished until the reset; without a server to reset, the stream just fails.
        if (cut()) await new Promise<never>(() => {});
        controller.error(error);
      }
    },
    cancel: (reason) => reader.cancel(reason),
  });
}

async function readLimited(request: Request, limit: number): Promise<Uint8Array<ArrayBuffer> | null> {
  if (Number(request.headers.get("content-length") ?? 0) > limit) return null;
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of request.body ?? []) {
    size += chunk.byteLength;
    if (size > limit) return null;
    chunks.push(chunk);
  }
  const body = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return body;
}
