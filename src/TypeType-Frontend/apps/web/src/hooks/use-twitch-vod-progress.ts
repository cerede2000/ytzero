import { useState } from "react";
import { twitchVodProgressUrl } from "../lib/twitch-vod-progress-url";
import { isVideoWatched } from "../lib/watch-progress";
import { isProgressCurrent, useProgress, useSaveProgress } from "./use-progress";
import { useWatchProgressPersistence } from "./use-watch-progress-persistence";
import { useWatchedThreshold } from "./use-watched-threshold";

// The resume point waits for the progress fetched on this visit: the cached value alone let an older position from
// this device overwrite a newer one saved on another. A past broadcast still recording grows behind the viewer: a
// position saved from its live sits close to its end and must not count as watched.
export function vodResumeAt(
  fetched: boolean,
  positionMs: number,
  durationSec: number,
  recording: boolean,
  watchedThreshold: number,
): number | null {
  if (!fetched) return null;
  return !recording && isVideoWatched(positionMs / 1000, durationSec, watchedThreshold)
    ? 0
    : positionMs;
}

// A recording grows while its live runs: the length known when the page opened soon sits behind the viewer, and
// every save past it would be refused as the end of the video. Its saves go without a length until it is over.
export function progressDurationSec(durationSec: number, recording: boolean): number {
  return recording ? 0 : durationSec;
}

export function useTwitchVodProgress(id: string, durationSec: number, recording = false) {
  const url = twitchVodProgressUrl(id);
  const progress = useProgress(url);
  const save = useSaveProgress(url);
  const watchedThreshold = useWatchedThreshold();
  const persistence = useWatchProgressPersistence({
    durationSec: progressDurationSec(durationSec, recording),
    isLive: false,
    mutate: (position, keepalive) => save.mutate({ position, keepalive }),
  });
  const [resumeAt, setResumeAt] = useState<number | null>(null);
  const ready = vodResumeAt(
    isProgressCurrent(progress),
    progress.data?.position ?? 0,
    durationSec,
    recording,
    watchedThreshold,
  );
  if (resumeAt === null && ready !== null) setResumeAt(ready);
  return {
    ready: resumeAt !== null,
    startTime: resumeAt ?? 0,
    onTimeUpdate: persistence.handleTimeUpdate,
    onPause: persistence.handlePause,
    onSeeked: persistence.handleSeeked,
    onEnded: persistence.handleEnded,
  };
}
