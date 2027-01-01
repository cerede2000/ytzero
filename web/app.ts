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

// The toggle rows of the settings panel: the switch holds the state.
function isOn(row: HTMLElement): boolean {
  return row.querySelector(".toggle-switch")!.classList.contains("on");
}

function setToggle(row: HTMLElement, on: boolean): void {
  row.querySelector(".toggle-switch")!.classList.toggle("on", on);
  row.setAttribute("aria-checked", String(on));
}

const video = el<HTMLVideoElement>("video");
const linkField = el<HTMLInputElement>("link");
const playerBox = el("player");
const playerSlot = el("player-slot");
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
const audioOnlyBox = el<HTMLButtonElement>("audioonly");
const subsSelect = el<HTMLSelectElement>("subs");
const speedSelect = el<HTMLSelectElement>("speed");
const loopBox = el<HTMLButtonElement>("loop");
const statsOverlay = el("stats-overlay");
const statsContent = el("stats-content");
const pipButton = el<HTMLButtonElement>("pip");
const marks = el("marks");
const thumb = el("thumb");
const chapterBox = el("chapter");
const bezel = el("bezel");
const settingsPanel = el("settings-panel");
const settingsBtn = el<HTMLButtonElement>("settings-btn");
const subsBtn = el<HTMLButtonElement>("subs-btn");
const speedRange = el<HTMLInputElement>("speed-range");
const speedValue = el("speed-value");
const theaterButton = el<HTMLButtonElement>("theater");
const miniClose = el<HTMLButtonElement>("mini-close");
const ctxMenu = el("ctx-menu");
const spinner = el("spinner");
const qualityBadge = el("quality-badge");
const chapterBar = el("chapter-bar");
const shortcutsOverlay = el("shortcuts-overlay");
const subStyleRow = document.querySelector<HTMLElement>('[data-page="sub-style"]');

// Audio amplifier: once the element is routed through Web Audio it stays there, so nothing is created before it is asked for.
let audioCtx: AudioContext | null = null;
let gainNode: GainNode | null = null;
let sourceNode: MediaElementAudioSourceNode | null = null;

function ensureAudioAmplifier(): void {
  if (audioCtx) return;
  audioCtx = new AudioContext();
  gainNode = audioCtx.createGain();
  sourceNode = audioCtx.createMediaElementSource(video);
  sourceNode.connect(gainNode);
  gainNode.connect(audioCtx.destination);
}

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

function updateQualityBadge(label: string): void {
  const height = Number(/(\d+)p/.exec(label)?.[1] ?? 0);
  const badge = height >= 2160 ? "4K" : height >= 1440 ? "QHD" : height >= 720 ? "HD" : "";
  qualityBadge.textContent = badge;
  qualityBadge.hidden = !badge;
}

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

function pictureLabel(f: VideoFormat): string {
  return f.qualityLabel || `${f.height}p`;
}

function formatLabel(f: VideoFormat): string {
  return `${codecName(f.mimeType)} ${resolution(f)}p`;
}

// What the browser can play, without HDR as long as something else exists.
function playableFormats(formats: VideoFormat[]): VideoFormat[] {
  const supported = formats.filter((f) => isMseTypeSupported(f.mimeType));
  const sdr = supported.filter((f) => !f.hdr);
  return sdr.length ? sdr : supported;
}

