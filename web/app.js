// src/TypeType-Player/src/media-source-runtime.ts
function createMediaSource(scope = globalThis) {
  const runtime = resolveMediaSourceRuntime(scope);
  if (!runtime) throw new Error("Media Source Extensions are not available");
  return { managed: runtime.managed, mediaSource: new runtime.constructor() };
}
function isMseTypeSupported(mime) {
  return isMseTypeSupportedForScope(mime, globalThis);
}
function isMseTypeSupportedForScope(mime, scope = globalThis) {
  return resolveMediaSourceRuntime(scope)?.constructor.isTypeSupported(mime) === true;
}
function resolveMediaSourceRuntime(scope) {
  if (scope.ManagedMediaSource) {
    return { constructor: scope.ManagedMediaSource, managed: true };
  }
  if (scope.MediaSource) {
    return { constructor: scope.MediaSource, managed: false };
  }
  return null;
}

// src/TypeType-Player/src/media-buffer.ts
var RANGE_TOLERANCE_SECONDS = 0.05;
var TRACK_RANGE_TOLERANCE_MS = 50;
var MIN_SEEK_BUFFER_MS = 250;
var RANGE_ENTRY_OFFSET_SECONDS = 1e-3;
function bufferedEndAtCurrentTime(video2) {
  const range = bufferedRangeAt(video2.buffered, video2.currentTime);
  return range ? Math.round(range.end * 1e3) : 0;
}
function bufferedEndAtCurrentTrackRanges(ranges, currentMs, hasVideo) {
  const kinds = hasVideo ? ["audio", "video"] : ["audio"];
  const ends = kinds.map((kind) => {
    const range = ranges.find(
      (candidate) => candidate.kind === kind && candidate.startMs <= currentMs + TRACK_RANGE_TOLERANCE_MS && candidate.endMs > currentMs - TRACK_RANGE_TOLERANCE_MS
    );
    return range?.endMs ?? null;
  });
  if (ends.some((endMs) => endMs === null)) return 0;
  const completeEnds = ends.filter((endMs) => endMs !== null);
  return Math.min(...completeEnds);
}
function canSeekWithinBufferedMedia(video2, targetMs) {
  const safeTargetMs = Math.max(0, Math.round(targetMs));
  const range = bufferedRangeAt(video2.buffered, safeTargetMs / 1e3);
  return range !== null && safeTargetMs <= range.end * 1e3 - MIN_SEEK_BUFFER_MS;
}
function canUseBufferedMediaSeek(video2, targetMs) {
  return typeof video2.webkitSupportsFullscreen !== "boolean" && canSeekWithinBufferedMedia(video2, targetMs);
}
function alignPlayheadToBufferedRange(video2) {
  const range = bufferedRangeAt(video2.buffered, video2.currentTime);
  if (!range || video2.currentTime >= range.start || range.end <= range.start) return false;
  video2.currentTime = Math.min(range.start + RANGE_ENTRY_OFFSET_SECONDS, range.end);
  return true;
}
function bufferedRangeAt(ranges, positionSeconds) {
  for (let index = 0; index < ranges.length; index += 1) {
    const start = ranges.start(index);
    const end = ranges.end(index);
    if (positionSeconds >= start - RANGE_TOLERANCE_SECONDS && positionSeconds < end + RANGE_TOLERANCE_SECONDS) {
      return { start, end };
    }
  }
  return null;
}

// src/TypeType-Player/src/media-element-observer.ts
var MediaElementPlaybackError = class extends Error {
  constructor(code) {
    super(`Media element failed with code ${code}`);
    this.code = code;
  }
  code;
};
var MediaElementObserver = class {
  constructor(args) {
    this.args = args;
  }
  args;
  start() {
    this.args.video.addEventListener("playing", this.playing);
    this.args.video.addEventListener("waiting", this.buffering);
    this.args.video.addEventListener("stalled", this.buffering);
    this.args.video.addEventListener("ended", this.ended);
    this.args.video.addEventListener("error", this.error, true);
    this.args.video.addEventListener("timeupdate", this.progress);
  }
  stop() {
    this.args.video.removeEventListener("playing", this.playing);
    this.args.video.removeEventListener("waiting", this.buffering);
    this.args.video.removeEventListener("stalled", this.buffering);
    this.args.video.removeEventListener("ended", this.ended);
    this.args.video.removeEventListener("error", this.error, true);
    this.args.video.removeEventListener("timeupdate", this.progress);
  }
  playing = () => this.args.state("playing");
  buffering = () => this.args.state("buffering");
  ended = () => this.args.state("ended");
  error = (event) => {
    const code = this.args.video.error?.code ?? 0;
    if (this.args.error(new MediaElementPlaybackError(code))) {
      event.stopImmediatePropagation();
    }
  };
  progress = () => {
    this.args.progress(Math.round(this.args.video.currentTime * 1e3));
  };
};

// src/TypeType-Player/src/buffered-seek-recovery.ts
var RECOVERY_DELAY_MS = 500;
var DECODER_RECOVERY_WINDOW_MS = 1500;
var SEEKED_STABILITY_MS = 100;
var RECOVERY_NUDGE_MS = 100;
var RANGE_END_MARGIN_MS = 100;
var MEDIA_ERR_DECODE = 3;
var BufferedSeekRecovery = class {
  constructor(schedule = (callback, delayMs) => {
    const timer = setTimeout(callback, delayMs);
    return () => clearTimeout(timer);
  }) {
    this.schedule = schedule;
  }
  schedule;
  cancelNudgeTask = null;
  cancelFallbackTimer = null;
  cancelStableTimer = null;
  decoderRecovery = null;
  media = null;
  onSeeked = null;
  pending = null;
  arm(media, targetMs, recovered, recover) {
    this.cancel();
    const completion = new Promise((resolve, reject) => {
      this.pending = {
        targetMs: Math.max(0, Math.round(targetMs)),
        recover,
        resolve,
        reject
      };
    });
    const onSeeked = () => {
      if (media.seeking) return;
      this.cancelNudgeTimer();
      this.detachSeekListener();
      this.cancelFallbackTimer?.();
      this.cancelFallbackTimer = null;
      this.cancelStableTimer = this.schedule(() => this.completeLocalSeek(), SEEKED_STABILITY_MS);
    };
    this.media = media;
    this.onSeeked = onSeeked;
    media.addEventListener("seeked", onSeeked);
    this.cancelNudgeTask = this.schedule(() => {
      this.cancelNudgeTimer();
      if (nudgeStalledBufferedSeek(media, targetMs)) recovered();
    }, RECOVERY_DELAY_MS);
    this.cancelFallbackTimer = this.schedule(() => {
      this.cancelFallbackTimer = null;
      this.startFallback(false);
    }, DECODER_RECOVERY_WINDOW_MS);
    return completion;
  }
  handleDecoderError(error) {
    if (!(error instanceof MediaElementPlaybackError) || error.code !== MEDIA_ERR_DECODE) {
      return false;
    }
    if (this.decoderRecovery) return true;
    if (!this.pending) return false;
    this.startFallback(true);
    return true;
  }
  cancel() {
    const pending = this.pending;
    this.pending = null;
    this.clearArmedSeek();
    pending?.reject(new DOMException("Operation aborted", "AbortError"));
  }
  completeLocalSeek() {
    const pending = this.pending;
    this.pending = null;
    this.clearArmedSeek();
    pending?.resolve();
  }
  startFallback(freshMediaSource) {
    const pending = this.pending;
    if (!pending || this.decoderRecovery) return;
    this.pending = null;
    this.clearArmedSeek();
    let task;
    try {
      task = pending.recover(pending.targetMs, freshMediaSource);
    } catch (recoveryError) {
      pending.reject(recoveryError);
      return;
    }
    this.decoderRecovery = task;
    void task.then(pending.resolve, pending.reject).finally(() => {
      if (this.decoderRecovery === task) this.decoderRecovery = null;
    });
  }
  clearArmedSeek() {
    this.cancelNudgeTimer();
    this.detachSeekListener();
    this.cancelFallbackTimer?.();
    this.cancelFallbackTimer = null;
    this.cancelStableTimer?.();
    this.cancelStableTimer = null;
  }
  cancelNudgeTimer() {
    this.cancelNudgeTask?.();
    this.cancelNudgeTask = null;
  }
  detachSeekListener() {
    if (this.media && this.onSeeked) {
      this.media.removeEventListener("seeked", this.onSeeked);
    }
    this.media = null;
    this.onSeeked = null;
  }
};
function nudgeStalledBufferedSeek(media, targetMs) {
  if (!media.seeking) return false;
  const safeTargetMs = Math.max(0, Math.round(targetMs));
  const range = bufferedRangeAt(media.buffered, safeTargetMs / 1e3);
  if (!range) return false;
  const nudgedMs = Math.min(
    safeTargetMs + RECOVERY_NUDGE_MS,
    Math.floor(range.end * 1e3 - RANGE_END_MARGIN_MS)
  );
  if (nudgedMs <= safeTargetMs) return false;
  media.currentTime = nudgedMs / 1e3;
  return true;
}

// src/TypeType-Player/src/media-playback.ts
async function playMedia(video2, signal) {
  if (signal?.aborted) throw abortError();
  const pending = video2.play();
  if (!signal) return pending;
  await new Promise((resolve, reject) => {
    const aborted = () => {
      video2.pause();
      void pending.then(
        () => video2.pause(),
        () => void 0
      );
      reject(abortError());
    };
    signal.addEventListener("abort", aborted, { once: true });
    void pending.then(resolve, reject).finally(() => signal.removeEventListener("abort", aborted));
  });
}
async function tryResumePlayback(video2, signal) {
  try {
    await playMedia(video2, signal);
    return true;
  } catch (error) {
    if (isPlaybackPermissionError(error)) return false;
    throw error;
  }
}
function abortError() {
  return new DOMException("Operation aborted", "AbortError");
}
function isPlaybackPermissionError(error) {
  return error instanceof Error && error.name === "NotAllowedError";
}
var NATIVE_SEEK_TIMEOUT_MS = 2e3;
async function waitForNativeSeek(video2, signal, timeoutMs = NATIVE_SEEK_TIMEOUT_MS) {
  if (!video2.seeking || typeof video2.addEventListener !== "function" || signal?.aborted) return;
  if (video2.buffered && typeof video2.currentTime === "number" && !bufferedRangeAt(video2.buffered, video2.currentTime)) {
    return;
  }
  await new Promise((resolve) => {
    const finish = () => {
      clearTimeout(timer);
      video2.removeEventListener?.("seeked", finish);
      signal?.removeEventListener("abort", finish);
      resolve();
    };
    const timer = setTimeout(finish, timeoutMs);
    video2.addEventListener?.("seeked", finish, { once: true });
    signal?.addEventListener("abort", finish, { once: true });
  });
}

// src/TypeType-Player/src/transient-media-state.ts
var TransientMediaState = class {
  constructor(video2) {
    this.video = video2;
  }
  video;
  snapshot = null;
  revision = 0;
  heldForPreroll = false;
  get active() {
    return this.snapshot !== null;
  }
  preserve() {
    this.restore();
    const revision = ++this.revision;
    this.snapshot = {
      autoplay: this.video.autoplay,
      defaultPlaybackRate: this.video.defaultPlaybackRate,
      muted: this.video.muted,
      opacity: this.video.style?.opacity ?? null,
      playbackRate: this.video.playbackRate
    };
    this.video.defaultPlaybackRate = this.snapshot.playbackRate;
    return () => {
      if (revision === this.revision) this.restore();
    };
  }
  begin() {
    const restore = this.preserve();
    this.applyPrerollOverride();
    return restore;
  }
  beginAttachment() {
    const restore = this.preserve();
    this.video.muted = true;
    if (this.video.style) this.video.style.opacity = "0";
    return restore;
  }
  holdForPreroll() {
    if (this.active) return;
    this.preserve();
    this.video.muted = true;
    if (this.video.style) this.video.style.opacity = "0";
    this.heldForPreroll = true;
  }
  releasePrerollHold() {
    if (this.heldForPreroll) this.restore();
  }
  beginPreroll(playbackRate = 16) {
    if (!this.active || this.heldForPreroll) {
      const restore = this.heldForPreroll ? this.adoptPrerollHold() : this.preserve();
      this.applyPrerollOverride(playbackRate);
      return restore;
    }
    this.applyPrerollOverride(playbackRate);
    return () => void 0;
  }
  adoptPrerollHold() {
    this.heldForPreroll = false;
    const revision = this.revision;
    return () => {
      if (revision === this.revision) this.restore();
    };
  }
  applyPrerollOverride(playbackRate = 16) {
    this.video.muted = true;
    if (this.video.style) this.video.style.opacity = "0";
    this.video.playbackRate = playbackRate;
    this.video.autoplay = true;
  }
  restore() {
    const snapshot = this.snapshot;
    if (!snapshot) return;
    this.video.defaultPlaybackRate = snapshot.defaultPlaybackRate;
    this.video.playbackRate = snapshot.playbackRate;
    this.video.muted = snapshot.muted;
    if (snapshot.opacity !== null && this.video.style) this.video.style.opacity = snapshot.opacity;
    this.video.autoplay = snapshot.autoplay;
    this.snapshot = null;
    this.heldForPreroll = false;
    this.revision += 1;
  }
};
function suspendAutoplay(video2) {
  const autoplay = video2.autoplay;
  video2.autoplay = false;
  return () => {
    video2.autoplay = autoplay;
  };
}
function observePageSuspension(restore, targets = browserLifecycleTargets()) {
  const onSuspend = () => restore();
  targets.window?.addEventListener("pagehide", onSuspend);
  targets.document?.addEventListener("freeze", onSuspend);
  return () => {
    targets.window?.removeEventListener("pagehide", onSuspend);
    targets.document?.removeEventListener("freeze", onSuspend);
  };
}
function browserLifecycleTargets() {
  return {
    ...typeof document === "undefined" ? {} : { document },
    ...typeof window === "undefined" ? {} : { window }
  };
}

// src/TypeType-Player/src/decode-preroll.ts
var TARGET_TOLERANCE_MS = 80;
var TARGET_BOUNDARY_TOLERANCE_MS = 1;
var HAVE_CURRENT_DATA = 2;
var MIN_PREROLL_TIMEOUT_MS = 5e3;
var MAX_PREROLL_TIMEOUT_MS = 15e3;
var SNAP_TIMEOUT_MS = 2e3;
var SNAP_TOLERANCE_MS = 20;
var PAUSED_SNAP_THRESHOLD_MS = 1;
var DEFAULT_PREROLL_RATE = 16;
var WEBKIT_PREROLL_RATE = 1;
var PREROLL_POLL_MS = 10;
var APPROACH_POLLS = 4;
function decodeStartMs(manifest, targetMs) {
  if (!manifest.video) return targetMs;
  const audio = manifest.audio.segments.find(
    (item) => item.startMs <= targetMs && item.startMs + item.durationMs > targetMs
  );
  const video2 = manifest.video.segments.find(
    (item) => item.startMs <= targetMs && item.startMs + item.durationMs > targetMs
  );
  if (!audio || !video2) return targetMs;
  const sharedStartMs = Math.max(audio.startMs, video2.startMs);
  return Math.abs(sharedStartMs - targetMs) <= TARGET_BOUNDARY_TOLERANCE_MS ? targetMs : sharedStartMs;
}
async function runDecodePreroll(video2, targetMs, resumePlayback, signal, requireFrame = false, transientState = new TransientMediaState(video2)) {
  ensureNotAborted(signal);
  const targetReached = video2.currentTime * 1e3 >= targetMs - TARGET_TOLERANCE_MS;
  if (targetReached && (!requireFrame || video2.readyState >= HAVE_CURRENT_DATA)) {
    const distanceMs = Math.abs(video2.currentTime * 1e3 - targetMs);
    const exact = distanceMs <= (resumePlayback ? SNAP_TOLERANCE_MS : PAUSED_SNAP_THRESHOLD_MS);
    const resumeWithinTolerance = resumePlayback && distanceMs <= TARGET_TOLERANCE_MS;
    let resumeAttempted = false;
    if (!exact && !resumeWithinTolerance) {
      resumeAttempted = await snapToTarget(
        video2,
        targetMs,
        signal,
        resumePlayback,
        resumePlayback ? SNAP_TOLERANCE_MS : PAUSED_SNAP_THRESHOLD_MS
      );
    }
    if (resumePlayback && !resumeAttempted && video2.paused) {
      await tryResumePlayback(video2, signal);
      ensureNotAborted(signal);
    }
    return;
  }
  const restoreMediaState = transientState.beginPreroll(prerollRate(video2));
  let pausedAtTarget = false;
  try {
    await waitForTarget(video2, targetMs, signal);
    const distanceMs = Math.abs(video2.currentTime * 1e3 - targetMs);
    if (!resumePlayback) {
      video2.pause();
      pausedAtTarget = true;
      ensureNotAborted(signal);
      if (distanceMs > PAUSED_SNAP_THRESHOLD_MS) {
        await snapToTarget(video2, targetMs, signal, false, PAUSED_SNAP_THRESHOLD_MS);
      }
    } else if (distanceMs > TARGET_TOLERANCE_MS) {
      video2.pause();
      ensureNotAborted(signal);
      await snapToTarget(video2, targetMs, signal, false, PAUSED_SNAP_THRESHOLD_MS);
    }
  } finally {
    restoreMediaState();
    if (!resumePlayback) {
      if (!pausedAtTarget) video2.pause();
    } else if (!signal.aborted && video2.paused) {
      await tryResumePlayback(video2, signal);
      ensureNotAborted(signal);
    }
  }
}
function prerollRate(video2) {
  const webkitVideo = video2;
  return typeof webkitVideo.webkitSupportsFullscreen === "boolean" ? WEBKIT_PREROLL_RATE : DEFAULT_PREROLL_RATE;
}
async function snapToTarget(video2, targetMs, signal, resumePlayback = false, toleranceMs = SNAP_TOLERANCE_MS) {
  ensureNotAborted(signal);
  const exact = Math.abs(video2.currentTime * 1e3 - targetMs) <= toleranceMs;
  if (exact && !video2.seeking && video2.readyState >= HAVE_CURRENT_DATA) return false;
  if (resumePlayback && !video2.paused) video2.pause();
  video2.currentTime = targetMs / 1e3;
  await new Promise((resolve, reject) => {
    const startedAt = performance.now();
    const poll = () => {
      if (signal.aborted) return reject(new DOMException("Operation aborted", "AbortError"));
      if (video2.error) return reject(new Error(video2.error.message));
      const exact2 = Math.abs(video2.currentTime * 1e3 - targetMs) <= toleranceMs;
      if (exact2 && !video2.seeking && video2.readyState >= HAVE_CURRENT_DATA) {
        return resolve();
      }
      if (performance.now() - startedAt >= SNAP_TIMEOUT_MS) return resolve();
      setTimeout(poll, 10);
    };
    poll();
  });
  let resumeAttempted = false;
  if (resumePlayback && video2.paused) {
    resumeAttempted = true;
    await tryResumePlayback(video2, signal);
    ensureNotAborted(signal);
  }
  return resumeAttempted;
}
function ensureNotAborted(signal) {
  if (signal.aborted) throw new DOMException("Operation aborted", "AbortError");
}
async function waitForTarget(video2, targetMs, signal) {
  const decodeDistanceMs = Math.max(0, targetMs - video2.currentTime * 1e3);
  const timeoutMs = Math.min(
    MAX_PREROLL_TIMEOUT_MS,
    Math.max(MIN_PREROLL_TIMEOUT_MS, decodeDistanceMs * 2)
  );
  const startedAt = performance.now();
  let playStarted = false;
  while (true) {
    ensureNotAborted(signal);
    if (video2.error) throw new Error(video2.error.message);
    alignPlayheadToBufferedRange(video2);
    const targetReached = video2.currentTime * 1e3 >= targetMs - TARGET_TOLERANCE_MS;
    const bufferedAtPlayhead = bufferedRangeAt(video2.buffered, video2.currentTime) !== null;
    if (video2.readyState < HAVE_CURRENT_DATA && !targetReached && !bufferedAtPlayhead) {
      if (performance.now() - startedAt >= timeoutMs) throw new Error("Decode preroll timed out");
      await new Promise((resolve) => setTimeout(resolve, 10));
      continue;
    }
    if (!playStarted || video2.paused && !video2.seeking) {
      await playMedia(video2, signal);
      playStarted = true;
    }
    if (video2.currentTime * 1e3 >= targetMs - TARGET_TOLERANCE_MS) return;
    slowDownNearTarget(video2, targetMs);
    if (performance.now() - startedAt >= timeoutMs) throw new Error("Decode preroll timed out");
    await new Promise((resolve) => setTimeout(resolve, PREROLL_POLL_MS));
  }
}
function slowDownNearTarget(video2, targetMs) {
  if (video2.playbackRate <= 1) return;
  const remainingMs = targetMs - video2.currentTime * 1e3;
  const rate = Math.max(1, remainingMs / (PREROLL_POLL_MS * APPROACH_POLLS));
  if (rate < video2.playbackRate) video2.playbackRate = rate;
}

// src/TypeType-Player/src/event-emitter.ts
var EventEmitter = class {
  listeners = /* @__PURE__ */ new Map();
  on(type, listener) {
    const listeners = this.listeners.get(type) ?? /* @__PURE__ */ new Set();
    listeners.add(listener);
    this.listeners.set(type, listeners);
    return () => this.off(type, listener);
  }
  off(type, listener) {
    const listeners = this.listeners.get(type);
    listeners?.delete(listener);
    if (listeners?.size === 0) this.listeners.delete(type);
  }
  emit(event) {
    this.listeners.get(event.type)?.forEach((listener) => {
      listener(event);
    });
  }
  clear() {
    this.listeners.clear();
  }
};

// src/TypeType-Player/src/request-watchdog.ts
var MEDIA_REQUEST_WATCHDOG = {
  firstByteMs: 3e4,
  idleMs: 15e3
};
var API_REQUEST_WATCHDOG = {
  firstByteMs: 6e4,
  idleMs: 15e3
};
var RequestStallError = class extends Error {
  constructor() {
    super("Request stopped making progress");
    this.name = "RequestStallError";
  }
};
var RequestWatchdog = class {
  constructor(parent, timing) {
    this.parent = parent;
    this.timing = timing;
    const abort = () => this.controller.abort(new DOMException("Operation aborted", "AbortError"));
    if (parent?.aborted) abort();
    parent?.addEventListener("abort", abort, { once: true });
    this.detachParent = () => parent?.removeEventListener("abort", abort);
    this.abortion = abortionOf(this.controller.signal);
    this.abortion.catch(() => void 0);
    this.arm(timing.firstByteMs);
  }
  parent;
  timing;
  controller = new AbortController();
  timer = null;
  stalled = false;
  detachParent;
  abortion;
  get signal() {
    return this.controller.signal;
  }
  progress() {
    if (!this.controller.signal.aborted) this.arm(this.timing.idleMs);
  }
  async run(work) {
    try {
      return await Promise.race([work, this.abortion]);
    } catch (error) {
      throw this.translate(error);
    }
  }
  dispose() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.detachParent();
  }
  translate(error) {
    if (this.parent?.aborted) return new DOMException("Operation aborted", "AbortError");
    return this.stalled ? new RequestStallError() : error;
  }
  arm(delayMs) {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.stalled = true;
      this.controller.abort(new RequestStallError());
    }, delayMs);
  }
};
function abortionOf(signal) {
  return new Promise((_, reject) => {
    if (signal.aborted) reject(signal.reason);
    signal.addEventListener("abort", () => reject(signal.reason), { once: true });
  });
}
async function readWatchedBody(response, watchdog) {
  const body = response.body;
  if (!body) return watchdog.run(response.arrayBuffer());
  const reader = body.getReader();
  const chunks = [];
  let length = 0;
  try {
    while (true) {
      const chunk = await watchdog.run(reader.read());
      if (chunk.done) break;
      watchdog.progress();
      chunks.push(chunk.value);
      length += chunk.value.byteLength;
    }
  } catch (error) {
    void reader.cancel().catch(() => void 0);
    throw error;
  }
  return concatChunks(chunks, length);
}
async function streamWatchedBody(response, watchdog, onChunk) {
  const body = response.body;
  if (!body) {
    await onChunk(await watchdog.run(response.arrayBuffer()));
    return;
  }
  const reader = body.getReader();
  const waiting = [];
  let failure2 = null;
  let draining = null;
  const drain = async () => {
    try {
      while (waiting.length > 0) {
        const parts = waiting.splice(0);
        await onChunk(
          concatChunks(
            parts,
            parts.reduce((total, part) => total + part.byteLength, 0)
          )
        );
      }
    } catch (error) {
      failure2 ??= error;
    } finally {
      draining = null;
    }
  };
  try {
    while (true) {
      if (failure2) throw failure2;
      const chunk = await watchdog.run(reader.read());
      if (chunk.done) break;
      watchdog.progress();
      waiting.push(chunk.value);
      draining ??= drain();
    }
    while (draining) await draining;
    if (failure2) throw failure2;
  } catch (error) {
    void reader.cancel().catch(() => void 0);
    throw error;
  }
}
function concatChunks(chunks, length) {
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes.buffer;
}

// src/TypeType-Player/src/retry-backoff.ts
var MIN_RETRY_DELAY_MS = 250;
var MAX_RETRY_DELAY_MS = 6e4;
var BACKOFF_BASE_MS = 500;
var MAX_BACKOFF_MS = 8e3;
var JITTER_RATIO = 0.2;
var DEFAULT_RETRY_BUDGET_MS = 6e4;
function retryDelayMs(attempt, retryAfterMs, random) {
  const backoffMs = Math.min(MAX_BACKOFF_MS, BACKOFF_BASE_MS * 2 ** Math.max(0, attempt));
  const baseMs = Math.max(backoffMs, retryAfterMs ?? 0);
  const jitteredMs = baseMs + baseMs * JITTER_RATIO * random;
  return Math.round(Math.min(MAX_RETRY_DELAY_MS, Math.max(MIN_RETRY_DELAY_MS, jitteredMs)));
}
function parseRetryAfterMs(value, nowMs) {
  const trimmed = value?.trim() ?? "";
  if (trimmed.length === 0) return null;
  if (/^\d+(\.\d+)?$/.test(trimmed)) return Math.round(Number(trimmed) * 1e3);
  if (!/[a-z]/i.test(trimmed)) return null;
  const dateMs = Date.parse(trimmed);
  return Number.isFinite(dateMs) ? Math.max(0, Math.round(dateMs - nowMs)) : null;
}
var RetryBudget = class {
  constructor(timing, budgetMs = DEFAULT_RETRY_BUDGET_MS) {
    this.timing = timing;
    this.deadlineMs = timing.now() + budgetMs;
  }
  timing;
  deadlineMs;
  attempt = 0;
  async wait(retryAfterMs, signal) {
    const delayMs = retryDelayMs(this.attempt, retryAfterMs, this.timing.random());
    if (this.timing.now() + delayMs > this.deadlineMs) return false;
    this.attempt += 1;
    await this.timing.sleep(delayMs, signal);
    return true;
  }
};

// src/TypeType-Player/src/retry-timing.ts
var SYSTEM_RETRY_TIMING = {
  now: () => Date.now(),
  random: () => Math.random(),
  sleep: abortableSleep
};
function abortableSleep(delayMs, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(abortReason(signal));
      return;
    }
    const timer = setTimeout(finish, Math.max(0, delayMs));
    signal?.addEventListener("abort", abort, { once: true });
    function finish() {
      signal?.removeEventListener("abort", abort);
      resolve();
    }
    function abort() {
      clearTimeout(timer);
      reject(abortReason(signal));
    }
  });
}
function abortReason(signal) {
  const reason = signal?.reason;
  return reason instanceof DOMException && reason.name === "AbortError" ? reason : new DOMException("Operation aborted", "AbortError");
}

