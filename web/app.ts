import { isMseTypeSupported, TypeTypeMsePlayer } from "@typetype/mse";

// iOS requires a user gesture to unlock audio playback; a silent WAV played once is enough.
let audioUnlocked = false;
document.addEventListener("pointerdown", () => {
  if (audioUnlocked) return;
  audioUnlocked = true;
  const a = document.createElement("audio");
  a.src = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=";
  a.play().then(() => a.pause()).catch(() => {});
}, { once: true });

type VideoFormat = { itag: number; mimeType: string; qualityLabel: string; width: number; height: number; bitrate: number; hdr: boolean };
type AudioFormat = { itag: number; mimeType: string; bitrate: number; trackId: string | null; trackName: string; original: boolean; drc: boolean };
type CaptionTrack = { language: string; vssId: string; label: string; auto: boolean };
type Chapter = { title: string; startMs: number };
type SponsorSegment = { startTime: number; endTime: number; category: string; action: string; uuid?: string };
type DeArrowItem = { videoId: string; title: string | null; thumbnailUrl: string | null; titles: { title: string; original: boolean; votes: number; locked: boolean }[]; thumbnails: { timestamp: number | null; thumbnailUrl: string | null; original: boolean }[]; attributionUrl: string };
type VideoInfo = {
  videoId: string; startMs: number; title: string; author: string; durationMs: number; thumbnailUrl: string; isLive: boolean;
  infoMs: number; video: VideoFormat[]; audio: AudioFormat[]; defaultAudioItag: number | null; defaultAudioTrackId: string | null;
  captions: CaptionTrack[]; chapters: Chapter[];
  sponsorSegments?: SponsorSegment[];
};
type Status = {
  token: { status: string };
  engine: { sessions: number; asleep: number; sessionBytes: number };
  container: { memoryBytes: number | null; memoryAnonBytes: number | null; cpuUsec: number | null; cpus: number };
  uptimeMs: number;
  acceptance: { state: string };
};
type LogEntry = { seq: number; time: string; level: string; msg: string; attrs: { key: string; value: string }[] };

// Measured values only: null shows as a dash.
type Measures = {
  infoMs: number | null; totalMs: number | null; engineMs: number | null; waits: number; waitMs: number; started: boolean;
  seekMs: number | null; qualityMs: number | null;
};

// Absorbs up to N transient MSE errors before escalating, to avoid flashing errors on intermittent network glitches.
class TransientErrorGuard {
  private failures = 0;
  private stallTimer: ReturnType<typeof setTimeout> | null = null;
  constructor(private escalate: () => void, private maxErrors = 3, private stallMs = 60_000) {}
  absorb(error: unknown): boolean {
    this.failures++;
    if (this.failures >= this.maxErrors) { this.reset(); return false; }
    this.stallTimer ??= setTimeout(() => { this.reset(); this.escalate(); }, this.stallMs);
    return true;
  }
  recordProgress(): void { this.reset(); }
  reset(): void {
    this.failures = 0;
    if (this.stallTimer !== null) clearTimeout(this.stallTimer);
    this.stallTimer = null;
  }
}

// One playback: everything that must not outlive the video it belongs to.
type Playback = {
  run: number; info: VideoInfo; engine: TypeTypeMsePlayer; qualities: VideoFormat[]; quality: VideoFormat; audio: AudioFormat;
  clickAt: number; loadAt: number; blocked: boolean; busy: number; seekSerial: number; switchSerial: number; waitSince: number | null;
  errorGuard: TransientErrorGuard; sponsorSegments: SponsorSegment[];
};

function el<T extends HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error(`missing #${id}`);
  return found as T;
}

const video = el<HTMLVideoElement>("video");
const linkField = el<HTMLInputElement>("link");
const playerBox = el("player");
const stage = el("stage");
const poster = el<HTMLImageElement>("poster");
const stepBox = el("step");
const bigPlay = el<HTMLButtonElement>("bigplay");
const errorBox = el("error");
const seekBar = el("seek");
const tip = el("tip");
const playButton = el<HTMLButtonElement>("play");
const muteButton = el<HTMLButtonElement>("mute");
const volume = el<HTMLInputElement>("volume");
const qualitySelect = el<HTMLSelectElement>("quality");
const trackSelect = el<HTMLSelectElement>("track");
const audioOnlyBox = el<HTMLInputElement>("audioonly");
const subsSelect = el<HTMLSelectElement>("subs");
const speedSelect = el<HTMLSelectElement>("speed");
const loopBox = el<HTMLInputElement>("loop");
const pipButton = el<HTMLButtonElement>("pip");
const marks = el("marks");
const thumb = el("thumb");
const chapterBox = el("chapter");

// Native <audio> element for iOS background playback: HLS played natively bypasses the MSE suspension.
const nativeAudio = document.createElement("audio");
nativeAudio.preload = "auto";
stage.appendChild(nativeAudio);
nativeAudio.style.display = "none";
let nativeAudioActive = false;
let audioModeBadge: HTMLElement | null = null;

