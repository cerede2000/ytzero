import { useMemo } from "react";
import { draftSegment, withSentSegments } from "../lib/sponsorblock-segments";
import {
  filterAutoSkipSponsorBlockSegments,
  filterManualSponsorBlockSegments,
  filterSponsorBlockSegments,
} from "../lib/sponsorblock-settings";
import { useSponsorBlockEditorStore } from "../stores/sponsorblock-editor-store";
import type { VideoStream } from "../types/stream";
import type { SettingsItem } from "../types/user";

export function useWatchSponsorBlock(stream: VideoStream, settings: SettingsItem) {
  const sent = useSponsorBlockEditorStore((state) => state.sent[stream.id]);
  const draft = useSponsorBlockEditorStore((state) =>
    state.draft?.videoUrl === stream.id ? state.draft.segment : null,
  );
  const segments = useMemo(
    () =>
      filterSponsorBlockSegments(
        withSentSegments(stream.sponsorBlockSegments, sent),
        settings,
        stream.duration,
      ),
    [stream.sponsorBlockSegments, stream.duration, settings, sent],
  );
  // The segment being written shows on the timeline only: it is neither skipped nor turned into a chapter.
  const timelineSegments = useMemo(
    () => (draft ? [...(segments ?? []), draftSegment(draft)] : segments),
    [segments, draft],
  );
  const autoSkipSegments = useMemo(
    () => filterAutoSkipSponsorBlockSegments(segments, settings, stream.duration, stream.category),
    [segments, settings, stream.duration, stream.category],
  );
  const manualSkipSegments = useMemo(
    () => filterManualSponsorBlockSegments(segments, settings, stream.duration),
    [segments, settings, stream.duration],
  );

  return {
    unavailable:
      stream.sponsorBlockUnavailable === true && settings.sponsorBlockMode !== "disabled",
    segments,
    timelineSegments,
    autoSkipSegments,
    manualSkipSegments,
  };
}