// src/TypeType-Player/src/http-client.ts
var TypeTypeHttpError = class extends Error {
  constructor(message, status2, retryAfterMs = null) {
    super(message);
    this.status = status2;
    this.retryAfterMs = retryAfterMs;
    this.name = "TypeTypeHttpError";
  }
  status;
  retryAfterMs;
};
var TRANSIENT_STATUSES = /* @__PURE__ */ new Set([429, 502, 503, 504]);
var HttpClient = class {
  constructor(options) {
    this.options = options;
    this.timing = options.retryTiming ?? SYSTEM_RETRY_TIMING;
    this.mediaWatchdog = options.watchdog ?? MEDIA_REQUEST_WATCHDOG;
    this.apiWatchdog = options.watchdog ?? API_REQUEST_WATCHDOG;
  }
  options;
  timing;
  mediaWatchdog;
  apiWatchdog;
  get retryTiming() {
    return this.timing;
  }
  async json(path, init) {
    const exchange = await this.fetch(path, init);
    return JSON.parse(new TextDecoder().decode(exchange.body));
  }
  /**
   * One media request. With onChunk, a 200 body goes to onChunk part by part as it arrives instead of being
   * collected, and the exchange carries an empty body.
   */
  once(url, init, onChunk) {
    return this.exchange(url, init, this.mediaWatchdog, onChunk);
  }
  absolute(path) {
    return new URL(path.replace(/^\/+/, ""), this.normalizedEndpoint()).href;
  }
  retryAfterMs(headers) {
    return parseRetryAfterMs(headers.get("retry-after"), this.timing.now());
  }
  async fetch(path, init) {
    const exchange = await this.fetchWithTransientRetry(this.absolute(path), init);
    if (exchange.status < 200 || exchange.status > 299) {
      throw new TypeTypeHttpError(
        exchange.statusText,
        exchange.status,
        this.retryAfterMs(exchange.headers)
      );
    }
    return exchange;
  }
  async fetchWithTransientRetry(url, init) {
    const budget = new RetryBudget(this.timing);
    while (true) {
      let exchange;
      try {
        exchange = await this.exchange(url, init, this.apiWatchdog);
      } catch (error) {
        if (isAbortError(error)) throw error;
        if (!await budget.wait(null, init?.signal)) throw error;
        continue;
      }
      if (!TRANSIENT_STATUSES.has(exchange.status)) return exchange;
      if (!await budget.wait(this.retryAfterMs(exchange.headers), init?.signal)) return exchange;
    }
  }
  async exchange(url, init, timing, onChunk) {
    const attemptHeaders = this.buildHeaders(init?.headers);
    const result = await this.performExchange(url, init, attemptHeaders, timing, onChunk);
    if (result.status !== 401 || !this.options.onUnauthorized || init?.signal?.aborted) {
      return result;
    }
    let shouldRetry;
    try {
      shouldRetry = await this.options.onUnauthorized(result.status, attemptHeaders);
    } catch (error) {
      if (isAbortError(error)) throw error;
      return result;
    }
    if (shouldRetry === false || init?.signal?.aborted) {
      return result;
    }
    return this.performExchange(url, init, this.buildHeaders(init?.headers), timing, onChunk);
  }
  async performExchange(url, init, headers, timing, onChunk) {
    const watchdog = new RequestWatchdog(init?.signal, timing);
    try {
      const response = await watchdog.run(
        fetch(url, { ...init, headers, cache: init?.cache ?? "no-store", signal: watchdog.signal })
      );
      watchdog.progress();
      let body;
      if (onChunk && response.status === 200) {
        await streamWatchedBody(response, watchdog, onChunk);
        body = new ArrayBuffer(0);
      } else {
        body = await readWatchedBody(response, watchdog);
      }
      return {
        status: response.status,
        statusText: response.statusText,
        headers: response.headers,
        body
      };
    } finally {
      watchdog.dispose();
    }
  }
  buildHeaders(initHeaders) {
    const headers = new Headers(this.options.headers);
    const dynamicHeaders = this.options.getHeaders?.();
    if (dynamicHeaders) {
      new Headers(dynamicHeaders).forEach((value, key) => {
        headers.set(key, value);
      });
    }
    new Headers(initHeaders).forEach((value, key) => {
      headers.set(key, value);
    });
    return headers;
  }
  normalizedEndpoint() {
    return this.options.endpoint.endsWith("/") ? this.options.endpoint : `${this.options.endpoint}/`;
  }
};
function isAbortError(error) {
  return error instanceof DOMException && error.name === "AbortError";
}

// src/TypeType-Player/src/live-edge-follower.ts
var MAX_TARGET_DRIFT_MS = 2e4;
var REJOIN_TOLERANCE_MS = 5e3;
var CATCH_UP_COOLDOWN_MS = 15e3;
var LiveEdgeFollower = class {
  constructor(enabled) {
    this.enabled = enabled;
  }
  enabled;
  initialized = false;
  following = false;
  nextCatchUpAtMs = 0;
  initialize(positionMs, live) {
    if (this.initialized || !this.enabled || live?.active !== true) return;
    this.initialized = true;
    this.following = live.atLiveEdge || this.isNearTarget(positionMs, live);
  }
  observeUserSeek(positionMs, live) {
    this.nextCatchUpAtMs = 0;
    this.following = this.enabled && live?.active === true && this.isNearTarget(positionMs, live);
  }
  nextTarget(context) {
    if (!this.following || context.live?.active !== true || context.paused || context.busy || context.nowMs < this.nextCatchUpAtMs) {
      return null;
    }
    const targetMs = liveTargetMs(context.live);
    if (targetMs - context.positionMs <= MAX_TARGET_DRIFT_MS) return null;
    this.nextCatchUpAtMs = context.nowMs + CATCH_UP_COOLDOWN_MS;
    return targetMs;
  }
  get isFollowing() {
    return this.following;
  }
  isNearTarget(positionMs, live) {
    return positionMs >= liveTargetMs(live) - REJOIN_TOLERANCE_MS;
  }
};
function liveTargetMs(live) {
  return Math.max(live.seekableStartMs, live.seekableEndMs - live.targetLatencyMs);
}

// src/TypeType-Player/src/live-media-gap.ts
var EDGE_TOLERANCE_SECONDS = 0.05;
var MIN_FUTURE_RANGE_SECONDS = 0.25;
var MAX_LIVE_GAP_SECONDS = 60.25;
var RANGE_ENTRY_OFFSET_SECONDS2 = 0.01;
function skipBufferedLiveGap(video2) {
  if (video2.paused || !Number.isFinite(video2.currentTime)) return false;
  const current2 = video2.currentTime;
  for (let index = 0; index < video2.buffered.length; index += 1) {
    const start = video2.buffered.start(index);
    const end = video2.buffered.end(index);
    if (current2 >= start - EDGE_TOLERANCE_SECONDS && current2 < end - EDGE_TOLERANCE_SECONDS) {
      return false;
    }
    const gap = start - current2;
    if (gap <= EDGE_TOLERANCE_SECONDS) continue;
    if (gap > MAX_LIVE_GAP_SECONDS) return false;
    if (end - start < MIN_FUTURE_RANGE_SECONDS) return false;
    video2.currentTime = Math.min(start + RANGE_ENTRY_OFFSET_SECONDS2, end - EDGE_TOLERANCE_SECONDS);
    return true;
  }
  return false;
}

// src/TypeType-Player/src/mode-switch-handoff.ts
var PREPARE_LEAD_MS = 600;
var PRIME_MARGIN_MS = 120;
var KEYFRAME_WAIT_MS = 2500;
var BUFFER_SAFETY_MS = 250;
var LATE_HANDOFF_TOLERANCE_MS = 60;
var PLAYHEAD_POLL_MS = 10;
var STALL_HANDOFF_MS = 60;
var HAVE_FUTURE_DATA = 3;
var MODE_SWITCH_BUFFER_MS = 1e3;
function planModeHandoff(ranges, nowMs, kinds) {
  const bufferedEndMs2 = playheadBufferedEndMs(ranges, nowMs, kinds);
  if (bufferedEndMs2 === null) return null;
  const latestMs = bufferedEndMs2 - BUFFER_SAFETY_MS;
  if (latestMs - nowMs < PRIME_MARGIN_MS * 2) return null;
  return { targetMs: Math.min(nowMs + PREPARE_LEAD_MS, latestMs), bufferedEndMs: bufferedEndMs2 };
}
function chooseHandoffMs(manifest, plan, nowMs) {
  const earliestMs = Math.max(plan.targetMs, nowMs + PRIME_MARGIN_MS);
  const latestMs = plan.bufferedEndMs - BUFFER_SAFETY_MS;
  if (earliestMs > latestMs) return nowMs;
  if (!manifest.video) return earliestMs;
  const keyframeMs = manifest.video.segments.map((segment) => segment.startMs).filter((startMs) => startMs >= earliestMs && startMs <= latestMs).filter((startMs) => startMs - earliestMs <= KEYFRAME_WAIT_MS).sort((left, right) => left - right)[0];
  return keyframeMs ?? earliestMs;
}
async function waitForPlayhead(video2, handoffMs, signal) {
  let stalledSinceMs = null;
  let lastTime = video2.currentTime;
  while (!video2.paused && !video2.ended && video2.currentTime * 1e3 < handoffMs) {
    await sleep(PLAYHEAD_POLL_MS, signal);
    const stalled = video2.readyState < HAVE_FUTURE_DATA || video2.currentTime === lastTime;
    lastTime = video2.currentTime;
    if (!stalled) {
      stalledSinceMs = null;
      continue;
    }
    stalledSinceMs ??= performance.now();
    if (performance.now() - stalledSinceMs >= STALL_HANDOFF_MS) break;
  }
  const playheadMs = Math.round(video2.currentTime * 1e3);
  if (playheadMs < handoffMs) return playheadMs;
  return playheadMs - handoffMs > LATE_HANDOFF_TOLERANCE_MS ? playheadMs : handoffMs;
}
function sessionTrackKinds(session) {
  return session.manifest.video ? ["audio", "video"] : ["audio"];
}
function firstSegmentStartMs(manifest) {
  const starts = [...manifest.audio.segments, ...manifest.video?.segments ?? []].map(
    (segment) => segment.startMs
  );
  return starts.length > 0 ? Math.min(...starts) : null;
}
function playheadBufferedEndMs(ranges, nowMs, kinds) {
  let endMs = null;
  for (const kind of kinds) {
    const range = ranges.find(
      (item) => item.kind === kind && item.startMs <= nowMs && item.endMs > nowMs
    );
    if (!range) return null;
    endMs = endMs === null ? range.endMs : Math.min(endMs, range.endMs);
  }
  return endMs;
}
function sleep(delayMs, signal) {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(new DOMException("Operation aborted", "AbortError"));
    const timer = setTimeout(done, delayMs);
    signal.addEventListener("abort", abort, { once: true });
    function done() {
      signal.removeEventListener("abort", abort);
      resolve();
    }
    function abort() {
      clearTimeout(timer);
      reject(new DOMException("Operation aborted", "AbortError"));
    }
  });
}

// src/TypeType-Player/src/playback-intent.ts
var PlaybackIntent = class {
  resume = false;
  get shouldResume() {
    return this.resume;
  }
  capture(paused, seeking) {
    if (!seeking) this.resume = !paused;
  }
  play() {
    this.resume = true;
  }
  pause() {
    this.resume = false;
  }
  async apply(video2, signal) {
    if (this.resume) {
      if (video2.paused) await tryResumePlayback(video2, signal);
    } else if (!video2.paused) {
      video2.pause();
    }
  }
};

// src/TypeType-Player/src/playback-lifecycle-observer.ts
function observePlaybackLifecycle(callbacks, targets) {
  let pictureInPicture = false;
  const cancelScheduled = /* @__PURE__ */ new Set();
  const schedule = targets.schedule ?? ((callback, delayMs) => {
    const timer = setTimeout(callback, delayMs);
    return () => clearTimeout(timer);
  });
  const hidden = () => targets.document?.visibilityState === "hidden";
  const active = () => pictureInPicture || !hidden() || targets.video.paused === false;
  const sync = () => {
    const playbackActive = active();
    callbacks.active(playbackActive);
    if (playbackActive) callbacks.wake();
  };
  const onEnterPictureInPicture = () => {
    pictureInPicture = true;
    sync();
  };
  const onLeavePictureInPicture = () => {
    pictureInPicture = false;
    sync();
  };
  const onMediaProgress = () => {
    if ((pictureInPicture || hidden()) && active()) callbacks.wake();
  };
  const wakeIfActive = () => {
    if (active()) callbacks.wake();
  };
  const settle = () => {
    for (const cancel of cancelScheduled) cancel();
    cancelScheduled.clear();
    sync();
    for (const delayMs of [120, 600]) {
      let cancel = () => void 0;
      cancel = schedule(() => {
        cancelScheduled.delete(cancel);
        sync();
      }, delayMs);
      cancelScheduled.add(cancel);
    }
  };
  targets.video.addEventListener("enterpictureinpicture", onEnterPictureInPicture);
  targets.video.addEventListener("leavepictureinpicture", onLeavePictureInPicture);
  targets.video.addEventListener("timeupdate", onMediaProgress);
  targets.video.addEventListener("play", settle);
  targets.video.addEventListener("pause", settle);
  targets.video.addEventListener("waiting", wakeIfActive);
  targets.video.addEventListener("stalled", wakeIfActive);
  targets.document?.addEventListener("visibilitychange", settle);
  targets.document?.addEventListener("resume", settle);
  targets.page?.addEventListener("pageshow", settle);
  targets.page?.addEventListener("focus", settle);
  targets.page?.addEventListener("resize", settle);
  targets.page?.addEventListener("orientationchange", settle);
  sync();
  return () => {
    targets.video.removeEventListener("enterpictureinpicture", onEnterPictureInPicture);
    targets.video.removeEventListener("leavepictureinpicture", onLeavePictureInPicture);
    targets.video.removeEventListener("timeupdate", onMediaProgress);
    targets.video.removeEventListener("play", settle);
    targets.video.removeEventListener("pause", settle);
    targets.video.removeEventListener("waiting", wakeIfActive);
    targets.video.removeEventListener("stalled", wakeIfActive);
    targets.document?.removeEventListener("visibilitychange", settle);
    targets.document?.removeEventListener("resume", settle);
    targets.page?.removeEventListener("pageshow", settle);
    targets.page?.removeEventListener("focus", settle);
    targets.page?.removeEventListener("resize", settle);
    targets.page?.removeEventListener("orientationchange", settle);
    for (const cancel of cancelScheduled) cancel();
    cancelScheduled.clear();
  };
}
function browserPlaybackLifecycleTargets(video2) {
  return {
    video: video2,
    ...typeof document === "undefined" ? {} : { document },
    ...typeof window === "undefined" ? {} : { page: window }
  };
}

// src/TypeType-Player/src/playback-window-error.ts
var PlaybackWindowTerminalError = class extends Error {
  constructor(message) {
    super(message);
    this.name = "PlaybackWindowTerminalError";
  }
};
var PlaybackWindowRecoveryError = class extends PlaybackWindowTerminalError {
  constructor(message, recoveryAction, retryVideoItags, retryAfterMs = null) {
    super(message);
    this.recoveryAction = recoveryAction;
    this.retryVideoItags = retryVideoItags;
    this.retryAfterMs = retryAfterMs;
    this.name = "PlaybackWindowRecoveryError";
  }
  recoveryAction;
  retryVideoItags;
  retryAfterMs;
};
var SegmentGenerationConflictError = class extends PlaybackWindowRecoveryError {
  constructor() {
    super("Stale SABR playback generation", "retry_fresh_session", []);
    this.name = "SegmentGenerationConflictError";
  }
};
var PlaybackWindowTimeoutError = class extends Error {
  constructor() {
    super("Playback window was not ready in time");
    this.name = "PlaybackWindowTimeoutError";
  }
};
function playbackSessionExpiredError() {
  return new PlaybackWindowRecoveryError("Playback session expired", "retry_fresh_session", []);
}
function playbackSegmentTimeoutError() {
  return new PlaybackWindowRecoveryError(
    "SABR segment was not ready in time",
    "retry_fresh_session",
    []
  );
}
function isPlaybackSessionExpiryStatus(status2) {
  return status2 === 404 || status2 === 410;
}

// src/TypeType-Player/src/buffer-policy.ts
function resolveBufferPolicy(config) {
  const live = config.isLive === true;
  return {
    bufferGoalMs: positive(config.bufferGoalMs, live ? 8e3 : 1e4),
    backBufferMs: positive(config.backBufferMs, 3e4),
    pollIntervalMs: positive(config.pollIntervalMs, live ? 250 : 500),
    manifestRefreshMs: positive(config.manifestRefreshMs, live ? 1e3 : 8e3),
    manifestPollLimit: integer(config.manifestPollLimit, 60),
    segmentPollLimit: integer(config.segmentPollLimit, 60)
  };
}
function positive(value, fallback) {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : fallback;
}
function integer(value, fallback) {
  return typeof value === "number" && Number.isInteger(value) && value > 0 ? value : fallback;
}

// src/TypeType-Player/src/append-queue.ts
var AppendQueue = class {
  constructor(sourceBuffer) {
    this.sourceBuffer = sourceBuffer;
    sourceBuffer.addEventListener("updateend", this.handleUpdateEnd);
    sourceBuffer.addEventListener("error", this.handleError);
  }
  sourceBuffer;
  queue = [];
  current = null;
  disposed = false;
  append(data) {
    if (this.disposed) return Promise.reject(new Error("Append queue is disposed"));
    return new Promise((resolve, reject) => {
      this.queue.push({
        kind: "append",
        action: () => this.sourceBuffer.appendBuffer(data),
        resolve,
        reject
      });
      this.drain();
    });
  }
  remove(startSeconds, endSeconds) {
    if (this.disposed) return Promise.reject(new Error("Append queue is disposed"));
    if (endSeconds <= startSeconds) return Promise.resolve();
    return new Promise((resolve, reject) => {
      this.queue.push({
        kind: "remove",
        action: () => this.sourceBuffer.remove(startSeconds, endSeconds),
        resolve,
        reject
      });
      this.drain();
    });
  }
  /**
   * Forgets a media segment appended only in part, once the appends before it are done, so the next append starts
   * a segment from its beginning (SourceBuffer.abort resets the parser and fires no event when idle). A seek can close
   * the media source while the part waits: its parser is gone then, and abort would throw.
   */
  resetParser() {
    if (this.disposed) return Promise.reject(new Error("Append queue is disposed"));
    return new Promise((resolve, reject) => {
      this.queue.push({ kind: "parser", action: this.abortParser, resolve, reject });
      this.drain();
    });
  }
  buffered() {
    return this.sourceBuffer.buffered;
  }
  reset() {
    const buffered = this.sourceBuffer.buffered;
    const range = buffered.length > 0 ? { start: buffered.start(0), end: buffered.end(buffered.length - 1) } : null;
    this.clear();
    return range ? this.remove(range.start, range.end) : Promise.resolve();
  }
  clear() {
    const error = new DOMException("Operation aborted", "AbortError");
    const current2 = this.current;
    current2?.reject(error);
    for (const item of this.queue.splice(0)) item.reject(error);
    this.current = null;
    if (this.sourceBuffer.updating && current2?.kind === "append") this.sourceBuffer.abort();
  }
  destroy() {
    this.disposed = true;
    const error = new DOMException("Operation aborted", "AbortError");
    const current2 = this.current;
    current2?.reject(error);
    for (const item of this.queue.splice(0)) item.reject(error);
    this.current = null;
    if (this.sourceBuffer.updating && current2?.kind === "append") this.sourceBuffer.abort();
    this.sourceBuffer.removeEventListener("updateend", this.handleUpdateEnd);
    this.sourceBuffer.removeEventListener("error", this.handleError);
  }
  handleUpdateEnd = () => {
    this.current?.resolve();
    this.current = null;
    this.drain();
  };
  handleError = () => {
    this.current?.reject(new Error("SourceBuffer append failed"));
    this.current = null;
    this.drain();
  };
  abortParser = () => {
    try {
      this.sourceBuffer.abort();
    } catch (error) {
      if (!(error instanceof DOMException) || error.name !== "InvalidStateError") throw error;
    }
  };
  drain() {
    if (this.disposed || this.current || this.sourceBuffer.updating) return;
    const item = this.queue.shift();
    if (!item) return;
    this.current = item;
    try {
      item.action();
      if (item.kind === "parser") {
        this.current = null;
        item.resolve();
        this.drain();
      }
    } catch (error) {
      item.reject(error instanceof Error ? error : new Error("SourceBuffer append failed"));
      this.current = null;
      this.drain();
    }
  }
};

// src/TypeType-Player/src/media-source-timing.ts
var TIMING_TOLERANCE_SECONDS = 1e-3;
var MediaSourceTiming = class {
  liveRange = null;
  apply(mediaSource, manifest) {
    const live = manifest.live;
    if (live?.active) {
      this.setDuration(mediaSource, Number.POSITIVE_INFINITY);
      this.setLiveRange(mediaSource, live.seekableStartMs / 1e3, live.seekableEndMs / 1e3);
      return;
    }
    this.clearLiveRange(mediaSource);
    const duration2 = manifest.durationMs > 0 ? manifest.durationMs / 1e3 : Number.NaN;
    this.setDuration(mediaSource, duration2);
  }
  reset() {
    this.liveRange = null;
  }
  setDuration(mediaSource, duration2) {
    if (Number.isFinite(duration2) && Number.isFinite(mediaSource.duration) && mediaSource.duration > duration2 + TIMING_TOLERANCE_SECONDS) {
      return;
    }
    if (sameNumber(mediaSource.duration, duration2)) return;
    mediaSource.duration = duration2;
  }
  setLiveRange(mediaSource, start, end) {
    if (sameRange(this.liveRange, start, end)) return;
    if (typeof mediaSource.setLiveSeekableRange === "function") {
      mediaSource.setLiveSeekableRange(start, end);
    }
    this.liveRange = [start, end];
  }
  clearLiveRange(mediaSource) {
    if (this.liveRange === null) return;
    if (typeof mediaSource.clearLiveSeekableRange === "function") {
      mediaSource.clearLiveSeekableRange();
    }
    this.liveRange = null;
  }
};
function sameNumber(left, right) {
  if (left === right) return true;
  if (Number.isNaN(left) && Number.isNaN(right)) return true;
  return Math.abs(left - right) <= TIMING_TOLERANCE_SECONDS;
}
function sameRange(range, start, end) {
  return range !== null && sameNumber(range[0], start) && sameNumber(range[1], end);
}

// src/TypeType-Player/src/media-source-controller.ts
var QUOTA_EVICTION_MARGIN_SECONDS = 2;
var browserMediaSourcePlatform = {
  create: () => createMediaSource(),
  createObjectUrl: (mediaSource) => URL.createObjectURL(mediaSource),
  revokeObjectUrl: (url) => URL.revokeObjectURL(url)
};
var MediaSourceController = class {
  constructor(video2, platform = browserMediaSourcePlatform) {
    this.video = video2;
    this.platform = platform;
  }
  video;
  platform;
  objectUrl = null;
  audioQueue = null;
  videoQueue = null;
  mediaSource = null;
  timing = new MediaSourceTiming();
  audioMime = null;
  videoMime = null;
  remotePlaybackPreference = null;
  freshAttachmentRequired = false;
  static supported(manifest) {
    return isMseTypeSupported(manifest.audio.mime) && (!manifest.video || isMseTypeSupported(manifest.video.mime));
  }
  async attach(manifest, keepBufferedMedia = false) {
    const mediaSource = this.freshAttachmentRequired ? null : this.reusableMediaSource();
    this.freshAttachmentRequired = false;
    if (mediaSource && this.hasCompatibleLayout(manifest)) {
      if (keepBufferedMedia) {
        this.clear();
        this.applyTiming(mediaSource, manifest);
        return;
      }
      await this.resetSourceBuffers(mediaSource, manifest);
      return;
    }
    this.detach();
    await this.attachNewMediaSource(manifest);
  }
  /** Whether media of manifest can follow what is buffered, without a new source. */
  continues(manifest) {
    return !this.freshAttachmentRequired && this.reusableMediaSource() !== null && this.hasCompatibleLayout(manifest);
  }
  requireFreshAttachment() {
    this.freshAttachmentRequired = true;
  }
  async attachNewMediaSource(manifest) {
    const { managed, mediaSource } = this.platform.create();
    this.mediaSource = mediaSource;
    this.objectUrl = this.platform.createObjectUrl(mediaSource);
    this.configureRemotePlayback(managed);
    this.video.src = this.objectUrl;
    await new Promise((resolve, reject) => {
      const sourceOpen = () => resolve();
      const sourceClose = () => reject(new DOMException("Operation aborted", "AbortError"));
      mediaSource.addEventListener("sourceopen", sourceOpen, { once: true });
      mediaSource.addEventListener("sourceclose", sourceClose, { once: true });
    });
    if (this.mediaSource !== mediaSource) throw new DOMException("Operation aborted", "AbortError");
    this.createSourceBuffers(mediaSource, manifest);
  }
  reusableMediaSource() {
    const mediaSource = this.mediaSource;
    if (mediaSource?.readyState !== "open") return null;
    if (!this.objectUrl || this.video.src !== this.objectUrl) return null;
    return mediaSource;
  }
  hasCompatibleLayout(manifest) {
    return this.audioMime === manifest.audio.mime && this.videoMime === manifest.video?.mime;
  }
  async resetSourceBuffers(mediaSource, manifest) {
    await Promise.all([this.audioQueue?.reset(), this.videoQueue?.reset()]);
    this.applyTiming(mediaSource, manifest);
  }
  createSourceBuffers(mediaSource, manifest) {
    this.applyTiming(mediaSource, manifest);
    this.audioQueue = new AppendQueue(mediaSource.addSourceBuffer(manifest.audio.mime));
    this.videoQueue = manifest.video ? new AppendQueue(mediaSource.addSourceBuffer(manifest.video.mime)) : null;
    this.audioMime = manifest.audio.mime;
    this.videoMime = manifest.video?.mime ?? null;
  }
  updateTiming(manifest) {
    const mediaSource = this.mediaSource;
    if (mediaSource?.readyState !== "open") return;
    this.applyTiming(mediaSource, manifest);
  }
  async append(kind, data) {
    const queue = kind === "audio" ? this.audioQueue : this.videoQueue;
    if (!queue) throw new Error(`${kind} SourceBuffer is not ready`);
    try {
      await queue.append(data);
      return "appended";
    } catch (error) {
      if (!isQuotaExceededError(error)) throw error;
    }
    const evictEndSeconds = Math.max(0, this.video.currentTime - QUOTA_EVICTION_MARGIN_SECONDS);
    await queue.remove(0, evictEndSeconds);
    try {
      await queue.append(data);
      return "appended";
    } catch (error) {
      if (isQuotaExceededError(error)) return "deferred";
      throw error;
    }
  }
  /** Drops what a partly appended media segment left in the parser of that track. */
  async resetParser(kind) {
    const queue = kind === "audio" ? this.audioQueue : this.videoQueue;
    await queue?.resetParser();
  }
  async trim(currentTimeMs2, backBufferMs) {
    const removeEnd = Math.max(0, currentTimeMs2 - backBufferMs) / 1e3;
    await Promise.all([
      this.audioQueue?.remove(0, removeEnd),
      this.videoQueue?.remove(0, removeEnd)
    ]);
  }
  clear() {
    this.audioQueue?.clear();
    this.videoQueue?.clear();
  }
  endOfStream() {
    const mediaSource = this.mediaSource;
    if (!mediaSource) return false;
    if (mediaSource.readyState === "ended") return true;
    if (mediaSource.readyState !== "open") return false;
    mediaSource.endOfStream();
    return true;
  }
  bufferedRanges() {
    return [
      ...this.queueRanges("audio", this.audioQueue),
      ...this.queueRanges("video", this.videoQueue)
    ];
  }
  detach() {
    const mediaSource = this.mediaSource;
    this.destroyQueues();
    const ownsMediaElement = this.objectUrl !== null && this.video.src === this.objectUrl;
    if (mediaSource?.readyState === "open") {
      for (const sourceBuffer of Array.from(mediaSource.sourceBuffers)) {
        mediaSource.removeSourceBuffer(sourceBuffer);
      }
    }
    this.mediaSource = null;
    this.timing.reset();
    if (ownsMediaElement) {
      this.video.pause();
      this.video.removeAttribute("src");
      this.video.load();
    }
    if (this.objectUrl) this.platform.revokeObjectUrl(this.objectUrl);
    this.objectUrl = null;
    this.restoreRemotePlayback();
  }
  track(kind, manifest) {
    return kind === "audio" ? manifest.audio : manifest.video;
  }
  queueRanges(kind, queue) {
    if (!queue) return [];
    const buffered = queue.buffered();
    const ranges = [];
    for (let index = 0; index < buffered.length; index += 1) {
      ranges.push({
        kind,
        startMs: Math.round(buffered.start(index) * 1e3),
        endMs: Math.round(buffered.end(index) * 1e3)
      });
    }
    return ranges;
  }
  destroyQueues() {
    this.audioQueue?.destroy();
    this.videoQueue?.destroy();
    this.audioQueue = null;
    this.videoQueue = null;
    this.audioMime = null;
    this.videoMime = null;
  }
  configureRemotePlayback(managed) {
    if (!managed || this.remotePlaybackPreference !== null) return;
    this.remotePlaybackPreference = this.video.disableRemotePlayback;
    this.video.disableRemotePlayback = true;
  }
  restoreRemotePlayback() {
    const preference = this.remotePlaybackPreference;
    if (preference === null) return;
    this.video.disableRemotePlayback = preference;
    this.remotePlaybackPreference = null;
  }
  applyTiming(mediaSource, manifest) {
    this.timing.apply(mediaSource, manifest);
  }
};
function isQuotaExceededError(error) {
  return error instanceof Error && error.name === "QuotaExceededError";
}