let runCounter = 0;
let current: Playback | null = null;
let infoRequest: AbortController | null = null;
let measures = emptyMeasures();
let status: Status | null = null;
let cpuPercent: number | null = null;
let lastVideoId = "";
let dragMs: number | null = null;
let pendingSeekMs: number | null = null;
// The engine only keeps the HTTP status of a refused call; the server's own words are kept here to show them.
let serverError = "";
let subtitleTrack: HTMLTrackElement | null = null;
// Where playback was before the element jumped, to tell a loop back to the start from any other seek.
let playedMs = 0;
// SponsorBlock: auto-skip sponsor segments during playback.
let sponsorSkipEnabled = true;
// The controls laid over the picture fade out once nothing has happened for a while.
let idleTimer: ReturnType<typeof setTimeout> | undefined;

function emptyMeasures(): Measures {
  return { infoMs: null, totalMs: null, engineMs: null, waits: 0, waitMs: 0, started: false, seekMs: null, qualityMs: null };
}

const nativeFetch = window.fetch.bind(window);
window.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const response = await nativeFetch(input, init);
  const url = input instanceof Request ? input.url : String(input);
  if (!response.ok && url.includes("/api/sabr/")) {
    void response.clone().json().then(
      (body: { error?: string; code?: string; detail?: string }) => {
        serverError = [body.error, body.detail, body.code && `(${body.code})`].filter(Boolean).join(" ");
      },
      () => undefined,
    );
  }
  return response;
}) as typeof window.fetch;

function showStep(text: string | null): void {
  stepBox.hidden = text === null;
  stepBox.textContent = text ?? "";
}

function showError(message: string, detail = ""): void {
  showStep(null);
  errorBox.textContent = detail ? `${message}\n${detail}` : message;
  errorBox.hidden = false;
}

function clearError(): void {
  errorBox.hidden = true;
  serverError = "";
}

function failure(message: string, error: unknown): void {
  const reason = error instanceof Error ? error.message : String(error);
  // The refused answer is read next to the engine's own handling of it.
  setTimeout(() => {
    const detail = serverError || reason;
    // YouTube serves the first minute, then refuses a session its robot check did not accept.
    if (/attestation|sabr_upstream_refused/.test(detail)) {
      showError("YouTube refuse la suite de cette vidéo : son contrôle anti-robot n'a pas accepté la session anonyme du service. Seule la première minute environ est lisible.", detail);
    } else showError(message, detail);
  }, 50);
}

// ---- formats

function codecName(mime: string): string {
  if (mime.includes("avc1")) return "H.264";
  if (mime.includes("av01")) return "AV1";
  if (mime.includes("vp9") || mime.includes("vp09")) return "VP9";
  if (mime.includes("opus")) return "Opus";
  if (mime.includes("mp4a")) return "AAC";
  return mime.split(";")[0] ?? mime;
}

function codecs(mime: string): string {
  return /codecs="([^"]+)"/.exec(mime)?.[1] ?? mime;
}

// The label carries the class of the picture even for portrait videos, where the height is the long side.
function resolution(f: VideoFormat): number {
  return Number.parseInt(f.qualityLabel, 10) || f.height;
}

function codecRank(f: VideoFormat): number {
  const name = codecName(f.mimeType);
  if (name === "H.264") return resolution(f) <= 1080 ? 0 : 3;
  return name === "VP9" ? 1 : 2;
}

function qualityList(formats: VideoFormat[]): VideoFormat[] {
  const supported = formats.filter((f) => isMseTypeSupported(f.mimeType));
  const sdr = supported.filter((f) => !f.hdr);
  const byLabel = new Map<string, VideoFormat>();
  for (const f of sdr.length ? sdr : supported) {
    const label = f.qualityLabel || `${f.height}p`;
    const best = byLabel.get(label);
    if (!best || codecRank(f) < codecRank(best) || (codecRank(f) === codecRank(best) && f.bitrate > best.bitrate)) byLabel.set(label, f);
  }
  return [...byLabel.values()].sort((a, b) => resolution(b) - resolution(a) || b.height - a.height || b.bitrate - a.bitrate);
}

function audioScore(a: AudioFormat, b: AudioFormat): number {
  return Number(b.original) - Number(a.original) || Number(a.drc) - Number(b.drc) || b.bitrate - a.bitrate;
}

function supportedAudio(info: VideoInfo): AudioFormat[] {
  return info.audio.filter((f) => isMseTypeSupported(f.mimeType)).sort(audioScore);
}

function pickAudio(info: VideoInfo): AudioFormat | undefined {
  const all = supportedAudio(info);
  const wanted = all.filter((f) => f.itag === info.defaultAudioItag && f.trackId === info.defaultAudioTrackId);
  return wanted.find((f) => !f.drc) ?? wanted[0] ?? all[0];
}

