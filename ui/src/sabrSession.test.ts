import { describe, expect, test } from "bun:test";
import type { SabrEngine } from "./sabrEngine";
import { trackCreatedSessions } from "./sabrEngine";
import type { SabrOptions } from "./sabrFormats";
import { deferSabrSession, SABR_START_DEADLINE_MS, type SabrResume } from "./sabrDeferred";
import { createSabrSession, type SabrMedia, type SabrSession, type SabrSessionEnvironment, type SabrView } from "./sabrSession";

class FakeVideo extends EventTarget {
  currentTime = 0;
  paused = true;
  ended = false;
  seeking = false;
  readyState = 0;
  buffered = { length: 0, start: () => 0, end: () => 0 };
  attributes = new Map<string, string>();
  getAttribute(name: string) { return this.attributes.get(name) ?? null; }
  setAttribute(name: string, value: string) { this.attributes.set(name, value); }
  removeAttribute(name: string) { this.attributes.delete(name); }
  play() { this.paused = false; this.dispatchEvent(new Event("play")); }
  pause() { this.paused = true; this.dispatchEvent(new Event("pause")); }
}

function deferred() {
  let resolve!: () => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<void>((done, failed) => { resolve = done; reject = failed; });
  return { promise, resolve, reject };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

const OPTIONS: SabrOptions = {
  videoId: "abc", title: "t", durationMs: 600_000, isLive: false,
  video: [
    { itag: 137, mimeType: 'video/mp4; codecs="avc1.640028"', qualityLabel: "1080p", width: 1920, height: 1080, bitrate: 2, hdr: false },
    { itag: 136, mimeType: 'video/mp4; codecs="avc1.4d401f"', qualityLabel: "720p", width: 1280, height: 720, bitrate: 1, hdr: false },
  ],
  audio: [{ itag: 140, mimeType: 'audio/mp4; codecs="mp4a.40.2"', bitrate: 1, trackId: null, trackName: "", original: true, drc: false }],
  defaultAudioItag: 140, defaultAudioTrackId: null,
};

function harness({ autoplayRefused = false, ...environment }: Partial<SabrSessionEnvironment> & { autoplayRefused?: boolean } = {}) {
  const video = new FakeVideo();
  const load = deferred();
  const seeks: Array<ReturnType<typeof deferred> & { ms: number }> = [];
  const switches: Array<ReturnType<typeof deferred>> = [];
  let tick = () => {};
  const calls = { created: 0, destroyed: 0, optionRequests: 0, muted: 0, deleted: [] as string[], fallbacks: [] as SabrResume[], formats: [] as number[], config: null as null | { startTimeMs?: number; videoItag: number }, audioOnly: [] as boolean[] };
  let intent = false;
  let fatal = () => {};
  let deadline = () => {};
  let deadlineCancelled = false;
  let muted = false;
  let view: SabrView | null = null;
  const start = () => {
    if (!intent) return Promise.resolve();
    if (autoplayRefused && !muted) return Promise.reject(Object.assign(new Error("refused"), { name: "NotAllowedError" }));
    video.play();
    return Promise.resolve();
  };
  const engine: SabrEngine = {
    load: () => load.promise.then(() => { video.readyState = 4; if (intent && !autoplayRefused) video.play(); }),
    play: () => { intent = true; return video.readyState ? start() : Promise.resolve(); },
    pause: () => { intent = false; video.pause(); },
    seek: (ms) => { const seek = { ...deferred(), ms }; seeks.push(seek); video.pause(); return seek.promise; },
    setQuality: (quality) => { calls.formats.push(quality.videoItag); const change = deferred(); switches.push(change); video.pause(); return change.promise; },
    on: (_type, listener) => { fatal = () => listener({ type: "error", error: new Error("422"), recoveryPositionMs: 0 }); return () => {}; },
    snapshot: () => ({ sessionId: "current", state: "playing" }) as ReturnType<SabrEngine["snapshot"]>,
    destroy: () => { calls.destroyed++; video.currentTime = 0; video.readyState = 0; video.pause(); },
    isApplyingTransientMediaState: () => false,
    setAudioOnly: (on: boolean) => { calls.audioOnly.push(on); return Promise.resolve(); },
  };
  const session = createSabrSession({
    video: video as unknown as SabrMedia,
    videoId: "abc",
    endpoint: "http://host/api",
    start: { position: 30, playing: true },
    preferAv1: false,
    canPlay: () => true,
    fetchOptions: () => { calls.optionRequests++; return Promise.resolve(OPTIONS); },
    loadEngine: () => Promise.resolve((config, onSession) => {
      calls.created++;
      calls.config = config;
      video.setAttribute("crossorigin", "anonymous");
      onSession("current");
      return engine;
    }),
    deleteSession: (id) => { calls.deleted.push(id); },
    forceMute: () => { muted = true; calls.muted++; },
    onView: (next) => { view = next; },
    onBusy: () => {},
    onFallback: (resume) => { calls.fallbacks.push(resume); },
    schedule: (callback, delayMs) => {
      expect(delayMs).toBe(SABR_START_DEADLINE_MS);
      deadline = callback;
      return () => { deadlineCancelled = true; };
    },
    every: (callback) => { tick = callback; return () => { tick = () => {}; }; },
    ...environment,
  });
  return {
    session, video, calls, load, seeks, switches,
    wait: (seconds: number) => { for (let halves = 0; halves < seconds * 2; halves++) tick(); },
    fatal: () => fatal(),
    deadline: () => { if (!deadlineCancelled) deadline(); },
    view: () => view,
  };
}

async function playing(overrides: Parameters<typeof harness>[0] = {}) {
  const run = harness(overrides);
  await settle();
  run.load.resolve();
  await settle();
  return run;
}

describe("createSabrSession", () => {
  test("starts at the saved position and playing, with the default quality", async () => {
    const run = await playing();
    expect([run.calls.config?.videoItag, run.calls.config?.startTimeMs]).toEqual([137, 30_000]);
    expect(run.video.paused).toBe(false);
    run.deadline();
    expect(run.calls.fallbacks).toEqual([]);
  });

  test("falls back once on refused options, without building a player or asking again", async () => {
    const refused = Object.assign(new Error("refused"), { status: 422, code: "sabr_session_refused" });
    let requests = 0;
    const run = harness({ fetchOptions: () => { requests++; return Promise.reject(refused); } });
    await settle();
    run.deadline();
    run.session.fail();
    expect(run.calls.fallbacks).toEqual([{ position: 30, playing: true }]);
    expect(run.calls.created).toBe(0);
    expect(requests).toBe(1);
  });

  test("falls back on a live video or when nothing can be played", async () => {
    const live = harness({ fetchOptions: () => Promise.resolve({ ...OPTIONS, isLive: true }) });
    const unplayable = harness({ canPlay: () => false });
    await settle();
    expect(live.calls.fallbacks.length).toBe(1);
    expect(unplayable.calls.fallbacks.length).toBe(1);
    expect(unplayable.calls.created).toBe(0);
  });

  test("keeps position and paused state when refused during playback, and reports once", async () => {
    const run = await playing();
    run.video.currentTime = 95;
    run.video.dispatchEvent(new Event("timeupdate"));
    run.session.pause();
    run.fatal();
    run.fatal();
    expect(run.calls.fallbacks).toEqual([{ position: 95, playing: false }]);
    expect(run.calls.destroyed).toBe(1);
    expect(run.calls.deleted).toEqual(["current"]);
    expect(run.video.getAttribute("crossorigin")).toBe(null);
    expect(run.calls.created).toBe(1);
  });

  test("continues at the target of a seek the server refused, still playing", async () => {
    const run = await playing();
    run.video.currentTime = 95;
    run.session.seek(300);
    await settle();
    expect(run.video.paused).toBe(true);
    expect(run.session.time()).toBe(300);
    run.seeks[0]!.reject(new Error("422"));
    await settle();
    expect(run.calls.fallbacks).toEqual([{ position: 300, playing: true }]);
  });

  test("ignores a superseded seek", async () => {
    const run = await playing();
    run.session.seek(100);
    run.session.seek(200);
    run.seeks[0]!.reject(new DOMException("aborted", "AbortError"));
    await settle();
    expect(run.calls.fallbacks).toEqual([]);
    expect(run.session.time()).toBe(200);
  });

  test("falls back when no data arrives before the deadline", async () => {
    const run = harness();
    await settle();
    run.deadline();
    expect(run.calls.fallbacks).toEqual([{ position: 30, playing: true }]);
    expect(run.calls.deleted).toEqual(["current"]);
    run.load.resolve();
    await settle();
    expect(run.calls.fallbacks.length).toBe(1);
  });

  test("the first playable data ends the deadline", async () => {
    const run = harness();
    await settle();
    run.video.dispatchEvent(new Event("canplay"));
    run.deadline();
    expect(run.calls.fallbacks).toEqual([]);
  });

  test("keeps a pause made while loading", async () => {
    const run = harness();
    await settle();
    run.session.pause();
    run.load.resolve();
    await settle();
    expect(run.video.paused).toBe(true);
    expect(run.session.paused).toBe(true);
  });

  test("starts muted when autoplay with sound is refused", async () => {
    const run = await playing({ autoplayRefused: true });
    expect(run.calls.muted).toBe(1);
    expect(run.video.paused).toBe(false);
  });

  test("closing mid-load leaves no session and reports nothing", async () => {
    const run = harness();
    await settle();
    run.session.close();
    run.load.reject(new DOMException("aborted", "AbortError"));
    await settle();
    expect(run.calls.destroyed).toBe(1);
    expect(run.calls.deleted).toEqual(["current"]);
    expect(run.calls.fallbacks).toEqual([]);
  });

  test("closing before the options answer builds no player", async () => {
    const run = harness();
    run.session.close();
    await settle();
    expect(run.calls.created).toBe(0);
  });

  test("switches the picture when a quality is picked", async () => {
    const run = await playing();
    run.session.selectQuality(run.view()!.rows[1]!);
    expect(run.calls.formats).toEqual([136]);
    expect([run.view()?.auto, run.view()?.active?.id]).toEqual([false, "136"]);
    run.switches[0]!.resolve();
    await settle();
    run.session.selectQuality(null);
    expect(run.calls.formats).toEqual([136, 137]);
  });

  test("applies a quality picked during a seek once the seek is done", async () => {
    const run = await playing();
    run.session.seek(300);
    run.session.selectQuality(run.view()!.rows[1]!);
    expect(run.calls.formats).toEqual([]);
    run.seeks[0]!.resolve();
    await settle();
    expect(run.calls.formats).toEqual([136]);
  });

  test("sends a seek made during a quality change after it, and keeps both", async () => {
    const run = await playing();
    run.session.selectQuality(run.view()!.rows[1]!);
    run.session.seek(200);
    run.session.seek(300);
    expect(run.seeks.length).toBe(0);
    expect(run.session.time()).toBe(300);
    run.switches[0]!.resolve();
    await settle();
    expect(run.seeks.map((seek) => seek.ms)).toEqual([300_000]);
    run.seeks[0]!.resolve();
    await settle();
    expect(run.calls.formats).toEqual([136]);
    expect(run.calls.fallbacks).toEqual([]);
  });

  test("lets an abandoned quality be picked again", async () => {
    const run = await playing();
    run.session.selectQuality(run.view()!.rows[1]!);
    run.switches[0]!.reject(new DOMException("aborted", "AbortError"));
    await settle();
    expect(run.calls.formats).toEqual([136]);
    run.session.selectQuality(run.view()!.rows[1]!);
    expect(run.calls.formats).toEqual([136, 136]);
  });

  test("gives up on playback that stands still for 6 seconds while wanted", async () => {
    const run = await playing();
    run.video.currentTime = 95;
    run.wait(0.5);
    run.wait(5.5);
    expect(run.calls.fallbacks).toEqual([]);
    run.wait(0.5);
    expect(run.calls.fallbacks).toEqual([{ position: 95, playing: true }]);
  });

  test("does not count a pause, and starts over when playback advances", async () => {
    const run = await playing();
    run.session.pause();
    run.wait(60);
    run.session.play();
    for (let second = 0; second < 60; second++) {
      if (second % 5 === 0) run.video.currentTime += 1;
      run.wait(1);
    }
    expect(run.calls.fallbacks).toEqual([]);
  });

  test("gives up on a seek or a quality change that never delivers", async () => {
    const seek = await playing();
    seek.session.seek(300);
    seek.wait(16);
    expect(seek.calls.fallbacks).toEqual([{ position: 300, playing: true }]);
    const change = await playing();
    change.session.selectQuality(change.view()!.rows[1]!);
    change.wait(16);
    expect(change.calls.fallbacks.length).toBe(1);
  });
});

describe("createSabrSession recovery", () => {
  async function delivering() {
    const run = await playing();
    run.video.dispatchEvent(new Event("canplay"));
    run.video.currentTime = 95;
    run.video.dispatchEvent(new Event("timeupdate"));
    return run;
  }

  test("rebuilds the player twice at the same position, then falls back", async () => {
    const run = await delivering();
    for (const [attempt, backoff] of [1, 2].entries()) {
      run.fatal();
      await settle();
      expect(run.session.time()).toBe(95);
      run.wait(backoff - 0.5);
      await settle();
      expect(run.calls.created).toBe(attempt + 1);
      run.wait(0.5);
      await settle();
      expect([run.calls.created, run.calls.config?.startTimeMs]).toEqual([attempt + 2, 95_000]);
      run.video.currentTime = 95;
    }
    expect(run.calls.fallbacks).toEqual([]);
    expect(run.calls.deleted).toEqual(["current", "current"]);
    expect(run.video.paused).toBe(false);
    run.fatal();
    expect(run.calls.fallbacks).toEqual([{ position: 95, playing: true }]);
  });

  test("ignores what the discarded player still answers, and keeps a seek made meanwhile", async () => {
    const run = await delivering();
    run.session.seek(300);
    run.fatal();
    run.seeks[0]!.reject(new Error("422"));
    run.session.seek(400);
    await settle();
    run.wait(1);
    await settle();
    expect(run.calls.config?.startTimeMs).toBe(400_000);
    expect(run.calls.created).toBe(2);
    expect(run.calls.fallbacks).toEqual([]);
  });

  test("builds nothing once closed during the backoff", async () => {
    const run = await delivering();
    run.fatal();
    run.session.close();
    run.wait(5);
    await settle();
    expect(run.calls.created).toBe(1);
    expect(run.calls.fallbacks).toEqual([]);
  });

  test("nudges within the buffer without taking that for progress", async () => {
    const run = await delivering();
    run.video.buffered = { length: 1, start: () => 90, end: () => 120 };
    run.wait(1);
    expect(run.video.currentTime.toFixed(2)).toBe("95.10");
    run.wait(6);
    expect(run.calls.fallbacks.length).toBe(1);
  });

  test("steps over a small hole ahead", async () => {
    const run = await delivering();
    run.video.buffered = { length: 1, start: () => 95.5, end: () => 120 };
    run.wait(1);
    expect(run.video.currentTime.toFixed(2)).toBe("95.55");
  });
});

describe("deferSabrSession", () => {
  test("starts the session from what the viewer asked for while its code loaded", async () => {
    const started: SabrResume[] = [];
    const loading = deferred();
    const real = {} as SabrSession;
    let current: SabrSession | null = null;
    const waiting = deferSabrSession(
      () => loading.promise.then(() => (start: SabrResume) => { started.push(start); return real; }),
      { position: 30, playing: true },
      () => {},
      (session) => { current = session; },
    );
    waiting.pause();
    waiting.seek(80);
    loading.resolve();
    await settle();
    expect(started).toEqual([{ position: 80, playing: false }]);
    expect(current === real).toBe(true);
    waiting.close();
  });

  test("falls back once when the code cannot be loaded, and not at all once closed", async () => {
    const fallbacks: SabrResume[] = [];
    const record = (resume: SabrResume) => { fallbacks.push(resume); };
    const failing = deferSabrSession(() => Promise.reject(new Error("offline")), { position: 30, playing: true }, record, () => {});
    await settle();
    failing.fail();
    expect(fallbacks).toEqual([{ position: 30, playing: true }]);
    const closed = deferSabrSession(() => Promise.reject(new Error("offline")), { position: 0, playing: true }, record, () => {});
    closed.close();
    await settle();
    expect(fallbacks.length).toBe(1);
  });
});

describe("trackCreatedSessions", () => {
  test("reports a session even when the player gave up on the request", async () => {
    const seen: string[] = [];
    let received: AbortSignal | undefined;
    const playback = { create: (_request: unknown, signal?: AbortSignal) => { received = signal; return Promise.resolve({ sessionId: "s1" }); } };
    trackCreatedSessions({ deps: { playback } }, (id) => seen.push(id));
    const abort = new AbortController();
    abort.abort();
    await playback.create({}, abort.signal);
    expect(seen).toEqual(["s1"]);
    expect(received).toBe(undefined);
  });

  test("still finds the create call in the vendored player", async () => {
    const { PlaybackClient } = await import("../vendor/typetype-mse/src/playback-client");
    const { TypeTypeMsePlayer } = await import("@typetype/mse");
    const video = Object.assign(new FakeVideo(), { style: {}, remove() {} });
    // Other test files leave partial browser globals behind; the player must see none.
    const globals = ["window", "document"].map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)] as const);
    for (const [name] of globals) Object.defineProperty(globalThis, name, { configurable: true, writable: true, value: undefined });
    const player = new TypeTypeMsePlayer(video as unknown as HTMLVideoElement, { endpoint: "http://host/api", videoId: "abc", videoItag: 137, audioItag: 140, audioTrackId: null });
    const playback = (player as unknown as { deps: { playback: InstanceType<typeof PlaybackClient> } }).deps.playback;
    expect(playback instanceof PlaybackClient).toBe(true);
    const before = playback.create;
    trackCreatedSessions(player, () => {});
    expect(playback.create === before).toBe(false);
    player.destroy();
    for (const [name, original] of globals) {
      if (original) Object.defineProperty(globalThis, name, original);
      else Reflect.deleteProperty(globalThis, name);
    }
  });
});

describe("setAudioOnly", () => {
  test("calls engine.setAudioOnly via waitFor", async () => {
    const run = await playing();
    run.session.setAudioOnly(true);
    await settle();
    expect(run.calls.audioOnly).toEqual([true]);
  });

  test("rejects when session is closed", async () => {
    const run = await playing();
    run.session.close();
    let rejected = false;
    run.session.setAudioOnly(true).catch(() => { rejected = true; });
    await settle();
    expect(rejected).toBe(true);
  });

  test("tracks current state for recovery re-application", async () => {
    const run = await playing();
    run.session.setAudioOnly(true);
    await settle();
    expect(run.calls.audioOnly).toEqual([true]);
    run.session.setAudioOnly(false);
    await settle();
    expect(run.calls.audioOnly).toEqual([true, false]);
  });
});