// src/TypeType-Player/src/playback-window.ts
function field(value, key) {
  return Reflect.get(value, key);
}
function objectField(value, key) {
  const result = field(value, key);
  return result && typeof result === "object" ? result : null;
}
function stringField(value, key) {
  const result = field(value, key);
  return typeof result === "string" && result.length > 0 ? result : null;
}
function numberField(value, key) {
  const result = field(value, key);
  return typeof result === "number" && Number.isFinite(result) ? result : null;
}
function booleanField(value, key) {
  return field(value, key) === true;
}
function parseLivePlaybackWindow(value) {
  if (!value || typeof value !== "object") return null;
  const headSequence = numberField(value, "headSequence");
  const headTimeMs = numberField(value, "headTimeMs");
  const seekableStartMs = numberField(value, "seekableStartMs");
  const seekableEndMs = numberField(value, "seekableEndMs");
  const targetLatencyMs = numberField(value, "targetLatencyMs");
  if (headSequence === null || headTimeMs === null || seekableStartMs === null || seekableEndMs === null || targetLatencyMs === null) {
    return null;
  }
  return {
    active: booleanField(value, "active"),
    postLiveDvr: booleanField(value, "postLiveDvr"),
    headSequence,
    headTimeMs,
    seekableStartMs,
    seekableEndMs,
    atLiveEdge: booleanField(value, "atLiveEdge"),
    targetLatencyMs
  };
}
function arrayField(value, key) {
  const result = field(value, key);
  return Array.isArray(result) ? result : [];
}
function recoveryActionField(value) {
  const result = field(value, "recoveryAction");
  return result === "retry_fresh_session" || result === "retry_fresh_session_lower_video_itag" ? result : null;
}
function integerArrayField(value, key) {
  return arrayField(value, key).filter(
    (item) => typeof item === "number" && Number.isInteger(item) && item > 0
  );
}
function resolveUrl(baseUrl, url) {
  return new URL(url, baseUrl).href;
}
function parseSegment(value, baseUrl) {
  if (!value || typeof value !== "object") return null;
  const url = stringField(value, "url");
  const startMs = numberField(value, "startMs");
  const durationMs2 = numberField(value, "durationMs");
  if (!url || startMs === null || durationMs2 === null) return null;
  return { url: resolveUrl(baseUrl, url), startMs, durationMs: durationMs2 };
}
function parseTrack(kind, value, baseUrl) {
  const mime = stringField(value, "mime");
  const initUrl = stringField(value, "initUrl");
  if (!mime || !initUrl) return null;
  const segments = arrayField(value, "segments").flatMap((segment) => {
    const parsed = parseSegment(segment, baseUrl);
    return parsed ? [parsed] : [];
  });
  return { kind, mime, initUrl: resolveUrl(baseUrl, initUrl), segments };
}
function parseManifest(value, baseUrl) {
  const durationMs2 = numberField(value, "durationMs") ?? 0;
  const startTimeMs = numberField(value, "startTimeMs");
  const endOfStream = booleanField(value, "endOfStream");
  const live = parseLivePlaybackWindow(field(value, "live"));
  const audioValue = objectField(value, "audio");
  const videoValue = objectField(value, "video");
  if (!audioValue) return null;
  const audio = parseTrack("audio", audioValue, baseUrl);
  const video2 = videoValue ? parseTrack("video", videoValue, baseUrl) : null;
  if (!audio || videoValue && !video2) return null;
  return {
    durationMs: durationMs2,
    endOfStream,
    ...startTimeMs === null ? {} : { startTimeMs },
    live,
    audio,
    video: video2
  };
}
function parsePlaybackWindow(value, baseUrl) {
  if (!value || typeof value !== "object") throw new Error("Invalid playback window");
  const sessionId = stringField(value, "sessionId");
  if (!sessionId) throw new Error("Invalid playback window");
  const manifestValue = objectField(value, "manifest") ?? value;
  return {
    sessionId,
    generation: numberField(value, "generation"),
    ready: booleanField(value, "ready"),
    retryAfterMs: numberField(value, "retryAfterMs"),
    terminalError: stringField(value, "terminalError"),
    recoveryAction: recoveryActionField(value),
    retryVideoItags: integerArrayField(value, "retryVideoItags"),
    status: stringField(value, "status"),
    blockedBy: stringField(value, "blockedBy"),
    bufferedEdgeMs: numberField(value, "bufferedEdgeMs"),
    startTimeMs: numberField(value, "startTimeMs"),
    live: parseLivePlaybackWindow(field(value, "live")),
    manifest: parseManifest(manifestValue, baseUrl)
  };
}

// src/TypeType-Player/src/playback-client.ts
function field2(value, key) {
  return Reflect.get(value, key);
}
function stringField2(value, key) {
  const result = field2(value, key);
  return typeof result === "string" && result.length > 0 ? result : null;
}
function numberField2(value, key) {
  const result = field2(value, key);
  return typeof result === "number" && Number.isFinite(result) ? result : null;
}
function parsePlaybackResponse(value) {
  if (!value || typeof value !== "object") throw new Error("Invalid playback response");
  const sessionId = stringField2(value, "sessionId");
  const videoId = stringField2(value, "videoId");
  if (!sessionId || !videoId) throw new Error("Invalid playback response");
  const videoItag = numberField2(value, "videoItag");
  const audioItag = numberField2(value, "audioItag");
  const hasAudioTrackId = "audioTrackId" in value;
  return {
    sessionId,
    videoId,
    ...videoItag === null ? {} : { videoItag },
    ...audioItag === null ? {} : { audioItag },
    ...hasAudioTrackId ? { audioTrackId: stringField2(value, "audioTrackId") } : {},
    generation: numberField2(value, "generation"),
    ready: field2(value, "ready") === true,
    retryAfterMs: numberField2(value, "retryAfterMs"),
    startTimeMs: numberField2(value, "startTimeMs"),
    live: parseLivePlaybackWindow(field2(value, "live"))
  };
}
var PlaybackClient = class {
  constructor(http) {
    this.http = http;
  }
  http;
  async create(request, signal) {
    const params = new URLSearchParams({
      videoItag: String(request.videoItag),
      audioItag: String(request.audioItag),
      startTimeMs: String(request.startTimeMs)
    });
    if (request.audioTrackId) params.set("audioTrackId", request.audioTrackId);
    if (request.audioOnly) params.set("audioOnly", "true");
    if (request.isLive) params.set("isLive", "true");
    const videoId = encodeURIComponent(request.videoId);
    const init = signal ? { method: "POST", signal } : { method: "POST" };
    const response = await this.http.json(`/sabr/playback/${videoId}?${params}`, init);
    return parsePlaybackResponse(response);
  }
  async seek(sessionId, positionMs, options = {}, signal) {
    const session = encodeURIComponent(sessionId);
    const params = new URLSearchParams({
      playerTimeMs: String(Math.max(0, Math.round(positionMs)))
    });
    if (options.videoItag) params.set("videoItag", String(options.videoItag));
    if (options.audioItag) params.set("audioItag", String(options.audioItag));
    if (options.audioTrackId) params.set("audioTrackId", options.audioTrackId);
    if (options.audioOnly) params.set("audioOnly", "true");
    const init = signal ? { method: "POST", signal } : { method: "POST" };
    try {
      const response = await this.http.json(`/sabr/playback/${session}/seek?${params}`, init);
      return parsePlaybackResponse(response);
    } catch (error) {
      if (error instanceof TypeTypeHttpError && isPlaybackSessionExpiryStatus(error.status)) {
        throw playbackSessionExpiredError();
      }
      throw error;
    }
  }
  async position(sessionId, request, signal) {
    return this.postWindow(sessionId, "position", request, signal);
  }
  async prefetch(sessionId, request, signal) {
    return this.postWindow(sessionId, "prefetch", request, signal);
  }
  async segments(sessionId, request, signal) {
    return this.postWindow(sessionId, "segments", request, signal);
  }
  async window(sessionId, request, signal) {
    return this.postWindow(sessionId, "window", request, signal);
  }
  async postWindow(sessionId, action, request, signal) {
    const path = `/sabr/playback/${encodeURIComponent(sessionId)}/${action}`;
    const init = {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(request)
    };
    try {
      const response = await this.http.json(path, signal ? { ...init, signal } : init);
      return parsePlaybackWindow(response, this.http.absolute(path));
    } catch (error) {
      if (error instanceof TypeTypeHttpError && isPlaybackSessionExpiryStatus(error.status)) {
        throw playbackSessionExpiredError();
      }
      throw error;
    }
  }
};

// src/TypeType-Player/src/playback-loop-task-controller.ts
var PlaybackLoopTaskController = class {
  controller = new AbortController();
  operationSignal = null;
  detachOperationAbort = null;
  stop() {
    this.controller.abort();
    this.detachOperationAbort?.();
    this.detachOperationAbort = null;
    this.operationSignal = null;
  }
  signal(operationSignal) {
    if (!this.controller.signal.aborted && this.operationSignal === operationSignal) {
      return this.controller.signal;
    }
    this.detachOperationAbort?.();
    const controller = new AbortController();
    this.controller = controller;
    this.operationSignal = operationSignal;
    if (operationSignal.aborted) {
      controller.abort();
      this.detachOperationAbort = null;
      return controller.signal;
    }
    const abort = () => controller.abort();
    operationSignal.addEventListener("abort", abort, { once: true });
    this.detachOperationAbort = () => operationSignal.removeEventListener("abort", abort);
    return controller.signal;
  }
};

// src/TypeType-Player/src/playback-rate.ts
var MIN_PLAYBACK_RATE = 0.25;
var MAX_PLAYBACK_RATE = 4;
var MAX_RATE_AWARE_BUFFER_GOAL_MS = 6e4;
var StablePlaybackRate = class {
  constructor(source) {
    this.source = source;
    this.stableRate = supportedPlaybackRate(source.playbackRate) ?? 1;
  }
  source;
  stableRate;
  current() {
    const rate = supportedPlaybackRate(this.source.playbackRate);
    if (rate !== null) this.stableRate = rate;
    return this.stableRate;
  }
};
function rateAwareBufferGoalMs(bufferGoalMs, playbackRate) {
  const rate = supportedPlaybackRate(playbackRate) ?? 1;
  const scaledGoalMs = Math.round(bufferGoalMs * Math.max(1, rate));
  return Math.min(scaledGoalMs, Math.max(bufferGoalMs, MAX_RATE_AWARE_BUFFER_GOAL_MS));
}
function refreshThresholdMs(bufferGoalMs) {
  return Math.min(bufferGoalMs, Math.max(5e3, Math.round(bufferGoalMs * 2 / 3)));
}
function supportedPlaybackRate(rate) {
  return Number.isFinite(rate) && rate >= MIN_PLAYBACK_RATE && rate <= MAX_PLAYBACK_RATE ? rate : null;
}

// src/TypeType-Player/src/player-snapshot.ts
function createSnapshot(video2, state, session) {
  return {
    state,
    sessionId: session?.response.sessionId ?? null,
    generation: session?.response.generation ?? null,
    currentTimeMs: Math.max(0, Math.round(video2.currentTime * 1e3)),
    bufferedEndMs: bufferedEndMs(video2)
  };
}
function bufferedEndMs(video2) {
  return bufferedEndAtCurrentTime(video2);
}
function currentTimeMs(video2) {
  return Math.max(0, Math.round(video2.currentTime * 1e3));
}

// src/TypeType-Player/src/playback-window-request.ts
function createPlaybackWindowRequest(args, playerTimeMs) {
  const playbackRate = args.playbackRate?.() ?? 1;
  return {
    generation: args.response.generation,
    playerTimeMs,
    videoItag: args.videoItag,
    audioItag: args.audioItag,
    audioTrackId: args.audioTrackId,
    audioOnly: args.audioOnly,
    playbackRate,
    bufferGoalMs: rateAwareBufferGoalMs(
      args.bufferGoalMs ?? args.policy.bufferGoalMs,
      playbackRate
    ),
    backBufferMs: args.policy.backBufferMs,
    bufferedRanges: args.media.bufferedRanges().map((range) => ({
      itag: range.kind === "audio" ? args.audioItag : args.videoItag,
      startMs: range.startMs,
      endMs: range.endMs
    }))
  };
}

// src/TypeType-Player/src/starved-window-deadline.ts
var STARVED_AHEAD_MS = 1500;
var STARVED_WINDOW_LIMIT_MS = 6e3;
var StarvedWindowDeadline = class {
  constructor(args) {
    this.args = args;
    this.now = args.now ?? (() => performance.now());
  }
  args;
  starvedSinceMs = null;
  lastEdgeMs = null;
  now;
  expired(bufferedEdgeMs) {
    const nowMs = this.now();
    const edgeMoved = bufferedEdgeMs !== this.lastEdgeMs;
    this.lastEdgeMs = bufferedEdgeMs;
    if (edgeMoved || !this.starved()) {
      this.starvedSinceMs = null;
      return false;
    }
    this.starvedSinceMs ??= nowMs;
    return nowMs - this.starvedSinceMs >= STARVED_WINDOW_LIMIT_MS;
  }
  starved() {
    const playerMs = this.args.playerTimeMs();
    const ranges = this.args.bufferedRanges();
    const kinds = this.args.audioOnly ? ["audio"] : ["audio", "video"];
    return kinds.some((kind) => aheadMs(ranges, kind, playerMs) < STARVED_AHEAD_MS);
  }
};
function aheadMs(ranges, kind, playerMs) {
  const range = ranges.find(
    (candidate) => candidate.kind === kind && candidate.startMs <= playerMs && playerMs < candidate.endMs
  );
  return range ? range.endMs - playerMs : 0;
}

// src/TypeType-Player/src/session-loader.ts
async function loadPlaybackSession(args) {
  const request = () => ({
    ...createPlaybackWindowRequest(args, requestedStartTimeMs(args)),
    bufferedRanges: []
  });
  const sessionId = args.response.sessionId;
  const window2 = (args.response.ready ? await readyWindow(args, sessionId, request) : null) ?? await waitForWindow(args, sessionId, request, (position) => {
    args.response = updateGenerationFromPosition(args.response, sessionId, position);
  });
  if (!window2.manifest) throw new Error("Playback window is not ready");
  const resolvedStartTimeMs = window2.startTimeMs ?? window2.manifest.startTimeMs ?? requestedStartTimeMs(args);
  const live = window2.live ?? window2.manifest.live ?? args.response.live ?? null;
  const response = {
    ...args.response,
    generation: window2.generation,
    startTimeMs: resolvedStartTimeMs,
    live
  };
  const manifest = { ...window2.manifest, startTimeMs: resolvedStartTimeMs, live };
  return attachSession(args, response, manifest);
}
function requestedStartTimeMs(args) {
  return args.playerTimeMs?.() ?? args.response.startTimeMs ?? args.startTimeMs;
}
async function attachSession(args, response, manifest) {
  if (!MediaSourceController.supported(manifest)) throw new Error("MSE codecs are not supported");
  ensureNotAborted2(args.signal);
  await args.beforeAttach?.();
  const handoffMs = args.handoff ? await args.handoff(manifest) : void 0;
  ensureNotAborted2(args.signal);
  const handoffStartTimeMs = handoffMs ?? args.playerTimeMs?.();
  const attachedResponse = handoffStartTimeMs === void 0 ? response : { ...response, startTimeMs: handoffStartTimeMs };
  const attachedManifest = handoffStartTimeMs === void 0 ? manifest : { ...manifest, startTimeMs: handoffStartTimeMs };
  args.scheduler.reset();
  await args.media.attach(attachedManifest, args.keepBufferedMedia === true);
  ensureNotAborted2(args.signal);
  await args.scheduler.appendInit(attachedManifest, args.signal);
  return {
    response: attachedResponse,
    manifest: attachedManifest,
    videoItag: args.videoItag,
    audioItag: args.audioItag,
    audioTrackId: args.audioTrackId,
    audioOnly: args.audioOnly
  };
}
function ensureNotAborted2(signal) {
  if (signal.aborted) throw new DOMException("Operation aborted", "AbortError");
}
async function refreshPlaybackWindow(playback, media, session, policy, playerTimeMs, signal, playbackRate, now) {
  const sessionId = session.response.sessionId;
  const deadline = new StarvedWindowDeadline({
    bufferedRanges: () => media.bufferedRanges(),
    playerTimeMs,
    audioOnly: session.audioOnly,
    ...now ? { now } : {}
  });
  const window2 = await pollSegments(
    { playback, policy, signal },
    sessionId,
    () => createPlaybackWindowRequest({ ...session, media, policy, playbackRate }, playerTimeMs()),
    (position) => {
      session.response = updateGenerationFromPosition(session.response, sessionId, position);
    },
    deadline
  );
  if (!window2?.manifest) return;
  ensureNotAborted2(signal);
  const startTimeMs = window2.startTimeMs ?? window2.manifest.startTimeMs ?? session.response.startTimeMs ?? playerTimeMs();
  const live = window2.live ?? window2.manifest.live ?? session.response.live ?? null;
  session.response = { ...session.response, generation: window2.generation, startTimeMs, live };
  session.manifest = { ...window2.manifest, startTimeMs, live };
  media.updateTiming?.(session.manifest);
}
async function readyWindow(args, sessionId, request) {
  const window2 = handleWindow(await args.playback.segments(sessionId, request(), args.signal));
  ensureNotAborted2(args.signal);
  return window2.ready && window2.manifest ? window2 : null;
}
async function waitForWindow(args, sessionId, request, onPosition) {
  return pollSegments(args, sessionId, request, onPosition);
}
async function pollSegments(args, sessionId, request, onPosition, deadline) {
  const position = handleWindow(await args.playback.position(sessionId, request(), args.signal));
  ensureNotAborted2(args.signal);
  onPosition(position);
  let previousEdgeMs = null;
  let stagnantAttempts = 0;
  for (let attempt = 0; attempt < args.policy.manifestPollLimit; attempt += 1) {
    if (args.signal.aborted) throw new DOMException("Operation aborted", "AbortError");
    const prefetch = handleWindow(await args.playback.prefetch(sessionId, request(), args.signal));
    if (!prefetch.ready) {
      if (deadline?.expired(prefetch.bufferedEdgeMs)) throw new PlaybackWindowTimeoutError();
      stagnantAttempts = prefetch.bufferedEdgeMs === previousEdgeMs ? stagnantAttempts + 1 : 0;
      previousEdgeMs = prefetch.bufferedEdgeMs;
      await retryDelay(prefetch.retryAfterMs, stagnantAttempts, args.signal);
      continue;
    }
    const window2 = handleWindow(await args.playback.segments(sessionId, request(), args.signal));
    if (window2.ready && window2.manifest) return window2;
    if (deadline?.expired(window2.bufferedEdgeMs)) throw new PlaybackWindowTimeoutError();
    stagnantAttempts = window2.bufferedEdgeMs === previousEdgeMs ? stagnantAttempts + 1 : 0;
    previousEdgeMs = window2.bufferedEdgeMs;
    await retryDelay(window2.retryAfterMs, stagnantAttempts, args.signal);
  }
  throw new PlaybackWindowTimeoutError();
}
function retryDelay(retryAfterMs, stagnantAttempts, signal) {
  const requestedMs = Math.max(250, retryAfterMs ?? 500);
  const multiplier = 2 ** Math.min(3, Math.floor(stagnantAttempts / 4));
  const delayMs = Math.min(2e3, requestedMs * multiplier);
  return new Promise((resolve, reject) => {
    const timer = setTimeout(finish, delayMs);
    signal.addEventListener("abort", abort, { once: true });
    function finish() {
      signal.removeEventListener("abort", abort);
      resolve();
    }
    function abort() {
      clearTimeout(timer);
      reject(new DOMException("Operation aborted", "AbortError"));
    }
  });
}
function handleWindow(window2) {
  if (!window2.terminalError) return window2;
  if (window2.recoveryAction) {
    throw new PlaybackWindowRecoveryError(
      window2.terminalError,
      window2.recoveryAction,
      window2.retryVideoItags,
      window2.retryAfterMs
    );
  }
  throw new PlaybackWindowTerminalError(window2.terminalError);
}
function updateGenerationFromPosition(response, sessionId, position) {
  if (position.sessionId !== sessionId || position.generation === null) return response;
  if (response.generation !== null && position.generation < response.generation) return response;
  return { ...response, generation: position.generation };
}

// src/TypeType-Player/src/playback-loop.ts
var PlaybackLoop = class {
  constructor(args) {
    this.args = args;
  }
  args;
  fillTimer = null;
  manifestTimer = null;
  fillTask = null;
  fillTaskRevision = null;
  refreshTask = null;
  taskController = new PlaybackLoopTaskController();
  revision = 0;
  active = false;
  quotaGoalLimitMs = null;
  start() {
    this.stop();
    this.active = true;
    const revision = this.revision;
    this.fillTimer = setInterval(() => this.requestFill(revision), this.args.policy.pollIntervalMs);
    this.manifestTimer = setInterval(
      () => this.requestManifestRefreshIfNeeded(revision),
      this.args.policy.manifestRefreshMs
    );
  }
  stop() {
    this.active = false;
    this.revision += 1;
    this.taskController.stop();
    if (this.fillTimer) clearInterval(this.fillTimer);
    if (this.manifestTimer) clearInterval(this.manifestTimer);
    this.fillTimer = null;
    this.manifestTimer = null;
  }
  async quiesce() {
    this.stop();
    while (this.fillTask || this.refreshTask) {
      const tasks = [this.fillTask, this.refreshTask].filter(
        (task) => task !== null
      );
      await Promise.allSettled(tasks);
    }
  }
  wake() {
    if (!this.active) return;
    this.requestFill(this.revision);
  }
  fillOnce(revision = this.revision) {
    if (revision !== this.revision) return Promise.resolve();
    if (this.fillTask) {
      return this.fillTaskRevision === revision ? this.fillTask : Promise.resolve();
    }
    const session = this.args.session();
    if (!session) return Promise.resolve();
    const signal = this.taskController.signal(this.args.signal());
    const task = this.performFill(session, signal, revision);
    this.fillTask = task;
    this.fillTaskRevision = revision;
    const clear = () => {
      if (this.fillTask === task) {
        this.fillTask = null;
        this.fillTaskRevision = null;
      }
    };
    void task.then(clear, clear);
    return task;
  }
  async performFill(session, signal, revision) {
    const currentMs = currentTimeMs(this.args.video);
    const trim = this.args.media.trim(currentMs, this.args.policy.backBufferMs);
    trim.catch(() => void 0);
    const bufferGoalMs = this.quotaLimitedGoalMs(
      rateAwareBufferGoalMs(this.args.policy.bufferGoalMs, this.args.playbackRate?.() ?? 1)
    );
    const goalMs = currentMs + bufferGoalMs + this.liveStallRecoveryMs(bufferGoalMs);
    let result = await this.fillCurrentGeneration(session, currentMs, goalMs, signal, revision);
    this.ensureCurrent(revision, signal);
    if (result !== "deferred" && !session.manifest.endOfStream && this.args.bufferedEndMs() < currentMs + refreshThresholdMs(bufferGoalMs)) {
      this.requestManifestRefresh(revision);
      const refresh = this.refreshTask;
      if (refresh) {
        try {
          await refresh;
        } catch {
          return;
        }
        this.ensureCurrent(revision, signal);
        result = await this.fillCurrentGeneration(session, currentMs, goalMs, signal, revision);
        this.ensureCurrent(revision, signal);
      }
    }
    await trim;
    this.ensureCurrent(revision, signal);
    if (result === "deferred") this.shrinkQuotaGoal(bufferGoalMs);
    const bufferedEndMs2 = this.args.bufferedEndMs();
    this.args.emitter.emit({
      type: "buffer",
      currentTimeMs: currentMs,
      bufferedEndMs: bufferedEndMs2
    });
    if (result !== "deferred" && session.manifest.endOfStream && this.args.media.endOfStream()) {
      this.stop();
      return;
    }
  }
  async fillCurrentGeneration(session, currentMs, goalMs, signal, revision) {
    for (let refreshes = 0; ; refreshes += 1) {
      try {
        return await this.args.scheduler.fill(session.manifest, currentMs, goalMs, signal);
      } catch (error) {
        if (!(error instanceof SegmentGenerationConflictError)) throw error;
        if (refreshes >= MAX_GENERATION_REFRESHES) throw error;
      }
      this.ensureCurrent(revision, signal);
      this.requestManifestRefresh(revision);
      try {
        await this.refreshTask;
      } catch {
        throw new DOMException("Operation aborted", "AbortError");
      }
      this.ensureCurrent(revision, signal);
    }
  }
  quotaLimitedGoalMs(goalMs) {
    return Math.min(goalMs, this.quotaGoalLimitMs ?? goalMs);
  }
  shrinkQuotaGoal(goalMs) {
    this.quotaGoalLimitMs = Math.max(MIN_QUOTA_BUFFER_GOAL_MS, Math.round(goalMs / 2));
  }
  requestFill(revision) {
    const context = this.failureContext();
    void this.fillOnce(revision).catch((error) => this.fail(error, context, revision));
  }
  async refreshManifest(session, signal) {
    const revision = this.revision;
    await refreshPlaybackWindow(
      this.args.playback,
      this.args.media,
      session,
      this.args.policy,
      () => currentTimeMs(this.args.video),
      signal,
      this.args.playbackRate
    );
    this.ensureCurrent(revision, signal);
  }
  requestManifestRefresh(revision) {
    const session = this.args.session();
    if (!session || revision !== this.revision || this.refreshTask) return;
    const operationSignal = this.args.signal();
    const signal = this.taskController.signal(operationSignal);
    const task = this.refreshManifest(session, signal);
    this.refreshTask = task;
    void task.catch((error) => {
      if (error instanceof DOMException && error.name === "AbortError") return;
      this.fail(
        error,
        { sessionId: session.response.sessionId, signal: operationSignal },
        revision
      );
    });
    const clear = () => {
      if (this.refreshTask === task) this.refreshTask = null;
    };
    void task.then(clear, clear);
  }
  requestManifestRefreshIfNeeded(revision) {
    if (revision !== this.revision) return;
    const currentMs = currentTimeMs(this.args.video);
    const thresholdMs = refreshThresholdMs(
      rateAwareBufferGoalMs(this.args.policy.bufferGoalMs, this.args.playbackRate?.() ?? 1)
    );
    const session = this.args.session();
    const waitingForLiveData = this.waitingForLiveData(session);
    if (waitingForLiveData || this.args.bufferedEndMs() < currentMs + thresholdMs) {
      this.requestManifestRefresh(revision);
    }
  }
  liveStallRecoveryMs(bufferGoalMs) {
    return this.waitingForLiveData(this.args.session()) ? refreshThresholdMs(bufferGoalMs) : 0;
  }
  waitingForLiveData(session) {
    return session?.manifest.live?.active === true && !this.args.video.paused && this.args.video.readyState < HAVE_FUTURE_DATA2;
  }
  failureContext() {
    return {
      sessionId: this.args.session()?.response.sessionId ?? null,
      signal: this.args.signal()
    };
  }
  fail(error, context, revision) {
    if (revision !== this.revision || context.signal.aborted) return;
    this.stop();
    this.args.error(error instanceof Error ? error : new Error("SABR playback failed"), context);
  }
  ensureCurrent(revision, signal) {
    if (revision !== this.revision || signal.aborted) {
      throw new DOMException("Operation aborted", "AbortError");
    }
  }
};
var HAVE_FUTURE_DATA2 = 3;
var MAX_GENERATION_REFRESHES = 2;
var MIN_QUOTA_BUFFER_GOAL_MS = 4e3;

