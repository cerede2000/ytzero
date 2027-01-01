import { strict as assert } from "node:assert";
import { writeSync } from "node:fs";
import { Hono } from "hono";

const SESSION = "a".repeat(36);
const NEXT = "b".repeat(36);
const seen: Array<{ method: string; path: string; headers: Headers; body: string }> = [];
let aborted = false;
let engineState = "ready";

const engine = Bun.serve({
  hostname: "127.0.0.1",
  port: 0,
  async fetch(request, server) {
    const url = new URL(request.url);
    if (url.pathname === "/api/status") return Response.json({ state: engineState, verdict: { generation: "secret" } });
    seen.push({ method: request.method, path: url.pathname + url.search, headers: request.headers, body: await request.text() });
    if (url.pathname === "/api/video") return Response.json({ error: "refused", code: "sabr_session_refused" }, { status: 422 });
    if (url.pathname.endsWith("/seek")) return Response.json({ sessionId: NEXT }, { status: 200 });
    if (url.pathname === "/api/sabr/playback/dQw4w9WgXcQ") return Response.json({ sessionId: SESSION }, { status: 202 });
    if (url.pathname.endsWith("/init")) return new Response("4567", { status: 206, headers: {
      "Content-Type": "video/mp4", "Content-Range": "bytes 4-7/16", "Accept-Ranges": "bytes", "Cache-Control": "no-store", "X-Internal": "no",
    } });
    if (url.pathname.endsWith("/segment/9")) {
      return new Response(new ReadableStream({
        start(controller) {
          controller.enqueue(new TextEncoder().encode("first"));
          request.signal.addEventListener("abort", () => { aborted = true; });
        },
        cancel() { aborted = true; },
      }), { headers: { "Content-Type": "video/mp4" } });
    }
    if (url.pathname.endsWith("/segment/10")) {
      // Reset mid-body, as the engine cuts a segment whose download from YouTube stopped.
      return new Response(new ReadableStream({
        async pull(controller) {
          controller.enqueue(new TextEncoder().encode("partial"));
          server.timeout(request, 1);
          await new Promise<never>(() => {});
        },
      }), { headers: { "Content-Type": "video/mp4" } });
    }
    if (request.method === "DELETE") return new Response(null, { status: 204 });
    return Response.json({ ok: true });
  },
});
process.env.SABR_ENGINE_PORT = String(engine.port);

const { api } = await import("../src/routes");
const { database } = await import("../src/database");
const { setSetting } = await import("../src/db");
const { createSession } = await import("../src/auth");
const { sabrSupervisor } = await import("../src/sabr/supervisor");

await setSetting("auth_method", "shared");
await database.prepare("INSERT INTO channels(channel_id,title) VALUES('sabr-channel','Sabr')").run();
await database.prepare("INSERT INTO videos(video_id,channel_id,title) VALUES('dQw4w9WgXcQ','sabr-channel','Sabr')").run();
await database.prepare("INSERT INTO users(id,name,is_child) VALUES(2,'Child',1)").run();
await database.prepare("INSERT INTO users(id,name,is_child) VALUES(3,'Other',0)").run();
const adult = await createSession(1, "profile");
const child = await createSession(2, "profile");
const other = await createSession(3, "profile");

const app = new Hono().route("/api", api);
const server = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: app.fetch });
const request = (path: string, init: { method?: string; token?: string; body?: string; headers?: Record<string, string>; signal?: AbortSignal } = {}) =>
  fetch(`http://127.0.0.1:${server.port}/api${path}`, {
    method: init.method ?? "GET",
    body: init.body,
    signal: init.signal,
    headers: { ...(init.token === "" ? {} : { Authorization: `Bearer ${init.token ?? adult}` }), ...init.headers },
  });
const options = "/videos/dQw4w9WgXcQ/sabr/options";
const create = "/sabr/playback/dQw4w9WgXcQ";

// Not enabled.
assert.deepEqual(await (await request("/sabr/status")).json(), { enabled: false, state: "off" });
assert.equal((await request(options)).status, 409);
assert.equal((await (await request(create, { method: "POST" })).json() as { code: string }).code, "sabr_unavailable");

let processes: "up" | "down" | "starting" = "down";
sabrSupervisor.enabled = () => true;
sabrSupervisor.state = () => processes;
assert.deepEqual(await (await request("/sabr/status")).json(), { enabled: true, state: "down" });
assert.equal((await request(options)).status, 409);
processes = "up";
engineState = "starting";
assert.equal((await request(options)).status, 409);
engineState = "refused";
assert.deepEqual(await (await request("/sabr/status")).json(), { enabled: true, state: "refused" });
assert.equal((await request("/sabr/status", { token: "" })).status, 401);
assert.equal(seen.length, 0);