function fillMenus(p: Playback): void {
  qualitySelect.replaceChildren(...p.qualities.map((f) => new Option(`${f.qualityLabel || `${f.height}p`} (${codecName(f.mimeType)})`, String(f.itag))));
  qualitySelect.value = String(p.quality.itag);
  qualitySelect.disabled = p.qualities.length < 2 || audioOnlyBox.checked;
  const tracks = new Map<string, AudioFormat>();
  const codec = codecName(p.audio.mimeType);
  const all = supportedAudio(p.info);
  for (const f of [...all.filter((a) => codecName(a.mimeType) === codec), ...all]) {
    if (f.trackId !== null && !tracks.has(f.trackId)) tracks.set(f.trackId, f);
  }
  trackSelect.replaceChildren(...[...tracks.values()].map((f) => new Option(f.trackName || (f.trackId ?? ""), f.trackId ?? "")));
  trackSelect.hidden = tracks.size < 2;
  if (p.audio.trackId !== null) trackSelect.value = p.audio.trackId;
}

// ---- subtitles, chapters, speed, loop, picture in picture

function removeSubtitles(): void {
  if (!subtitleTrack) return;
  subtitleTrack.track.mode = "disabled";
  subtitleTrack.remove();
  subtitleTrack = null;
}

function fillSubtitles(captions: CaptionTrack[]): void {
  subsSelect.replaceChildren(new Option("Désactivé", ""), ...captions.map((c) => new Option(c.auto ? `${c.label} (${c.language})` : c.label, c.vssId)));
  subsSelect.hidden = captions.length === 0;
}

function selectSubtitles(captions: CaptionTrack[]): void {
  removeSubtitles();
  const caption = captions.find((c) => c.vssId === subsSelect.value);
  if (!caption) return;
  const track = document.createElement("track");
  track.kind = "subtitles";
  track.srclang = caption.language;
  track.label = caption.label;
  // The vssId tells a written track from the automatic one of the same language.
  track.src = `/api/subtitles?v=${lastVideoId}&lang=${encodeURIComponent(caption.vssId)}`;
  track.addEventListener("error", () => {
    if (subtitleTrack === track) showError("Les sous-titres n'ont pas pu être chargés.");
  });
  video.append(track);
  track.track.mode = "showing";
  subtitleTrack = track;
}

function fillMarks(info: VideoInfo): void {
  const chapters = info.isLive || !info.durationMs ? [] : info.chapters.slice(1);
  const els: HTMLElement[] = chapters.map((c) => {
    const mark = document.createElement("div");
    mark.className = "mark";
    mark.style.left = `${(c.startMs / info.durationMs) * 100}%`;
    return mark;
  });
  marks.replaceChildren(...els);
}

const sponsorColors: Record<string, string> = {
  sponsor: "rgba(0, 212, 0, .55)", selfpromo: "rgba(255, 255, 0, .45)", interaction: "rgba(204, 0, 255, .45)",
  intro: "rgba(0, 255, 255, .45)", outro: "rgba(2, 2, 255, .45)", preview: "rgba(8, 131, 177, .45)",
  music_offtopic: "rgba(255, 127, 0, .45)", filler: "rgba(127, 127, 127, .45)", poi_highlight: "rgba(255, 0, 0, .45)",
};

function fillSponsorMarks(segments: SponsorSegment[], durationMs: number): void {
  if (!durationMs) return;
  const container = document.getElementById("sponsor-marks") ?? (() => {
    const d = document.createElement("div");
    d.id = "sponsor-marks";
    d.style.cssText = "position:absolute;left:0;right:0;top:0;bottom:0;pointer-events:none;";
    seekBar.querySelector(".track")?.appendChild(d);
    return d;
  })();
  container.replaceChildren(...segments.filter((s) => s.action === "skip").map((s) => {
    const bar = document.createElement("div");
    bar.style.cssText = `position:absolute;top:0;bottom:0;left:${(s.startTime / durationMs) * 100}%;width:${((s.endTime - s.startTime) / durationMs) * 100}%;background:${sponsorColors[s.category] ?? "rgba(0,212,0,.55)"};`;
    bar.title = s.category;
    return bar;
  }));
}

function checkSponsorSkip(nowMs: number): void {
  if (!sponsorSkipEnabled || !current) return;
  for (const s of current.sponsorSegments) {
    if (s.action !== "skip") continue;
    if (nowMs >= s.startTime && nowMs < s.endTime - 500) {
      if (nativeAudioActive) nativeAudio.currentTime = s.endTime / 1000;
      else void seek(s.endTime);
      return;
    }
  }
}

function chapterAt(ms: number): string {
  return current?.info.chapters.findLast((c) => c.startMs <= ms)?.title ?? "";
}

// The default rate too: attaching a new media source puts the element back to it.
function applySpeed(): void {
  video.defaultPlaybackRate = video.playbackRate = Number(speedSelect.value);
}