// src/TypeType-Player/src/playback-stall-watchdog.ts
var HAVE_FUTURE_DATA3 = 3;
var EDGE_TOLERANCE_SECONDS2 = 0.05;
var MAX_JUMPED_GAP_SECONDS = 1;
var GAP_ENTRY_OFFSET_SECONDS = 0.01;
var STUCK_PLAYBACK_MS = 3e3;
var NUDGE_SECONDS = 0.1;
var MIN_NUDGE_BUFFER_SECONDS = 0.5;
var CHECK_INTERVAL_MS = 500;
var PlaybackStallWatchdog = class {
  constructor(args) {
    this.args = args;
    this.now = args.now ?? (() => performance.now());
    this.every = args.every ?? repeatEvery;
  }
  args;
  lastPositionSeconds = Number.NaN;
  positionSinceMs = 0;
  stopTimer = null;
  now;
  every;
  start() {
    this.stop();
    this.args.video.addEventListener("waiting", this.waiting);
    this.stopTimer = this.every(this.check, CHECK_INTERVAL_MS);
  }
  stop() {
    this.args.video.removeEventListener("waiting", this.waiting);
    this.stopTimer?.();
    this.stopTimer = null;
  }
  waiting = () => {
    if (this.args.video.readyState < HAVE_FUTURE_DATA3 && this.canAct()) this.jumpSmallGap();
  };
  check = () => {
    const video2 = this.args.video;
    const nowMs = this.now();
    if (!this.canAct() || video2.currentTime !== this.lastPositionSeconds) {
      this.lastPositionSeconds = video2.currentTime;
      this.positionSinceMs = nowMs;
      return;
    }
    if (nowMs - this.positionSinceMs < STUCK_PLAYBACK_MS) return;
    this.positionSinceMs = nowMs;
    if (this.jumpSmallGap()) return;
    if (bufferedAheadSeconds(video2) >= MIN_NUDGE_BUFFER_SECONDS) {
      video2.currentTime += NUDGE_SECONDS;
    }
  };
  canAct() {
    const video2 = this.args.video;
    return !video2.paused && !video2.seeking && !video2.ended && !this.args.busy();
  }
  jumpSmallGap() {
    const video2 = this.args.video;
    const current2 = video2.currentTime;
    for (let index = 0; index < video2.buffered.length; index += 1) {
      const start = video2.buffered.start(index);
      const end = video2.buffered.end(index);
      if (current2 >= start - EDGE_TOLERANCE_SECONDS2 && current2 < end - EDGE_TOLERANCE_SECONDS2) {
        return false;
      }
      const gap = start - current2;
      if (gap <= 0) continue;
      if (gap > MAX_JUMPED_GAP_SECONDS) return false;
      video2.currentTime = Math.min(start + GAP_ENTRY_OFFSET_SECONDS, end);
      return true;
    }
    return false;
  }
};
function bufferedAheadSeconds(video2) {
  const current2 = video2.currentTime;
  for (let index = 0; index < video2.buffered.length; index += 1) {
    const start = video2.buffered.start(index);
    const end = video2.buffered.end(index);
    if (current2 >= start - EDGE_TOLERANCE_SECONDS2 && current2 < end) return end - current2;
  }
  return 0;
}
function repeatEvery(callback, delayMs) {
  const timer = setInterval(callback, delayMs);
  return () => clearInterval(timer);
}

// src/TypeType-Player/src/segment-retry-policy.ts
var SegmentRetryPolicy = class {
  budget;
  lastRetryAfterMs = null;
  constructor(timing, budgetMs = DEFAULT_RETRY_BUDGET_MS) {
    this.budget = new RetryBudget(timing, budgetMs);
  }
  async retry(retryAfterMs, signal) {
    if (retryAfterMs !== null) this.lastRetryAfterMs = retryAfterMs;
    if (await this.budget.wait(retryAfterMs, signal)) return;
    throw new PlaybackWindowRecoveryError(
      "SABR segment kept failing",
      "retry_fresh_session",
      [],
      this.lastRetryAfterMs
    );
  }
};
function isTransientSegmentStatus(status2) {
  return status2 === 429 || status2 >= 500 && status2 <= 599;
}

// src/TypeType-Player/src/segment-fetcher.ts
var MIN_POLL_DELAY_MS = 250;
var DEFAULT_POLL_DELAY_MS = 500;
var PartialSegmentError = class extends Error {
  constructor(cause) {
    super("Segment stopped part way", { cause });
    this.name = "PartialSegmentError";
  }
};
async function fetchSegmentBytes(http, url, pollLimit, signal, timing = SYSTEM_RETRY_TIMING, onChunk) {
  const retries = new SegmentRetryPolicy(timing);
  let polls = 0;
  let handedOn = false;
  const forward = onChunk ? async (chunk) => {
    handedOn = true;
    await onChunk(chunk);
  } : void 0;
  while (true) {
    if (signal?.aborted) throw new DOMException("Operation aborted", "AbortError");
    let exchange;
    try {
      exchange = await http.once(url, signal ? { signal } : void 0, forward);
    } catch (error) {
      if (isAbortError2(error)) throw error;
      if (handedOn) throw new PartialSegmentError(error);
      await retries.retry(null, signal);
      continue;
    }
    if (exchange.status === 200) {
      if (forward && exchange.body.byteLength > 0) {
        try {
          await forward(exchange.body);
        } catch (error) {
          if (isAbortError2(error)) throw error;
          throw new PartialSegmentError(error);
        }
      }
      return exchange.body;
    }
    if (isPlaybackSessionExpiryStatus(exchange.status)) throw playbackSessionExpiredError();
    if (exchange.status === 409) throw new SegmentGenerationConflictError();
    if (isTransientSegmentStatus(exchange.status)) {
      await retries.retry(retryAfterHeaderMs(exchange, timing), signal);
      continue;
    }
    if (exchange.status !== 202) throw new Error(`Segment failed with ${exchange.status}`);
    polls += 1;
    if (polls >= pollLimit) throw playbackSegmentTimeoutError();
    await timing.sleep(pollDelayMs(exchange, timing), signal);
  }
}
function retryAfterHeaderMs(exchange, timing) {
  return parseRetryAfterMs(exchange.headers.get("retry-after"), timing.now());
}
function pollDelayMs(exchange, timing) {
  const headerMs = retryAfterHeaderMs(exchange, timing);
  const requestedMs = headerMs !== null && headerMs > 0 ? headerMs : bodyRetryAfterMs(exchange);
  return Math.max(MIN_POLL_DELAY_MS, requestedMs ?? DEFAULT_POLL_DELAY_MS);
}
function bodyRetryAfterMs(exchange) {
  const body = parseJson(exchange.body);
  if (!body || typeof body !== "object") return null;
  const retryAfter = Reflect.get(body, "retryAfterMs");
  return typeof retryAfter === "number" && Number.isFinite(retryAfter) ? retryAfter : null;
}
function parseJson(body) {
  try {
    return JSON.parse(new TextDecoder().decode(body));
  } catch {
    return null;
  }
}
function isAbortError2(error) {
  return error instanceof DOMException && error.name === "AbortError";
}

// src/TypeType-Player/src/segment-scheduler.ts
var BUFFERED_RANGE_TOLERANCE_MS = 50;
var APPENDED_RANGE_TOLERANCE_MS = 450;
var SegmentScheduler = class {
  constructor(http, media, emitter, pollLimit) {
    this.http = http;
    this.media = media;
    this.emitter = emitter;
    this.pollLimit = pollLimit;
  }
  http;
  media;
  emitter;
  pollLimit;
  appended = /* @__PURE__ */ new Set();
  primed = /* @__PURE__ */ new Map();
  recheckAttempts = /* @__PURE__ */ new Map();
  appending = /* @__PURE__ */ new Map();
  revision = 0;
  reset() {
    this.revision += 1;
    this.appended.clear();
    this.recheckAttempts.clear();
    this.appending.clear();
  }
  /** Starts downloading the first media of a session that is not attached yet. */
  prime(manifest, fromMs, goalMs, signal) {
    this.primed.clear();
    const urls = [
      manifest.audio.initUrl,
      ...primedSegmentUrls(manifest.audio.segments, fromMs, goalMs)
    ];
    if (manifest.video) {
      urls.push(
        manifest.video.initUrl,
        ...primedSegmentUrls(manifest.video.segments, fromMs, goalMs)
      );
    }
    for (const url of urls) {
      const bytes = fetchSegmentBytes(
        this.http,
        url,
        this.pollLimit,
        signal,
        this.http.retryTiming
      );
      bytes.catch(() => void 0);
      this.primed.set(url, bytes);
    }
  }
  discardPrimed() {
    this.primed.clear();
  }
  async appendInit(manifest, signal) {
    const revision = this.revision;
    const tasks = [this.appendUrl("audio", manifest.audio.initUrl, 0, 0, revision, signal)];
    if (manifest.video) {
      tasks.push(this.appendUrl("video", manifest.video.initUrl, 0, 0, revision, signal));
    }
    const appended = await Promise.all(tasks);
    if (appended.includes(false)) throw new Error("SourceBuffer quota exceeded");
  }
  async fill(manifest, currentMs, goalMs, signal) {
    const revision = this.revision;
    const tasks = [
      this.fillTrack("audio", manifest.audio.segments, currentMs, goalMs, revision, signal)
    ];
    if (manifest.video) {
      tasks.push(
        this.fillTrack("video", manifest.video.segments, currentMs, goalMs, revision, signal)
      );
    }
    const results = await Promise.all(tasks);
    return results.includes("deferred") ? "deferred" : "filled";
  }
  async fillTrack(kind, segments, currentMs, goalMs, revision, signal) {
    const candidates = segments.filter(
      (segment) => segment.startMs + segment.durationMs > currentMs && segment.startMs <= goalMs
    ).sort((left, right) => left.startMs - right.startMs);
    for (const segment of candidates) {
      const segmentEndMs = segment.startMs + segment.durationMs;
      if (this.isBuffered(kind, segment.startMs, segmentEndMs)) {
        this.recheckAttempts.delete(`${kind}:${segment.url}`);
        continue;
      }
      const appended = await this.appendUrl(
        kind,
        segment.url,
        segment.startMs,
        segment.durationMs,
        revision,
        signal
      );
      if (!appended) return "deferred";
    }
    return "filled";
  }
  /**
   * Appends one init or segment once. A fill that reaches a segment another fill is still appending (the startup fill
   * goes on after playback starts) waits for it instead of appending it a second time; each track keeps its order.
   */
  async appendUrl(kind, url, startMs, durationMs2, revision, signal) {
    const key = `${kind}:${url}`;
    const running = this.appending.get(key);
    if (running) return running;
    const task = this.appendUrlOnce(kind, url, startMs, durationMs2, revision, signal);
    this.appending.set(key, task);
    try {
      return await task;
    } finally {
      if (this.appending.get(key) === task) this.appending.delete(key);
    }
  }
  async appendUrlOnce(kind, url, startMs, durationMs2, revision, signal) {
    this.ensureActive(revision, signal);
    const key = `${kind}:${url}`;
    if (this.appended.has(key)) {
      if (durationMs2 <= 0) return true;
      if (this.isBuffered(kind, startMs, startMs + durationMs2, APPENDED_RANGE_TOLERANCE_MS)) {
        this.recheckAttempts.delete(key);
        return true;
      }
      const retries = (this.recheckAttempts.get(key) ?? 0) + 1;
      this.recheckAttempts.set(key, retries);
      if (retries > 1) {
        return true;
      }
      this.appended.delete(key);
    }
    const result = durationMs2 > 0 && !this.primed.has(url) ? await this.streamAppend(kind, url, revision, signal) : await this.wholeAppend(kind, url, revision, signal);
    this.ensureActive(revision, signal);
    if (result === "deferred") return false;
    this.appended.add(key);
    this.emitter.emit({ type: "segment", kind, url, startMs, durationMs: durationMs2 });
    return true;
  }
  async wholeAppend(kind, url, revision, signal) {
    const bytes = await this.segmentBytes(url, signal);
    this.ensureActive(revision, signal);
    return this.media.append(kind, bytes);
  }
  /**
   * Appends a media segment part by part as the server relays it from YouTube, so its first frames decode before
   * its end. A response that stops part way, or a full buffer, leaves half a segment in the parser: it is reset,
   * then the segment comes whole the usual way (or waits, when the buffer is full).
   */
  async streamAppend(kind, url, revision, signal) {
    let deferred = false;
    try {
      await fetchSegmentBytes(
        this.http,
        url,
        this.pollLimit,
        signal,
        this.http.retryTiming,
        async (chunk) => {
          this.ensureActive(revision, signal);
          if (await this.media.append(kind, chunk) === "deferred") {
            deferred = true;
            throw new Error("SourceBuffer full");
          }
        }
      );
      return "appended";
    } catch (error) {
      if (!(error instanceof PartialSegmentError)) throw error;
      await this.media.resetParser(kind);
      this.ensureActive(revision, signal);
      return deferred ? "deferred" : this.wholeAppend(kind, url, revision, signal);
    }
  }
  async segmentBytes(url, signal) {
    const primed = this.primed.get(url);
    this.primed.delete(url);
    const download = () => fetchSegmentBytes(this.http, url, this.pollLimit, signal, this.http.retryTiming);
    if (!primed) return download();
    return primed.catch((error) => {
      if (signal?.aborted) throw error;
      return download();
    });
  }
  isBuffered(kind, startMs, endMs, toleranceMs = BUFFERED_RANGE_TOLERANCE_MS) {
    if (endMs <= startMs) return false;
    return this.media.bufferedRanges().some((range) => coversSegment(range, kind, startMs, endMs, toleranceMs));
  }
  ensureActive(revision, signal) {
    if (revision !== this.revision || signal?.aborted) {
      throw new DOMException("Operation aborted", "AbortError");
    }
  }
};
function primedSegmentUrls(segments, fromMs, goalMs) {
  return segments.filter((segment) => segment.startMs + segment.durationMs > fromMs && segment.startMs <= goalMs).map((segment) => segment.url);
}
function coversSegment(range, kind, startMs, endMs, toleranceMs) {
  return range.kind === kind && range.startMs <= startMs + toleranceMs && range.endMs >= endMs - toleranceMs;
}

// src/TypeType-Player/src/player-deps.ts
function createPlayerDeps(args) {
  const http = new HttpClient({
    endpoint: args.config.endpoint,
    ...args.config.headers ? { headers: args.config.headers } : {},
    ...args.config.getHeaders ? { getHeaders: args.config.getHeaders } : {},
    ...args.config.onUnauthorized ? { onUnauthorized: args.config.onUnauthorized } : {}
  });
  const playback = new PlaybackClient(http);
  const policy = resolveBufferPolicy(args.config);
  const stablePlaybackRate = new StablePlaybackRate(args.video);
  const playbackRate = () => stablePlaybackRate.current();
  const mediaEvents = new MediaElementObserver({
    video: args.video,
    state: args.state,
    error: args.error,
    progress: args.progress
  });
  const media = new MediaSourceController(args.video);
  const scheduler = new SegmentScheduler(http, media, args.emitter, policy.segmentPollLimit);
  const currentBufferedEndMs = () => {
    const elementBufferedEndMs = bufferedEndMs(args.video);
    if (elementBufferedEndMs > 0) return elementBufferedEndMs;
    const session = args.session();
    if (!session) return elementBufferedEndMs;
    return bufferedEndAtCurrentTrackRanges(
      media.bufferedRanges(),
      Math.max(0, Math.round(args.video.currentTime * 1e3)),
      session.manifest.video !== null
    );
  };
  const loop = new PlaybackLoop({
    video: args.video,
    playback,
    media,
    scheduler,
    emitter: args.emitter,
    policy,
    playbackRate,
    session: args.session,
    signal: args.signal,
    bufferedEndMs: currentBufferedEndMs,
    error: args.loopError
  });
  const stallWatchdog = args.config.isLive ? null : new PlaybackStallWatchdog({ video: args.video, busy: args.busy });
  const destroy = () => {
    stallWatchdog?.stop();
    loop.stop();
    mediaEvents.stop();
    media.detach();
  };
  return {
    http,
    playback,
    mediaEvents,
    media,
    scheduler,
    loop,
    stallWatchdog,
    policy,
    playbackRate,
    destroy
  };
}

// src/TypeType-Player/src/player-events.ts
function emitQuality(emitter, quality) {
  emitter.emit({
    type: "quality",
    videoItag: quality.videoItag,
    audioItag: quality.audioItag ?? null
  });
}
function emitManifest(emitter, response, session) {
  emitter.emit({
    type: "manifest",
    generation: response.generation,
    segmentCount: session.manifest.audio.segments.length + (session.manifest.video?.segments.length ?? 0)
  });
}

// src/TypeType-Player/src/player-operation.ts
function ensurePlayerAlive(destroyed) {
  if (destroyed) throw new Error("Player is destroyed");
}
var PlayerOperation = class {
  controller = new AbortController();
  revision = 0;
  get signal() {
    return this.controller.signal;
  }
  next() {
    this.controller.abort();
    this.controller = new AbortController();
    this.revision += 1;
    return this.revision;
  }
  abort() {
    this.controller.abort();
  }
  isCurrent(expectedRevision) {
    return this.revision === expectedRevision && !this.controller.signal.aborted;
  }
  ensureCurrent(destroyed, expectedRevision) {
    if (destroyed || this.revision !== expectedRevision || this.controller.signal.aborted) {
      throw new DOMException("Operation aborted", "AbortError");
    }
  }
};

// src/TypeType-Player/src/player-recovery.ts
var MAX_FRESH_SESSION_RECOVERIES = 2;
var STABLE_PLAYBACK_RESET_MS = 3e4;
var MAX_PROGRESS_GAP_MS = 2e3;
var MAX_PROGRESS_RATE = 4;
var PROGRESS_TOLERANCE_MS = 500;
var RECOVERY_BACKOFF_MS = [1e3, 2e3];
var MAX_RECOVERY_DELAY_MS = 6e4;
var PlaybackRecovery = class {
  constructor(sleep3 = abortableSleep) {
    this.sleep = sleep3;
  }
  sleep;
  recoveringSessionId = null;
  attempts = 0;
  stableStartedAtMs = null;
  lastProgressAtMs = null;
  lastPositionMs = null;
  handledSessionIds = /* @__PURE__ */ new Set();
  failureReported = false;
  get active() {
    return this.recoveringSessionId !== null;
  }
  begin(sessionId) {
    if (this.recoveringSessionId === sessionId || this.handledSessionIds.has(sessionId)) {
      return "ignore";
    }
    this.handledSessionIds.add(sessionId);
    if (this.attempts >= MAX_FRESH_SESSION_RECOVERIES) return "exhausted";
    this.recoveringSessionId = sessionId;
    return "recover";
  }
  takeAttempt(_videoItag) {
    if (this.attempts >= MAX_FRESH_SESSION_RECOVERIES) return false;
    this.attempts += 1;
    return true;
  }
  waitBeforeAttempt(error, signal) {
    const backoffIndex = Math.min(this.attempts, RECOVERY_BACKOFF_MS.length) - 1;
    const backoffMs = RECOVERY_BACKOFF_MS[backoffIndex] ?? 0;
    const delayMs = Math.min(MAX_RECOVERY_DELAY_MS, backoffMs + requestedRetryAfterMs(error));
    return this.sleep(delayMs, signal);
  }
  complete(positionMs, nowMs = performance.now()) {
    this.stableStartedAtMs = nowMs;
    this.lastProgressAtMs = nowMs;
    this.lastPositionMs = positionMs;
  }
  observeProgress(positionMs, nowMs = performance.now()) {
    if (this.lastProgressAtMs === null || this.lastPositionMs === null) {
      return;
    }
    const elapsedMs = nowMs - this.lastProgressAtMs;
    const advancedMs = positionMs - this.lastPositionMs;
    const continuous = elapsedMs > 0 && elapsedMs <= MAX_PROGRESS_GAP_MS && advancedMs > 0 && advancedMs <= elapsedMs * MAX_PROGRESS_RATE + PROGRESS_TOLERANCE_MS;
    if (continuous) {
      this.stableStartedAtMs ??= nowMs;
    } else {
      this.stableStartedAtMs = advancedMs > 0 ? nowMs : null;
    }
    this.lastProgressAtMs = nowMs;
    this.lastPositionMs = positionMs;
    if (this.recoveringSessionId === null && this.stableStartedAtMs !== null && nowMs - this.stableStartedAtMs >= STABLE_PLAYBACK_RESET_MS) {
      this.reset();
    }
  }
  /** Lets a session recover again after its recovery was interrupted, by a seek for one. */
  interrupted(sessionId) {
    this.handledSessionIds.delete(sessionId);
  }
  finish(sessionId) {
    if (this.recoveringSessionId === sessionId) this.recoveringSessionId = null;
  }
  reportOnce(error, report) {
    if (this.failureReported) return;
    this.failureReported = true;
    report(error);
  }
  reset() {
    this.recoveringSessionId = null;
    this.attempts = 0;
    this.stableStartedAtMs = null;
    this.lastProgressAtMs = null;
    this.lastPositionMs = null;
    this.handledSessionIds.clear();
    this.failureReported = false;
  }
};
async function recoverPlaybackSession(args) {
  const videoItag = args.current.videoItag;
  let lastError = args.error;
  while (args.recovery.takeAttempt(videoItag)) {
    try {
      await args.recovery.waitBeforeAttempt(lastError, args.signal);
      args.ensureCurrent();
      const response = await args.create(
        {
          videoId: args.videoId,
          videoItag,
          audioItag: args.current.audioItag,
          audioTrackId: args.current.audioTrackId,
          startTimeMs: args.startTimeMs,
          audioOnly: args.current.audioOnly,
          ...args.isLive ? { isLive: true } : {}
        },
        args.signal
      );
      args.ensureCurrent();
      const session = await args.switchSession(response, {
        videoItag,
        audioItag: args.current.audioItag,
        audioTrackId: args.current.audioTrackId
      });
      return session;
    } catch (error) {
      if (isAbortError3(error)) throw error;
      lastError = error;
    }
  }
  throw lastError;
}
function requestedRetryAfterMs(error) {
  if (error instanceof PlaybackWindowRecoveryError || error instanceof TypeTypeHttpError) {
    return Math.max(0, error.retryAfterMs ?? 0);
  }
  return 0;
}
function isAbortError3(error) {
  return error instanceof DOMException && error.name === "AbortError";
}

// src/TypeType-Player/src/player-session-loader.ts
var STARTUP_BUFFER_MS = 2500;
var PLAYABLE_START_MS = 1e3;
var PLAYABLE_POLL_MS = 25;
async function loadPlayerSession(args) {
  const selection = resolveSelection(args);
  try {
    return await loadSelectedSession(args, args.response, selection);
  } catch (error) {
    if (!(error instanceof PlaybackWindowRecoveryError)) throw error;
    return recoverInitialSession(args, selection, error);
  }
}
function loadPlayerSessionOnce(args) {
  const selection = resolveSelection(args);
  return loadSelectedSession(args, args.response, selection);
}
function resolveSelection(args) {
  return {
    videoItag: args.response.videoItag ?? args.quality?.videoItag ?? args.current?.videoItag ?? args.config.videoItag,
    audioItag: args.response.audioItag ?? args.quality?.audioItag ?? args.current?.audioItag ?? args.config.audioItag,
    audioTrackId: args.response.audioTrackId !== void 0 ? args.response.audioTrackId : args.quality?.audioTrackId ?? args.current?.audioTrackId ?? args.config.audioTrackId
  };
}
async function loadSelectedSession(args, response, selection) {
  const requestedStartTimeMs2 = response.startTimeMs ?? args.startTimeMs;
  const session = await loadPlaybackSession({
    playback: args.deps.playback,
    media: args.deps.media,
    scheduler: args.deps.scheduler,
    video: args.video,
    response,
    videoItag: selection.videoItag,
    audioItag: selection.audioItag,
    audioTrackId: selection.audioTrackId,
    audioOnly: args.config.audioOnly === true,
    startTimeMs: requestedStartTimeMs2,
    playbackRate: args.deps.playbackRate,
    bufferGoalMs: Math.min(startupBufferMs(args), args.deps.policy.bufferGoalMs),
    policy: args.deps.policy,
    signal: args.signal,
    ...args.quality && args.video.paused === false ? {
      playerTimeMs: () => Math.max(args.startTimeMs, Math.round(args.video.currentTime * 1e3))
    } : {},
    ...args.beforeAttach ? { beforeAttach: args.beforeAttach } : {},
    ...args.handoff ? { handoff: args.handoff } : {},
    ...args.keepBufferedMedia ? { keepBufferedMedia: true } : {}
  });
  const startTimeMs = session.response.startTimeMs ?? session.manifest.startTimeMs ?? requestedStartTimeMs2;
  const fillStartMs = decodeStartMs(session.manifest, startTimeMs);
  const playbackRate = args.deps.playbackRate?.() ?? 1;
  await fillUntilPlayable(
    args,
    session.manifest,
    fillStartMs,
    startTimeMs,
    startTimeMs + Math.min(
      rateAwareBufferGoalMs(startupBufferMs(args), playbackRate),
      rateAwareBufferGoalMs(args.deps.policy.bufferGoalMs, playbackRate)
    )
  );
  if (args.signal.aborted) throw new DOMException("Operation aborted", "AbortError");
  return session;
}
async function fillUntilPlayable(args, manifest, fillStartMs, startTimeMs, goalMs) {
  let settled = false;
  const fill = args.deps.scheduler.fill(manifest, fillStartMs, goalMs, args.signal).finally(() => {
    settled = true;
  });
  const playableEndMs = Math.min(goalMs, startTimeMs + PLAYABLE_START_MS);
  const playable = async () => {
    while (!settled && !args.signal.aborted) {
      const ranges = args.deps.media.bufferedRanges();
      if (bufferedEndAtCurrentTrackRanges(ranges, startTimeMs, manifest.video !== null) >= playableEndMs)
        return;
      await new Promise((resolve) => setTimeout(resolve, PLAYABLE_POLL_MS));
    }
    await fill;
  };
  await Promise.race([fill, playable()]);
  fill.catch(() => void 0);
}
function startupBufferMs(args) {
  return args.startupBufferMs ?? STARTUP_BUFFER_MS;
}
async function recoverInitialSession(args, selection, initialError) {
  const videoItag = selection.videoItag;
  let lastError = initialError;
  while (true) {
    if (!args.recovery.takeAttempt(videoItag)) throw lastError;
    try {
      await args.recovery.waitBeforeAttempt(lastError, args.signal);
      const response = await args.deps.playback.create(
        {
          videoId: args.config.videoId,
          videoItag,
          audioItag: selection.audioItag,
          audioTrackId: selection.audioTrackId,
          startTimeMs: args.startTimeMs,
          audioOnly: args.config.audioOnly === true,
          ...args.config.isLive ? { isLive: true } : {}
        },
        args.signal
      );
      const session = await loadSelectedSession(args, response, { ...selection, videoItag });
      return session;
    } catch (error) {
      if (isAbortError4(error)) throw error;
      lastError = error;
    }
  }
}
function isAbortError4(error) {
  return error instanceof DOMException && error.name === "AbortError";
}

// src/TypeType-Player/src/player-state.ts
var PlayerState = class {
  constructor(emitter) {
    this.emitter = emitter;
  }
  emitter;
  value = "idle";
  set(state) {
    if (this.value === state) return;
    this.value = state;
    this.emitter.emit({ type: "state", state });
  }
  fail(error, recoveryPositionMs) {
    if (error.name === "AbortError") return;
    this.set("error");
    this.emitter.emit({ type: "error", error, recoveryPositionMs });
  }
  destroy() {
    this.value = "destroyed";
  }
};

// src/TypeType-Player/src/seek-controller.ts
var SUPERSEDED_SEEK_SETTLE_MS = 50;
var SeekController = class {
  requested = null;
  activeKey = null;
  running = null;
  revision = 0;
  get busy() {
    return this.running !== null;
  }
  seek(positionMs, key, execute, cancel) {
    if (this.running && (this.requested?.key === key || !this.requested && this.activeKey === key)) {
      return this.running;
    }
    this.revision += 1;
    this.requested = { key, positionMs: Math.max(0, Math.round(positionMs)), execute };
    if (this.activeKey !== null) cancel();
    if (!this.running) this.running = this.drain().finally(() => this.running = null);
    return this.running;
  }
  reset() {
    this.revision += 1;
    this.requested = null;
  }
  async drain() {
    while (this.requested !== null) {
      const request = this.requested;
      this.requested = null;
      this.activeKey = request.key;
      try {
        await request.execute(request.positionMs);
      } catch (error) {
        if (!isAbortError5(error) || this.requested === null) throw error;
      } finally {
        this.activeKey = null;
      }
      if (this.requested !== null) await this.waitForStableRequest();
    }
  }
  async waitForStableRequest() {
    while (this.requested !== null) {
      const revision = this.revision;
      await new Promise((resolve) => setTimeout(resolve, SUPERSEDED_SEEK_SETTLE_MS));
      if (revision === this.revision) return;
    }
  }
};
function isAbortError5(error) {
  return error instanceof DOMException ? error.name === "AbortError" : error instanceof Error && error.name === "AbortError";
}

