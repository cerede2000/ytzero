import { selectTextTrack, usePlayer } from "@videojs/react";
import { useEffect, useRef } from "react";
import { useCurrentSettings } from "../hooks/use-current-settings";
import { pickSubtitleTrack } from "../lib/video-js-tracks";
import { isEditableTarget } from "./player-hotkeys-utils";

// C turns subtitles off when some show, and otherwise on in the preferred language, then the browser language, then
// the first track written by hand. The Video.js toggle action did nothing while no track had been picked yet.
export function VideoJsCaptionsHotkey() {
  const slice = usePlayer(selectTextTrack);
  const preferred = useCurrentSettings().settings.defaultSubtitleLanguage;
  const latest = useRef({ slice, preferred });
  latest.current = { slice, preferred };

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "c" && event.key !== "C") return;
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
      if (isEditableTarget(event.target)) return;
      const { slice: current, preferred: language } = latest.current;
      const tracks = (current?.textTrackList ?? []).filter(
        (track) => track.kind === "subtitles" || track.kind === "captions",
      );
      if (!current || tracks.length === 0) return;
      if (tracks.some((track) => track.mode === "showing")) {
        current.selectSubtitlesTrack(null);
        return;
      }
      const target =
        pickSubtitleTrack(tracks, true, language || undefined) ??
        pickSubtitleTrack(tracks, true, undefined);
      if (target) current.selectSubtitlesTrack(target.id);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return null;
}
