import type { DirectAudioTrack, DirectQuality } from "./playerQuality";
import { SABR_START_DEADLINE_MS, type SabrResume } from "./sabrDeferred";
import type { SabrEngine, SabrEngineFactory } from "./sabrEngine";
import { buildSabrMenu, type SabrMenu, type SabrOptions } from "./sabrFormats";

/** What the gear menu shows for this session. */
export interface SabrView {
  rows: DirectQuality[];
  active: DirectQuality | null;
  /** The viewer has not picked a row. */
  auto: boolean;
  autoQuality: DirectQuality | null;
  preferAv1: boolean;
  canChooseCodec: boolean;
  audioTracks: DirectAudioTrack[];
  selectedAudio: string | null;
}

export type SabrMedia = Pick<
  HTMLVideoElement,
  | "addEventListener" | "removeEventListener" | "getAttribute" | "setAttribute" | "removeAttribute"
  | "buffered" | "currentTime" | "ended" | "paused" | "readyState" | "seeking"
>;

export interface SabrSessionEnvironment {
  video: SabrMedia;
  videoId: string;
  endpoint: string;
  start: SabrResume;
  maxQuality?: string;
  preferAv1: boolean;
  canPlay: (mimeType: string) => boolean;
  fetchOptions: (signal: AbortSignal) => Promise<SabrOptions>;
  loadEngine: () => Promise<SabrEngineFactory>;
  deleteSession: (sessionId: string) => void;
  /** Autoplay with sound was refused. */
  forceMute: () => void;
  onView: (view: SabrView) => void;
  /** A seek or a format switch is waiting for media, or no longer is. */
  onBusy: (busy: boolean) => void;
  /** Called at most once; the session is already torn down. */
  onFallback: (resume: SabrResume) => void;
  schedule?: (callback: () => void, delayMs: number) => () => void;
  every?: (callback: () => void, delayMs: number) => () => void;
}

export type SabrSession = ReturnType<typeof createSabrSession>;

function isAbort(error: unknown): boolean {
  return (error as { name?: unknown } | null)?.name === "AbortError";
}

/** Playback that is wanted and stands still this long, seeks and switches included, goes to the direct stream. */
export const SABR_STALL_LIMIT_MS = 6_000;
const STALL_TICK_MS = 500;
/** A hole in the buffer narrower than this is stepped over. */
const MAX_GAP_SECONDS = 1;
const NUDGE_SECONDS = 0.1;
/** The player is rebuilt this many times before SABR is given up; stable playback earns them back. */
const MAX_RECOVERIES = 2;
const RECOVERY_BACKOFF_MS = 1_000;
const RECOVERY_RESET_MS = 30_000;

function repeat(callback: () => void, delayMs: number): () => void {
  const timer = setInterval(callback, delayMs);
  return () => clearInterval(timer);
}

function scheduleTimeout(callback: () => void, delayMs: number): () => void {
  const timer = setTimeout(callback, delayMs);
  return () => clearTimeout(timer);
}

/**
 * One SABR playback on one element, from the options request to its end. A
 * player that fails after it has delivered media is rebuilt a limited number of
 * times. Any other refusal, fatal error or missed start deadline ends it and
 * reports where the direct stream has to continue.
 */