// src/TypeType-Player/src/seek-strategy/native-seek-strategy.ts
var NativeSeekStrategy = class {
  /** The seek mode identifier implemented by this strategy. */
  mode = "native";
  /** Directly assigns `currentTime` to the requested position without opacity masking or audio muting. */
  alignSessionPosition(ctx) {
    ctx.video.currentTime = ctx.resolvedStartTimeMs / 1e3;
  }
  /** Resolves immediately, allowing hardware decoders to seek without catchup loops. */
  async executeSessionSeek(_ctx) {
    return null;
  }
};

// src/TypeType-Player/src/seek-strategy/preroll-seek-strategy.ts
var PrerollSeekStrategy = class {
  /** The seek mode identifier implemented by this strategy. */
  mode = "preroll";
  /** Snaps `currentTime` to the keyframe start boundary and holds opacity and audio for preroll. */
  alignSessionPosition(ctx) {
    const startMs = decodeStartMs(ctx.manifest, ctx.resolvedStartTimeMs);
    const decodesToTarget = ctx.resolvedStartTimeMs > startMs && (ctx.finalizePausedSeek || ctx.shouldResume);
    if (decodesToTarget) {
      ctx.transientMediaState.holdForPreroll();
    }
    ctx.video.currentTime = startMs / 1e3;
  }
  /** Executes accelerated decode preroll until the playhead catches up to the seek target. */
  async executeSessionSeek(ctx) {
    const startMs = decodeStartMs(ctx.manifest, ctx.resolvedStartTimeMs);
    if (ctx.resolvedStartTimeMs > startMs) {
      if (ctx.shouldResume) {
        await this.runPreroll(ctx, true, false);
        return null;
      }
      if (ctx.finalizePausedSeek) {
        await this.runPreroll(ctx, false, true);
        return null;
      }
      return ctx.resolvedStartTimeMs;
    }
    if (ctx.shouldResume) {
      if (ctx.resolvedStartTimeMs > 0) {
        await this.runPreroll(ctx, Boolean(ctx.handoff), true);
      }
      await tryResumePlayback(ctx.video);
      return null;
    }
    if (ctx.finalizePausedSeek && ctx.resolvedStartTimeMs > 0) {
      await this.runPreroll(ctx, false, true);
      return null;
    }
    return null;
  }
  /** Fills the buffer and runs accelerated decode catchup to the target position. */
  async runPreroll(ctx, resumePlayback, requireFrame) {
    await ctx.fillBuffer();
    return runDecodePreroll(
      ctx.video,
      ctx.resolvedStartTimeMs,
      resumePlayback,
      ctx.signal,
      requireFrame,
      ctx.transientMediaState
    );
  }
};

// src/TypeType-Player/src/seek-strategy/index.ts
function createSeekStrategy(mode) {
  if (mode === "preroll") {
    return new PrerollSeekStrategy();
  }
  return new NativeSeekStrategy();
}

// src/TypeType-Player/src/session-position.ts
function shouldApplySessionPosition(startTimeMs, isSeek) {
  return isSeek || startTimeMs > 0;
}

// src/TypeType-Player/src/session-takeover.ts
function takeoverStartMs(media, video2, manifest) {
  const positionMs = currentTimeMs(video2);
  const endMs = bufferedEndAtCurrentTrackRanges(
    media.bufferedRanges(),
    positionMs,
    manifest.video !== null
  );
  return Math.max(positionMs, Math.round(endMs));
}
async function takeOverSession(args) {
  const { deps, current: current2, response, signal, video: video2 } = args;
  if ((response.videoItag ?? current2.videoItag) !== current2.videoItag || (response.audioItag ?? current2.audioItag) !== current2.audioItag) {
    throw new Error("The new session plays other formats");
  }
  const session = { ...current2, response };
  await refreshPlaybackWindow(
    deps.playback,
    deps.media,
    session,
    deps.policy,
    () => currentTimeMs(video2),
    signal,
    deps.playbackRate
  );
  if (session.manifest === current2.manifest) throw new Error("The new session has no media yet");
  await deps.loop.quiesce();
  ensureNotAborted3(signal);
  deps.scheduler.reset();
  await deps.media.attach(session.manifest, true);
  await Promise.all([
    deps.media.resetParser("audio"),
    ...session.manifest.video ? [deps.media.resetParser("video")] : []
  ]);
  ensureNotAborted3(signal);
  await deps.scheduler.appendInit(session.manifest, signal);
  return session;
}
function ensureNotAborted3(signal) {
  if (signal.aborted) throw new DOMException("Operation aborted", "AbortError");
}

// src/TypeType-Player/src/session-transition-queue.ts
var SessionTransitionQueue = class {
  tail = Promise.resolve();
  pending = 0;
  get active() {
    return this.pending > 0;
  }
  enqueue(work) {
    this.pending += 1;
    const result = this.tail.then(work, work);
    this.tail = result.then(
      () => this.settle(),
      () => this.settle()
    );
    return result;
  }
  settle() {
    this.pending -= 1;
  }
};

// src/TypeType-Player/src/type-type-mse-player.ts
var TypeTypeMsePlayer = class {
  /** Creates a player without starting network or media operations. */
  constructor(video2, config) {
    this.video = video2;
    this.config = config;
    this.video.crossOrigin = "anonymous";
    this.video.playsInline = true;
    this.audioOnly = config.audioOnly === true;
    this.recoveryPositionMs = Math.max(0, Math.round(config.startTimeMs ?? 0));
    this.seekStrategy = createSeekStrategy(config.seekMode);
    this.liveEdgeFollower = new LiveEdgeFollower(config.isLive === true);
    this.transientMediaState = new TransientMediaState(video2);
    this.stopPageSuspensionObserver = observePageSuspension(
      () => this.transientMediaState.restore()
    );
    this.deps = createPlayerDeps({
      video: video2,
      config,
      emitter: this.emitter,
      session: () => this.session,
      signal: () => this.operation.signal,
      state: (state) => this.applyMediaState(state),
      error: (error) => {
        if (this.bufferedSeekRecovery.handleDecoderError(error)) return true;
        this.bufferedSeekRecovery.cancel();
        if (isRecoverableDecodeError(error) && this.session) {
          this.handlePlaybackLoopError(error, {
            sessionId: this.session.response.sessionId,
            signal: this.operation.signal
          });
          return true;
        }
        this.reportPlaybackFailure(error);
        return false;
      },
      progress: (positionMs) => {
        this.preserveRecoveryPosition = false;
        this.rememberRecoveryPosition(positionMs);
        this.playbackRecovery.observeProgress(positionMs);
        this.followLiveEdge(positionMs);
      },
      busy: () => this.isTransitioning(),
      loopError: (error, context) => this.handlePlaybackLoopError(error, context)
    });
    if (config.isLive) {
      this.emitter.on("segment", () => {
        if (!skipBufferedLiveGap(this.video)) return;
        this.rememberRecoveryPosition(currentTimeMs(this.video));
        this.deps.loop.wake();
      });
    }
    this.video.addEventListener?.("pause", this.onNativePause);
    this.stopPlaybackLifecycleObserver = observePlaybackLifecycle(
      {
        active: (active) => this.syncPlaybackLifecycle(active),
        wake: () => this.deps.loop.wake()
      },
      browserPlaybackLifecycleTargets(video2)
    );
    this.deps.mediaEvents.start();
    this.deps.stallWatchdog?.start();
  }
  video;
  config;
  emitter = new EventEmitter();
  deps;
  playerState = new PlayerState(this.emitter);
  playbackIntent = new PlaybackIntent();
  seekController = new SeekController();
  operation = new PlayerOperation();
  playbackAttempt = new PlayerOperation();
  playbackRecovery = new PlaybackRecovery();
  bufferedSeekRecovery = new BufferedSeekRecovery();
  transientMediaState;
  stopPageSuspensionObserver;
  stopPlaybackLifecycleObserver;
  liveEdgeFollower;
  session = null;
  pendingPrerollTargetMs = null;
  pendingLoadSeekMs = null;
  bufferKeepingRevision = null;
  loadTask = null;
  liveEdgeCatchUpTask = null;
  lifecycleResumeTask = null;
  sessionTransitions = new SessionTransitionQueue();
  audioOnly;
  recoveryPositionMs;
  preserveRecoveryPosition = false;
  playbackLifecycleActive = true;
  destroyed = false;
  seekStrategy;
  /** Subscribes to player events. */
  on(type, listener) {
    return this.emitter.on(type, listener);
  }
  /** Creates the initial playback session and fills the first media window. */
  load() {
    ensurePlayerAlive(this.destroyed);
    const task = this.loadInitialSession().catch((error) => {
      if (!isAbortError6(error)) this.reportPlaybackFailure(asError(error));
      throw error;
    });
    this.loadTask = task;
    const clearTask = () => {
      if (this.loadTask === task) this.loadTask = null;
    };
    void task.then(clearTask, clearTask);
    return task;
  }
  /** Creates and attaches the initial SABR session. */
  async loadInitialSession() {
    this.resetPlaybackRecovery();
    const revision = this.operation.next();
    const signal = this.operation.signal;
    this.playerState.set("loading");
    const startTimeMs = this.pendingLoadSeekMs ?? Math.max(0, Math.round(this.config.startTimeMs ?? 0));
    this.pendingLoadSeekMs = null;
    this.setPendingRecoveryPosition(startTimeMs);
    const response = await this.deps.playback.create(
      {
        videoId: this.config.videoId,
        videoItag: this.config.videoItag,
        audioItag: this.config.audioItag,
        audioTrackId: this.config.audioTrackId,
        startTimeMs,
        audioOnly: this.audioOnly,
        ...this.config.isLive ? { isLive: true } : {}
      },
      signal
    );
    await this.switchSession(response, startTimeMs, revision, signal);
  }
  /** Starts or resumes playback after loading. */
  async play() {
    ensurePlayerAlive(this.destroyed);
    this.playbackIntent.play();
    if (!this.session || this.isTransitioning()) return;
    if (this.video.ended && !this.config.isLive) {
      await this.seek(0);
      if (this.video.ended) return;
      return this.play();
    }
    const revision = this.playbackAttempt.next();
    const signal = this.playbackAttempt.signal;
    if (this.pendingPrerollTargetMs !== null) {
      const targetMs = this.pendingPrerollTargetMs;
      await this.runDecodePreroll(targetMs, true, signal);
      this.playbackAttempt.ensureCurrent(this.destroyed, revision);
      this.pendingPrerollTargetMs = null;
      this.playerState.set("playing");
      return;
    }
    await playMedia(this.video, signal);
    this.playbackAttempt.ensureCurrent(this.destroyed, revision);
    this.playerState.set("playing");
  }
  /** Pauses playback while preserving the current session and buffer. */
  pause() {
    this.playbackIntent.pause();
    this.playbackAttempt.abort();
    this.video.pause();
    if (!this.isTransitioning()) this.playerState.set("ready");
  }
  /** Seeks to a millisecond position without replacing the media element. */
  async seek(positionMs) {
    const targetMs = Math.max(0, Math.round(positionMs));
    if (this.loadTask || !this.session) return this.seekAfterLoad(targetMs);
    this.bufferedSeekRecovery.cancel();
    this.playbackIntent.capture(this.video.paused, this.isTransitioning());
    this.liveEdgeFollower.observeUserSeek(targetMs, this.session?.manifest.live);
    this.setPendingRecoveryPosition(targetMs);
    if (!this.isTransitioning() && canUseBufferedMediaSeek(this.video, targetMs)) {
      const completion = this.bufferedSeekRecovery.arm(
        this.video,
        targetMs,
        () => {
          this.preserveRecoveryPosition = false;
          this.rememberRecoveryPosition(currentTimeMs(this.video));
          this.deps.loop.wake();
        },
        (fallbackTargetMs, freshMediaSource) => {
          const restoreMediaState = freshMediaSource ? this.transientMediaState.preserve() : null;
          if (freshMediaSource) this.deps.media.requireFreshAttachment();
          const fallback = this.seekController.seek(
            fallbackTargetMs,
            `buffered-recovery:${fallbackTargetMs}`,
            (target) => this.performSeek(target),
            () => this.operation.abort()
          );
          return restoreMediaState ? fallback.finally(restoreMediaState) : fallback;
        }
      );
      try {
        this.video.currentTime = targetMs / 1e3;
      } catch (error) {
        this.bufferedSeekRecovery.cancel();
        throw error;
      }
      this.emitter.emit({ type: "seek", positionMs: targetMs });
      this.deps.loop.wake();
      return completion;
    }
    return this.seekController.seek(
      targetMs,
      `seek:${targetMs}`,
      (target) => this.performSeek(target),
      () => this.operation.abort()
    );
  }
  /** Applies the latest seek requested before the initial session became active. */
  seekAfterLoad(targetMs) {
    this.pendingLoadSeekMs = targetMs;
    this.setPendingRecoveryPosition(targetMs);
    const loadTask = this.loadTask;
    if (!loadTask) return Promise.resolve();
    return loadTask.then(
      () => {
        if (this.destroyed || this.pendingLoadSeekMs !== targetMs) return;
        this.pendingLoadSeekMs = null;
        return this.seek(targetMs);
      },
      () => void 0
    );
  }
  /** Switches formats at the current position without changing playback intent. */
  async setQuality(quality) {
    this.playbackIntent.capture(this.video.paused, this.isTransitioning());
    const targetMs = currentTimeMs(this.video);
    const key = `quality:${targetMs}:${quality.videoItag}:${quality.audioItag}:${quality.audioTrackId ?? ""}`;
    return this.seekController.seek(
      targetMs,
      key,
      (target) => this.performSeek(target, quality),
      () => this.operation.abort()
    );
  }
  /** Switches between audio-only and audiovisual playback on the active session. */
  async setAudioOnly(audioOnly) {
    ensurePlayerAlive(this.destroyed);
    if (this.audioOnly === audioOnly && this.session?.audioOnly === audioOnly) return;
    const previous = this.audioOnly;
    this.audioOnly = audioOnly;
    if (!this.session && this.loadTask) await this.loadTask;
    ensurePlayerAlive(this.destroyed);
    if (this.audioOnly !== audioOnly) return;
    if (this.session?.audioOnly === audioOnly) {
      return;
    }
    this.playbackIntent.capture(this.video.paused, this.isTransitioning());
    const targetMs = currentTimeMs(this.video);
    try {
      await this.seekController.seek(
        targetMs,
        `mode:${targetMs}:${audioOnly}`,
        (target) => this.performModeSwitch(target, audioOnly),
        () => this.operation.abort()
      );
    } catch (error) {
      if (this.audioOnly === audioOnly) this.audioOnly = previous;
      throw error;
    }
  }
  /** Returns current state, timing, buffer, and session diagnostics. */
  snapshot() {
    return createSnapshot(this.video, this.playerState.value, this.session);
  }
  /** Reports whether Player is temporarily changing media element preferences. */
  isApplyingTransientMediaState() {
    return this.transientMediaState.active;
  }
  onNativePause = () => {
    if (!this.destroyed && !this.isTransitioning() && !this.transientMediaState.active && !this.video.seeking) {
      this.playbackIntent.pause();
      if (this.playerState.value === "playing" || this.playerState.value === "buffering") {
        this.playerState.set("ready");
      }
    }
  };
  /** Aborts pending work and releases all media and event resources. */
  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    this.video.removeEventListener?.("pause", this.onNativePause);
    this.operation.abort();
    this.playbackAttempt.abort();
    this.transientMediaState.restore();
    this.stopPageSuspensionObserver();
    this.stopPlaybackLifecycleObserver();
    this.bufferedSeekRecovery.cancel();
    this.seekController.reset();
    this.pendingPrerollTargetMs = null;
    this.deps.destroy();
    this.emitter.clear();
    this.playerState.destroy();
  }
  /** Switches between audio only and video while the current media keeps playing until the swap. */
  async performModeSwitch(positionMs, audioOnly) {
    ensurePlayerAlive(this.destroyed);
    const current2 = this.session;
    const nowMs = currentTimeMs(this.video);
    const plan = current2 && !this.video.paused && !this.config.isLive ? planModeHandoff(this.deps.media.bufferedRanges(), nowMs, sessionTrackKinds(current2)) : null;
    if (!current2 || !plan) return this.performSeek(positionMs, void 0, audioOnly);
    this.bufferedSeekRecovery.cancel();
    this.resetPlaybackRecovery();
    const revision = this.operation.next();
    const signal = this.operation.signal;
    this.recoveryPositionMs = plan.targetMs;
    this.deps.loop.stop();
    await this.deps.loop.quiesce();
    this.operation.ensureCurrent(this.destroyed, revision);
    const handoff = async (manifest) => {
      const handoffMs = chooseHandoffMs(manifest, plan, currentTimeMs(this.video));
      const windowStartMs = firstSegmentStartMs(manifest) ?? plan.targetMs;
      this.deps.scheduler.prime(
        manifest,
        decodeStartMs(manifest, handoffMs),
        handoffMs + MODE_SWITCH_BUFFER_MS,
        signal
      );
      const startMs = Math.max(windowStartMs, await waitForPlayhead(this.video, handoffMs, signal));
      this.operation.ensureCurrent(this.destroyed, revision);
      if (isWebKitMediaElement(this.video)) this.deps.media.requireFreshAttachment();
      this.playerState.set("seeking");
      this.emitter.emit({ type: "seek", positionMs: startMs });
      this.video.pause();
      this.setPendingRecoveryPosition(startMs);
      return startMs;
    };
    try {
      const response = await this.deps.playback.seek(
        current2.response.sessionId,
        plan.targetMs,
        { audioOnly },
        signal
      );
      await this.switchSession(
        response,
        plan.targetMs,
        revision,
        signal,
        void 0,
        audioOnly,
        false,
        true,
        handoff
      );
    } catch (error) {
      await this.handleSeekOperationFailure(
        error,
        current2,
        revision,
        signal,
        currentTimeMs(this.video)
      );
    } finally {
      this.deps.scheduler.discardPrimed();
    }
  }
  /** Executes the latest coalesced seek or quality operation. */
  async performSeek(positionMs, quality, audioOnly = this.audioOnly, userInitiated = true) {
    ensurePlayerAlive(this.destroyed);
    this.bufferedSeekRecovery.cancel();
    const current2 = this.session;
    const targetMs = Math.max(0, Math.round(positionMs));
    if (!current2) {
      void this.seekAfterLoad(targetMs).catch((error) => {
        if (!isAbortError6(error)) this.reportPlaybackFailure(asError(error));
      });
      return;
    }
    if (userInitiated) this.resetPlaybackRecovery();
    const revision = this.operation.next();
    const signal = this.operation.signal;
    this.setPendingRecoveryPosition(targetMs);
    if (isWebKitMediaElement(this.video)) this.deps.media.requireFreshAttachment();
    if (!quality) {
      this.deps.loop.stop();
      await this.deps.loop.quiesce();
      this.operation.ensureCurrent(this.destroyed, revision);
    }
    this.playerState.set("seeking");
    if (!quality) this.video.pause();
    this.emitter.emit({ type: "seek", positionMs: targetMs });
    try {
      const response = await this.deps.playback.seek(
        current2.response.sessionId,
        targetMs,
        { ...quality, audioOnly },
        signal
      );
      const session = await this.switchSession(
        response,
        targetMs,
        revision,
        signal,
        quality,
        audioOnly,
        true
      );
      if (quality) emitQuality(this.emitter, session);
    } catch (error) {
      await this.handleSeekOperationFailure(error, current2, revision, signal, targetMs);
    }
  }
  /** Recovers recoverable seek failures or restores session playback before rethrowing. */
  async handleSeekOperationFailure(error, current2, revision, signal, recoveryPositionMs) {
    if (!this.destroyed && this.operation.isCurrent(revision) && this.session === current2) {
      if (isRecoverableSeekError(error)) {
        const handled = await this.handlePlaybackLoopError(
          error,
          { sessionId: current2.response.sessionId, signal },
          recoveryPositionMs
        );
        if (!handled && !this.destroyed && this.operation.isCurrent(revision) && this.session === current2 && !this.playbackRecovery.active) {
          this.restoreUnrecoveredSessionPlayback();
        }
        return;
      }
      this.restoreUnrecoveredSessionPlayback();
    }
    throw error;
  }
  /** Restores loop scheduling and playback state after a failed transition stays on the session. */
  restoreUnrecoveredSessionPlayback() {
    this.preserveRecoveryPosition = false;
    this.deps.loop.start();
    this.playerState.set(this.video.paused ? "ready" : "playing");
  }
  /** Loads and activates a replacement backend playback session. */
  async switchSession(response, startTimeMs, revision, signal, quality, audioOnly = this.audioOnly, finalizePausedSeek = false, allowWindowRecovery = true, handoff) {
    return this.enqueueSessionTransition(
      () => this.activateSession(
        response,
        startTimeMs,
        revision,
        signal,
        quality,
        audioOnly,
        finalizePausedSeek,
        allowWindowRecovery,
        handoff
      )
    );
  }
  /** Quiesces old media work before attaching and starting a replacement session. */
  async activateSession(response, startTimeMs, revision, signal, quality, audioOnly = this.audioOnly, finalizePausedSeek = false, allowWindowRecovery = true, handoff) {
    let attachmentStateActive = false;
    const quiesce = async () => {
      if (quality && !attachmentStateActive) {
        this.deps.loop.stop();
        this.video.pause();
        this.transientMediaState.beginAttachment();
        attachmentStateActive = true;
      }
      await this.deps.loop.quiesce();
      this.operation.ensureCurrent(this.destroyed, revision);
    };
    if (!quality) await quiesce();
    const restoreAutoplay = this.session ? suspendAutoplay(this.video) : null;
    try {
      const load2 = allowWindowRecovery ? loadPlayerSession : loadPlayerSessionOnce;
      const session = await load2({
        deps: this.deps,
        config: { ...this.config, audioOnly },
        video: this.video,
        response,
        current: this.session,
        quality,
        startTimeMs,
        signal,
        recovery: this.playbackRecovery,
        ...quality ? { beforeAttach: quiesce } : {},
        ...handoff ? { handoff, startupBufferMs: MODE_SWITCH_BUFFER_MS } : {},
        ...this.bufferKeepingRevision === revision ? { keepBufferedMedia: true } : {}
      });
      this.operation.ensureCurrent(this.destroyed, revision);
      const resolvedStartTimeMs = session.response.startTimeMs ?? session.manifest.startTimeMs ?? startTimeMs;
      this.recoveryPositionMs = resolvedStartTimeMs;
      if (shouldApplySessionPosition(resolvedStartTimeMs, finalizePausedSeek)) {
        this.seekStrategy.alignSessionPosition({
          video: this.video,
          resolvedStartTimeMs,
          manifest: session.manifest,
          finalizePausedSeek,
          shouldResume: this.playbackIntent.shouldResume,
          transientMediaState: this.transientMediaState
        });
      }
      this.session = session;
      alignPlayheadToBufferedRange(this.video);
      this.pendingPrerollTargetMs = await this.seekStrategy.executeSessionSeek({
        video: this.video,
        resolvedStartTimeMs,
        manifest: session.manifest,
        signal,
        finalizePausedSeek,
        shouldResume: this.playbackIntent.shouldResume,
        handoff: Boolean(handoff),
        transientMediaState: this.transientMediaState,
        fillBuffer: () => this.deps.loop.fillOnce()
      });
      this.transientMediaState.releasePrerollHold();
      await waitForNativeSeek(this.video, signal);
      await this.playbackIntent.apply(this.video, signal);
      this.operation.ensureCurrent(this.destroyed, revision);
      this.preserveRecoveryPosition = false;
      this.playbackRecovery.complete(currentTimeMs(this.video));
      this.liveEdgeFollower.initialize(currentTimeMs(this.video), session.manifest.live);
      if (this.playbackLifecycleActive) {
        this.deps.loop.start();
        this.deps.loop.wake();
      }
      emitManifest(this.emitter, session.response, session);
      this.playerState.set(this.video.paused ? "ready" : "playing");
      return session;
    } finally {
      if (attachmentStateActive) this.transientMediaState.restore();
      this.transientMediaState.releasePrerollHold();
      restoreAutoplay?.();
    }
  }
  /** Applies a bounded decode preroll using the player-owned media override. */
  async runDecodePreroll(targetMs, resumePlayback, signal, requireFrame = false) {
    await this.deps.loop.fillOnce();
    return runDecodePreroll(
      this.video,
      targetMs,
      resumePlayback,
      signal,
      requireFrame,
      this.transientMediaState
    );
  }
  /** Recovers terminal playback windows within the bounded fresh-session budget. */
  handlePlaybackLoopError(error, context, recoveryPositionMs) {
    if (this.destroyed || context.signal.aborted) return Promise.resolve(false);
    const current2 = this.session;
    const sessionId = context.sessionId;
    if (!current2 || sessionId === null || sessionId !== current2.response.sessionId) {
      return Promise.resolve(false);
    }
    if (!isRecoverablePlaybackError(error)) {
      this.reportPlaybackFailure(error);
      return Promise.resolve(true);
    }
    if (recoveryPositionMs !== void 0) {
      this.setPendingRecoveryPosition(recoveryPositionMs);
    } else if (!isRecoverableDecodeError(error) && !this.preserveRecoveryPosition) {
      this.rememberRecoveryPosition(currentTimeMs(this.video));
    }
    const positionMs = this.recoveryPositionMs;
    let takesOver = recoveryPositionMs === void 0 && !isRecoverableDecodeError(error) && !this.preserveRecoveryPosition && this.deps.media.continues(current2.manifest);
    const keptPlaying = takesOver;
    const startMs = () => keptPlaying ? Math.max(positionMs, currentTimeMs(this.video)) : positionMs;
    if (!this.video.paused) this.playbackIntent.play();
    const decision = this.playbackRecovery.begin(sessionId);
    if (decision === "ignore") return Promise.resolve(false);
    if (decision === "exhausted") {
      this.reportPlaybackFailure(error);
      return Promise.resolve(true);
    }
    const revision = this.operation.next();
    const signal = this.operation.signal;
    this.bufferKeepingRevision = isRecoverableDecodeError(error) ? null : revision;
    this.deps.loop.stop();
    if (!takesOver) this.playerState.set("buffering");
    return recoverPlaybackSession({
      recovery: this.playbackRecovery,
      current: current2,
      error,
      videoId: this.config.videoId,
      isLive: this.config.isLive === true,
      startTimeMs: positionMs,
      signal,
      create: (request, recoverySignal) => this.deps.playback.create(
        takesOver ? {
          ...request,
          startTimeMs: takeoverStartMs(this.deps.media, this.video, current2.manifest)
        } : { ...request, startTimeMs: startMs() },
        recoverySignal
      ),
      ensureCurrent: () => this.operation.ensureCurrent(this.destroyed, revision),
      switchSession: (response, quality) => {
        if (takesOver) {
          takesOver = false;
          return this.continueOn(response, current2, revision, signal);
        }
        this.playerState.set("buffering");
        return this.switchSession(
          response,
          startMs(),
          revision,
          signal,
          quality,
          current2.audioOnly,
          false,
          false
        );
      }
    }).then((session) => {
      if (this.operation.isCurrent(revision) && session.videoItag !== current2.videoItag) {
        emitQuality(this.emitter, session);
      }
    }).catch((recoveryError) => {
      if (isAbortError6(recoveryError)) {
        this.playbackRecovery.interrupted(sessionId);
        return;
      }
      if (!this.destroyed && this.operation.isCurrent(revision)) {
        this.reportPlaybackFailure(asError(recoveryError));
      }
    }).finally(() => {
      this.playbackRecovery.finish(sessionId);
    }).then(() => true);
  }
  /** Moves to a new session while the element goes on playing what it holds. */
  continueOn(response, current2, revision, signal) {
    return this.enqueueSessionTransition(async () => {
      const session = await takeOverSession({
        deps: this.deps,
        video: this.video,
        current: current2,
        response,
        signal
      });
      this.operation.ensureCurrent(this.destroyed, revision);
      this.session = session;
      this.playbackRecovery.complete(currentTimeMs(this.video));
      if (this.playbackLifecycleActive) {
        this.deps.loop.start();
        this.deps.loop.wake();
      }
      emitManifest(this.emitter, session.response, session);
      return session;
    });
  }
  /** Starts a new recovery episode for an explicit user operation. */
  resetPlaybackRecovery() {
    this.playbackRecovery.reset();
  }
  /** Stops hidden paused sessions and resumes them without replacing media state. */
  syncPlaybackLifecycle(active) {
    const wasActive = this.playbackLifecycleActive;
    this.playbackLifecycleActive = active;
    if (!active) {
      this.deps.loop.stop();
      return;
    }
    if (this.destroyed || !this.session || this.isTransitioning() || this.playerState.value === "error") {
      return;
    }
    if (!wasActive) this.deps.loop.start();
    this.deps.loop.wake();
    this.resumeLifecyclePlayback();
  }
  /** Restores playback when WebKit pauses media during a page or orientation transition. */
  resumeLifecyclePlayback() {
    if (this.lifecycleResumeTask || !this.playbackIntent.shouldResume || !this.video.paused || !this.session) {
      return;
    }
    const session = this.session;
    const recoveryTargetMs = lifecycleRecoveryTarget(
      this.recoveryPositionMs,
      currentTimeMs(this.video),
      this.video.ended
    );
    const resume = recoveryTargetMs === null ? tryResumePlayback(this.video) : this.seekController.seek(
      recoveryTargetMs,
      `lifecycle:${recoveryTargetMs}`,
      (target) => this.performSeek(target, void 0, this.audioOnly, false),
      () => this.operation.abort()
    ).then(() => !this.video.paused);
    const task = resume.then((resumed) => {
      if (!resumed || this.destroyed || !this.playbackLifecycleActive || !this.playbackIntent.shouldResume || this.session !== session) {
        return;
      }
      this.playerState.set(this.video.paused ? "ready" : "playing");
      if (!this.video.paused) this.deps.loop.wake();
    }).catch((error) => {
      if (!isAbortError6(error) && !this.destroyed && this.playbackIntent.shouldResume && this.session === session) {
        this.reportPlaybackFailure(asError(error));
      }
    }).finally(() => {
      if (this.lifecycleResumeTask === task) this.lifecycleResumeTask = null;
    });
    this.lifecycleResumeTask = task;
  }
  /** Publishes one final playback failure and aborts pending media work. */
  reportPlaybackFailure(error) {
    if (this.destroyed) return;
    if (!this.preserveRecoveryPosition) {
      this.rememberRecoveryPosition(currentTimeMs(this.video));
    }
    this.playbackRecovery.reportOnce(error, (failure2) => {
      this.operation.abort();
      this.deps.loop.stop();
      this.playerState.fail(failure2, this.recoveryPositionMs);
    });
  }
  /** Records an explicit seek/load position until media playback reaches it. */
  setPendingRecoveryPosition(positionMs) {
    this.recoveryPositionMs = Math.max(0, Math.round(positionMs));
    this.preserveRecoveryPosition = true;
  }
  /** Keeps the last usable media position across source teardown. */
  rememberRecoveryPosition(positionMs) {
    if (Number.isFinite(positionMs) && positionMs > 0) {
      this.recoveryPositionMs = Math.round(positionMs);
    }
  }
  /** Keeps active live playback within the configured edge latency. */
  followLiveEdge(positionMs) {
    if (this.destroyed || this.liveEdgeCatchUpTask) return;
    const targetMs = this.liveEdgeFollower.nextTarget({
      positionMs,
      live: this.session?.manifest.live,
      paused: this.video.paused,
      busy: this.isTransitioning(),
      nowMs: Date.now()
    });
    if (targetMs === null) return;
    this.playbackIntent.capture(this.video.paused, this.isTransitioning());
    const task = this.seekController.seek(
      targetMs,
      `live-edge:${targetMs}`,
      (target) => this.performSeek(target, void 0, this.audioOnly, false),
      () => this.operation.abort()
    ).catch((error) => {
      if (!isAbortError6(error)) this.rememberRecoveryPosition(currentTimeMs(this.video));
    }).finally(() => {
      if (this.liveEdgeCatchUpTask === task) this.liveEdgeCatchUpTask = null;
    });
    this.liveEdgeCatchUpTask = task;
  }
  /** Serializes MediaSource ownership transitions. */
  enqueueSessionTransition(work) {
    return this.sessionTransitions.enqueue(work);
  }
  /** Reports whether loading, seeking, a session switch, or recovery owns the media element. */
  isTransitioning() {
    return this.loadTask !== null || this.seekController.busy || this.sessionTransitions.active || this.playbackRecovery.active;
  }
  /** Applies media element state unless a player transition owns the state. */
  applyMediaState(state) {
    if ((state === "playing" || state === "buffering") && this.isTransitioning()) return;
    this.playerState.set(state);
  }
};
function lifecycleRecoveryTarget(recoveryPositionMs, currentPositionMs, ended) {
  if (ended || recoveryPositionMs < 2e3) return null;
  return currentPositionMs + 2e3 < recoveryPositionMs ? recoveryPositionMs : null;
}
function isAbortError6(error) {
  return error instanceof DOMException && error.name === "AbortError";
}
function asError(error) {
  return error instanceof Error ? error : new Error("SABR playback recovery failed");
}
function isRecoverableDecodeError(error) {
  return error instanceof MediaElementPlaybackError && error.code === 3;
}
var TRANSIENT_HTTP_STATUSES = /* @__PURE__ */ new Set([429, 502, 503, 504]);
function isRecoverablePlaybackError(error) {
  return error instanceof PlaybackWindowRecoveryError || error instanceof PlaybackWindowTimeoutError || isRecoverableDecodeError(error) || error instanceof TypeTypeHttpError && TRANSIENT_HTTP_STATUSES.has(error.status);
}
function isRecoverableSeekError(error) {
  return error instanceof Error && isRecoverablePlaybackError(error);
}
function isWebKitMediaElement(video2) {
  return typeof video2.webkitSupportsFullscreen === "boolean";
}

