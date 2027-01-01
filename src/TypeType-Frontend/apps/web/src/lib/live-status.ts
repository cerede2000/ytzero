import type { VideoStream } from "../types/stream";
import { isUpcomingStream } from "./upcoming-stream";

export type LiveStatus = "live" | "recording";

type LiveFields = Pick<
  VideoStream,
  "isLive" | "isPostLive" | "isLiveContent" | "duration" | "publishedAt"
>;

// A recording is a live that has ended: Server marks it isLiveContent, the same as a stream announced for later, which
// has no length yet.
export function liveStatus(stream: LiveFields): LiveStatus | null {
  if (stream.isLive) return "live";
  if (stream.isPostLive) return "recording";
  if (stream.isLiveContent && stream.duration > 0 && !isUpcomingStream(stream)) return "recording";
  return null;
}
