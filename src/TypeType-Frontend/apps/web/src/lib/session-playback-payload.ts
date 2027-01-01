import type { VideoStream } from "../types/stream";
import type { SessionDevicePayload, SessionPlaybackStartPayload } from "./api-admin-sessions";

export type SessionVideo = Pick<
  VideoStream,
  "id" | "title" | "thumbnail" | "channelName" | "duration"
> & {
  channelUrl?: string;
};

function durationMs(durationSec: number): number | null {
  if (!Number.isFinite(durationSec) || durationSec <= 0) return null;
  return Math.round(durationSec * 1000);
}

// A live has no duration: its position only counts from when this player joined.
export function sessionPlaybackPayload(
  video: SessionVideo,
  isLive: boolean,
  positionMs: number,
  paused: boolean,
  playbackSpeed: number,
  device: SessionDevicePayload,
): SessionPlaybackStartPayload {
  return {
    ...device,
    videoUrl: video.id,
    title: video.title,
    thumbnail: video.thumbnail,
    channelName: video.channelName,
    channelUrl: video.channelUrl ?? null,
    positionMs: Math.max(0, Math.round(positionMs)),
    durationMs: isLive ? null : durationMs(video.duration),
    isLive,
    paused,
    playbackSpeed,
  };
}