function stepSpeed(step: number): void {
  speedSelect.value = String(Math.min(2, Math.max(0.25, Number(speedSelect.value) + step)));
  applySpeed();
}

function applyLoop(): void {
  video.loop = loopBox.checked;
}

function togglePip(): void {
  if (!document.pictureInPictureEnabled) return;
  if (document.pictureInPictureElement) void document.exitPictureInPicture().catch(() => undefined);
  else void video.requestPictureInPicture().catch(() => undefined);
}

// ---- lifecycle

function endPlayback(): void {
  const p = current;
  current = null;
  if (!p) return;
  // Clean up native audio if active.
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
    void nativeFetch(`/api/sabr/playback/${encodeURIComponent(sessionId)}`, { method: "DELETE", keepalive: true }).catch(() => undefined);
  }
}

async function load(link: string): Promise<void> {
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
  trackSelect.hidden = true;
  showStep("Ouverture de la session YouTube…");

  let info: VideoInfo;
  try {
    const response = await nativeFetch(`/api/video?url=${encodeURIComponent(link)}`, { signal: infoRequest.signal });
    const body = await response.json();
    if (run !== runCounter) return;
    if (!response.ok) {
      showError(body.error ?? "La vidéo n'a pas pu être ouverte.", body.detail ?? "");
      return;
    }
    info = body as VideoInfo;
  } catch (error) {
    if (run === runCounter) showError("Le service ne répond pas.", error instanceof Error ? error.message : "");
    return;
  }

  measures.infoMs = info.infoMs;
  lastVideoId = info.videoId;
  const start = Math.floor(info.startMs / 1000);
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
    showError("Ce navigateur ne sait lire aucun des formats de cette vidéo.");
    return;
  }

  showStep("Chargement des premiers segments…");
  let p: Playback;
  try {
    const engine = new TypeTypeMsePlayer(video, {
      endpoint: `${location.origin}/api`, videoId: info.videoId, videoItag: quality.itag, audioItag: audio.itag,
      audioTrackId: audio.trackId, isLive: info.isLive, startTimeMs: info.startMs, audioOnly: audioOnlyBox.checked,
    });
    const errorGuard = new TransientErrorGuard(() => {
      if (current?.run === run) failure("La lecture est bloquée par des erreurs répétées.", "transient_stall");
    });
    p = { run, info, engine, qualities, quality, audio, clickAt, loadAt: performance.now(), blocked: false, busy: 0,
      seekSerial: 0, switchSerial: 0, waitSince: null, errorGuard, sponsorSegments: info.sponsorSegments ?? [] };
    current = p;
    fillMenus(p);
    engine.on("error", (event) => {
      if (event.type === "error" && current === p) {
        if (!errorGuard.absorb(event.error)) failure("La lecture a échoué.", event.error);
      }
    });
    await engine.load();
  } catch (error) {
    if (run === runCounter && !isAbort(error)) failure("La lecture n'a pas pu démarrer.", error);
    return;
  }
  if (run !== runCounter) return;
  showStep(null);
  // Fetch SponsorBlock data in parallel (non-blocking).
  if (!info.isLive) {
    nativeFetch(`/api/sponsorblock?videoId=${encodeURIComponent(info.videoId)}`).then((r) => r.ok ? r.json() : null).then((body: { segments: SponsorSegment[]; available: boolean } | null) => {
      if (run !== runCounter || !current || !body?.available) return;
      current.sponsorSegments = body.segments;
      fillSponsorMarks(body.segments, info.durationMs);
    }).catch(() => {});
    // Fetch DeArrow community title (non-blocking).
    nativeFetch(`/api/dearrow?videoId=${encodeURIComponent(info.videoId)}`).then((r) => r.ok ? r.json() : null).then((item: DeArrowItem | null) => {
      if (run !== runCounter || !item?.title) return;
      const titleEl = document.getElementById("title");
      if (titleEl) titleEl.textContent = `${item.title} [DeArrow]`;
    }).catch(() => {});
  }
  await startPlaying(p);
}

function isAbort(error: unknown): boolean {
  return error instanceof DOMException && error.name === "AbortError";
}

async function startPlaying(p: Playback): Promise<void> {
  try {
    await p.engine.play();
    if (current === p && video.paused && !video.ended) block(p);
  } catch (error) {
    if (current !== p || isAbort(error)) return;
    if (error instanceof Error && error.name === "NotAllowedError") block(p);
    else failure("La lecture a échoué.", error);
  }
}

// Autoplay refused: the start-up times would count the wait for the viewer, so they are not measured.
function block(p: Playback): void {
  if (!measures.started) p.blocked = true;
  bigPlay.hidden = false;
}

function togglePlay(): void {
  const p = current;
  if (!p) return;
  if (nativeAudioActive) {
    if (nativeAudio.paused) nativeAudio.play();
    else nativeAudio.pause();
    return;
  }
  if (video.paused) void startPlaying(p);
  else p.engine.pause();
}