function qualityList(formats: VideoFormat[]): VideoFormat[] {
  const byLabel = new Map<string, VideoFormat>();
  for (const f of playableFormats(formats)) {
    const label = pictureLabel(f);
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
  updateQualityBadge(pictureLabel(p.quality));
  qualitySelect.disabled = p.qualities.length < 2 || isOn(audioOnlyBox);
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
  subsBtn.classList.remove("active");
  if (!subtitleTrack) return;
  subtitleTrack.track.mode = "disabled";
  subtitleTrack.remove();
  subtitleTrack = null;
}

function fillSubtitles(captions: CaptionTrack[]): void {
  subsSelect.replaceChildren(new Option("Désactivé", ""), ...captions.map((c) => new Option(c.auto ? `${c.label} (${c.language})` : c.label, c.vssId)));
  subsSelect.hidden = captions.length === 0;
  subsBtn.hidden = captions.length === 0;
  if (subStyleRow) subStyleRow.hidden = captions.length === 0;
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
  subsBtn.classList.add("active");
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
  video.loop = isOn(loopBox);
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
  updateQualityBadge("");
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
      audioTrackId: audio.trackId, isLive: info.isLive, startTimeMs: info.startMs, audioOnly: isOn(audioOnlyBox),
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
  closeSettings();
  if (nativeAudioActive) {
    const wasPaused = nativeAudio.paused;
    if (wasPaused) nativeAudio.play();
    else nativeAudio.pause();
    showBezel(wasPaused ? BEZEL_PLAY : BEZEL_PAUSE);
    return;
  }
  const wasPaused = video.paused;
  if (wasPaused) void startPlaying(p);
  else p.engine.pause();
  showBezel(wasPaused ? BEZEL_PLAY : BEZEL_PAUSE);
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
  updateQualityBadge(pictureLabel(quality));
  endWait(p);
  p.busy++;
  clearError();
  const began = performance.now();
  try {
    await p.engine.setQuality({ videoItag: quality.itag, audioItag: audio.itag, audioTrackId: audio.trackId });
    if (qualityChanged && !isOn(audioOnlyBox)) {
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
      p.qualities = p.qualities.map((q) => (pictureLabel(q) === pictureLabel(previous.quality) ? previous.quality : q));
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

// ---- bezel: brief central icon on play/pause/seek actions

let bezelTimer: ReturnType<typeof setTimeout> | undefined;
function showBezel(svgPath: string, text?: string): void {
  clearTimeout(bezelTimer);
  bezel.hidden = false;
  bezel.classList.remove("show");
  const svg = `<svg viewBox="0 0 24 24" fill="currentColor"><path d="${svgPath}"/></svg>`;
  bezel.innerHTML = text ? `<div class="bezel-inner">${svg}<span class="bezel-text">${text}</span></div>` : svg;
  void bezel.offsetWidth;
  bezel.classList.add("show");
  bezelTimer = setTimeout(() => { bezel.hidden = true; bezel.classList.remove("show"); }, 500);
}

const BEZEL_PLAY = "M8 5v14l11-7z";
const BEZEL_PAUSE = "M6 19h4V5H6v14zm8-14v14h4V5h-4z";
const BEZEL_FWD = "M4 18l8.5-6L4 6v12zm9-12v12l8.5-6L13 6z";
const BEZEL_REW = "M11 18V6l-8.5 6 8.5 6zm.5-6l8.5 6V6l-8.5 6z";
const BEZEL_MUTE = "M16.5 12A4.5 4.5 0 0014 8.5v2.09l2.42 2.42c.03-.17.08-.34.08-.51zM19 12a7 7 0 01-.57 2.8l1.5 1.5A9 9 0 0021 12a9 9 0 00-7-8.77v2.06A7 7 0 0119 12zM4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06a9 9 0 003.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4L9.91 6.09 12 8.18V4z";
const BEZEL_VOL = "M3 9v6h4l5 5V4L7 9H3zm13.5 3A4.5 4.5 0 0014 8.5v7a4.49 4.49 0 002.5-3.5zM14 3.23v2.06a7 7 0 010 13.42v2.06A9 9 0 0014 3.23z";
const BEZEL_VOL_DOWN = "M18.5 12A4.5 4.5 0 0016 7.97v8.05c1.48-.73 2.5-2.25 2.5-4.02zM5 9v6h4l5 5V4L9 9H5z";

// ---- settings panel

let currentSettingsPage = "main";

function openSettings(): void {
  const wasOpen = !settingsPanel.hidden;
  settingsPanel.hidden = wasOpen;
  if (wasOpen) return;
  showSettingsPage("main", false);
  syncSettingsLabels();
}

function closeSettings(): void {
  settingsPanel.hidden = true;
}

// Only the incoming page slides: the outgoing one is hidden at once, so there is nothing to wait for.
function showSettingsPage(page: string, slide = true): void {
  currentSettingsPage = page;
  for (const p of settingsPanel.querySelectorAll<HTMLElement>(".settings-page")) {
    p.hidden = p.id !== `settings-${page}`;
    p.classList.remove("slide-in-left", "slide-in-right");
    if (slide && !p.hidden) p.classList.add(page === "main" ? "slide-in-left" : "slide-in-right");
  }
}

function syncSettingsLabels(): void {
  const p = current;
  const ql = el("settings-quality-label");
  ql.textContent = p ? (p.quality.qualityLabel || `${p.quality.height}p`) : "—";
  el("settings-format-label").textContent = p ? formatLabel(p.quality) : "—";
  const sl = el("settings-speed-label");
  const spd = Number(speedSelect.value);
  sl.textContent = spd === 1 ? "Normal" : `${spd}×`;
  const subsRow = settingsPanel.querySelector('[data-page="subs"]') as HTMLElement;
  subsRow.hidden = subsSelect.hidden;
  if (subStyleRow) subStyleRow.hidden = subsSelect.hidden;
  const subLabel = el("settings-subs-label");
  subLabel.textContent = subsSelect.value ? subsSelect.options[subsSelect.selectedIndex]?.text ?? "" : "Désactivé";
  const trackRow = settingsPanel.querySelector('[data-page="track"]') as HTMLElement;
  trackRow.hidden = trackSelect.hidden;
  if (!trackSelect.hidden) {
    el("settings-track-label").textContent = trackSelect.options[trackSelect.selectedIndex]?.text ?? "";
  }
}

function fillSettingsQuality(): void {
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

// One resolution per codec. The chosen format takes its place in the quality list, which the hidden select reads.
function fillSettingsFormat(): void {
  const p = current;
  if (!p) return;
  const byCodec = new Map<string, Map<string, VideoFormat>>();
  for (const f of playableFormats(p.info.video)) {
    const codec = codecName(f.mimeType);
    const byLabel = byCodec.get(codec) ?? new Map<string, VideoFormat>();
    byCodec.set(codec, byLabel);
    const best = byLabel.get(pictureLabel(f));
    if (!best || f.bitrate > best.bitrate) byLabel.set(pictureLabel(f), f);
  }
  const items: HTMLElement[] = [];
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
        p.qualities = p.qualities.map((q) => (pictureLabel(q) === pictureLabel(f) ? f : q));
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

function fillSettingsSpeed(): void {
  const presets = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
  const box = el("speed-presets");
  const cur = Number(speedSelect.value);
  box.replaceChildren(...presets.map((s) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `settings-option${s === cur ? " active" : ""}`;
    btn.textContent = s === 1 ? "Normal" : `${s}×`;
    btn.addEventListener("click", () => {
      speedSelect.value = String(s);
      speedRange.value = String(s);
      speedValue.textContent = s === 1 ? "1×" : `${s}×`;
      applySpeed();
      syncSettingsLabels();
      fillSettingsSpeed();
    });
    return btn;
  }));
  speedRange.value = String(cur);
  speedValue.textContent = cur === 1 ? "1×" : `${cur}×`;
}

function fillSettingsSubs(): void {
  const captions = current?.info.captions ?? [];
  const box = el("subs-options");
  const items: HTMLElement[] = [];
  const offBtn = document.createElement("button");
  offBtn.type = "button";
  offBtn.className = `settings-option${!subsSelect.value ? " active" : ""}`;
  offBtn.textContent = "Désactivé";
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

function fillSettingsTrack(): void {
  const p = current;
  if (!p) return;
  const all = supportedAudio(p.info);
  const codec = codecName(p.audio.mimeType);
  const tracks = new Map<string, AudioFormat>();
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

// Settings panel: page navigation
for (const row of settingsPanel.querySelectorAll<HTMLElement>(".settings-row[data-page]")) {
  row.addEventListener("click", () => {
    const page = row.dataset.page!;
    showSettingsPage(page);
    if (page === "quality") fillSettingsQuality();
    else if (page === "format") fillSettingsFormat();
    else if (page === "speed") fillSettingsSpeed();
    else if (page === "subs") fillSettingsSubs();
    else if (page === "track") fillSettingsTrack();
  });
}
for (const back of settingsPanel.querySelectorAll<HTMLElement>(".settings-back")) {
  back.addEventListener("click", () => { showSettingsPage("main"); syncSettingsLabels(); });
}
settingsBtn.addEventListener("click", openSettings);

speedRange.addEventListener("input", () => {
  const v = Number(speedRange.value);
  const rounded = Math.round(v * 20) / 20;
  speedSelect.value = String(rounded);
  speedValue.textContent = rounded === 1 ? "1×" : `${rounded}×`;
  applySpeed();
});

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
  const wanted = isOn(audioOnlyBox);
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
        setToggle(audioOnlyBox, false);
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
video.addEventListener("pause", () => { if (current) endWait(current); });
// The spinner is what the viewer sees, measured or not: "pause" and "emptied" keep it from outliving its wait.
video.addEventListener("waiting", () => { spinner.hidden = false; });
for (const type of ["playing", "seeked", "pause", "emptied"]) {
  video.addEventListener(type, () => { spinner.hidden = true; });
}
// A double click is for full screen: a single one waits to be sure no second one follows.
let clickTimer: ReturnType<typeof setTimeout> | null = null;
function cancelClick(): boolean {
  if (clickTimer === null) return false;
  clearTimeout(clickTimer);
  clickTimer = null;
  return true;
}
el("video-click").addEventListener("click", () => {
  if (cancelClick()) return;
  clickTimer = setTimeout(() => { clickTimer = null; closeSettings(); togglePlay(); }, 200);
});
el("video-click").addEventListener("dblclick", (e) => {
  e.preventDefault();
  cancelClick();
  toggleFullscreen();
});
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
const PLAY_SVG = '<path d="M8 5v14l11-7z"/>';
const PAUSE_SVG = '<path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/>';
const VOL_SVG = '<path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3A4.5 4.5 0 0014 8.5v7a4.49 4.49 0 002.5-3.5zM14 3.23v2.06a7 7 0 010 13.42v2.06A9 9 0 0014 3.23z"/>';
const MUTE_SVG = '<path d="M16.5 12A4.5 4.5 0 0014 8.5v2.09l2.42 2.42c.03-.17.08-.34.08-.51zM19 12a7 7 0 01-.57 2.8l1.5 1.5A9 9 0 0021 12a9 9 0 00-7-8.77v2.06A7 7 0 0119 12zM4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06a9 9 0 003.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4L9.91 6.09 12 8.18V4z"/>';

// The accessible name, and the tooltip with its keyboard shortcut.
function labelButton(button: HTMLButtonElement, name: string, key: string): void {
  button.setAttribute("aria-label", name);
  button.title = `${name} (${key})`;
}
// The range input has no filled part of its own.
function paintVolume(): void {
  const share = Number(volume.value) * 100;
  volume.style.background = `linear-gradient(to right, #fff ${share}%, rgb(255 255 255 / .3) ${share}%)`;
}
function updatePlayIcon(): void {
  const icon = el("play-icon");
  icon.innerHTML = video.paused ? PLAY_SVG : PAUSE_SVG;
  labelButton(playButton, video.paused ? "Lecture" : "Pause", "k");
}
// The tooltip gives the level while there is sound; the accessible name stays the action.
function labelMute(media: HTMLMediaElement): void {
  labelButton(muteButton, media.muted ? "Remettre le son" : "Couper le son", "m");
  if (!media.muted) muteButton.title = `Volume ${Math.round(media.volume * 100)}% (m)`;
}
function updateVolIcon(): void {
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

// Mirror native audio events to the same UI when active.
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
  if (nativeAudioActive) checkSponsorSkip(nativeAudio.currentTime * 1000);
});
nativeAudio.addEventListener("volumechange", () => {
  if (!nativeAudioActive) return;
  volume.value = String(nativeAudio.muted ? 0 : nativeAudio.volume);
  paintVolume();
  el("vol-icon").innerHTML = nativeAudio.muted ? MUTE_SVG : VOL_SVG;
  labelMute(nativeAudio);
});

// ---- ambient mode: a tiny copy of the picture, blurred by the style sheet into a glow around the player

const ambientCanvas = el<HTMLCanvasElement>("ambient-canvas");
const ambientCtx = ambientCanvas.getContext("2d");
// Sized once: setting the size again would wipe the glow at every resume.
ambientCanvas.width = 16;
ambientCanvas.height = 9;
let ambientTimer: ReturnType<typeof setInterval> | null = null;
let ambientEnabled = localStorage.getItem("sabr-ambient") !== "off";

function paintAmbient(): void {
  if (video.paused || video.ended || !video.videoWidth || document.hidden) return;
  ambientCtx?.drawImage(video, 0, 0, ambientCanvas.width, ambientCanvas.height);
}

function stopAmbient(): void {
  if (ambientTimer !== null) clearInterval(ambientTimer);
  ambientTimer = null;
}

function startAmbient(): void {
  if (!ambientEnabled) return;
  stopAmbient();
  paintAmbient();
  ambientTimer = setInterval(paintAmbient, 500);
}

function setAmbient(on: boolean): void {
  ambientEnabled = on;
  try { localStorage.setItem("sabr-ambient", on ? "on" : "off"); } catch { /* quota */ }
  ambientCanvas.style.display = on ? "" : "none";
  if (on && !video.paused) startAmbient();
  else stopAmbient();
}

setToggle(el("ambient-toggle"), ambientEnabled);
ambientCanvas.style.display = ambientEnabled ? "" : "none";
video.addEventListener("playing", startAmbient);
for (const type of ["pause", "ended", "emptied"]) video.addEventListener(type, stopAmbient);

// ---- controls

// Shown on any action; they stay while the video is paused or the seek bar is dragged.
function wakeControls(): void {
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
  el("idle-progress").style.width = share(now);
  thumb.style.left = share(now);
  const chapter = chapterAt(now);
  if (chapterBox.textContent !== chapter) chapterBox.textContent = chapter;
  if (chapterBar.textContent !== chapter) chapterBar.textContent = chapter;
  chapterBar.hidden = !chapter;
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

function sponsorCategoryAt(ms: number): string | null {
  if (!current) return null;
  const sec = ms / 1000;
  for (const s of current.sponsorSegments) {
    if (sec >= s.startTime && sec < s.endTime) {
      const names: Record<string, string> = {
        sponsor: "Sponsor", selfpromo: "Auto-promo", interaction: "Interaction", intro: "Intro",
        outro: "Outro", preview: "Aperçu", music_offtopic: "Hors-sujet", filler: "Remplissage",
      };
      return names[s.category] ?? s.category;
    }
  }
  return null;
}

function showTip(ms: number): void {
  const box = seekBar.getBoundingClientRect();
  const x = (ms / durationMs()) * box.width;
  tip.hidden = false;
  const chapter = chapterAt(ms);
  const sponsor = sponsorCategoryAt(ms);
  const parts = [clock(ms)];
  if (chapter) parts.push(chapter);
  if (sponsor) parts.push(`[${sponsor}]`);
  tip.textContent = parts.join(" · ");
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
muteButton.addEventListener("click", () => { const m = activeMedia(); m.muted = !m.muted; showBezel(m.muted ? BEZEL_MUTE : BEZEL_VOL); });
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
  // On: turn off. Off: take the first track.
  subsSelect.value = subsSelect.value ? "" : subsSelect.options[1]?.value ?? "";
  selectSubtitles(current?.info.captions ?? []);
  // An open panel shows the choice too.
  if (currentSettingsPage === "subs") fillSettingsSubs();
  syncSettingsLabels();
});
subsSelect.addEventListener("change", () => selectSubtitles(current?.info.captions ?? []));
speedSelect.addEventListener("change", applySpeed);
for (const btn of settingsPanel.querySelectorAll<HTMLButtonElement>(".settings-row-toggle")) {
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
  const target = event.target as HTMLElement;
  if (target.closest("input, select, textarea")) return;
  // Settings panel: Escape closes it.
  if (event.key === "Escape" && !settingsPanel.hidden) { closeSettings(); event.preventDefault(); return; }
  const key = event.key.toLowerCase();
  if (key === " " && target.closest("button, summary, pre")) return;
  if (key === " " || key === "k") togglePlay();
  else if (key === "arrowleft") {
    if (nativeAudioActive) { nativeAudio.currentTime = Math.max(0, nativeAudio.currentTime - 5); }
    else void seek((pendingSeekMs ?? video.currentTime * 1000) - 5000);
    showBezel(BEZEL_REW, "-5s");
  }
  else if (key === "arrowright") {
    if (nativeAudioActive) { nativeAudio.currentTime += 5; }
    else void seek((pendingSeekMs ?? video.currentTime * 1000) + 5000);
    showBezel(BEZEL_FWD, "+5s");
  }
  else if (key === "j") {
    if (nativeAudioActive) { nativeAudio.currentTime = Math.max(0, nativeAudio.currentTime - 10); }
    else void seek((pendingSeekMs ?? video.currentTime * 1000) - 10000);
    showBezel(BEZEL_REW, "-10s");
  }
  else if (key === "l") {
    if (nativeAudioActive) { nativeAudio.currentTime += 10; }
    else void seek((pendingSeekMs ?? video.currentTime * 1000) + 10000);
    showBezel(BEZEL_FWD, "+10s");
  }
  else if (key === "f") toggleFullscreen();
  else if (key === "m") {
    const m = activeMedia();
    m.muted = !m.muted;
    showBezel(m.muted ? BEZEL_MUTE : BEZEL_VOL);
  }
  else if (key === "<") stepSpeed(-0.25);
  else if (key === ">") stepSpeed(0.25);
  else if (key === "i") togglePip();
  else if (key === "b") {
    setToggle(loopBox, !isOn(loopBox));
    applyLoop();
  }
  else if (key === "c") {
    subsBtn.hidden ? undefined : openSettings();
  }
  else if (key === "s") openSettings();
  else if (key === "t") toggleTheater();
  else if (key === "?") shortcutsOverlay.hidden = !shortcutsOverlay.hidden;
  else if (key === "a") audioOnlyBox.click();
  else if (key === "arrowup") changeVolume(0.05);
  else if (key === "arrowdown") changeVolume(-0.05);
  else if (key === "home" && current && !current.info.isLive) {
    if (nativeAudioActive) nativeAudio.currentTime = 0;
    else void seek(0);
  }
  else if (key === "end" && current && !current.info.isLive) {
    const ms = current.info.durationMs - 1000;
    if (nativeAudioActive) nativeAudio.currentTime = ms / 1000;
    else void seek(ms);
  }
  else if (key >= "0" && key <= "9" && current && !current.info.isLive) {
    const pct = Number(key) / 10;
    const ms = pct * current.info.durationMs;
    if (nativeAudioActive) nativeAudio.currentTime = ms / 1000;
    else void seek(ms);
  }
  else return;
  event.preventDefault();
});

// ---- theater, mini player, volume, context menu

const THEATER_SVG = '<path d="M19 6H5c-1.1 0-2 .9-2 2v8c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2zm0 10H5V8h14v10z"/>';
const THEATER_EXIT_SVG = '<path d="M19 4H5c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 14H5V6h14v12z"/>';

function toggleTheater(): void {
  const on = document.body.classList.toggle("theater");
  el("theater-icon").innerHTML = on ? THEATER_EXIT_SVG : THEATER_SVG;
  labelButton(theaterButton, on ? "Mode normal" : "Mode cinéma", "t");
}
theaterButton.addEventListener("click", toggleTheater);
shortcutsOverlay.querySelector(".shortcuts-close")!.addEventListener("click", () => { shortcutsOverlay.hidden = true; });

function setMini(on: boolean): void {
  // The slot keeps the height the player leaves, so the page does not jump.
  if (on !== playerBox.classList.contains("mini")) playerSlot.style.minHeight = on ? `${playerSlot.offsetHeight}px` : "";
  playerBox.classList.toggle("mini", on);
  miniClose.hidden = !on;
}
// The slot is watched, not the player: once fixed, the player is always on screen.
new IntersectionObserver(([entry]) => {
  if (!entry) return;
  setMini(!entry.isIntersecting && !video.paused && !document.fullscreenElement);
}, { threshold: 0.3 }).observe(playerSlot);
document.addEventListener("fullscreenchange", () => { if (document.fullscreenElement) setMini(false); });
miniClose.addEventListener("click", () => {
  setMini(false);
  playerSlot.scrollIntoView({ behavior: "smooth", block: "center" });
});

function changeVolume(delta: number): void {
  const m = activeMedia();
  m.volume = Math.max(0, Math.min(1, m.volume + delta));
  m.muted = m.volume === 0;
  volume.value = String(m.muted ? 0 : m.volume);
  showBezel(m.muted ? BEZEL_MUTE : delta > 0 ? BEZEL_VOL : BEZEL_VOL_DOWN, `${Math.round(m.volume * 100)}%`);
}
for (const target of [muteButton, volume] as HTMLElement[]) {
  target.addEventListener("wheel", (e) => {
    e.preventDefault();
    changeVolume(e.deltaY < 0 ? 0.05 : -0.05);
  }, { passive: false });
}

const savedVolume = localStorage.getItem("sabr-volume");
if (savedVolume) {
  video.volume = Number(savedVolume);
  volume.value = savedVolume;
}
paintVolume();
video.addEventListener("volumechange", () => {
  if (video.muted) return;
  try { localStorage.setItem("sabr-volume", String(video.volume)); } catch { /* quota */ }
});

// Plain HTTP on a LAN address has no clipboard API.
async function copyText(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    return;
  } catch { /* fall back below */ }
  const area = document.createElement("textarea");
  area.value = text;
  // Inside the player, the only part of the page shown in fullscreen.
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
  // Kept inside the picture: the player clips what overflows it.
  ctxMenu.style.left = `${Math.max(0, Math.min(e.clientX - rect.left, rect.width - ctxMenu.offsetWidth))}px`;
  ctxMenu.style.top = `${Math.max(0, Math.min(e.clientY - rect.top, rect.height - ctxMenu.offsetHeight))}px`;
});
document.addEventListener("click", () => { ctxMenu.hidden = true; });
ctxMenu.addEventListener("click", (e) => {
  const action = (e.target as Element).closest<HTMLElement>("[data-action]")?.dataset.action;
  if (!action) return;
  ctxMenu.hidden = true;
  const url = `${location.origin}${location.pathname}?v=${lastVideoId}`;
  if (action === "copy-url") {
    void copyText(url);
  } else if (action === "copy-url-time") {
    void copyText(`${url}&t=${Math.floor(activeMedia().currentTime)}`);
  } else if (action === "copy-debug") {
    const p = current;
    void copyText(p ? `${p.info.title}\n${codecName(p.quality.mimeType)} ${p.quality.qualityLabel}\n${codecs(p.quality.mimeType)}\n${codecs(p.audio.mimeType)}` : "Aucune vidéo");
  } else if (action === "stats-toggle") {
    const statsBtn = el<HTMLButtonElement>("stats");
    setToggle(statsBtn, !isOn(statsBtn));
    statsOverlay.hidden = !isOn(statsBtn);
    updateStats();
  }
});

// ---- toolbar menu: a right click on the button row chooses which buttons it shows

const toolbarMenu = el("toolbar-menu");
const TOOLBAR_KEY = "sabr-toolbar";

// Only the choices made are stored: a button without one is shown.
type ToolbarConfig = Record<string, boolean>;
function loadToolbarConfig(): ToolbarConfig {
  try { return JSON.parse(localStorage.getItem(TOOLBAR_KEY) || "{}"); } catch { return {}; }
}

function applyToolbarConfig(): void {
  const config = loadToolbarConfig();
  for (const box of toolbarMenu.querySelectorAll<HTMLInputElement>("[data-toolbar-btn]")) {
    const id = box.dataset.toolbarBtn!;
    const visible = config[id] !== false;
    box.checked = visible;
    // An inline style, apart from "hidden": a button with nothing to offer stays hidden when chosen.
    const target = el(id);
    if (visible) target.style.removeProperty("display");
    else target.style.display = "none";
  }
}
applyToolbarConfig();

toolbarMenu.addEventListener("change", (e) => {
  const box = e.target as HTMLInputElement;
  if (!box.dataset.toolbarBtn) return;
  const config = loadToolbarConfig();
  config[box.dataset.toolbarBtn] = box.checked;
  try { localStorage.setItem(TOOLBAR_KEY, JSON.stringify(config)); } catch { /* quota */ }
  applyToolbarConfig();
});

document.querySelector<HTMLElement>(".controls .row")!.addEventListener("contextmenu", (e) => {
  e.preventDefault();
  e.stopPropagation();
  ctxMenu.hidden = true;
  toolbarMenu.hidden = false;
  const rect = stage.getBoundingClientRect();
  toolbarMenu.style.left = `${Math.max(0, Math.min(e.clientX - rect.left, rect.width - toolbarMenu.offsetWidth))}px`;
  toolbarMenu.style.top = `${Math.max(0, Math.min(e.clientY - rect.top, rect.height - toolbarMenu.offsetHeight))}px`;
});

document.addEventListener("click", (e) => {
  if (!toolbarMenu.contains(e.target as Node)) toolbarMenu.hidden = true;
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !toolbarMenu.hidden) {
    toolbarMenu.hidden = true;
    e.stopPropagation();
  }
});

// ---- audio amplifier

const amplifierRange = el<HTMLInputElement>("amplifier-range");
const amplifierValue = el("amplifier-value");
const amplifierLabel = el("settings-amplifier-label");

// Only called from a click or a drag: the audio context needs a user gesture to start.
function setAmplification(pct: number): void {
  ensureAudioAmplifier();
  void audioCtx?.resume();
  if (gainNode) gainNode.gain.value = pct / 100;
  amplifierRange.value = String(pct);
  amplifierValue.textContent = `${pct}%`;
  amplifierLabel.textContent = `${pct}%`;
  for (const btn of settingsPanel.querySelectorAll<HTMLElement>("[data-amp]")) {
    btn.classList.toggle("active", Number(btn.dataset.amp) === pct);
  }
}

amplifierRange.addEventListener("input", () => setAmplification(Number(amplifierRange.value)));
for (const btn of settingsPanel.querySelectorAll<HTMLElement>("[data-amp]")) {
  btn.addEventListener("click", () => setAmplification(Number(btn.dataset.amp)));
}

// ---- subtitle style

// Applies the stored choices and marks them in the panel.
function applySubtitleStyle(): void {
  const size = localStorage.getItem("sabr-sub-size") || "100%";
  const color = localStorage.getItem("sabr-sub-color") || "#fff";
  const bg = localStorage.getItem("sabr-sub-bg") || "rgba(0,0,0,0.75)";

  document.getElementById("sub-style-css")?.remove();
  const style = document.createElement("style");
  style.id = "sub-style-css";
  style.textContent = `video::cue { font-size: ${size}; color: ${color}; background: ${bg}; }`;
  document.head.appendChild(style);

  for (const btn of settingsPanel.querySelectorAll<HTMLElement>("[data-sub-size]")) btn.classList.toggle("active", btn.dataset.subSize === size);
  for (const btn of settingsPanel.querySelectorAll<HTMLElement>("[data-sub-color]")) btn.classList.toggle("active", btn.dataset.subColor === color);
  for (const btn of settingsPanel.querySelectorAll<HTMLElement>("[data-sub-bg]")) btn.classList.toggle("active", btn.dataset.subBg === bg);
}

for (const btn of settingsPanel.querySelectorAll<HTMLElement>("[data-sub-size], [data-sub-color], [data-sub-bg]")) {
  btn.addEventListener("click", () => {
    const { subSize, subColor, subBg } = btn.dataset;
    try {
      if (subSize) localStorage.setItem("sabr-sub-size", subSize);
      if (subColor) localStorage.setItem("sabr-sub-color", subColor);
      if (subBg) localStorage.setItem("sabr-sub-bg", subBg);
    } catch { /* quota */ }
    applySubtitleStyle();
  });
}
applySubtitleStyle();

// ---- search

type SearchItem = { videoId: string; title: string; author: string; durationText: string; viewCount: string; published: string; thumbnailUrl: string; isLive: boolean; isShort: boolean };
type SearchResponse = { items: SearchItem[]; nextPage?: string; searchSuggestion?: string; isCorrected: boolean; query: string };

const suggestionBox = el("suggestions");
const resultsBox = el("results");
const searchClear = el<HTMLButtonElement>("search-clear");
let suggestAbort: AbortController | null = null;
let suggestTimer: ReturnType<typeof setTimeout> | undefined;
let searchAbort: AbortController | null = null;
let activeSuggestion = -1;
let typedQuery = "";

function updateClearBtn(): void {
  searchClear.hidden = !linkField.value;
}
searchClear.addEventListener("click", () => {
  linkField.value = "";
  updateClearBtn();
  linkField.focus();
  hideSuggestions();
  resultsBox.hidden = true;
});

// Prewarm: fetch video info on hover so playback starts instantly on click (like TubeHaus).
const prewarmed = new Set<string>();
function prewarm(videoId: string): void {
  if (!videoId || prewarmed.has(videoId)) return;
  if (prewarmed.size > 200) prewarmed.clear();
  prewarmed.add(videoId);
  nativeFetch(`/api/video?url=${encodeURIComponent(videoId)}`).catch(() => prewarmed.delete(videoId));
}

// Search history: last 15 queries, stored in localStorage.
const HISTORY_KEY = "sabr-search-history";
const HISTORY_MAX = 15;
function searchHistory(): string[] {
  try { return JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]"); } catch { return []; }
}
function addSearchHistory(query: string): void {
  const h = searchHistory().filter((q) => q.toLowerCase() !== query.toLowerCase());
  h.unshift(query);
  if (h.length > HISTORY_MAX) h.length = HISTORY_MAX;
  try { localStorage.setItem(HISTORY_KEY, JSON.stringify(h)); } catch { /* quota */ }
}
function removeSearchHistory(query: string): void {
  const h = searchHistory().filter((q) => q !== query);
  try { localStorage.setItem(HISTORY_KEY, JSON.stringify(h)); } catch { /* quota */ }
}

function isVideoLink(text: string): boolean {
  if (text.includes("youtu.be") || text.includes("youtube.com")) return true;
  // Bare 11-char base64url ID: require at least one digit or one -/_ to avoid matching common words.
  return /^[A-Za-z0-9_-]{11}$/.test(text) && /[0-9_-]/.test(text);
}

function textElement(tag: string, className: string, text: string): HTMLElement {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

function hideSuggestions(): void {
  clearTimeout(suggestTimer);
  suggestAbort?.abort();
  suggestionBox.hidden = true;
  suggestionBox.replaceChildren();
  activeSuggestion = -1;
}

function showSuggestions(list: string[], isHistory = false): void {
  activeSuggestion = -1;
  suggestionBox.replaceChildren(...list.slice(0, 10).map((text) => {
    const item = document.createElement("div");
    item.className = "suggestion-item";
    const icon = document.createElement("span");
    icon.className = "suggestion-icon";
    icon.textContent = isHistory ? "\u23F1" : "\uD83D\uDD0D";
    item.append(icon);
    const label = document.createElement("span");
    label.textContent = text;
    label.style.flex = "1";
    item.append(label);
    if (isHistory) {
      const del = document.createElement("button");
      del.type = "button";
      del.className = "suggestion-del";
      del.textContent = "\u00D7";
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

function moveSuggestion(step: number): void {
  const items = [...suggestionBox.children] as HTMLElement[];
  // One more place than there are items: the typed text itself.
  const places = items.length + 1;
  activeSuggestion = ((activeSuggestion + 1 + step + places) % places) - 1;
  items.forEach((item, i) => item.classList.toggle("active", i === activeSuggestion));
  items[activeSuggestion]?.scrollIntoView({ block: "nearest" });
  linkField.value = items[activeSuggestion]?.textContent ?? typedQuery;
}

async function fetchSuggestions(query: string): Promise<void> {
  suggestAbort?.abort();
  suggestAbort = new AbortController();
  try {
    const response = await nativeFetch(`/api/suggestions?q=${encodeURIComponent(query)}`, { signal: suggestAbort.signal });
    if (response.ok) showSuggestions((await response.json()) as string[]);
  } catch {
    // Suggestions are a comfort: nothing is said when they are missing.
  }
}

function resultCard(item: SearchItem): HTMLElement {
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
  let hoverTimer: ReturnType<typeof setTimeout> | undefined;
  card.addEventListener("pointerenter", () => { hoverTimer = setTimeout(() => prewarm(item.videoId), 120); });
  card.addEventListener("pointerleave", () => clearTimeout(hoverTimer));
  card.addEventListener("pointerdown", () => prewarm(item.videoId), { capture: true });
  card.addEventListener("click", () => {
    linkField.value = item.videoId;
    resultsBox.hidden = true;
    // The slot: a floating player is already on screen and would not scroll.
    playerSlot.scrollIntoView({ behavior: "smooth", block: "start" });
    void load(item.videoId);
  });
  return card;
}

function correction(body: SearchResponse, suggestion: string): HTMLElement {
  const line = textElement("p", "search-correction", body.isCorrected ? "Résultats pour " : "Essayez avec l'orthographe ");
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

// The whole width of the grid, for what is not a card.
function wide<T extends HTMLElement>(node: T): T {
  node.style.gridColumn = "1 / -1";
  return node;
}

async function search(query: string, page = ""): Promise<void> {
  hideSuggestions();
  searchAbort?.abort();
  if (!page && query) addSearchHistory(query);
  const abort = (searchAbort = new AbortController());
  clearError();
  if (!page) {
    resultsBox.replaceChildren(wide(textElement("p", "search-correction", "Recherche…")));
    resultsBox.hidden = false;
  }
  let body: SearchResponse;
  try {
    const more = page ? `&page=${encodeURIComponent(page)}` : "";
    const response = await nativeFetch(`/api/search?q=${encodeURIComponent(query)}${more}`, { signal: abort.signal });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    body = (await response.json()) as SearchResponse;
  } catch (error) {
    if (abort.signal.aborted) return;
    if (!page) resultsBox.hidden = true;
    showError("La recherche a échoué.", error instanceof Error ? error.message : "");
    return;
  }
  if (abort.signal.aborted) return;
  if (!page) {
    resultsBox.replaceChildren();
    if (body.searchSuggestion) resultsBox.append(wide(correction(body, body.searchSuggestion)));
    if (!body.items.length) resultsBox.append(wide(textElement("p", "search-correction", "Aucun résultat.")));
  } else resultsBox.querySelector(".load-more")?.remove();
  resultsBox.append(...body.items.map(resultCard));
  const next = body.nextPage;
  if (next) {
    const button = wide(document.createElement("button"));
    button.type = "button";
    button.className = "load-more";
    button.style.justifySelf = "center";
    button.textContent = "Plus de résultats";
    button.addEventListener("click", () => {
      button.disabled = true;
      void search(query, next).finally(() => { button.disabled = false; });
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
    // A search field would otherwise be emptied by some browsers.
    event.preventDefault();
    hideSuggestions();
  } else if (!suggestionBox.hidden && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
    event.preventDefault();
    moveSuggestion(event.key === "ArrowDown" ? 1 : -1);
  }
  // Enter submits the form with the selected suggestion already in the field.
});
linkField.addEventListener("focus", () => {
  const query = linkField.value.trim();
  if (!query) {
    const history = searchHistory();
    if (history.length) showSuggestions(history, true);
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
    ["Codecs", p ? [isOn(audioOnlyBox) ? null : codecs(p.quality.mimeType), codecs(p.audio.mimeType)].filter(Boolean).join(", ") : dash],
    ["Cache du moteur", megabytes(status?.engine.sessionBytes)],
    ["Sessions (dont en sommeil)", status ? `${status.engine.sessions} (${status.engine.asleep})` : dash],
    ["RAM du conteneur (dont anonyme)", c ? `${megabytes(c.memoryBytes)} (${megabytes(c.memoryAnonBytes)})` : dash],
    ["CPU du conteneur (100 % = 1 cœur)", cpuPercent === null ? dash : `${cpuPercent.toFixed(0)} % sur ${c?.cpus ?? dash} cœurs`],
  ];
}

// The overlay on the picture, from the same sources as the measures.
function updateStats(): void {
  if (statsOverlay.hidden) return;
  const p = current;
  let text = "Aucune vidéo en cours";
  if (p) {
    const audioOnly = isOn(audioOnlyBox);
    const frames = measures.started ? video.getVideoPlaybackQuality?.() : undefined;
    const mbps = (bitrate: number) => (bitrate / 1_000_000).toFixed(2).replace(".", ",");
    text = [
      `Résolution : ${!audioOnly && video.videoWidth ? `${video.videoWidth}×${video.videoHeight}` : dash}`,
      `Codecs : ${[audioOnly ? null : codecs(p.quality.mimeType), codecs(p.audio.mimeType)].filter(Boolean).join(", ")}`,
      `Débit annoncé : ${[audioOnly ? null : mbps(p.quality.bitrate), mbps(p.audio.bitrate)].filter(Boolean).join(" + ")} Mbit/s`,
      `Images perdues : ${!audioOnly && frames ? `${frames.droppedVideoFrames} / ${frames.totalVideoFrames}` : dash}`,
    ].join("\n");
  }
  if (statsContent.textContent !== text) statsContent.textContent = text;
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
  updateStats();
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

// ---- YouTube account auth (OAuth device / TV flow)

const authBtn = el<HTMLButtonElement>("auth-btn");
const authDialog = el<HTMLDialogElement>("auth-dialog");
const authStep = el("auth-step");
const authCode = el("auth-code");
const authLink = el("auth-link");
const authUrl = el<HTMLAnchorElement>("auth-url");
const authInfo = el("auth-info");
const authCancel = el("auth-cancel");
let authPolling = false;
let authPollTimer: ReturnType<typeof setTimeout> | undefined;

type AuthStatus = { status: string; email?: string; channelName?: string; channelThumb?: string; expiresAt?: number };

async function checkAuthStatus(): Promise<void> {
  try {
    const res = await nativeFetch("/api/auth/status");
    if (!res.ok) return;
    const data = (await res.json()) as AuthStatus;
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
      authBtn.append(data.channelName || data.email || "Connecté");
      authBtn.classList.add("connected");
    } else {
      authBtn.textContent = "Se connecter";
      authBtn.classList.remove("connected");
    }
  } catch { /* endpoint not available */ }
}

async function startAuth(): Promise<void> {
  authStep.textContent = "Chargement…";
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
      authStep.textContent = "Erreur lors du démarrage de l'authentification.";
    }
  } catch {
    authStep.textContent = "Le serveur n'est pas disponible.";
  }
}

function pollAuth(): void {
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
        authStep.textContent = "Connexion refusée par Google.";
        authCode.hidden = true;
        authLink.hidden = true;
        authPolling = false;
        return;
      }
      if (data.status === "expired") {
        authStep.textContent = "Le code a expiré. Réessayez.";
        authCode.hidden = true;
        authLink.hidden = true;
        authPolling = false;
        return;
      }
      pollAuth();
    } catch {
      pollAuth();
    }
  }, 5000);
}

function showAuthConnected(data: AuthStatus): void {
  authPolling = false;
  authStep.textContent = "Compte connecté";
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
  logoutBtn.textContent = "Déconnexion";
  logoutBtn.style.color = "var(--bad)";
  logoutBtn.addEventListener("click", async () => {
    await nativeFetch("/api/auth/logout", { method: "POST" });
    authDialog.close();
    void checkAuthStatus();
  });
  authCancel.parentElement!.prepend(logoutBtn);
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
  const logout = authCancel.parentElement!.querySelector("button:not(#auth-cancel)");
  if (logout) logout.remove();
});

void checkAuthStatus();
setInterval(() => void checkAuthStatus(), 30000);
