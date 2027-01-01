import { useEffect } from "react";
import {
  consumeEvent,
  isEditableTarget,
  isInDialog,
  isPlaybackToggleShortcut,
  keyboardSeekOffset,
} from "../components/player-hotkeys-utils";
import { useTvCastStore } from "../stores/tv-cast-store";

/** The play and seek keys of the player, sent to the TV instead. */
export function useTvCastKeys(live: boolean): void {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
      const target = event.target;
      if (isEditableTarget(target) || isInDialog(target)) return;
      const { cast, command } = useTvCastStore.getState();
      if (!cast?.showing || cast.ended) return;
      // Space presses the focused button, wherever it is.
      const onControl = target instanceof Element && target.closest("button, a, input") !== null;
      const offset = keyboardSeekOffset(event.code);
      if (offset !== null) {
        consumeEvent(event);
        if (!live) void command({ kind: "skip", skipMs: offset * 1000 });
      } else if (isPlaybackToggleShortcut(event.code) || (event.code === "Space" && !onControl)) {
        consumeEvent(event);
        if (!event.repeat) void command({ kind: cast.tv.playing ? "pause" : "play" });
      }
    };
    window.addEventListener("keydown", onKeyDown, { capture: true });
    return () => window.removeEventListener("keydown", onKeyDown, { capture: true });
  }, [live]);
}
