import type { DownloadMode, DownloadOption } from "./download-options";

export type DownloadChoice = {
  id: string;
  title: string;
  detail: string;
  option: DownloadOption;
  bytes: number | null;
  estimated: boolean;
};

const LADDER = [
  [3840, "2160p"],
  [2560, "1440p"],
  [1920, "1080p"],
  [1280, "720p"],
  [854, "480p"],
  [640, "360p"],
  [426, "240p"],
] as const;
const AUTO_TARGET_SECONDS = 30;
const AUTO_DEFAULT_HEIGHT = 1080;

// The usual name of a picture size: wide films (1920x804) and portrait videos (1080x1920) keep their 1080p.
export function qualityLabel(width?: number, height?: number): string {
  const long = Math.max(width ?? 0, height ?? 0);
  const short = Math.min(width || Number.POSITIVE_INFINITY, height || Number.POSITIVE_INFINITY);
  if (long <= 0) return "";
  for (const [side, label] of LADDER) {
    if (long >= side * 0.95 || short >= (side * 9) / 16) return label;
  }
  return "144p";
}

function labelHeight(label: string): number {
  return Number.parseInt(label, 10) || 0;
}

function codecName(codec?: string): string {
  const value = (codec ?? "").toLowerCase();
  if (value.startsWith("avc")) return "H.264";
  if (value.startsWith("av01")) return "AV1";
  if (value.startsWith("vp9") || value.startsWith("vp09")) return "VP9";
  if (value.startsWith("hev") || value.startsWith("hvc")) return "HEVC";
  if (value.startsWith("mp4a")) return "AAC";
  if (value.startsWith("opus")) return "Opus";
  if (value.startsWith("ec-3")) return "E-AC-3";
  if (value.startsWith("flac")) return "FLAC";
  return codec ?? "";
}

// H.264 plays on every device, so it wins inside a size; AV1 then VP9 only where it is missing.
function compatibility(option: DownloadOption): number {
  const codec = codecName(option.videoCodec);
  return codec === "H.264" ? 0 : codec === "AV1" ? 1 : codec === "VP9" ? 2 : 3;
}

function companionAudio(
  video: DownloadOption,
  audios: DownloadOption[],
): DownloadOption | undefined {
  const sameFamily = audios.filter(
    (audio) => (video.format === "webm") === (audio.format === "webm"),
  );
  return [...(sameFamily.length > 0 ? sameFamily : audios)].sort(
    (a, b) => (b.bitrate ?? 0) - (a.bitrate ?? 0),
  )[0];
}

function withAudio(video: DownloadOption, audio?: DownloadOption) {
  if (video.bytes === null) return { bytes: null, estimated: false };
  return {
    bytes: video.bytes + (audio?.bytes ?? 0),
    estimated: video.estimated || Boolean(audio?.estimated),
  };
}

export function buildChoices(options: DownloadOption[], mode: DownloadMode): DownloadChoice[] {
  const audios = options.filter((option) => option.mode === "audio");
  if (mode === "audio") {
    return audios.map((option) => ({
      id: option.id,
      title: option.bitrate ? `${Math.round(option.bitrate)} kbps` : codecName(option.audioCodec),
      detail: [codecName(option.audioCodec), option.format.toUpperCase()]
        .filter(Boolean)
        .join(" · "),
      option,
      bytes: option.bytes,
      estimated: option.estimated,
    }));
  }
  const bySize = new Map<string, DownloadOption>();
  for (const option of options.filter((item) => item.mode === "video")) {
    const label = qualityLabel(option.width, option.height) || option.label;
    const kept = bySize.get(label);
    if (
      !kept ||
      compatibility(option) < compatibility(kept) ||
      (compatibility(option) === compatibility(kept) && (option.fps ?? 0) > (kept.fps ?? 0))
    )
      bySize.set(label, option);
  }
  return [...bySize.entries()]
    .sort(([a], [b]) => labelHeight(b) - labelHeight(a))
    .map(([label, option]) => ({
      id: option.id,
      title: label,
      detail: [
        option.fps && option.fps > 30 ? `${option.fps} fps` : null,
        codecName(option.videoCodec),
        option.format.toUpperCase(),
      ]
        .filter(Boolean)
        .join(" · "),
      option,
      ...withAudio(option, companionAudio(option, audios)),
    }));
}

// Auto takes the best size that arrives within half a minute at the speed this browser measured; without a
// measure it takes 1080p, the size most screens show.
export function pickAuto(
  choices: DownloadChoice[],
  bytesPerSecond: number | null,
): DownloadChoice | undefined {
  if (choices.length === 0) return undefined;
  if (bytesPerSecond !== null && bytesPerSecond > 0) {
    const fits = choices.find(
      (choice) => choice.bytes !== null && choice.bytes / bytesPerSecond <= AUTO_TARGET_SECONDS,
    );
    return fits ?? choices[choices.length - 1];
  }
  return choices.find((choice) => labelHeight(choice.title) <= AUTO_DEFAULT_HEIGHT) ?? choices[0];
}

export function secondsAt(bytes: number | null, bytesPerSecond: number | null): number | null {
  if (bytes === null || bytesPerSecond === null || bytesPerSecond <= 0) return null;
  return Math.max(1, Math.round(bytes / bytesPerSecond));
}