// web/app.ts
var audioUnlocked = false;
document.addEventListener("pointerdown", () => {
  if (audioUnlocked) return;
  audioUnlocked = true;
  const a = document.createElement("audio");
  a.src = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=";
  a.play().then(() => a.pause()).catch(() => {
  });
}, { once: true });
var TransientErrorGuard = class {
  constructor(escalate, maxErrors = 3, stallMs = 6e4) {
    this.escalate = escalate;
    this.maxErrors = maxErrors;
    this.stallMs = stallMs;
  }
  escalate;
  maxErrors;
  stallMs;
  failures = 0;
  stallTimer = null;
  absorb(error) {
    this.failures++;
    if (this.failures >= this.maxErrors) {
      this.reset();
      return false;
    }
    this.stallTimer ??= setTimeout(() => {
      this.reset();
      this.escalate();
    }, this.stallMs);
    return true;
  }
  recordProgress() {
    this.reset();
  }
  reset() {
    this.failures = 0;
    if (this.stallTimer !== null) clearTimeout(this.stallTimer);
    this.stallTimer = null;
  }
};
function el(id) {
  const found = document.getElementById(id);
  if (!found) throw new Error(`missing #${id}`);
  return found;
}
function isOn(row) {
  return row.querySelector(".toggle-switch").classList.contains("on");
}
function setToggle(row, on) {
  row.querySelector(".toggle-switch").classList.toggle("on", on);
  row.setAttribute("aria-checked", String(on));
}
var video = el("video");
var linkField = el("link");
var playerBox = el("player");
var playerSlot = el("player-slot");
var stage = el("stage");
var poster = el("poster");
var stepBox = el("step");
var bigPlay = el("bigplay");
var errorBox = el("error");
var seekBar = el("seek");
var tip = el("tip");
var playButton = el("play");
var muteButton = el("mute");
var volume = el("volume");
var qualitySelect = el("quality");
var trackSelect = el("track");
var audioOnlyBox = el("audioonly");
var subsSelect = el("subs");
var speedSelect = el("speed");
var loopBox = el("loop");
var statsOverlay = el("stats-overlay");
var statsContent = el("stats-content");
var pipButton = el("pip");
var marks = el("marks");
var thumb = el("thumb");
var chapterBox = el("chapter");
var bezel = el("bezel");
var settingsPanel = el("settings-panel");
var settingsBtn = el("settings-btn");
var subsBtn = el("subs-btn");
var speedRange = el("speed-range");
var speedValue = el("speed-value");
var theaterButton = el("theater");
var miniClose = el("mini-close");
var ctxMenu = el("ctx-menu");
var spinner = el("spinner");
var qualityBadge = el("quality-badge");
var chapterBar = el("chapter-bar");
var shortcutsOverlay = el("shortcuts-overlay");
var subStyleRow = document.querySelector('[data-page="sub-style"]');
var audioCtx = null;
var gainNode = null;
var sourceNode = null;
function ensureAudioAmplifier() {
  if (audioCtx) return;
  audioCtx = new AudioContext();
  gainNode = audioCtx.createGain();
  sourceNode = audioCtx.createMediaElementSource(video);
  sourceNode.connect(gainNode);
  gainNode.connect(audioCtx.destination);
}
var nativeAudio = document.createElement("audio");
nativeAudio.preload = "auto";
stage.appendChild(nativeAudio);
nativeAudio.style.display = "none";
var nativeAudioActive = false;
var audioModeBadge = null;
var runCounter = 0;
var current = null;
var infoRequest = null;
var measures = emptyMeasures();
var status = null;
var cpuPercent = null;
var lastVideoId = "";
var dragMs = null;
var pendingSeekMs = null;
var serverError = "";
var subtitleTrack = null;
var playedMs = 0;
var sponsorSkipEnabled = true;
var idleTimer;
function emptyMeasures() {
  return { infoMs: null, totalMs: null, engineMs: null, waits: 0, waitMs: 0, started: false, seekMs: null, qualityMs: null };
}
var nativeFetch = window.fetch.bind(window);
window.fetch = (async (input, init) => {
  const response = await nativeFetch(input, init);
  const url = input instanceof Request ? input.url : String(input);
  if (!response.ok && url.includes("/api/sabr/")) {
    void response.clone().json().then(
      (body) => {
        serverError = [body.error, body.detail, body.code && `(${body.code})`].filter(Boolean).join(" ");
      },
      () => void 0
    );
  }
  return response;
});
function showStep(text) {
  stepBox.hidden = text === null;
  stepBox.textContent = text ?? "";
}
function showError(message, detail = "") {
  showStep(null);
  errorBox.textContent = detail ? `${message}
${detail}` : message;
  errorBox.hidden = false;
}
function clearError() {
  errorBox.hidden = true;
  serverError = "";
}
function failure(message, error) {
  const reason = error instanceof Error ? error.message : String(error);
  setTimeout(() => {
    const detail = serverError || reason;
    if (/attestation|sabr_upstream_refused/.test(detail)) {
      showError("YouTube refuse la suite de cette vid\xE9o : son contr\xF4le anti-robot n'a pas accept\xE9 la session anonyme du service. Seule la premi\xE8re minute environ est lisible.", detail);
    } else showError(message, detail);
  }, 50);
}
function updateQualityBadge(label) {
  const height = Number(/(\d+)p/.exec(label)?.[1] ?? 0);
  const badge = height >= 2160 ? "4K" : height >= 1440 ? "QHD" : height >= 720 ? "HD" : "";
  qualityBadge.textContent = badge;
  qualityBadge.hidden = !badge;
}
function codecName(mime) {
  if (mime.includes("avc1")) return "H.264";
  if (mime.includes("av01")) return "AV1";
  if (mime.includes("vp9") || mime.includes("vp09")) return "VP9";
  if (mime.includes("opus")) return "Opus";
  if (mime.includes("mp4a")) return "AAC";
  return mime.split(";")[0] ?? mime;
}
function codecs(mime) {
  return /codecs="([^"]+)"/.exec(mime)?.[1] ?? mime;
}
function resolution(f) {
  return Number.parseInt(f.qualityLabel, 10) || f.height;
}
function codecRank(f) {
  const name = codecName(f.mimeType);
  if (name === "H.264") return resolution(f) <= 1080 ? 0 : 3;
  return name === "VP9" ? 1 : 2;
}
function pictureLabel(f) {
  return f.qualityLabel || `${f.height}p`;
}
function formatLabel(f) {
  return `${codecName(f.mimeType)} ${resolution(f)}p`;
}
function playableFormats(formats) {
  const supported = formats.filter((f) => isMseTypeSupported(f.mimeType));
  const sdr = supported.filter((f) => !f.hdr);
  return sdr.length ? sdr : supported;
}
function qualityList(formats) {
  const byLabel = /* @__PURE__ */ new Map();
  for (const f of playableFormats(formats)) {
    const label = pictureLabel(f);
    const best = byLabel.get(label);
    if (!best || codecRank(f) < codecRank(best) || codecRank(f) === codecRank(best) && f.bitrate > best.bitrate) byLabel.set(label, f);
  }
  return [...byLabel.values()].sort((a, b) => resolution(b) - resolution(a) || b.height - a.height || b.bitrate - a.bitrate);
}
function audioScore(a, b) {
  return Number(b.original) - Number(a.original) || Number(a.drc) - Number(b.drc) || b.bitrate - a.bitrate;
}
function supportedAudio(info) {
  return info.audio.filter((f) => isMseTypeSupported(f.mimeType)).sort(audioScore);
}
function pickAudio(info) {
  const all = supportedAudio(info);
  const wanted = all.filter((f) => f.itag === info.defaultAudioItag && f.trackId === info.defaultAudioTrackId);
  return wanted.find((f) => !f.drc) ?? wanted[0] ?? all[0];
}
function fillMenus(p) {
  qualitySelect.replaceChildren(...p.qualities.map((f) => new Option(`${f.qualityLabel || `${f.height}p`} (${codecName(f.mimeType)})`, String(f.itag))));
  qualitySelect.value = String(p.quality.itag);
  updateQualityBadge(pictureLabel(p.quality));
  qualitySelect.disabled = p.qualities.length < 2 || isOn(audioOnlyBox);
  const tracks = /* @__PURE__ */ new Map();
  const codec = codecName(p.audio.mimeType);
  const all = supportedAudio(p.info);
  for (const f of [...all.filter((a) => codecName(a.mimeType) === codec), ...all]) {
    if (f.trackId !== null && !tracks.has(f.trackId)) tracks.set(f.trackId, f);
  }
  trackSelect.replaceChildren(...[...tracks.values()].map((f) => new Option(f.trackName || (f.trackId ?? ""), f.trackId ?? "")));
  trackSelect.hidden = tracks.size < 2;
  if (p.audio.trackId !== null) trackSelect.value = p.audio.trackId;
}
function removeSubtitles() {
  subsBtn.classList.remove("active");
  if (!subtitleTrack) return;
  subtitleTrack.track.mode = "disabled";
  subtitleTrack.remove();
  subtitleTrack = null;
}
function fillSubtitles(captions) {
  subsSelect.replaceChildren(new Option("D\xE9sactiv\xE9", ""), ...captions.map((c) => new Option(c.auto ? `${c.label} (${c.language})` : c.label, c.vssId)));
  subsSelect.hidden = captions.length === 0;
  subsBtn.hidden = captions.length === 0;
  if (subStyleRow) subStyleRow.hidden = captions.length === 0;
}
function selectSubtitles(captions) {
  removeSubtitles();
  const caption = captions.find((c) => c.vssId === subsSelect.value);
  if (!caption) return;
  const track = document.createElement("track");
  track.kind = "subtitles";
  track.srclang = caption.language;
  track.label = caption.label;
  track.src = `/api/subtitles?v=${lastVideoId}&lang=${encodeURIComponent(caption.vssId)}`;
  track.addEventListener("error", () => {
    if (subtitleTrack === track) showError("Les sous-titres n'ont pas pu \xEAtre charg\xE9s.");
  });
  video.append(track);
  track.track.mode = "showing";
  subtitleTrack = track;
  subsBtn.classList.add("active");
}
function fillMarks(info) {
  const chapters = info.isLive || !info.durationMs ? [] : info.chapters.slice(1);
  const els = chapters.map((c) => {
    const mark = document.createElement("div");
    mark.className = "mark";
    mark.style.left = `${c.startMs / info.durationMs * 100}%`;
    return mark;
  });
  marks.replaceChildren(...els);
}
var sponsorColors = {
  sponsor: "rgba(0, 212, 0, .55)",
  selfpromo: "rgba(255, 255, 0, .45)",
  interaction: "rgba(204, 0, 255, .45)",
  intro: "rgba(0, 255, 255, .45)",
  outro: "rgba(2, 2, 255, .45)",
  preview: "rgba(8, 131, 177, .45)",
  music_offtopic: "rgba(255, 127, 0, .45)",
  filler: "rgba(127, 127, 127, .45)",
  poi_highlight: "rgba(255, 0, 0, .45)"
};
function fillSponsorMarks(segments, durationMs2) {
  if (!durationMs2) return;
  const container = document.getElementById("sponsor-marks") ?? (() => {
    const d = document.createElement("div");
    d.id = "sponsor-marks";
    d.style.cssText = "position:absolute;left:0;right:0;top:0;bottom:0;pointer-events:none;";
    seekBar.querySelector(".track")?.appendChild(d);
    return d;
  })();
  container.replaceChildren(...segments.filter((s) => s.action === "skip").map((s) => {
    const bar = document.createElement("div");
    bar.style.cssText = `position:absolute;top:0;bottom:0;left:${s.startTime / durationMs2 * 100}%;width:${(s.endTime - s.startTime) / durationMs2 * 100}%;background:${sponsorColors[s.category] ?? "rgba(0,212,0,.55)"};`;
    bar.title = s.category;
    return bar;
  }));
}
function checkSponsorSkip(nowMs) {
  if (!sponsorSkipEnabled || !current) return;
  for (const s of current.sponsorSegments) {
    if (s.action !== "skip") continue;
    if (nowMs >= s.startTime && nowMs < s.endTime - 500) {
      if (nativeAudioActive) nativeAudio.currentTime = s.endTime / 1e3;
      else void seek(s.endTime);
      return;
    }
  }
}
function chapterAt(ms) {
  return current?.info.chapters.findLast((c) => c.startMs <= ms)?.title ?? "";
}
function applySpeed() {
  video.defaultPlaybackRate = video.playbackRate = Number(speedSelect.value);
}
function stepSpeed(step) {
  speedSelect.value = String(Math.min(2, Math.max(0.25, Number(speedSelect.value) + step)));
  applySpeed();
}
function applyLoop() {
  video.loop = isOn(loopBox);
}
function togglePip() {
  if (!document.pictureInPictureEnabled) return;
  if (document.pictureInPictureElement) void document.exitPictureInPicture().catch(() => void 0);
  else void video.requestPictureInPicture().catch(() => void 0);
}
function endPlayback() {
  const p = current;
  current = null;
  if (!p) return;
  if (nativeAudioActive) {
    nativeAudio.pause();
    nativeAudio.removeAttribute("src");
    nativeAudioActive = false;
    showAudioBadge(false);
    clearMediaSession();
  }
  const sessionId = p.engine.snapshot().sessionId;
  p.engine.destroy();
  if (sessionId) {
    void nativeFetch(`/api/sabr/playback/${encodeURIComponent(sessionId)}`, { method: "DELETE", keepalive: true }).catch(() => void 0);
  }
}
async function load(link) {
  const run = ++runCounter;
  const clickAt = performance.now();
  infoRequest?.abort();
  infoRequest = new AbortController();
  endPlayback();
  clearError();
  measures = emptyMeasures();
  dragMs = pendingSeekMs = null;
  lastVideoId = "";
  bigPlay.hidden = true;
  poster.hidden = true;
  el("title").textContent = "";
  el("author").textContent = "";
  chapterBox.textContent = "";
  marks.replaceChildren();
  removeSubtitles();
  subsSelect.replaceChildren();
  subsSelect.hidden = true;
  playedMs = 0;
  applySpeed();
  applyLoop();
  qualitySelect.replaceChildren();
  qualitySelect.disabled = true;
  updateQualityBadge("");
  trackSelect.hidden = true;
  showStep("Ouverture de la session YouTube\u2026");
  let info;
  try {
    const response = await nativeFetch(`/api/video?url=${encodeURIComponent(link)}`, { signal: infoRequest.signal });
    const body = await response.json();
    if (run !== runCounter) return;
    if (!response.ok) {
      showError(body.error ?? "La vid\xE9o n'a pas pu \xEAtre ouverte.", body.detail ?? "");
      return;
    }
    info = body;
  } catch (error) {
    if (run === runCounter) showError("Le service ne r\xE9pond pas.", error instanceof Error ? error.message : "");
    return;
  }
  measures.infoMs = info.infoMs;
  lastVideoId = info.videoId;
  const start = Math.floor(info.startMs / 1e3);
  history.replaceState(null, "", `?v=${info.videoId}${start ? `&t=${start}` : ""}`);
  el("title").textContent = info.title;
  el("author").textContent = info.author;
  fillSubtitles(info.captions);
  fillMarks(info);
  if (info.thumbnailUrl) {
    poster.src = info.thumbnailUrl;
    poster.hidden = false;
  }
  const qualities = qualityList(info.video);
  const quality = qualities.find((f) => resolution(f) <= 1080) ?? qualities[qualities.length - 1];
  const audio = pickAudio(info);
  if (!quality || !audio) {
    showError("Ce navigateur ne sait lire aucun des formats de cette vid\xE9o.");
    return;
  }
  showStep("Chargement des premiers segments\u2026");
  let p;
  try {
    const engine = new TypeTypeMsePlayer(video, {
      endpoint: `${location.origin}/api`,
      videoId: info.videoId,
      videoItag: quality.itag,
      audioItag: audio.itag,
      audioTrackId: audio.trackId,
      isLive: info.isLive,
      startTimeMs: info.startMs,
      audioOnly: isOn(audioOnlyBox)
    });
    const errorGuard = new TransientErrorGuard(() => {
      if (current?.run === run) failure("La lecture est bloqu\xE9e par des erreurs r\xE9p\xE9t\xE9es.", "transient_stall");
    });
    p = {
      run,
      info,
      engine,
      qualities,
      quality,
      audio,
      clickAt,
      loadAt: performance.now(),
      blocked: false,
      busy: 0,
      seekSerial: 0,
      switchSerial: 0,
      waitSince: null,
      errorGuard,
      sponsorSegments: info.sponsorSegments ?? []
    };
    current = p;
    fillMenus(p);
    engine.on("error", (event) => {
      if (event.type === "error" && current === p) {
        if (!errorGuard.absorb(event.error)) failure("La lecture a \xE9chou\xE9.", event.error);
      }
    });
    await engine.load();
  } catch (error) {
    if (run === runCounter && !isAbort(error)) failure("La lecture n'a pas pu d\xE9marrer.", error);
    return;
  }
  if (run !== runCounter) return;
  showStep(null);
  if (!info.isLive) {
    nativeFetch(`/api/sponsorblock?videoId=${encodeURIComponent(info.videoId)}`).then((r) => r.ok ? r.json() : null).then((body) => {
      if (run !== runCounter || !current || !body?.available) return;
      current.sponsorSegments = body.segments;
      fillSponsorMarks(body.segments, info.durationMs);
    }).catch(() => {
    });
    nativeFetch(`/api/dearrow?videoId=${encodeURIComponent(info.videoId)}`).then((r) => r.ok ? r.json() : null).then((item) => {
      if (run !== runCounter || !item?.title) return;
      const titleEl = document.getElementById("title");
      if (titleEl) titleEl.textContent = `${item.title} [DeArrow]`;
    }).catch(() => {
    });
  }
  await startPlaying(p);
}
function isAbort(error) {
  return error instanceof DOMException && error.name === "AbortError";
}
async function startPlaying(p) {
  try {
    await p.engine.play();
    if (current === p && video.paused && !video.ended) block(p);
  } catch (error) {
    if (current !== p || isAbort(error)) return;
    if (error instanceof Error && error.name === "NotAllowedError") block(p);
    else failure("La lecture a \xE9chou\xE9.", error);
  }
}
function block(p) {
  if (!measures.started) p.blocked = true;
  bigPlay.hidden = false;
}
function togglePlay() {
  const p = current;
  if (!p) return;
  closeSettings();
  if (nativeAudioActive) {
    const wasPaused2 = nativeAudio.paused;
    if (wasPaused2) nativeAudio.play();
    else nativeAudio.pause();
    showBezel(wasPaused2 ? BEZEL_PLAY : BEZEL_PAUSE);
    return;
  }
  const wasPaused = video.paused;
  if (wasPaused) void startPlaying(p);
  else p.engine.pause();
  showBezel(wasPaused ? BEZEL_PLAY : BEZEL_PAUSE);
}
function endWait(p) {
  if (p.waitSince === null) return;
  measures.waitMs += performance.now() - p.waitSince;
  p.waitSince = null;
}
async function seek(ms) {
  const p = current;
  if (!p || p.info.isLive) return;
  const target = Math.min(Math.max(0, ms), Math.max(0, p.info.durationMs - 500));
  const serial = ++p.seekSerial;
  const began = performance.now();
  const wasPaused = video.paused;
  let seeked = false;
  let playing = false;
  const onSeeked = () => {
    seeked = true;
  };
  const onPlaying = () => {
    if (seeked) playing = true;
  };
  video.addEventListener("seeked", onSeeked);
  video.addEventListener("playing", onPlaying);
  endWait(p);
  p.busy++;
  pendingSeekMs = target;
  clearError();
  try {
    await p.engine.seek(target);
    while (current === p && serial === p.seekSerial && performance.now() - began < 6e4) {
      const there = video.readyState >= 3 && (wasPaused || !video.paused && (playing || video.currentTime > target / 1e3 + 0.05));
      if (seeked && there) {
        measures.seekMs = performance.now() - began;
        break;
      }
      await sleep2(30);
    }
  } catch (error) {
    if (current === p && !isAbort(error)) failure("Le d\xE9placement a \xE9chou\xE9.", error);
  } finally {
    p.busy--;
    if (serial === p.seekSerial) pendingSeekMs = null;
    video.removeEventListener("seeked", onSeeked);
    video.removeEventListener("playing", onPlaying);
  }
}
async function changeFormats(quality, audio) {
  const p = current;
  if (!p) return;
  const serial = ++p.switchSerial;
  const qualityChanged = quality.itag !== p.quality.itag;
  const previous = { quality: p.quality, audio: p.audio };
  p.quality = quality;
  p.audio = audio;
  updateQualityBadge(pictureLabel(quality));
  endWait(p);
  p.busy++;
  clearError();
  const began = performance.now();
  try {
    await p.engine.setQuality({ videoItag: quality.itag, audioItag: audio.itag, audioTrackId: audio.trackId });
    if (qualityChanged && !isOn(audioOnlyBox)) {
      while (current === p && serial === p.switchSerial && performance.now() - began < 3e4) {
        if (video.videoHeight === quality.height) {
          measures.qualityMs = performance.now() - began;
          break;
        }
        await sleep2(50);
      }
    }
  } catch (error) {
    if (current === p && serial === p.switchSerial && !isAbort(error)) {
      p.quality = previous.quality;
      p.audio = previous.audio;
      p.qualities = p.qualities.map((q) => pictureLabel(q) === pictureLabel(previous.quality) ? previous.quality : q);
      fillMenus(p);
      failure("Le changement de format a \xE9chou\xE9.", error);
    }
  } finally {
    p.busy--;
  }
}
function activeMedia() {
  return nativeAudioActive ? nativeAudio : video;
}
function setupMediaSession(p) {
  if (!("mediaSession" in navigator)) return;
  navigator.mediaSession.metadata = new MediaMetadata({
    title: p.info.title,
    artist: p.info.author
  });
  navigator.mediaSession.setActionHandler("play", () => nativeAudio.play());
  navigator.mediaSession.setActionHandler("pause", () => nativeAudio.pause());
  navigator.mediaSession.setActionHandler("seekto", (d) => {
    if (d.seekTime != null) nativeAudio.currentTime = d.seekTime;
  });
  navigator.mediaSession.setActionHandler("seekbackward", (d) => {
    nativeAudio.currentTime = Math.max(0, nativeAudio.currentTime - (d.seekOffset ?? 10));
  });
  navigator.mediaSession.setActionHandler("seekforward", (d) => {
    nativeAudio.currentTime += d.seekOffset ?? 10;
  });
}
function clearMediaSession() {
  if (!("mediaSession" in navigator)) return;
  navigator.mediaSession.metadata = null;
  for (const a of ["play", "pause", "seekto", "seekbackward", "seekforward"]) {
    navigator.mediaSession.setActionHandler(a, null);
  }
}
var bezelTimer;
function showBezel(svgPath, text) {
  clearTimeout(bezelTimer);
  bezel.hidden = false;
  bezel.classList.remove("show");
  const svg = `<svg viewBox="0 0 24 24" fill="currentColor"><path d="${svgPath}"/></svg>`;
  bezel.innerHTML = text ? `<div class="bezel-inner">${svg}<span class="bezel-text">${text}</span></div>` : svg;
  void bezel.offsetWidth;
  bezel.classList.add("show");
  bezelTimer = setTimeout(() => {
    bezel.hidden = true;
    bezel.classList.remove("show");
  }, 500);
}
var BEZEL_PLAY = "M8 5v14l11-7z";
var BEZEL_PAUSE = "M6 19h4V5H6v14zm8-14v14h4V5h-4z";
var BEZEL_FWD = "M4 18l8.5-6L4 6v12zm9-12v12l8.5-6L13 6z";
var BEZEL_REW = "M11 18V6l-8.5 6 8.5 6zm.5-6l8.5 6V6l-8.5 6z";
var BEZEL_MUTE = "M16.5 12A4.5 4.5 0 0014 8.5v2.09l2.42 2.42c.03-.17.08-.34.08-.51zM19 12a7 7 0 01-.57 2.8l1.5 1.5A9 9 0 0021 12a9 9 0 00-7-8.77v2.06A7 7 0 0119 12zM4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06a9 9 0 003.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4L9.91 6.09 12 8.18V4z";
var BEZEL_VOL = "M3 9v6h4l5 5V4L7 9H3zm13.5 3A4.5 4.5 0 0014 8.5v7a4.49 4.49 0 002.5-3.5zM14 3.23v2.06a7 7 0 010 13.42v2.06A9 9 0 0014 3.23z";
var BEZEL_VOL_DOWN = "M18.5 12A4.5 4.5 0 0016 7.97v8.05c1.48-.73 2.5-2.25 2.5-4.02zM5 9v6h4l5 5V4L9 9H5z";
var currentSettingsPage = "main";
function openSettings() {
  const wasOpen = !settingsPanel.hidden;
  settingsPanel.hidden = wasOpen;
  if (wasOpen) return;
  showSettingsPage("main", false);
  syncSettingsLabels();
}
function closeSettings() {
  settingsPanel.hidden = true;
}
function showSettingsPage(page, slide = true) {
  currentSettingsPage = page;
  for (const p of settingsPanel.querySelectorAll(".settings-page")) {
    p.hidden = p.id !== `settings-${page}`;
    p.classList.remove("slide-in-left", "slide-in-right");
    if (slide && !p.hidden) p.classList.add(page === "main" ? "slide-in-left" : "slide-in-right");
  }
}
function syncSettingsLabels() {
  const p = current;
  const ql = el("settings-quality-label");
  ql.textContent = p ? p.quality.qualityLabel || `${p.quality.height}p` : "\u2014";
  el("settings-format-label").textContent = p ? formatLabel(p.quality) : "\u2014";
  const sl = el("settings-speed-label");
  const spd = Number(speedSelect.value);
  sl.textContent = spd === 1 ? "Normal" : `${spd}\xD7`;
  const subsRow = settingsPanel.querySelector('[data-page="subs"]');
  subsRow.hidden = subsSelect.hidden;
  if (subStyleRow) subStyleRow.hidden = subsSelect.hidden;
  const subLabel = el("settings-subs-label");
  subLabel.textContent = subsSelect.value ? subsSelect.options[subsSelect.selectedIndex]?.text ?? "" : "D\xE9sactiv\xE9";
  const trackRow = settingsPanel.querySelector('[data-page="track"]');
  trackRow.hidden = trackSelect.hidden;
  if (!trackSelect.hidden) {
    el("settings-track-label").textContent = trackSelect.options[trackSelect.selectedIndex]?.text ?? "";
  }
}
function fillSettingsQuality() {
  const p = current;
  if (!p) return;
  const box = el("quality-options");
  box.replaceChildren(...p.qualities.map((f) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `settings-option${f.itag === p.quality.itag ? " active" : ""}`;
    btn.textContent = `${f.qualityLabel || `${f.height}p`} (${codecName(f.mimeType)})`;
    btn.addEventListener("click", () => {
      qualitySelect.value = String(f.itag);
      qualitySelect.dispatchEvent(new Event("change"));
      showSettingsPage("main");
      syncSettingsLabels();
    });
    return btn;
  }));
}
function fillSettingsFormat() {
  const p = current;
  if (!p) return;
  const byCodec = /* @__PURE__ */ new Map();
  for (const f of playableFormats(p.info.video)) {
    const codec = codecName(f.mimeType);
    const byLabel = byCodec.get(codec) ?? /* @__PURE__ */ new Map();
    byCodec.set(codec, byLabel);
    const best = byLabel.get(pictureLabel(f));
    if (!best || f.bitrate > best.bitrate) byLabel.set(pictureLabel(f), f);
  }
  const items = [];
  for (const [codec, byLabel] of byCodec) {
    const heading = document.createElement("div");
    heading.className = "settings-group";
    heading.textContent = codec;
    items.push(heading);
    for (const f of [...byLabel.values()].sort((a, b) => resolution(b) - resolution(a) || b.height - a.height)) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `settings-option${f.itag === p.quality.itag ? " active" : ""}`;
      btn.textContent = `${codec} ${pictureLabel(f)}`;
      btn.addEventListener("click", () => {
        if (current !== p) return;
        p.qualities = p.qualities.map((q) => pictureLabel(q) === pictureLabel(f) ? f : q);
        fillMenus(p);
        qualitySelect.value = String(f.itag);
        qualitySelect.dispatchEvent(new Event("change"));
        showSettingsPage("main");
        syncSettingsLabels();
      });
      items.push(btn);
    }
  }
  el("format-options").replaceChildren(...items);
}
function fillSettingsSpeed() {
  const presets = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
  const box = el("speed-presets");
  const cur = Number(speedSelect.value);
  box.replaceChildren(...presets.map((s) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `settings-option${s === cur ? " active" : ""}`;
    btn.textContent = s === 1 ? "Normal" : `${s}\xD7`;
    btn.addEventListener("click", () => {
      speedSelect.value = String(s);
      speedRange.value = String(s);
      speedValue.textContent = s === 1 ? "1\xD7" : `${s}\xD7`;
      applySpeed();
      syncSettingsLabels();
      fillSettingsSpeed();
    });
    return btn;
  }));
  speedRange.value = String(cur);
  speedValue.textContent = cur === 1 ? "1\xD7" : `${cur}\xD7`;
}
function fillSettingsSubs() {
  const captions = current?.info.captions ?? [];
  const box = el("subs-options");
  const items = [];
  const offBtn = document.createElement("button");
  offBtn.type = "button";
  offBtn.className = `settings-option${!subsSelect.value ? " active" : ""}`;
  offBtn.textContent = "D\xE9sactiv\xE9";
  offBtn.addEventListener("click", () => {
    subsSelect.value = "";
    selectSubtitles(captions);
    showSettingsPage("main");
    syncSettingsLabels();
  });
  items.push(offBtn);
  for (const c of captions) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `settings-option${c.vssId === subsSelect.value ? " active" : ""}`;
    btn.textContent = c.auto ? `${c.label} (${c.language})` : c.label;
    btn.addEventListener("click", () => {
      subsSelect.value = c.vssId;
      selectSubtitles(captions);
      showSettingsPage("main");
      syncSettingsLabels();
    });
    items.push(btn);
  }
  box.replaceChildren(...items);
}
function fillSettingsTrack() {
  const p = current;
  if (!p) return;
  const all = supportedAudio(p.info);
  const codec = codecName(p.audio.mimeType);
  const tracks = /* @__PURE__ */ new Map();
  for (const f of [...all.filter((a) => codecName(a.mimeType) === codec), ...all]) {
    if (f.trackId !== null && !tracks.has(f.trackId)) tracks.set(f.trackId, f);
  }
  const box = el("track-options");
  box.replaceChildren(...[...tracks.values()].map((f) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `settings-option${f.trackId === p.audio.trackId ? " active" : ""}`;
    btn.textContent = f.trackName || (f.trackId ?? "");
    btn.addEventListener("click", () => {
      trackSelect.value = f.trackId ?? "";
      trackSelect.dispatchEvent(new Event("change"));
      showSettingsPage("main");
      syncSettingsLabels();
    });
    return btn;
  }));
}
for (const row of settingsPanel.querySelectorAll(".settings-row[data-page]")) {
  row.addEventListener("click", () => {
    const page = row.dataset.page;
    showSettingsPage(page);
    if (page === "quality") fillSettingsQuality();
    else if (page === "format") fillSettingsFormat();
    else if (page === "speed") fillSettingsSpeed();
    else if (page === "subs") fillSettingsSubs();
    else if (page === "track") fillSettingsTrack();
  });
}
for (const back of settingsPanel.querySelectorAll(".settings-back")) {
  back.addEventListener("click", () => {
    showSettingsPage("main");
    syncSettingsLabels();
  });
}
settingsBtn.addEventListener("click", openSettings);
speedRange.addEventListener("input", () => {
  const v = Number(speedRange.value);
  const rounded = Math.round(v * 20) / 20;
  speedSelect.value = String(rounded);
  speedValue.textContent = rounded === 1 ? "1\xD7" : `${rounded}\xD7`;
  applySpeed();
});
function showAudioBadge(show) {
  if (show && !audioModeBadge) {
    audioModeBadge = document.createElement("div");
    audioModeBadge.className = "audio-mode-badge";
    audioModeBadge.textContent = "Mode audio";
    stage.appendChild(audioModeBadge);
  } else if (!show && audioModeBadge) {
    audioModeBadge.remove();
    audioModeBadge = null;
  }
}
async function setAudioOnly() {
  const p = current;
  if (!p) return;
  const wanted = isOn(audioOnlyBox);
  poster.hidden = !wanted;
  qualitySelect.disabled = wanted || p.qualities.length < 2;
  if (wanted) {
    endWait(p);
    p.busy++;
    try {
      await p.engine.setAudioOnly(true);
    } catch (error) {
      if (current === p && !isAbort(error)) {
        setToggle(audioOnlyBox, false);
        poster.hidden = false;
        qualitySelect.disabled = p.qualities.length < 2;
        failure("Le changement de mode a \xE9chou\xE9.", error);
        return;
      }
    } finally {
      p.busy--;
    }
    const sessionId = p.engine.snapshot().sessionId;
    if (!sessionId) {
      failure("Le mode audio natif n'est pas disponible.", new Error("no session id"));
      return;
    }
    const pos = video.currentTime;
    nativeAudio.src = `/api/audio/${encodeURIComponent(sessionId)}/manifest.m3u8?pos=${pos.toFixed(3)}`;
    nativeAudio.volume = video.volume;
    nativeAudio.muted = video.muted;
    try {
      await nativeAudio.play();
    } catch {
    }
    video.pause();
    nativeAudioActive = true;
    showAudioBadge(true);
    setupMediaSession(p);
    wakeControls();
  } else {
    const pos = nativeAudio.currentTime;
    nativeAudio.pause();
    nativeAudio.removeAttribute("src");
    nativeAudioActive = false;
    showAudioBadge(false);
    clearMediaSession();
    video.currentTime = pos;
    endWait(p);
    p.busy++;
    try {
      await p.engine.setAudioOnly(false);
    } catch (error) {
      if (current === p && !isAbort(error)) {
        failure("Le retour vid\xE9o a \xE9chou\xE9.", error);
      }
    } finally {
      p.busy--;
    }
    video.play();
    wakeControls();
  }
}
var sleep2 = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
video.addEventListener("playing", () => {
  const p = current;
  if (!p) return;
  bigPlay.hidden = true;
  poster.hidden = !isOn(audioOnlyBox);
  showStep(null);
  p.errorGuard.recordProgress();
  if (!measures.started) {
    measures.started = true;
    if (!p.blocked) {
      measures.totalMs = performance.now() - p.clickAt;
      measures.engineMs = performance.now() - p.loadAt;
    }
  }
  endWait(p);
});
video.addEventListener("waiting", () => {
  const p = current;
  if (!p || !measures.started || p.busy > 0 || p.waitSince !== null || video.paused || video.ended) return;
  measures.waits++;
  p.waitSince = performance.now();
});
video.addEventListener("pause", () => {
  if (current) endWait(current);
});
video.addEventListener("waiting", () => {
  spinner.hidden = false;
});
for (const type of ["playing", "seeked", "pause", "emptied"]) {
  video.addEventListener(type, () => {
    spinner.hidden = true;
  });
}
var clickTimer = null;
function cancelClick() {
  if (clickTimer === null) return false;
  clearTimeout(clickTimer);
  clickTimer = null;
  return true;
}
el("video-click").addEventListener("click", () => {
  if (cancelClick()) return;
  clickTimer = setTimeout(() => {
    clickTimer = null;
    closeSettings();
    togglePlay();
  }, 200);
});
el("video-click").addEventListener("dblclick", (e) => {
  e.preventDefault();
  cancelClick();
  toggleFullscreen();
});
video.addEventListener("timeupdate", () => {
  if (!video.seeking) {
    playedMs = video.currentTime * 1e3;
    checkSponsorSkip(playedMs);
  }
});
video.addEventListener("seeking", () => {
  const p = current;
  if (!p || !video.loop || p.busy > 0 || video.currentTime > 0.5 || !measures.started || playedMs < p.info.durationMs - 1500) return;
  playedMs = 0;
  void seek(0);
});
var PLAY_SVG = '<path d="M8 5v14l11-7z"/>';
var PAUSE_SVG = '<path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/>';
var VOL_SVG = '<path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3A4.5 4.5 0 0014 8.5v7a4.49 4.49 0 002.5-3.5zM14 3.23v2.06a7 7 0 010 13.42v2.06A9 9 0 0014 3.23z"/>';
var MUTE_SVG = '<path d="M16.5 12A4.5 4.5 0 0014 8.5v2.09l2.42 2.42c.03-.17.08-.34.08-.51zM19 12a7 7 0 01-.57 2.8l1.5 1.5A9 9 0 0021 12a9 9 0 00-7-8.77v2.06A7 7 0 0119 12zM4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06a9 9 0 003.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4L9.91 6.09 12 8.18V4z"/>';
function labelButton(button, name, key) {
  button.setAttribute("aria-label", name);
  button.title = `${name} (${key})`;
}
function paintVolume() {
  const share = Number(volume.value) * 100;
  volume.style.background = `linear-gradient(to right, #fff ${share}%, rgb(255 255 255 / .3) ${share}%)`;
}
function updatePlayIcon() {
  const icon = el("play-icon");
  icon.innerHTML = video.paused ? PLAY_SVG : PAUSE_SVG;
  labelButton(playButton, video.paused ? "Lecture" : "Pause", "k");
}
function labelMute(media) {
  labelButton(muteButton, media.muted ? "Remettre le son" : "Couper le son", "m");
  if (!media.muted) muteButton.title = `Volume ${Math.round(media.volume * 100)}% (m)`;
}
function updateVolIcon() {
  const icon = el("vol-icon");
  icon.innerHTML = video.muted ? MUTE_SVG : VOL_SVG;
  labelMute(video);
}
for (const type of ["play", "pause", "emptied"]) {
  video.addEventListener(type, updatePlayIcon);
}
video.addEventListener("volumechange", () => {
  volume.value = String(video.muted ? 0 : video.volume);
  paintVolume();
  updateVolIcon();
});
nativeAudio.addEventListener("playing", () => {
  if (!nativeAudioActive || !current) return;
  bigPlay.hidden = true;
  showStep(null);
  el("play-icon").innerHTML = PAUSE_SVG;
  labelButton(playButton, "Pause", "k");
});
nativeAudio.addEventListener("pause", () => {
  if (!nativeAudioActive) return;
  el("play-icon").innerHTML = PLAY_SVG;
  labelButton(playButton, "Lecture", "k");
});
nativeAudio.addEventListener("ended", () => {
  if (!nativeAudioActive) return;
  el("play-icon").innerHTML = PLAY_SVG;
  labelButton(playButton, "Lecture", "k");
});
nativeAudio.addEventListener("timeupdate", () => {
  if (nativeAudioActive) checkSponsorSkip(nativeAudio.currentTime * 1e3);
});
nativeAudio.addEventListener("volumechange", () => {
  if (!nativeAudioActive) return;
  volume.value = String(nativeAudio.muted ? 0 : nativeAudio.volume);
  paintVolume();
  el("vol-icon").innerHTML = nativeAudio.muted ? MUTE_SVG : VOL_SVG;
  labelMute(nativeAudio);
});
var ambientCanvas = el("ambient-canvas");
var ambientCtx = ambientCanvas.getContext("2d");
ambientCanvas.width = 16;
ambientCanvas.height = 9;
var ambientTimer = null;
var ambientEnabled = localStorage.getItem("sabr-ambient") !== "off";
function paintAmbient() {
  if (video.paused || video.ended || !video.videoWidth || document.hidden) return;
  ambientCtx?.drawImage(video, 0, 0, ambientCanvas.width, ambientCanvas.height);
}
function stopAmbient() {
  if (ambientTimer !== null) clearInterval(ambientTimer);
  ambientTimer = null;
}
function startAmbient() {
  if (!ambientEnabled) return;
  stopAmbient();
  paintAmbient();
  ambientTimer = setInterval(paintAmbient, 500);
}
function setAmbient(on) {
  ambientEnabled = on;
  try {
    localStorage.setItem("sabr-ambient", on ? "on" : "off");
  } catch {
  }
  ambientCanvas.style.display = on ? "" : "none";
  if (on && !video.paused) startAmbient();
  else stopAmbient();
}
setToggle(el("ambient-toggle"), ambientEnabled);
ambientCanvas.style.display = ambientEnabled ? "" : "none";
video.addEventListener("playing", startAmbient);
for (const type of ["pause", "ended", "emptied"]) video.addEventListener(type, stopAmbient);
function wakeControls() {
  clearTimeout(idleTimer);
  stage.classList.remove("idle");
  const paused = nativeAudioActive ? nativeAudio.paused : video.paused;
  if (paused) return;
  idleTimer = setTimeout(() => {
    const stillPlaying = nativeAudioActive ? !nativeAudio.paused : !video.paused;
    if (stillPlaying && dragMs === null) {
      stage.classList.add("idle");
      closeSettings();
      const ctx = document.getElementById("ctx-menu");
      if (ctx) ctx.hidden = true;
      const tbm = document.getElementById("toolbar-menu");
      if (tbm) tbm.hidden = true;
    }
  }, 3e3);
}
for (const type of ["mousemove", "mousedown", "touchstart", "keydown", "focusin"]) {
  stage.addEventListener(type, wakeControls, { passive: true });
}
for (const type of ["play", "pause", "emptied"]) video.addEventListener(type, wakeControls);
function clock(ms) {
  const s = Math.max(0, Math.floor(ms / 1e3));
  const h = Math.floor(s / 3600);
  const m = Math.floor(s % 3600 / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}
function durationMs() {
  return current && !current.info.isLive ? current.info.durationMs : 0;
}
function bufferedEnd() {
  const el2 = nativeAudioActive ? nativeAudio : video;
  const now = el2.currentTime;
  for (let i = 0; i < el2.buffered.length; i++) {
    if (el2.buffered.start(i) <= now + 0.25 && el2.buffered.end(i) >= now) return el2.buffered.end(i) * 1e3;
  }
  return null;
}
function draw() {
  const total = durationMs();
  const now = dragMs ?? pendingSeekMs ?? (nativeAudioActive ? nativeAudio.currentTime * 1e3 : video.currentTime * 1e3);
  const share = (ms) => `${total ? Math.min(100, ms / total * 100) : 0}%`;
  el("played").style.width = share(now);
  el("idle-progress").style.width = share(now);
  thumb.style.left = share(now);
  const chapter = chapterAt(now);
  if (chapterBox.textContent !== chapter) chapterBox.textContent = chapter;
  if (chapterBar.textContent !== chapter) chapterBar.textContent = chapter;
  chapterBar.hidden = !chapter;
  el("buffered").style.width = share(bufferedEnd() ?? 0);
  el("time").textContent = current?.info.isLive ? `EN DIRECT ${clock(now)}` : `${clock(current ? now : 0)} / ${clock(total)}`;
  seekBar.setAttribute("aria-valuemax", String(Math.round(total / 1e3)));
  seekBar.setAttribute("aria-valuenow", String(Math.round(now / 1e3)));
  seekBar.setAttribute("aria-valuetext", clock(now));
  seekBar.setAttribute("aria-disabled", String(total === 0));
}
function pointerMs(event) {
  const box = seekBar.getBoundingClientRect();
  return Math.min(1, Math.max(0, (event.clientX - box.left) / box.width)) * durationMs();
}
function sponsorCategoryAt(ms) {
  if (!current) return null;
  const sec = ms / 1e3;
  for (const s of current.sponsorSegments) {
    if (sec >= s.startTime && sec < s.endTime) {
      const names = {
        sponsor: "Sponsor",
        selfpromo: "Auto-promo",
        interaction: "Interaction",
        intro: "Intro",
        outro: "Outro",
        preview: "Aper\xE7u",
        music_offtopic: "Hors-sujet",
        filler: "Remplissage"
      };
      return names[s.category] ?? s.category;
    }
  }
  return null;
}
function showTip(ms) {
  const box = seekBar.getBoundingClientRect();
  const x = ms / durationMs() * box.width;
  tip.hidden = false;
  const chapter = chapterAt(ms);
  const sponsor = sponsorCategoryAt(ms);
  const parts = [clock(ms)];
  if (chapter) parts.push(chapter);
  if (sponsor) parts.push(`[${sponsor}]`);
  tip.textContent = parts.join(" \xB7 ");
  const half = tip.offsetWidth / 2;
  tip.style.left = `${Math.min(box.width - half, Math.max(half, x))}px`;
}
seekBar.addEventListener("pointerdown", (event) => {
  if (!durationMs() || event.button !== 0) return;
  seekBar.setPointerCapture(event.pointerId);
  seekBar.classList.add("dragging");
  dragMs = pointerMs(event);
  showTip(dragMs);
  draw();
});
seekBar.addEventListener("pointermove", (event) => {
  if (!durationMs()) return;
  const ms = pointerMs(event);
  if (dragMs !== null) dragMs = ms;
  showTip(ms);
  draw();
});
seekBar.addEventListener("pointerup", () => {
  const ms = dragMs;
  dragMs = null;
  seekBar.classList.remove("dragging");
  tip.hidden = true;
  wakeControls();
  if (ms !== null) {
    if (nativeAudioActive) nativeAudio.currentTime = ms / 1e3;
    else void seek(ms);
  }
});
seekBar.addEventListener("pointercancel", () => {
  dragMs = null;
  seekBar.classList.remove("dragging");
  tip.hidden = true;
  wakeControls();
});
seekBar.addEventListener("pointerleave", () => {
  if (dragMs === null) tip.hidden = true;
});
function toggleFullscreen() {
  const doc = document;
  if (document.fullscreenElement ?? doc.webkitFullscreenElement) {
    if (document.exitFullscreen) void document.exitFullscreen();
    else doc.webkitExitFullscreen?.();
    return;
  }
  const box = playerBox;
  if (box.requestFullscreen) void box.requestFullscreen().catch(() => void 0);
  else if (box.webkitRequestFullscreen) box.webkitRequestFullscreen();
  else video.webkitEnterFullscreen?.();
}
playButton.addEventListener("click", togglePlay);
bigPlay.addEventListener("click", togglePlay);
muteButton.addEventListener("click", () => {
  const m = activeMedia();
  m.muted = !m.muted;
  showBezel(m.muted ? BEZEL_MUTE : BEZEL_VOL);
});
volume.addEventListener("input", () => {
  const m = activeMedia();
  m.volume = Number(volume.value);
  m.muted = m.volume === 0;
  paintVolume();
});
el("fullscreen").addEventListener("click", toggleFullscreen);
pipButton.hidden = !document.pictureInPictureEnabled;
pipButton.addEventListener("click", togglePip);
subsBtn.addEventListener("click", () => {
  if (subsSelect.options.length <= 1) return;
  subsSelect.value = subsSelect.value ? "" : subsSelect.options[1]?.value ?? "";
  selectSubtitles(current?.info.captions ?? []);
  if (currentSettingsPage === "subs") fillSettingsSubs();
  syncSettingsLabels();
});
subsSelect.addEventListener("change", () => selectSubtitles(current?.info.captions ?? []));
speedSelect.addEventListener("change", applySpeed);
for (const btn of settingsPanel.querySelectorAll(".settings-row-toggle")) {
  btn.addEventListener("click", () => {
    const on = !isOn(btn);
    setToggle(btn, on);
    const toggle = btn.dataset.toggle;
    if (toggle === "audioonly") void setAudioOnly();
    else if (toggle === "loop") applyLoop();
    else if (toggle === "ambient") setAmbient(on);
    else if (toggle === "stats") {
      statsOverlay.hidden = !on;
      updateStats();
    }
  });
}
qualitySelect.addEventListener("change", () => {
  const f = current?.qualities.find((q) => String(q.itag) === qualitySelect.value);
  if (current && f) void changeFormats(f, current.audio);
});
trackSelect.addEventListener("change", () => {
  const p = current;
  if (!p) return;
  const all = supportedAudio(p.info).filter((a) => a.trackId === trackSelect.value);
  const f = all.find((a) => codecName(a.mimeType) === codecName(p.audio.mimeType)) ?? all[0];
  if (f) void changeFormats(p.quality, f);
});
document.addEventListener("keydown", (event) => {
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  const target = event.target;
  if (target.closest("input, select, textarea")) return;
  if (event.key === "Escape" && !settingsPanel.hidden) {
    closeSettings();
    event.preventDefault();
    return;
  }
  const key = event.key.toLowerCase();
  if (key === " " && target.closest("button, summary, pre")) return;
  if (key === " " || key === "k") togglePlay();
  else if (key === "arrowleft") {
    if (nativeAudioActive) {
      nativeAudio.currentTime = Math.max(0, nativeAudio.currentTime - 5);
    } else void seek((pendingSeekMs ?? video.currentTime * 1e3) - 5e3);
    showBezel(BEZEL_REW, "-5s");
  } else if (key === "arrowright") {
    if (nativeAudioActive) {
      nativeAudio.currentTime += 5;
    } else void seek((pendingSeekMs ?? video.currentTime * 1e3) + 5e3);
    showBezel(BEZEL_FWD, "+5s");
  } else if (key === "j") {
    if (nativeAudioActive) {
      nativeAudio.currentTime = Math.max(0, nativeAudio.currentTime - 10);
    } else void seek((pendingSeekMs ?? video.currentTime * 1e3) - 1e4);
    showBezel(BEZEL_REW, "-10s");
  } else if (key === "l") {
    if (nativeAudioActive) {
      nativeAudio.currentTime += 10;
    } else void seek((pendingSeekMs ?? video.currentTime * 1e3) + 1e4);
    showBezel(BEZEL_FWD, "+10s");
  } else if (key === "f") toggleFullscreen();
  else if (key === "m") {
    const m = activeMedia();
    m.muted = !m.muted;
    showBezel(m.muted ? BEZEL_MUTE : BEZEL_VOL);
  } else if (key === "<") stepSpeed(-0.25);
  else if (key === ">") stepSpeed(0.25);
  else if (key === "i") togglePip();
  else if (key === "b") {
    setToggle(loopBox, !isOn(loopBox));
    applyLoop();
  } else if (key === "c") {
    subsBtn.hidden ? void 0 : openSettings();
  } else if (key === "s") openSettings();
  else if (key === "t") toggleTheater();
  else if (key === "?") shortcutsOverlay.hidden = !shortcutsOverlay.hidden;
  else if (key === "a") audioOnlyBox.click();
  else if (key === "arrowup") changeVolume(0.05);
  else if (key === "arrowdown") changeVolume(-0.05);
  else if (key === "home" && current && !current.info.isLive) {
    if (nativeAudioActive) nativeAudio.currentTime = 0;
    else void seek(0);
  } else if (key === "end" && current && !current.info.isLive) {
    const ms = current.info.durationMs - 1e3;
    if (nativeAudioActive) nativeAudio.currentTime = ms / 1e3;
    else void seek(ms);
  } else if (key >= "0" && key <= "9" && current && !current.info.isLive) {
    const pct = Number(key) / 10;
    const ms = pct * current.info.durationMs;
    if (nativeAudioActive) nativeAudio.currentTime = ms / 1e3;
    else void seek(ms);
  } else return;
  event.preventDefault();
});
var THEATER_SVG = '<path d="M19 6H5c-1.1 0-2 .9-2 2v8c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2zm0 10H5V8h14v10z"/>';
var THEATER_EXIT_SVG = '<path d="M19 4H5c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 14H5V6h14v12z"/>';
function toggleTheater() {
  const on = document.body.classList.toggle("theater");
  el("theater-icon").innerHTML = on ? THEATER_EXIT_SVG : THEATER_SVG;
  labelButton(theaterButton, on ? "Mode normal" : "Mode cin\xE9ma", "t");
}
theaterButton.addEventListener("click", toggleTheater);
shortcutsOverlay.querySelector(".shortcuts-close").addEventListener("click", () => {
  shortcutsOverlay.hidden = true;
});
function setMini(on) {
  if (on !== playerBox.classList.contains("mini")) playerSlot.style.minHeight = on ? `${playerSlot.offsetHeight}px` : "";
  playerBox.classList.toggle("mini", on);
  miniClose.hidden = !on;
}
new IntersectionObserver(([entry]) => {
  if (!entry) return;
  setMini(!entry.isIntersecting && !video.paused && !document.fullscreenElement);
}, { threshold: 0.3 }).observe(playerSlot);
document.addEventListener("fullscreenchange", () => {
  if (document.fullscreenElement) setMini(false);
});
miniClose.addEventListener("click", () => {
  setMini(false);
  playerSlot.scrollIntoView({ behavior: "smooth", block: "center" });
});
function changeVolume(delta) {
  const m = activeMedia();
  m.volume = Math.max(0, Math.min(1, m.volume + delta));
  m.muted = m.volume === 0;
  volume.value = String(m.muted ? 0 : m.volume);
  showBezel(m.muted ? BEZEL_MUTE : delta > 0 ? BEZEL_VOL : BEZEL_VOL_DOWN, `${Math.round(m.volume * 100)}%`);
}
for (const target of [muteButton, volume]) {
  target.addEventListener("wheel", (e) => {
    e.preventDefault();
    changeVolume(e.deltaY < 0 ? 0.05 : -0.05);
  }, { passive: false });
}
var savedVolume = localStorage.getItem("sabr-volume");
if (savedVolume) {
  video.volume = Number(savedVolume);
  volume.value = savedVolume;
}
paintVolume();
video.addEventListener("volumechange", () => {
  if (video.muted) return;
  try {
    localStorage.setItem("sabr-volume", String(video.volume));
  } catch {
  }
});
async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return;
  } catch {
  }
  const area = document.createElement("textarea");
  area.value = text;
  playerBox.append(area);
  area.select();
  document.execCommand("copy");
  area.remove();
}
el("video-click").addEventListener("contextmenu", (e) => {
  e.preventDefault();
  toolbarMenu.hidden = true;
  ctxMenu.hidden = false;
  const rect = stage.getBoundingClientRect();
  ctxMenu.style.left = `${Math.max(0, Math.min(e.clientX - rect.left, rect.width - ctxMenu.offsetWidth))}px`;
  ctxMenu.style.top = `${Math.max(0, Math.min(e.clientY - rect.top, rect.height - ctxMenu.offsetHeight))}px`;
});
document.addEventListener("click", () => {
  ctxMenu.hidden = true;
});
ctxMenu.addEventListener("click", (e) => {
  const action = e.target.closest("[data-action]")?.dataset.action;
  if (!action) return;
  ctxMenu.hidden = true;
  const url = `${location.origin}${location.pathname}?v=${lastVideoId}`;
  if (action === "copy-url") {
    void copyText(url);
  } else if (action === "copy-url-time") {
    void copyText(`${url}&t=${Math.floor(activeMedia().currentTime)}`);
  } else if (action === "copy-debug") {
    const p = current;
    void copyText(p ? `${p.info.title}
${codecName(p.quality.mimeType)} ${p.quality.qualityLabel}
${codecs(p.quality.mimeType)}
${codecs(p.audio.mimeType)}` : "Aucune vid\xE9o");
  } else if (action === "stats-toggle") {
    const statsBtn = el("stats");
    setToggle(statsBtn, !isOn(statsBtn));
    statsOverlay.hidden = !isOn(statsBtn);
    updateStats();
  }
});
var toolbarMenu = el("toolbar-menu");
var TOOLBAR_KEY = "sabr-toolbar";
function loadToolbarConfig() {
  try {
    return JSON.parse(localStorage.getItem(TOOLBAR_KEY) || "{}");
  } catch {
    return {};
  }
}
function applyToolbarConfig() {
  const config = loadToolbarConfig();
  for (const box of toolbarMenu.querySelectorAll("[data-toolbar-btn]")) {
    const id = box.dataset.toolbarBtn;
    const visible = config[id] !== false;
    box.checked = visible;
    const target = el(id);
    if (visible) target.style.removeProperty("display");
    else target.style.display = "none";
  }
}
applyToolbarConfig();
toolbarMenu.addEventListener("change", (e) => {
  const box = e.target;
  if (!box.dataset.toolbarBtn) return;
  const config = loadToolbarConfig();
  config[box.dataset.toolbarBtn] = box.checked;
  try {
    localStorage.setItem(TOOLBAR_KEY, JSON.stringify(config));
  } catch {
  }
  applyToolbarConfig();
});
document.querySelector(".controls .row").addEventListener("contextmenu", (e) => {
  e.preventDefault();
  e.stopPropagation();
  ctxMenu.hidden = true;
  toolbarMenu.hidden = false;
  const rect = stage.getBoundingClientRect();
  toolbarMenu.style.left = `${Math.max(0, Math.min(e.clientX - rect.left, rect.width - toolbarMenu.offsetWidth))}px`;
  toolbarMenu.style.top = `${Math.max(0, Math.min(e.clientY - rect.top, rect.height - toolbarMenu.offsetHeight))}px`;
});
document.addEventListener("click", (e) => {
  if (!toolbarMenu.contains(e.target)) toolbarMenu.hidden = true;
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !toolbarMenu.hidden) {
    toolbarMenu.hidden = true;
    e.stopPropagation();
  }
});
var amplifierRange = el("amplifier-range");
var amplifierValue = el("amplifier-value");
var amplifierLabel = el("settings-amplifier-label");
function setAmplification(pct) {
  ensureAudioAmplifier();
  void audioCtx?.resume();
  if (gainNode) gainNode.gain.value = pct / 100;
  amplifierRange.value = String(pct);
  amplifierValue.textContent = `${pct}%`;
  amplifierLabel.textContent = `${pct}%`;
  for (const btn of settingsPanel.querySelectorAll("[data-amp]")) {
    btn.classList.toggle("active", Number(btn.dataset.amp) === pct);
  }
}
amplifierRange.addEventListener("input", () => setAmplification(Number(amplifierRange.value)));
for (const btn of settingsPanel.querySelectorAll("[data-amp]")) {
  btn.addEventListener("click", () => setAmplification(Number(btn.dataset.amp)));
}
function applySubtitleStyle() {
  const size = localStorage.getItem("sabr-sub-size") || "100%";
  const color = localStorage.getItem("sabr-sub-color") || "#fff";
  const bg = localStorage.getItem("sabr-sub-bg") || "rgba(0,0,0,0.75)";
  document.getElementById("sub-style-css")?.remove();
  const style = document.createElement("style");
  style.id = "sub-style-css";
  style.textContent = `video::cue { font-size: ${size}; color: ${color}; background: ${bg}; }`;
  document.head.appendChild(style);
  for (const btn of settingsPanel.querySelectorAll("[data-sub-size]")) btn.classList.toggle("active", btn.dataset.subSize === size);
  for (const btn of settingsPanel.querySelectorAll("[data-sub-color]")) btn.classList.toggle("active", btn.dataset.subColor === color);
  for (const btn of settingsPanel.querySelectorAll("[data-sub-bg]")) btn.classList.toggle("active", btn.dataset.subBg === bg);
}
for (const btn of settingsPanel.querySelectorAll("[data-sub-size], [data-sub-color], [data-sub-bg]")) {
  btn.addEventListener("click", () => {
    const { subSize, subColor, subBg } = btn.dataset;
    try {
      if (subSize) localStorage.setItem("sabr-sub-size", subSize);
      if (subColor) localStorage.setItem("sabr-sub-color", subColor);
      if (subBg) localStorage.setItem("sabr-sub-bg", subBg);
    } catch {
    }
    applySubtitleStyle();
  });
}
applySubtitleStyle();
var suggestionBox = el("suggestions");
var resultsBox = el("results");
var searchClear = el("search-clear");
var suggestAbort = null;
var suggestTimer;
var searchAbort = null;
var activeSuggestion = -1;
var typedQuery = "";
function updateClearBtn() {
  searchClear.hidden = !linkField.value;
}
searchClear.addEventListener("click", () => {
  linkField.value = "";
  updateClearBtn();
  linkField.focus();
  hideSuggestions();
  resultsBox.hidden = true;
});
var prewarmed = /* @__PURE__ */ new Set();
function prewarm(videoId) {
  if (!videoId || prewarmed.has(videoId)) return;
  if (prewarmed.size > 200) prewarmed.clear();
  prewarmed.add(videoId);
  nativeFetch(`/api/video?url=${encodeURIComponent(videoId)}`).catch(() => prewarmed.delete(videoId));
}
var HISTORY_KEY = "sabr-search-history";
var HISTORY_MAX = 15;
function searchHistory() {
  try {
    return JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]");
  } catch {
    return [];
  }
}
function addSearchHistory(query) {
  const h = searchHistory().filter((q) => q.toLowerCase() !== query.toLowerCase());
  h.unshift(query);
  if (h.length > HISTORY_MAX) h.length = HISTORY_MAX;
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(h));
  } catch {
  }
}
function removeSearchHistory(query) {
  const h = searchHistory().filter((q) => q !== query);
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(h));
  } catch {
  }
}
function isVideoLink(text) {
  if (text.includes("youtu.be") || text.includes("youtube.com")) return true;
  return /^[A-Za-z0-9_-]{11}$/.test(text) && /[0-9_-]/.test(text);
}
function textElement(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}
function hideSuggestions() {
  clearTimeout(suggestTimer);
  suggestAbort?.abort();
  suggestionBox.hidden = true;
  suggestionBox.replaceChildren();
  activeSuggestion = -1;
}
function showSuggestions(list, isHistory = false) {
  activeSuggestion = -1;
  suggestionBox.replaceChildren(...list.slice(0, 10).map((text) => {
    const item = document.createElement("div");
    item.className = "suggestion-item";
    const icon = document.createElement("span");
    icon.className = "suggestion-icon";
    icon.textContent = isHistory ? "\u23F1" : "\u{1F50D}";
    item.append(icon);
    const label = document.createElement("span");
    label.textContent = text;
    label.style.flex = "1";
    item.append(label);
    if (isHistory) {
      const del = document.createElement("button");
      del.type = "button";
      del.className = "suggestion-del";
      del.textContent = "\xD7";
      del.setAttribute("aria-label", "Supprimer");
      del.addEventListener("click", (e) => {
        e.stopPropagation();
        removeSearchHistory(text);
        showSuggestions(searchHistory(), true);
      });
      item.append(del);
    }
    item.addEventListener("click", () => {
      linkField.value = text;
      updateClearBtn();
      void search(text);
    });
    return item;
  }));
  suggestionBox.hidden = list.length === 0;
}
function moveSuggestion(step) {
  const items = [...suggestionBox.children];
  const places = items.length + 1;
  activeSuggestion = (activeSuggestion + 1 + step + places) % places - 1;
  items.forEach((item, i) => item.classList.toggle("active", i === activeSuggestion));
  items[activeSuggestion]?.scrollIntoView({ block: "nearest" });
  linkField.value = items[activeSuggestion]?.textContent ?? typedQuery;
}
async function fetchSuggestions(query) {
  suggestAbort?.abort();
  suggestAbort = new AbortController();
  try {
    const response = await nativeFetch(`/api/suggestions?q=${encodeURIComponent(query)}`, { signal: suggestAbort.signal });
    if (response.ok) showSuggestions(await response.json());
  } catch {
  }
}
function resultCard(item) {
  const card = document.createElement("button");
  card.type = "button";
  card.className = "result-card";
  const picture = document.createElement("div");
  picture.className = "result-thumb";
  const image = document.createElement("img");
  image.src = item.thumbnailUrl;
  image.alt = "";
  image.loading = "lazy";
  picture.append(image);
  const length = item.isLive ? "EN DIRECT" : item.durationText;
  if (length) picture.append(textElement("span", "duration", length));
  const meta = textElement("div", "result-meta", "");
  meta.append(...[item.author, item.viewCount, item.published].filter(Boolean).map((text) => textElement("span", "", text)));
  const about = textElement("div", "result-info", "");
  about.append(textElement("p", "result-title", item.title), meta);
  card.append(picture, about);
  let hoverTimer;
  card.addEventListener("pointerenter", () => {
    hoverTimer = setTimeout(() => prewarm(item.videoId), 120);
  });
  card.addEventListener("pointerleave", () => clearTimeout(hoverTimer));
  card.addEventListener("pointerdown", () => prewarm(item.videoId), { capture: true });
  card.addEventListener("click", () => {
    linkField.value = item.videoId;
    resultsBox.hidden = true;
    playerSlot.scrollIntoView({ behavior: "smooth", block: "start" });
    void load(item.videoId);
  });
  return card;
}
function correction(body, suggestion) {
  const line = textElement("p", "search-correction", body.isCorrected ? "R\xE9sultats pour " : "Essayez avec l'orthographe ");
  const link = document.createElement("a");
  link.href = "#";
  link.textContent = suggestion;
  link.addEventListener("click", (event) => {
    event.preventDefault();
    linkField.value = suggestion;
    void search(suggestion);
  });
  line.append(link);
  return line;
}
function wide(node) {
  node.style.gridColumn = "1 / -1";
  return node;
}
async function search(query, page = "") {
  hideSuggestions();
  searchAbort?.abort();
  if (!page && query) addSearchHistory(query);
  const abort = searchAbort = new AbortController();
  clearError();
  if (!page) {
    resultsBox.replaceChildren(wide(textElement("p", "search-correction", "Recherche\u2026")));
    resultsBox.hidden = false;
  }
  let body;
  try {
    const more = page ? `&page=${encodeURIComponent(page)}` : "";
    const response = await nativeFetch(`/api/search?q=${encodeURIComponent(query)}${more}`, { signal: abort.signal });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    body = await response.json();
  } catch (error) {
    if (abort.signal.aborted) return;
    if (!page) resultsBox.hidden = true;
    showError("La recherche a \xE9chou\xE9.", error instanceof Error ? error.message : "");
    return;
  }
  if (abort.signal.aborted) return;
  if (!page) {
    resultsBox.replaceChildren();
    if (body.searchSuggestion) resultsBox.append(wide(correction(body, body.searchSuggestion)));
    if (!body.items.length) resultsBox.append(wide(textElement("p", "search-correction", "Aucun r\xE9sultat.")));
  } else resultsBox.querySelector(".load-more")?.remove();
  resultsBox.append(...body.items.map(resultCard));
  const next = body.nextPage;
  if (next) {
    const button = wide(document.createElement("button"));
    button.type = "button";
    button.className = "load-more";
    button.style.justifySelf = "center";
    button.textContent = "Plus de r\xE9sultats";
    button.addEventListener("click", () => {
      button.disabled = true;
      void search(query, next).finally(() => {
        button.disabled = false;
      });
    });
    resultsBox.append(button);
  }
}
linkField.addEventListener("input", () => {
  clearTimeout(suggestTimer);
  suggestAbort?.abort();
  typedQuery = linkField.value;
  updateClearBtn();
  const query = typedQuery.trim();
  if (!query || query.includes("youtu") || isVideoLink(query)) {
    hideSuggestions();
    return;
  }
  suggestTimer = setTimeout(() => void fetchSuggestions(query), 120);
});
linkField.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    event.preventDefault();
    hideSuggestions();
  } else if (!suggestionBox.hidden && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
    event.preventDefault();
    moveSuggestion(event.key === "ArrowDown" ? 1 : -1);
  }
});
linkField.addEventListener("focus", () => {
  const query = linkField.value.trim();
  if (!query) {
    const history2 = searchHistory();
    if (history2.length) showSuggestions(history2, true);
  }
});
linkField.addEventListener("blur", () => setTimeout(hideSuggestions, 200));
el("form").addEventListener("submit", (event) => {
  event.preventDefault();
  const value = linkField.value.trim();
  if (!value) return;
  if (!isVideoLink(value)) {
    void search(value);
    return;
  }
  hideSuggestions();
  void load(value);
});
linkField.addEventListener("paste", () => {
  setTimeout(() => {
    const value = linkField.value.trim();
    if (value && isVideoLink(value)) {
      hideSuggestions();
      void load(value);
    }
  }, 0);
});
window.addEventListener("pagehide", () => {
  runCounter++;
  infoRequest?.abort();
  endPlayback();
});
window.addEventListener("pageshow", (event) => {
  if (event.persisted) loadFromAddress();
});
function loadFromAddress() {
  const params = new URLSearchParams(location.search);
  let link = params.get("v")?.trim();
  if (!link) return;
  const t = params.get("t");
  if (t && /^[A-Za-z0-9_-]{11}$/.test(link)) link = `https://youtu.be/${link}?t=${encodeURIComponent(t)}`;
  linkField.value = link;
  void load(link);
}
var dash = "\u2014";
var duration = (ms) => ms === null ? dash : ms < 1e3 ? `${Math.round(ms)} ms` : `${(ms / 1e3).toFixed(1).replace(".", ",")} s`;
var megabytes = (bytes) => bytes == null ? dash : `${(bytes / 1048576).toFixed(0)} Mio`;
function measureRows() {
  const p = current;
  const end = bufferedEnd();
  const quality = p && measures.started ? video.getVideoPlaybackQuality?.() : void 0;
  const waiting = p?.waitSince != null ? performance.now() - p.waitSince : 0;
  const c = status?.container;
  return [
    ["Ouverture de la session YouTube", duration(measures.infoMs)],
    ["D\xE9marrage total (clic \u2192 image)", duration(measures.totalMs)],
    ["D\xE9marrage du moteur", duration(measures.engineMs)],
    ["Attentes (nombre / dur\xE9e cumul\xE9e)", measures.started ? `${measures.waits} / ${duration(measures.waitMs + waiting)}` : dash],
    ["Tampon d'avance", p && end !== null ? duration(Math.max(0, end - video.currentTime * 1e3)) : dash],
    ["Dernier d\xE9placement", duration(measures.seekMs)],
    ["Dernier changement de qualit\xE9", duration(measures.qualityMs)],
    ["Images perdues / total", quality ? `${quality.droppedVideoFrames} / ${quality.totalVideoFrames}` : dash],
    ["R\xE9solution r\xE9elle", p && video.videoWidth ? `${video.videoWidth}\xD7${video.videoHeight}` : dash],
    ["Codecs", p ? [isOn(audioOnlyBox) ? null : codecs(p.quality.mimeType), codecs(p.audio.mimeType)].filter(Boolean).join(", ") : dash],
    ["Cache du moteur", megabytes(status?.engine.sessionBytes)],
    ["Sessions (dont en sommeil)", status ? `${status.engine.sessions} (${status.engine.asleep})` : dash],
    ["RAM du conteneur (dont anonyme)", c ? `${megabytes(c.memoryBytes)} (${megabytes(c.memoryAnonBytes)})` : dash],
    ["CPU du conteneur (100 % = 1 c\u0153ur)", cpuPercent === null ? dash : `${cpuPercent.toFixed(0)} % sur ${c?.cpus ?? dash} c\u0153urs`]
  ];
}
function updateStats() {
  if (statsOverlay.hidden) return;
  const p = current;
  let text = "Aucune vid\xE9o en cours";
  if (p) {
    const audioOnly = isOn(audioOnlyBox);
    const frames = measures.started ? video.getVideoPlaybackQuality?.() : void 0;
    const mbps = (bitrate) => (bitrate / 1e6).toFixed(2).replace(".", ",");
    text = [
      `R\xE9solution : ${!audioOnly && video.videoWidth ? `${video.videoWidth}\xD7${video.videoHeight}` : dash}`,
      `Codecs : ${[audioOnly ? null : codecs(p.quality.mimeType), codecs(p.audio.mimeType)].filter(Boolean).join(", ")}`,
      `D\xE9bit annonc\xE9 : ${[audioOnly ? null : mbps(p.quality.bitrate), mbps(p.audio.bitrate)].filter(Boolean).join(" + ")} Mbit/s`,
      `Images perdues : ${!audioOnly && frames ? `${frames.droppedVideoFrames} / ${frames.totalVideoFrames}` : dash}`
    ].join("\n");
  }
  if (statsContent.textContent !== text) statsContent.textContent = text;
}
var measureList = el("measures");
var measureValues = measureRows().map(([name]) => {
  const row = document.createElement("div");
  const dt = document.createElement("dt");
  const dd = document.createElement("dd");
  dt.textContent = name;
  row.append(dt, dd);
  measureList.append(row);
  return dd;
});
function render() {
  draw();
  updateStats();
  measureRows().forEach(([, value], i) => {
    const dd = measureValues[i];
    if (dd && dd.textContent !== value) dd.textContent = value;
  });
}
async function pollStatus() {
  if (document.hidden) return;
  let next = null;
  try {
    const response = await nativeFetch("/api/status");
    if (response.ok) next = await response.json();
  } catch {
    next = null;
  }
  const before = status?.container.cpuUsec;
  const after = next?.container.cpuUsec;
  const elapsed = next && status ? next.uptimeMs - status.uptimeMs : 0;
  cpuPercent = before != null && after != null && elapsed > 0 && after >= before ? (after - before) / (elapsed * 10) : null;
  status = next;
  const pill = el("pill");
  const state = next?.token.status === "ready" ? "ready" : next?.token.status === "not_ready" ? "preparing" : "down";
  pill.className = `pill ${state}`;
  const label = state === "ready" ? "Pr\xEAt" : state === "preparing" ? "Pr\xE9paration du jeton YouTube\u2026" : "Indisponible";
  if (pill.textContent !== label) pill.textContent = label;
  showAcceptance(next?.acceptance.state);
}
function showAcceptance(state) {
  const banner = el("acceptance");
  const text = state === "recovering" ? "R\xE9cup\xE9ration de la session YouTube en cours\u2026" : state === "blocked" ? "YouTube refuse toutes les sessions" : "";
  banner.hidden = !text;
  banner.className = `banner ${state ?? ""}`;
  if (banner.textContent !== text) banner.textContent = text;
}
var journal = el("journal");
var logBox = el("log");
var lastSeq = 0;
var logLines = [];
var readingLogs = false;
async function pollLogs() {
  if (!journal.open || document.hidden || readingLogs) return;
  readingLogs = true;
  try {
    const response = await nativeFetch(`/api/logs?after=${lastSeq}`);
    if (!response.ok) return;
    const body = await response.json();
    if (body.last < lastSeq) {
      lastSeq = 0;
      logLines = [];
      return;
    }
    lastSeq = body.last;
    if (!body.entries.length) return;
    const atEnd = logBox.scrollTop + logBox.clientHeight >= logBox.scrollHeight - 20;
    for (const e of body.entries) {
      const attrs = e.attrs.map((a) => `${a.key}=${a.value}`).join(" ");
      logLines.push(`${new Date(e.time).toLocaleTimeString("fr-FR")} ${e.level} ${e.msg} ${attrs}`);
    }
    logLines = logLines.slice(-500);
    logBox.textContent = logLines.join("\n");
    if (atEnd) logBox.scrollTop = logBox.scrollHeight;
  } catch {
  } finally {
    readingLogs = false;
  }
}
el("copy").addEventListener("click", async () => {
  const text = [
    `Vid\xE9o : ${lastVideoId || dash}`,
    ...measureRows().map(([name, value]) => `${name} : ${value}`),
    `Navigateur : ${navigator.userAgent}`
  ].join("\n");
  const area = el("report");
  const done = el("copied");
  area.hidden = true;
  try {
    await navigator.clipboard.writeText(text);
    done.textContent = "Rapport copi\xE9.";
    return;
  } catch {
  }
  area.value = text;
  area.hidden = false;
  area.select();
  done.textContent = document.execCommand("copy") ? "Rapport copi\xE9." : "S\xE9lectionnez le texte ci-dessous pour le copier.";
});
journal.addEventListener("toggle", () => void pollLogs());
setInterval(render, 250);
setInterval(() => {
  void pollStatus();
  void pollLogs();
}, 2e3);
void pollStatus();
loadFromAddress();
render();
var authBtn = el("auth-btn");
var authDialog = el("auth-dialog");
var authStep = el("auth-step");
var authCode = el("auth-code");
var authLink = el("auth-link");
var authUrl = el("auth-url");
var authInfo = el("auth-info");
var authCancel = el("auth-cancel");
var authPolling = false;
var authPollTimer;
async function checkAuthStatus() {
  try {
    const res = await nativeFetch("/api/auth/status");
    if (!res.ok) return;
    const data = await res.json();
    authBtn.hidden = false;
    if (data.status === "connected") {
      authBtn.innerHTML = "";
      if (data.channelThumb) {
        const img = document.createElement("img");
        img.src = data.channelThumb;
        img.alt = "";
        img.style.cssText = "width:24px;height:24px;border-radius:50%;vertical-align:middle;margin-right:4px";
        authBtn.append(img);
      }
      authBtn.append(data.channelName || data.email || "Connect\xE9");
      authBtn.classList.add("connected");
    } else {
      authBtn.textContent = "Se connecter";
      authBtn.classList.remove("connected");
    }
  } catch {
  }
}
async function startAuth() {
  authStep.textContent = "Chargement\u2026";
  authCode.hidden = true;
  authLink.hidden = true;
  authInfo.hidden = true;
  authCancel.textContent = "Annuler";
  authDialog.showModal();
  try {
    const res = await nativeFetch("/api/auth/start", { method: "POST" });
    const data = await res.json();
    if (data.status === "connected") {
      showAuthConnected(data);
      return;
    }
    if (data.userCode) {
      authStep.textContent = "Saisissez ce code sur YouTube :";
      authCode.textContent = data.userCode;
      authCode.hidden = false;
      authUrl.href = data.verificationUrl;
      authUrl.textContent = data.verificationUrl;
      authLink.hidden = false;
      authPolling = true;
      pollAuth();
    } else {
      authStep.textContent = "Erreur lors du d\xE9marrage de l'authentification.";
    }
  } catch {
    authStep.textContent = "Le serveur n'est pas disponible.";
  }
}
function pollAuth() {
  if (!authPolling) return;
  authPollTimer = setTimeout(async () => {
    try {
      const res = await nativeFetch("/api/auth/poll");
      const data = await res.json();
      if (data.status === "connected") {
        showAuthConnected(data);
        return;
      }
      if (data.status === "denied") {
        authStep.textContent = "Connexion refus\xE9e par Google.";
        authCode.hidden = true;
        authLink.hidden = true;
        authPolling = false;
        return;
      }
      if (data.status === "expired") {
        authStep.textContent = "Le code a expir\xE9. R\xE9essayez.";
        authCode.hidden = true;
        authLink.hidden = true;
        authPolling = false;
        return;
      }
      pollAuth();
    } catch {
      pollAuth();
    }
  }, 5e3);
}
function showAuthConnected(data) {
  authPolling = false;
  authStep.textContent = "Compte connect\xE9";
  authCode.hidden = true;
  authLink.hidden = true;
  authInfo.hidden = false;
  authInfo.innerHTML = "";
  if (data.channelThumb) {
    const img = document.createElement("img");
    img.src = data.channelThumb;
    img.alt = "";
    authInfo.append(img);
  }
  const text = document.createElement("div");
  if (data.channelName) {
    const name = document.createElement("div");
    name.className = "name";
    name.textContent = data.channelName;
    text.append(name);
  }
  if (data.email) {
    const email = document.createElement("div");
    email.className = "email";
    email.textContent = data.email;
    text.append(email);
  }
  authInfo.append(text);
  authCancel.textContent = "Fermer";
  const logoutBtn = document.createElement("button");
  logoutBtn.type = "button";
  logoutBtn.textContent = "D\xE9connexion";
  logoutBtn.style.color = "var(--bad)";
  logoutBtn.addEventListener("click", async () => {
    await nativeFetch("/api/auth/logout", { method: "POST" });
    authDialog.close();
    void checkAuthStatus();
  });
  authCancel.parentElement.prepend(logoutBtn);
  void checkAuthStatus();
}
authBtn.addEventListener("click", () => {
  if (authBtn.classList.contains("connected")) {
    void startAuth();
  } else {
    void startAuth();
  }
});
authCancel.addEventListener("click", () => {
  authPolling = false;
  clearTimeout(authPollTimer);
  authDialog.close();
  const logout = authCancel.parentElement.querySelector("button:not(#auth-cancel)");
  if (logout) logout.remove();
});
void checkAuthStatus();
setInterval(() => void checkAuthStatus(), 3e4);