// ---- seek and switches

function endWait(p: Playback): void {
  if (p.waitSince === null) return;
  measures.waitMs += performance.now() - p.waitSince;
  p.waitSince = null;
}

async function seek(ms: number): Promise<void> {
  const p = current;
  if (!p || p.info.isLive) return;
  const target = Math.min(Math.max(0, ms), Math.max(0, p.info.durationMs - 500));
  const serial = ++p.seekSerial;
  const began = performance.now();
  const wasPaused = video.paused;
  let seeked = false;
  let playing = false;
  const onSeeked = () => { seeked = true; };
  const onPlaying = () => { if (seeked) playing = true; };
  video.addEventListener("seeked", onSeeked);
  video.addEventListener("playing", onPlaying);
  endWait(p);
  p.busy++;
  pendingSeekMs = target;
  clearError();
  try {
    await p.engine.seek(target);
    // Until the picture is really there: the engine's promise may resolve before the element has played.
    while (current === p && serial === p.seekSerial && performance.now() - began < 60_000) {
      const there = video.readyState >= 3 && (wasPaused || (!video.paused && (playing || video.currentTime > target / 1000 + 0.05)));
      if (seeked && there) {
        measures.seekMs = performance.now() - began;
        break;
      }
      await sleep(30);
    }
  } catch (error) {
    if (current === p && !isAbort(error)) failure("Le déplacement a échoué.", error);
  } finally {
    p.busy--;
    if (serial === p.seekSerial) pendingSeekMs = null;
    video.removeEventListener("seeked", onSeeked);
    video.removeEventListener("playing", onPlaying);
  }
}

async function changeFormats(quality: VideoFormat, audio: AudioFormat): Promise<void> {
  const p = current;
  if (!p) return;
  const serial = ++p.switchSerial;
  const qualityChanged = quality.itag !== p.quality.itag;
  const previous = { quality: p.quality, audio: p.audio };
  p.quality = quality;
  p.audio = audio;
  endWait(p);
  p.busy++;
  clearError();
  const began = performance.now();
  try {
    await p.engine.setQuality({ videoItag: quality.itag, audioItag: audio.itag, audioTrackId: audio.trackId });
    if (qualityChanged && !audioOnlyBox.checked) {
      while (current === p && serial === p.switchSerial && performance.now() - began < 30_000) {
        if (video.videoHeight === quality.height) {
          measures.qualityMs = performance.now() - began;
          break;
        }
        await sleep(50);
      }
    }
  } catch (error) {
    if (current === p && serial === p.switchSerial && !isAbort(error)) {
      p.quality = previous.quality;
      p.audio = previous.audio;
      fillMenus(p);
      failure("Le changement de format a échoué.", error);
    }
  } finally {
    p.busy--;
  }
}

/** Returns the media element currently driving playback. */
function activeMedia(): HTMLMediaElement {
  return nativeAudioActive ? nativeAudio : video;
}

