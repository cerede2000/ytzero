import type { SabrQualityOption } from "../stores/sabr-quality-store";
import type { AudioStreamItem, VideoStreamItem } from "../types/api";
import type { VideoStream } from "../types/stream";
import { isMediaTypeSupported } from "./media-type-support";
import { type CodecFamily, codecFamily } from "./quality-utils";
import { pickSabrAudio } from "./sabr-audio";
import { qualityLimit, speedQuality } from "./sabr-preferred-quality";
import { sabrQualityTier } from "./sabr-quality-tier";

type SabrCandidate = VideoStreamItem | AudioStreamItem;
type SabrSelection = {
  videoId: string;
  video: VideoStreamItem;
  audio: AudioStreamItem;
};

export type SabrPlaybackConfig = {
  key: string;
  videoId: string;
  videoItag: number;
  audioItag: number;
  audioTrackId: string | null;
  audioOnly?: boolean;
  isLive?: boolean;
};

function isSabrCandidate(item: SabrCandidate): boolean {
  return item.deliveryMethod === "sabr" && Boolean(item.sabrSessionUrl?.trim());
}

function playableVideos(stream: VideoStream): VideoStreamItem[] {
  const videos = [...(stream.videoOnlyStreams ?? []), ...(stream.videoStreams ?? [])];
  return videos.filter((video) => isSabrCandidate(video) && isSabrVideoSupported(video));
}

export function isSabrVideoSupported(
  video: VideoStreamItem,
  supportsType = isMediaTypeSupported,
): boolean {
  if (!video.codec || !codecFamily(video.codec)) return false;
  return supportsType(`${video.mimeType}; codecs="${video.codec}"`);
}

const USUAL_CODECS = {
  avc: 'video/mp4; codecs="avc1.4d401f"',
  aac: 'audio/mp4; codecs="mp4a.40.2"',
};

/** H.264 and AAC come first; the few browsers built without them start on the next codec. */
export function missingUsualCodecs(supportsType = isMediaTypeSupported): string[] {
  return Object.entries(USUAL_CODECS).flatMap(([name, type]) => (supportsType(type) ? [] : [name]));
}

function qualityLabel(video: VideoStreamItem): string {
  return video.resolution || (video.height > 0 ? `${video.height}p` : `itag ${video.itag}`);
}

function displaysHdr(): boolean {
  return (
    typeof window !== "undefined" && window.matchMedia?.("(dynamic-range: high)").matches === true
  );
}

// The heaviest format of a height wins below: an HDR one, on a screen that cannot show it, would play duller and cost
// more bytes than its SDR twin.
export function sabrQualityOptions(
  stream: VideoStream,
  hdrDisplay = displaysHdr(),
): SabrQualityOption[] {
  const grouped = new Map<string, { video: VideoStreamItem; codec: CodecFamily }>();
  for (const video of playableVideos(stream)) {
    if (!hdrDisplay && video.resolution?.includes("HDR")) continue;
    const codec = codecFamily(video.codec);
    if (!codec) continue;
    const key = `${video.height}:${codec}`;
    const current = grouped.get(key)?.video;
    const bitrate = video.bitrate ?? 0;
    const currentBitrate = current?.bitrate ?? 0;
    if (!current || bitrate > currentBitrate) grouped.set(key, { video, codec });
  }
  return [...grouped.values()]
    .sort(
      (left, right) => right.video.height - left.video.height || right.video.itag - left.video.itag,
    )
    .map(({ video, codec }) => ({
      itag: video.itag,
      label: qualityLabel(video),
      height: video.height,
      codec,
      codecValue: video.codec ?? "",
      mimeType: video.mimeType,
      width: video.width,
      fps: video.fps,
      bitrate: video.bitrate ?? 1,
    }));
}

export function defaultSabrItag(
  options: SabrQualityOption[],
  defaultQuality: string | undefined,
): number | null {
  if (options.length === 0) return null;
  const limit = qualityLimit(defaultQuality);
  const targetHeight = Math.max(
    0,
    ...options.map(sabrQualityTier).filter((height) => height <= limit),
  );
  const preferred = ["H.264", "VP9", "AV1"].flatMap((codec) =>
    options.filter((option) => sabrQualityTier(option) === targetHeight && option.codec === codec),
  )[0];
  return preferred?.itag ?? options.at(-1)?.itag ?? null;
}

function searchParam(source: string | null | undefined, name: string): string | null {
  if (!source) return null;
  try {
    return new URL(source, "https://typetype.invalid").searchParams.get(name);
  } catch {
    return null;
  }
}

function videoIdFromSessionUrl(sessionUrl: string): string | null {
  try {
    const url = new URL(sessionUrl, "https://typetype.invalid");
    const prefix = "/sabr/session/";
    return url.pathname.startsWith(prefix) ? url.pathname.slice(prefix.length) : null;
  } catch {
    return null;
  }
}

function selectSabr(
  stream: VideoStream,
  selectedItag: number | null,
  selectedTrackId?: string | null,
): SabrSelection | null {
  const videos = playableVideos(stream);
  const video = videos.find((item) => item.itag === selectedItag) ?? videos[0] ?? null;
  const audio = pickSabrAudio(stream, selectedTrackId);
  if (!video?.sabrSessionUrl || !audio) return null;
  const videoId = videoIdFromSessionUrl(video.sabrSessionUrl);
  if (!videoId) return null;
  return { videoId, video, audio };
}

export function resolveSabrPlaybackConfig(
  stream: VideoStream,
  selectedItag: number | null,
  selectedTrackId?: string | null,
  audioOnly = false,
): SabrPlaybackConfig | null {
  const selection = selectSabr(stream, selectedItag, selectedTrackId);
  if (!selection) return null;
  const audioTrackId = searchParam(selection.audio.sabrSessionUrl, "audioTrackId");
  const isLive =
    stream.isLive === true ||
    stream.streamType === "live" ||
    stream.streamType === "live_stream" ||
    stream.streamType === "audio_live_stream";
  return {
    key: `${selection.videoId}:${selection.video.itag}:${selection.audio.itag}:${audioTrackId ?? "main"}:${isLive ? "live" : "vod"}:${audioOnly ? "audio" : "video"}`,
    videoId: selection.videoId,
    videoItag: selection.video.itag,
    audioItag: selection.audio.itag,
    audioTrackId,
    audioOnly,
    isLive,
  };
}

const HLS_LIVE_HEIGHT = 1080;

// HLS stays the safe way to play a live: SABR only takes over for what HLS does not carry and this browser decodes.
// It stays on one quality while HLS follows the connection, so a connection too slow for more than HLS keeps it.
export function liveNeedsSabr(stream: VideoStream, bytesPerSecond: number | null): boolean {
  if (bytesPerSecond !== null && speedQuality(bytesPerSecond) <= HLS_LIVE_HEIGHT) return false;
  return sabrQualityOptions(stream).some((option) => sabrQualityTier(option) > HLS_LIVE_HEIGHT);
}

export function hasSabrSession(stream: VideoStream): boolean {
  return playableVideos(stream).length > 0;
}