export function createSabrSession(env: SabrSessionEnvironment) {
  const { video } = env;
  const abort = new AbortController();
  const sessions = new Set<string>();
  const crossOrigin = video.getAttribute("crossorigin");
  let phase: "starting" | "ready" | "done" = "starting";
  let engine: SabrEngine | null = null;
  let offError = () => {};
  let intent = env.start.playing;
  let position = env.start.position;
  // A seek target the element has not reached yet.
  let pending: number | null = null;
  let seekSerial = 0;
  let busy = 0;
  // A seek and a format switch are never sent together: the player would drop one of them.
  let seeking = 0;
  let switching = false;
  let queuedSeek: number | null = null;
  let hasData = false;
  // Counted in ticks, so that a machine waking up from sleep is not a stall.
  let stalledMs = 0;
  let lastTime = 0;
  let recoveryCount = 0;
  let lastRecoveryAt = 0;
  // Bumped when a player is discarded: whatever it still answers is ignored.
  let generation = 0;
  // Counted down by the stall watch, so that closing the session cancels it too.
  let backoff: { leftMs: number; done: () => void } | null = null;
  let currentAudioOnly = false;
  let options: SabrOptions | null = null;
  let menu: SabrMenu | null = null;
  let preferAv1 = env.preferAv1;
  const choice: { resolution: number | null; audio: string | null } = { resolution: null, audio: null };
  let applied = "";

  const time = () => pending ?? (video.readyState > 0 && video.currentTime > 0 ? video.currentTime : position);

  const onPlay = () => { if (phase === "ready") intent = true; };
  // The engine pauses the element itself while it moves or switches formats; those are not the viewer's pauses.
  const onPause = () => {
    if (phase !== "ready" || busy > 0 || video.ended || video.seeking || !engine || engine.isApplyingTransientMediaState()) return;
    const { state } = engine.snapshot();
    if (state !== "seeking" && state !== "loading") intent = false;
  };
  const onEnded = () => { intent = false; };
  const onTimeUpdate = () => { if (pending === null && video.readyState > 0 && video.currentTime > 0) position = video.currentTime; };
  const onCanPlay = () => {
    hasData = true;
    if (phase === "starting") cancelDeadline();
  };
  const listeners = [["play", onPlay], ["pause", onPause], ["ended", onEnded], ["timeupdate", onTimeUpdate], ["canplay", onCanPlay]] as const;
  for (const [type, listener] of listeners) video.addEventListener(type, listener);

  const release = (sessionId: string | null | undefined) => {
    if (!sessionId) return;
    sessions.delete(sessionId);
    env.deleteSession(sessionId);
  };
  const onSession = (sessionId: string) => {
    if (phase === "done") env.deleteSession(sessionId);
    else sessions.add(sessionId);
  };

  function close(): SabrResume {
    const resume = { position: time(), playing: !video.ended && intent };
    if (phase === "done") return resume;
    phase = "done";
    cancelDeadline();
    cancelStallWatch();
    abort.abort();
    for (const [type, listener] of listeners) video.removeEventListener(type, listener);
    dropEngine();
    // The player asks for CORS on the element; the direct stream must load as it did before.
    if (crossOrigin === null) video.removeAttribute("crossorigin");
    else video.setAttribute("crossorigin", crossOrigin);
    return resume;
  }

  function dropEngine(): void {
    const old = engine;
    // Cleared first: the pause made by destroying it is not the viewer's.
    engine = null;
    offError();
    offError = () => {};
    const last = old?.snapshot().sessionId;
    old?.destroy();
    if (last) sessions.add(last);
    for (const sessionId of [...sessions]) release(sessionId);
  }

  function fail(): void {
    if (phase === "done") return;
    env.onFallback(close());
  }
  const failUnlessAborted = (error: unknown) => { if (!isAbort(error)) fail(); };
  const cancelDeadline = (env.schedule ?? scheduleTimeout)(fail, SABR_START_DEADLINE_MS);
  const cancelStallWatch = (env.every ?? repeat)(() => {
    if (backoff) {
      backoff.leftMs -= STALL_TICK_MS;
      if (backoff.leftMs > 0) return;
      const { done } = backoff;
      backoff = null;
      stalledMs = 0;
      return done();
    }
    const advanced = !video.paused && !video.seeking && video.currentTime !== lastTime;
    lastTime = video.currentTime;
    if (advanced && recoveryCount > 0 && Date.now() - lastRecoveryAt > RECOVERY_RESET_MS) recoveryCount = 0;
    // Before the first data the start deadline is the one watching.
    const watched = (phase === "ready" || hasData) && intent && !video.ended;
    stalledMs = watched && !advanced ? stalledMs + STALL_TICK_MS : 0;
    if (stalledMs >= SABR_STALL_LIMIT_MS) fail();
    else if (stalledMs > 0) unstick();
  }, STALL_TICK_MS);

  /** Standing still although nothing is being moved: step over a small hole, or nudge within the buffer. */
  function unstick(): void {
    if (!engine || phase !== "ready" || busy > 0 || video.paused || video.seeking || engine.isApplyingTransientMediaState()) return;
    const at = video.currentTime;
    for (let index = 0; index < video.buffered.length; index++) {
      const start = video.buffered.start(index);
      const end = video.buffered.end(index);
      if (at >= start && end - at > 2 * NUDGE_SECONDS) video.currentTime = at + NUDGE_SECONDS;
      else if (start > at && start - at < MAX_GAP_SECONDS) video.currentTime = start + 0.05;
      else continue;
      break;
    }
    // Our own move is not progress: the stall is still counted.
    lastTime = video.currentTime;
  }

  const activeRow = () => menu?.rows.find((row) => row.resolution === choice.resolution) ?? menu?.defaultQuality ?? null;
  const selectedAudio = () => (choice.audio ? menu?.audioByTrack.get(choice.audio) : undefined) ?? menu?.defaultAudio;
  const formats = () => {
    const row = activeRow();
    const audio = selectedAudio();
    return row && audio ? { videoItag: Number(row.id), audioItag: audio.itag, audioTrackId: audio.trackId } : null;
  };

  function publish(): void {
    if (!menu) return;
    env.onView({
      rows: menu.rows,
      active: activeRow(),
      auto: choice.resolution === null,
      autoQuality: menu.defaultQuality,
      preferAv1,
      canChooseCodec: menu.canChooseCodec,
      audioTracks: menu.audioTracks,
      selectedAudio: menu.audioTracks.length ? menu.audioTracks.find((track) => menu!.audioByTrack.get(track.id) === selectedAudio())?.id ?? null : null,
    });
  }

  // Counted as busy before the player is called, so that its own pause is not taken for the viewer's.
  function waitFor(start: () => Promise<void>, settled: () => void = () => {}): void {
    busy++;
    const owner = generation;
    start().catch((error: unknown) => {
      if (owner === generation && !isAbort(error)) engineFailed();
    }).finally(() => {
      if (owner !== generation) return;
      busy--;
      settled();
      if (busy === 0 && phase === "ready") env.onBusy(false);
    });
  }

  function applyFormats(): void {
    const next = formats();
    if (phase !== "ready" || !engine || switching || seeking > 0 || !next || JSON.stringify(next) === applied) return;
    const previous = applied;
    const attempted = JSON.stringify(next);
    applied = attempted;
    switching = true;
    env.onBusy(true);
    const owner = engine;
    waitFor(
      // A switch the player abandoned was not applied, and may be asked for again.
      () => owner.setQuality(next).catch((error: unknown) => { applied = previous; throw error; }),
      () => {
        switching = false;
        if (queuedSeek !== null) sendSeek(queuedSeek);
        else if (JSON.stringify(formats()) !== attempted) applyFormats();
      },
    );
  }

  /** Seeks may overlap each other: the player itself keeps the last one. */
  function sendSeek(target: number): void {
    const owner = engine;
    if (phase === "done" || !owner) return;
    const serial = seekSerial;
    queuedSeek = null;
    seeking++;
    waitFor(() => owner.seek(Math.round(target * 1000)), () => {
      seeking--;
      if (serial === seekSerial) {
        pending = null;
        position = target;
      }
      applyFormats();
    });
  }

  function play(): void {
    intent = true;
    engine?.play().catch(() => {});
  }

  function pause(): void {
    intent = false;
    engine?.pause();
  }

  function isBuffered(seconds: number): boolean {
    for (let index = 0; index < video.buffered.length; index++) {
      if (seconds >= video.buffered.start(index) && seconds < video.buffered.end(index)) return true;
    }
    return false;
  }

  function seek(seconds: number): void {
    if (phase === "done" || !Number.isFinite(seconds)) return;
    const end = options ? options.durationMs / 1000 - 0.5 : Infinity;
    const target = Math.max(0, Math.min(seconds, end));
    position = target;
    pending = target;
    if (!engine) return;
    seekSerial++;
    if (phase === "ready" && !isBuffered(target)) env.onBusy(true);
    if (switching) queuedSeek = target;
    else sendSeek(target);
  }

  // Autoplay refused: as on the direct stream, start muted; the first interaction gives the sound back.
  function startOrMute(): void {
    engine?.play().catch((error: unknown) => {
      if ((error as { name?: unknown } | null)?.name !== "NotAllowedError") return failUnlessAborted(error);
      env.forceMute();
      engine?.play().catch(() => { intent = false; });
    });
  }

  // Asked through a function: any await may have closed the session meanwhile.
  const closed = () => phase === "done";

  /** Builds a player at `startAt` and returns its load. */
  function startEngine(factory: SabrEngineFactory, first: NonNullable<ReturnType<typeof formats>>, startAt: number): Promise<void> {
    applied = JSON.stringify(first);
    const built = factory({ ...first, endpoint: env.endpoint, videoId: env.videoId, isLive: false, startTimeMs: Math.round(startAt * 1000) }, onSession);
    engine = built;
    offError = built.on("error", engineFailed);
    const load = built.load();
    // Before the session exists this only records that playback is wanted.
    if (intent) built.play().catch(() => {});
    return load;
  }

  function applyIntent(): void {
    if (!intent && !video.paused) engine?.pause();
    else if (intent && video.paused && !video.ended) startOrMute();
  }

  /** The player failed: rebuild it on the same element while that is worth trying, else give up. */
  function engineFailed(): void {
    if (phase !== "ready" || !engine || !hasData || recoveryCount >= MAX_RECOVERIES) return fail();
    recoveryCount++;
    lastRecoveryAt = Date.now();
    position = time();
    pending = position;
    generation++;
    busy = 0;
    seeking = 0;
    switching = false;
    queuedSeek = null;
    dropEngine();
    env.onBusy(true);
    waitFor(rebuild, applyFormats);
  }

  async function rebuild(): Promise<void> {
    const attempt = generation;
    await new Promise<void>((done) => { backoff = { leftMs: recoveryCount * RECOVERY_BACKOFF_MS, done }; });
    const factory = await env.loadEngine();
    if (closed() || attempt !== generation) return;
    // Read now: a seek made while waiting has moved the target.
    const load = startEngine(factory, formats()!, position);
    const serial = seekSerial;
    await load;
    if (closed() || attempt !== generation) return;
    if (serial === seekSerial) pending = null;
    if (currentAudioOnly && engine) await engine.setAudioOnly(true).catch(() => {});
    applyIntent();
  }

  async function run(): Promise<void> {
    const [found, factory] = await Promise.all([env.fetchOptions(abort.signal), env.loadEngine()]);
    if (closed()) return;
    menu = found.isLive ? null : buildSabrMenu(found, { preferAv1, maxQuality: env.maxQuality, canPlay: env.canPlay });
    if (!menu) return fail();
    options = found;
    publish();
    // As for a file: a saved position in the last seconds starts the video over.
    const startAt = position < found.durationMs / 1000 - 5 ? position : 0;
    position = startAt;
    pending = null;
    await startEngine(factory, formats()!, startAt);
    if (closed()) return;
    phase = "ready";
    cancelDeadline();
    applyIntent();
    // A seek made while loading is the player's to finish; formats picked meanwhile are applied now.
    applyFormats();
    if (busy === 0) env.onBusy(false);
  }

  void run().catch(fail);

  return {
    close,
    fail,
    play,
    pause,
    seek,
    time,
    /** Whether pressing play/pause should play. */
    get paused() {
      return !intent || (phase === "ready" && busy === 0 && video.paused);
    },
    selectQuality(row: DirectQuality | null) {
      choice.resolution = row?.resolution ?? null;
      publish();
      applyFormats();
    },
    selectAudio(trackId: string) {
      choice.audio = trackId;
      publish();
      applyFormats();
    },
    setPreferAv1(on: boolean) {
      preferAv1 = on;
      menu = options ? buildSabrMenu(options, { preferAv1, maxQuality: env.maxQuality, canPlay: env.canPlay }) : menu;
      publish();
      applyFormats();
    },
    setAudioOnly(audioOnly: boolean): Promise<void> {
      if (phase === "done" || !engine) return Promise.reject(new Error("no engine"));
      currentAudioOnly = audioOnly;
      waitFor(() => engine!.setAudioOnly(audioOnly));
      return Promise.resolve();
    },
  };
}