function setupMediaSession(p: { info: VideoInfo }): void {
  if (!("mediaSession" in navigator)) return;
  navigator.mediaSession.metadata = new MediaMetadata({
    title: p.info.title,
    artist: p.info.author,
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

function clearMediaSession(): void {
  if (!("mediaSession" in navigator)) return;
  navigator.mediaSession.metadata = null;
  for (const a of ["play", "pause", "seekto", "seekbackward", "seekforward"] as const) {
    navigator.mediaSession.setActionHandler(a, null);
  }
}

function showAudioBadge(show: boolean): void {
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

async function setAudioOnly(): Promise<void> {
  const p = current;
  if (!p) return;
  const wanted = audioOnlyBox.checked;
  poster.hidden = !wanted;
  qualitySelect.disabled = wanted || p.qualities.length < 2;

  if (wanted) {
    // Switch the MSE engine to audio-only so it pre-loads audio segments.
    endWait(p);
    p.busy++;
    try {
      await p.engine.setAudioOnly(true);
    } catch (error) {
      if (current === p && !isAbort(error)) {
        audioOnlyBox.checked = false;
        poster.hidden = false;
        qualitySelect.disabled = p.qualities.length < 2;
        failure("Le changement de mode a échoué.", error);
        return;
      }
    } finally {
      p.busy--;
    }

    // Retrieve the SABR session ID from the engine snapshot.
    const sessionId = p.engine.snapshot().sessionId;
    if (!sessionId) {
      failure("Le mode audio natif n'est pas disponible.", new Error("no session id"));
      return;
    }

    // Point the native <audio> at the HLS manifest served from the same SABR segments.
    const pos = video.currentTime;
    nativeAudio.src = `/api/audio/${encodeURIComponent(sessionId)}/manifest.m3u8?pos=${pos.toFixed(3)}`;
    nativeAudio.volume = video.volume;
    nativeAudio.muted = video.muted;
    try {
      await nativeAudio.play();
    } catch {
      // Autoplay may be blocked; the big play button will handle it.
    }
    video.pause();
    nativeAudioActive = true;
    showAudioBadge(true);
    setupMediaSession(p);
    wakeControls();
  } else {
    // Switch back to video.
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
        failure("Le retour vidéo a échoué.", error);
      }
    } finally {
      p.busy--;
    }
    video.play();
    wakeControls();
  }
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

// ---- media events

video.addEventListener("playing", () => {
  const p = current;
  if (!p) return;
  bigPlay.hidden = true;
  poster.hidden = !audioOnlyBox.checked;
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
video.addEventListener("pause", () => { if (current) endWait(current); });
video.addEventListener("click", togglePlay);
video.addEventListener("timeupdate", () => {
  if (!video.seeking) {
    playedMs = video.currentTime * 1000;
    checkSponsorSkip(playedMs);
  }
});
// The engine does not see the element's own jump back to the start, whose segments may be gone: it is told to seek.
video.addEventListener("seeking", () => {
  const p = current;
  if (!p || !video.loop || p.busy > 0 || video.currentTime > 0.5 || !measures.started || playedMs < p.info.durationMs - 1500) return;
  playedMs = 0;
  void seek(0);
});
for (const type of ["play", "pause", "emptied"]) {
  video.addEventListener(type, () => {
    playButton.textContent = video.paused ? "▶" : "❚❚";
    playButton.setAttribute("aria-label", video.paused ? "Lecture" : "Pause");
  });
}
video.addEventListener("volumechange", () => {
  volume.value = String(video.muted ? 0 : video.volume);
  muteButton.textContent = video.muted ? "Muet" : "Son";
  muteButton.setAttribute("aria-label", video.muted ? "Remettre le son" : "Couper le son");
});

// Mirror native audio events to the same UI when active.
nativeAudio.addEventListener("playing", () => {
  if (!nativeAudioActive || !current) return;
  bigPlay.hidden = true;
  showStep(null);
  playButton.textContent = "❚❚";
  playButton.setAttribute("aria-label", "Pause");
});
nativeAudio.addEventListener("pause", () => {
  if (!nativeAudioActive) return;
  playButton.textContent = "▶";
  playButton.setAttribute("aria-label", "Lecture");
});
nativeAudio.addEventListener("ended", () => {
  if (!nativeAudioActive) return;
  playButton.textContent = "▶";
  playButton.setAttribute("aria-label", "Lecture");
});
nativeAudio.addEventListener("timeupdate", () => {
  if (nativeAudioActive) checkSponsorSkip(nativeAudio.currentTime * 1000);
});
nativeAudio.addEventListener("volumechange", () => {
  if (!nativeAudioActive) return;
  volume.value = String(nativeAudio.muted ? 0 : nativeAudio.volume);
  muteButton.textContent = nativeAudio.muted ? "Muet" : "Son";
  muteButton.setAttribute("aria-label", nativeAudio.muted ? "Remettre le son" : "Couper le son");
});

// ---- controls

// Shown on any action; they stay while the video is paused or the seek bar is dragged.
function wakeControls(): void {
  clearTimeout(idleTimer);
  stage.classList.remove("idle");
  const paused = nativeAudioActive ? nativeAudio.paused : video.paused;
  if (paused) return;
  idleTimer = setTimeout(() => {
    const stillPlaying = nativeAudioActive ? !nativeAudio.paused : !video.paused;
    if (stillPlaying && dragMs === null) stage.classList.add("idle");
  }, 3000);
}

for (const type of ["mousemove", "mousedown", "touchstart", "keydown", "focusin"]) {
  stage.addEventListener(type, wakeControls, { passive: true });
}
for (const type of ["play", "pause", "emptied"]) video.addEventListener(type, wakeControls);

function clock(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}

function durationMs(): number {
  return current && !current.info.isLive ? current.info.durationMs : 0;
}

function bufferedEnd(): number | null {
  const el = nativeAudioActive ? nativeAudio : video;
  const now = el.currentTime;
  for (let i = 0; i < el.buffered.length; i++) {
    if (el.buffered.start(i) <= now + 0.25 && el.buffered.end(i) >= now) return el.buffered.end(i) * 1000;
  }
  return null;
}

function draw(): void {
  const total = durationMs();
  const now = dragMs ?? pendingSeekMs ?? (nativeAudioActive ? nativeAudio.currentTime * 1000 : video.currentTime * 1000);
  const share = (ms: number) => `${total ? Math.min(100, (ms / total) * 100) : 0}%`;
  el("played").style.width = share(now);
  thumb.style.left = share(now);
  const chapter = chapterAt(now);
  if (chapterBox.textContent !== chapter) chapterBox.textContent = chapter;
  el("buffered").style.width = share(bufferedEnd() ?? 0);
  el("time").textContent = current?.info.isLive ? `EN DIRECT ${clock(now)}` : `${clock(current ? now : 0)} / ${clock(total)}`;
  seekBar.setAttribute("aria-valuemax", String(Math.round(total / 1000)));
  seekBar.setAttribute("aria-valuenow", String(Math.round(now / 1000)));
  seekBar.setAttribute("aria-valuetext", clock(now));
  seekBar.setAttribute("aria-disabled", String(total === 0));
}

function pointerMs(event: PointerEvent): number {
  const box = seekBar.getBoundingClientRect();
  return Math.min(1, Math.max(0, (event.clientX - box.left) / box.width)) * durationMs();
}

function showTip(ms: number): void {
  const box = seekBar.getBoundingClientRect();
  const x = (ms / durationMs()) * box.width;
  tip.hidden = false;
  const chapter = chapterAt(ms);
  tip.textContent = chapter ? `${clock(ms)} · ${chapter}` : clock(ms);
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
    if (nativeAudioActive) nativeAudio.currentTime = ms / 1000;
    else void seek(ms);
  }
});
seekBar.addEventListener("pointercancel", () => { dragMs = null; seekBar.classList.remove("dragging"); tip.hidden = true; wakeControls(); });
seekBar.addEventListener("pointerleave", () => { if (dragMs === null) tip.hidden = true; });

function toggleFullscreen(): void {
  type Webkit = { webkitRequestFullscreen?: () => void; webkitEnterFullscreen?: () => void };
  const doc = document as Document & { webkitFullscreenElement?: Element; webkitExitFullscreen?: () => void };
  if (document.fullscreenElement ?? doc.webkitFullscreenElement) {
    if (document.exitFullscreen) void document.exitFullscreen();
    else doc.webkitExitFullscreen?.();
    return;
  }
  const box = playerBox as HTMLElement & Webkit;
  if (box.requestFullscreen) void box.requestFullscreen().catch(() => undefined);
  else if (box.webkitRequestFullscreen) box.webkitRequestFullscreen();
  else (video as HTMLVideoElement & Webkit).webkitEnterFullscreen?.();
}

playButton.addEventListener("click", togglePlay);
bigPlay.addEventListener("click", togglePlay);
muteButton.addEventListener("click", () => { const m = activeMedia(); m.muted = !m.muted; });
volume.addEventListener("input", () => {
  const m = activeMedia();
  m.volume = Number(volume.value);
  m.muted = m.volume === 0;
});
el("fullscreen").addEventListener("click", toggleFullscreen);
pipButton.hidden = !document.pictureInPictureEnabled;
pipButton.addEventListener("click", togglePip);
subsSelect.addEventListener("change", () => selectSubtitles(current?.info.captions ?? []));
speedSelect.addEventListener("change", applySpeed);
loopBox.addEventListener("change", applyLoop);
audioOnlyBox.addEventListener("change", () => void setAudioOnly());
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
  const target = event.target as HTMLElement;
  if (target.closest("input, select, textarea")) return;
  const key = event.key.toLowerCase();
  // A focused button keeps its own space.
  if (key === " " && target.closest("button, summary, pre")) return;
  if (key === " " || key === "k") togglePlay();
  else if (key === "arrowleft") {
    if (nativeAudioActive) { nativeAudio.currentTime = Math.max(0, nativeAudio.currentTime - 5); }
    else void seek((pendingSeekMs ?? video.currentTime * 1000) - 5000);
  }
  else if (key === "arrowright") {
    if (nativeAudioActive) { nativeAudio.currentTime += 5; }
    else void seek((pendingSeekMs ?? video.currentTime * 1000) + 5000);
  }
  else if (key === "f") toggleFullscreen();
  else if (key === "m") { const m = activeMedia(); m.muted = !m.muted; }
  else if (key === "<") stepSpeed(-0.25);
  else if (key === ">") stepSpeed(0.25);
  else if (key === "i") togglePip();
  else if (key === "l") {
    loopBox.checked = !loopBox.checked;
    applyLoop();
  }
  else return;
  event.preventDefault();
});

el("form").addEventListener("submit", (event) => {
  event.preventDefault();
  const value = linkField.value.trim();
  if (value) void load(value);
});
linkField.addEventListener("paste", () => {
  setTimeout(() => {
    const value = linkField.value.trim();
    if (value) void load(value);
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

function loadFromAddress(): void {
  const params = new URLSearchParams(location.search);
  let link = params.get("v")?.trim();
  if (!link) return;
  const t = params.get("t");
  if (t && /^[A-Za-z0-9_-]{11}$/.test(link)) link = `https://youtu.be/${link}?t=${encodeURIComponent(t)}`;
  linkField.value = link;
  void load(link);
}

// ---- measures, status, journal

const dash = "—";
const duration = (ms: number | null) => (ms === null ? dash : ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(1).replace(".", ",")} s`);
const megabytes = (bytes: number | null | undefined) => (bytes == null ? dash : `${(bytes / 1048576).toFixed(0)} Mio`);

function measureRows(): [string, string][] {
  const p = current;
  const end = bufferedEnd();
  const quality = p && measures.started ? video.getVideoPlaybackQuality?.() : undefined;
  const waiting = p?.waitSince != null ? performance.now() - p.waitSince : 0;
  const c = status?.container;
  return [
    ["Ouverture de la session YouTube", duration(measures.infoMs)],
    ["Démarrage total (clic → image)", duration(measures.totalMs)],
    ["Démarrage du moteur", duration(measures.engineMs)],
    ["Attentes (nombre / durée cumulée)", measures.started ? `${measures.waits} / ${duration(measures.waitMs + waiting)}` : dash],
    ["Tampon d'avance", p && end !== null ? duration(Math.max(0, end - video.currentTime * 1000)) : dash],
    ["Dernier déplacement", duration(measures.seekMs)],
    ["Dernier changement de qualité", duration(measures.qualityMs)],
    ["Images perdues / total", quality ? `${quality.droppedVideoFrames} / ${quality.totalVideoFrames}` : dash],
    ["Résolution réelle", p && video.videoWidth ? `${video.videoWidth}×${video.videoHeight}` : dash],
    ["Codecs", p ? [audioOnlyBox.checked ? null : codecs(p.quality.mimeType), codecs(p.audio.mimeType)].filter(Boolean).join(", ") : dash],
    ["Cache du moteur", megabytes(status?.engine.sessionBytes)],
    ["Sessions (dont en sommeil)", status ? `${status.engine.sessions} (${status.engine.asleep})` : dash],
    ["RAM du conteneur (dont anonyme)", c ? `${megabytes(c.memoryBytes)} (${megabytes(c.memoryAnonBytes)})` : dash],
    ["CPU du conteneur (100 % = 1 cœur)", cpuPercent === null ? dash : `${cpuPercent.toFixed(0)} % sur ${c?.cpus ?? dash} cœurs`],
  ];
}

const measureList = el("measures");
const measureValues = measureRows().map(([name]) => {
  const row = document.createElement("div");
  const dt = document.createElement("dt");
  const dd = document.createElement("dd");
  dt.textContent = name;
  row.append(dt, dd);
  measureList.append(row);
  return dd;
});

function render(): void {
  draw();
  measureRows().forEach(([, value], i) => {
    const dd = measureValues[i];
    if (dd && dd.textContent !== value) dd.textContent = value;
  });
}

async function pollStatus(): Promise<void> {
  if (document.hidden) return;
  let next: Status | null = null;
  try {
    const response = await nativeFetch("/api/status");
    if (response.ok) next = (await response.json()) as Status;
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
  const label = state === "ready" ? "Prêt" : state === "preparing" ? "Préparation du jeton YouTube…" : "Indisponible";
  if (pill.textContent !== label) pill.textContent = label;
  showAcceptance(next?.acceptance.state);
}

function showAcceptance(state: string | undefined): void {
  const banner = el("acceptance");
  const text = state === "recovering" ? "Récupération de la session YouTube en cours…"
    : state === "blocked" ? "YouTube refuse toutes les sessions" : "";
  banner.hidden = !text;
  banner.className = `banner ${state ?? ""}`;
  if (banner.textContent !== text) banner.textContent = text;
}

const journal = el<HTMLDetailsElement>("journal");
const logBox = el("log");
let lastSeq = 0;
let logLines: string[] = [];
let readingLogs = false;

async function pollLogs(): Promise<void> {
  if (!journal.open || document.hidden || readingLogs) return;
  readingLogs = true;
  try {
    const response = await nativeFetch(`/api/logs?after=${lastSeq}`);
    if (!response.ok) return;
    const body = (await response.json()) as { entries: LogEntry[]; last: number };
    // A restarted server counts from the beginning again.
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
    // The status pill already says the service is away.
  } finally {
    readingLogs = false;
  }
}

el("copy").addEventListener("click", async () => {
  const text = [
    `Vidéo : ${lastVideoId || dash}`,
    ...measureRows().map(([name, value]) => `${name} : ${value}`),
    `Navigateur : ${navigator.userAgent}`,
  ].join("\n");
  const area = el<HTMLTextAreaElement>("report");
  const done = el("copied");
  area.hidden = true;
  try {
    await navigator.clipboard.writeText(text);
    done.textContent = "Rapport copié.";
    return;
  } catch {
    // Plain HTTP on a LAN address has no clipboard API.
  }
  area.value = text;
  area.hidden = false;
  area.select();
  done.textContent = document.execCommand("copy") ? "Rapport copié." : "Sélectionnez le texte ci-dessous pour le copier.";
});

journal.addEventListener("toggle", () => void pollLogs());
setInterval(render, 250);
setInterval(() => { void pollStatus(); void pollLogs(); }, 2000);
void pollStatus();
loadFromAddress();
render();