// The engine's refusal passes through unchanged.
const refused = await request(options);
assert.equal(refused.status, 422);
assert.deepEqual(await refused.json(), { error: "refused", code: "sabr_session_refused" });
assert.equal(seen.pop()!.path, "/api/video?id=dQw4w9WgXcQ");

// The access rules of direct playback.
for (const path of [options, create]) {
  const method = path === create ? "POST" : "GET";
  assert.equal((await request(path, { method, token: child })).status, 403);
  assert.equal((await request(path.replace("dQw4w9WgXcQ", "unknownvid0"), { method })).status, 404);
}
for (const patch of ["live_status='live'", "live_status='upcoming'", "members_only=1", "is_private=1", "is_unavailable=1"]) {
  await database.exec(`UPDATE videos SET ${patch} WHERE video_id='dQw4w9WgXcQ'`);
  assert.equal((await request(options)).status, 409);
  assert.equal((await request(create, { method: "POST" })).status, 409);
  await database.prepare("UPDATE videos SET live_status='none',members_only=0,is_private=0,is_unavailable=0").run();
}
assert.equal(seen.length, 0);

// Create binds the session to the profile.
const created = await request(`${create}?videoItag=137&evil=1`, { method: "POST" });
assert.equal(created.status, 202);
assert.deepEqual(await created.json(), { sessionId: SESSION });
assert.equal(seen.pop()!.path, "/api/sabr/playback/dQw4w9WgXcQ?videoItag=137");

const media = await request(`/sabr/playback/${SESSION}/140/init?generation=0`, {
  headers: { Range: "bytes=4-7", Cookie: "ytzero_profile=1", "X-Other": "no" },
});
assert.equal(media.status, 206);
assert.equal(media.headers.get("content-range"), "bytes 4-7/16");
assert.equal(media.headers.get("content-length"), "4");
assert.equal(media.headers.get("accept-ranges"), "bytes");
assert.equal(media.headers.get("x-internal"), null);
assert.equal(await media.text(), "4567");
const forwarded = seen.pop()!;
assert.equal(forwarded.headers.get("range"), "bytes=4-7");
assert.equal(forwarded.headers.get("authorization"), null);
assert.equal(forwarded.headers.get("cookie"), null);
assert.equal(forwarded.headers.get("x-other"), null);

const window = await request(`/sabr/playback/${SESSION}/window`, { method: "POST", body: '{"generation":0}', headers: { "Content-Type": "application/json" } });
assert.equal(window.status, 200);
assert.equal(seen.pop()!.body, '{"generation":0}');
assert.equal((await request(`/sabr/playback/${SESSION}/window`, { method: "POST", body: "x".repeat(300_000) })).status, 413);
assert.equal(seen.length, 0);

// Another profile, a child and anything outside the allowlist.
for (const token of [other, child]) {
  const status = token === child ? 403 : 404;
  assert.equal((await request(`/sabr/playback/${SESSION}/state`, { token })).status, status);
  assert.equal((await request(`/sabr/playback/${SESSION}/140/init`, { token })).status, status);
  assert.equal((await request(`/sabr/playback/${SESSION}`, { method: "DELETE", token })).status, status);
}
for (const path of [
  `/sabr/playback/${SESSION}/..%2F..%2Fstatus`,
  `/sabr/playback/${SESSION}/140/segment/..%2F1`,
  `/sabr/playback/${SESSION}/manifest`,
  `/sabr/playback/${SESSION}/140/segment/-1`,
  `/sabr/playback/${"c".repeat(36)}/state`,
  "/sabr/playback/healthz",
]) assert.equal((await request(path)).status, 404, path);
assert.equal((await request(`/sabr/playback/${SESSION}/state`, { method: "PUT" })).status, 404);
assert.equal(seen.length, 0);

// A seek may move to a new session, which belongs to the same profile.
assert.equal((await request(`/sabr/playback/${SESSION}/seek?playerTimeMs=5000`, { method: "POST" })).status, 200);
assert.equal((await request(`/sabr/playback/${NEXT}/state`)).status, 200);
assert.equal((await request(`/sabr/playback/${NEXT}/state`, { token: other })).status, 404);

// The body streams as it arrives, and a client that leaves reaches the engine.
const controller = new AbortController();
const stream = await request(`/sabr/playback/${SESSION}/140/segment/9`, { signal: controller.signal });
const first = await stream.body!.getReader().read();
assert.equal(new TextDecoder().decode(first.value), "first");
controller.abort();
for (let i = 0; i < 200 && !aborted; i++) await Bun.sleep(10);
assert.equal(aborted, true);

// A segment the engine cuts short must not look complete.
await assert.rejects(request(`/sabr/playback/${SESSION}/140/segment/10`).then((response) => response.arrayBuffer()));

assert.equal((await request(`/sabr/playback/${NEXT}`, { method: "DELETE" })).status, 204);
assert.equal((await request(`/sabr/playback/${NEXT}/state`)).status, 404);

writeSync(1, "RESULT sabr routes\n");
process.exit(0);
