import type { DirectAudioTrack, DirectQuality } from "./playerQuality";

/** One video format of `GET /api/videos/:id/sabr/options`. */
export interface SabrVideoFormat {
  itag: number;
  mimeType: string;
  qualityLabel: string;
  width: number;
  height: number;
  bitrate: number;
  hdr: boolean;
}

export interface SabrAudioFormat {
  itag: number;
  mimeType: string;
  bitrate: number;
  trackId: string | null;
  trackName: string;
  original: boolean;
  drc: boolean;
}

export interface SabrOptions {
  videoId: string;
  title: string;
  durationMs: number;
  isLive: boolean;
  video: SabrVideoFormat[];
  audio: SabrAudioFormat[];
  defaultAudioItag: number | null;
  defaultAudioTrackId: string | null;
}

/** The profile's `player_quality` as a height ceiling; "auto" stops at 1080p. */
const QUALITY_CEILINGS: Record<string, number> = {
  hd2160: 2160,
  hd1440: 1440,
  hd1080: 1080,
  hd720: 720,
  large: 480,
  medium: 360,
};
const AUTO_CEILING = 1080;

export interface SabrMenu {
  /** One row per resolution, highest first. `id` is the video itag. */
  rows: DirectQuality[];
  /** What "Auto" plays. */
  defaultQuality: DirectQuality;
  /** One entry per language; empty unless there are at least two. */
  audioTracks: DirectAudioTrack[];
  defaultAudio: SabrAudioFormat;
  /** The format behind each `audioTracks` id. */
  audioByTrack: ReadonlyMap<string, SabrAudioFormat>;
  /** Some resolution exists in AV1 and in another codec, so the preference matters. */
  canChooseCodec: boolean;
}

function codecOf(mimeType: string): DirectQuality["codec"] | null {
  if (mimeType.includes("avc1")) return "avc1";
  if (mimeType.includes("vp9") || mimeType.includes("vp09")) return "vp9";
  return mimeType.includes("av01") ? "av01" : null;
}

/** The short side; the label carries it even for portrait videos. */
function resolutionOf(format: SabrVideoFormat): number {
  return Number.parseInt(format.qualityLabel, 10) || Math.min(format.width, format.height);
}

/** H.264 up to 1080p, then VP9, then AV1; the viewer's AV1 preference moves AV1 first. */
function codecRank(codec: DirectQuality["codec"], resolution: number, preferAv1: boolean): number {
  if (codec === "av01") return preferAv1 ? 0 : 3;
  if (codec === "vp9") return 2;
  return resolution <= 1080 ? 1 : 4;
}

function audioLanguage(format: SabrAudioFormat): string {
  return format.trackId?.split(".")[0] ?? "";
}

/**
 * The menu and the defaults for a video. Null when this browser cannot play
 * any picture or any sound of it, which sends the player to the direct stream.
 */
export function buildSabrMenu(
  options: SabrOptions,
  { preferAv1, maxQuality, canPlay }: { preferAv1: boolean; maxQuality?: string; canPlay: (mimeType: string) => boolean },
): SabrMenu | null {
  const formats = options.video.flatMap((format) => {
    const codec = codecOf(format.mimeType);
    return codec && canPlay(format.mimeType) ? [{ format, codec, resolution: resolutionOf(format) }] : [];
  });
  const byResolution = new Map<number, typeof formats>();
  for (const entry of formats) {
    byResolution.set(entry.resolution, [...(byResolution.get(entry.resolution) ?? []), entry]);
  }
  const rows: DirectQuality[] = [...byResolution]
    .sort(([left], [right]) => right - left)
    .map(([resolution, candidates]) => {
      const sdr = candidates.filter((entry) => !entry.format.hdr);
      const [best] = [...(sdr.length ? sdr : candidates)].sort((left, right) =>
        codecRank(left.codec, resolution, preferAv1) - codecRank(right.codec, resolution, preferAv1)
        || right.format.bitrate - left.format.bitrate);
      const { format, codec } = best!;
      return {
        id: String(format.itag),
        resolution,
        fps: Number(/p(\d+)/.exec(format.qualityLabel)?.[1]) || 30,
        codec,
        codecs: /codecs="([^"]+)"/.exec(format.mimeType)?.[1] ?? "",
      };
    });

  // The server's default track is the profile's dubbed-audio preference; without it, the original.
  const audio = options.audio.filter((format) => canPlay(format.mimeType)).sort((left, right) =>
    Number(right.trackId === options.defaultAudioTrackId) - Number(left.trackId === options.defaultAudioTrackId)
    || Number(right.original) - Number(left.original)
    || Number(left.drc) - Number(right.drc)
    || Number(right.itag === options.defaultAudioItag) - Number(left.itag === options.defaultAudioItag)
    || right.bitrate - left.bitrate);
  const defaultQuality = rows.find((row) => row.resolution <= (QUALITY_CEILINGS[maxQuality ?? ""] ?? AUTO_CEILING)) ?? rows[rows.length - 1];
  const defaultAudio = audio[0];
  if (!defaultQuality || !defaultAudio) return null;

  const audioByTrack = new Map<string, SabrAudioFormat>();
  for (const format of audio) {
    const language = audioLanguage(format);
    if (language && !audioByTrack.has(language)) audioByTrack.set(language, format);
  }
  const audioTracks = audioByTrack.size < 2 ? [] : [...audioByTrack].map(([id, format]) => ({
    id,
    original: format.original,
    default: format === defaultAudio,
  }));

  return {
    rows,
    defaultQuality,
    audioTracks,
    defaultAudio,
    audioByTrack,
    canChooseCodec: [...byResolution.values()].some((candidates) =>
      candidates.some((entry) => entry.codec === "av01") && candidates.some((entry) => entry.codec !== "av01")),
  };
}
