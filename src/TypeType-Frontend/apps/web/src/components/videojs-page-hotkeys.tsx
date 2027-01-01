import { Hotkey } from "@videojs/react";
import { useEffect } from "react";
import { isInDialog } from "./player-hotkeys-utils";

const PAGE_KEYS = ["m", "f", "i"];

/** The keys that reach the player from anywhere in the page, except from a dialog in front of it. */
export function VideoJsPageHotkeys() {
  useEffect(() => {
    // Video.js listens one step above, on the document, and has no rule for dialogs.
    const page = document.documentElement;
    const keepInDialog = (event: KeyboardEvent) => {
      if (PAGE_KEYS.includes(event.key.toLowerCase()) && isInDialog(event.target)) {
        event.stopPropagation();
      }
    };
    page.addEventListener("keydown", keepInDialog);
    return () => page.removeEventListener("keydown", keepInDialog);
  }, []);

  return (
    <>
      <Hotkey target="document" keys="m" action="toggleMuted" />
      <Hotkey target="document" keys="f" action="toggleFullscreen" />
      <Hotkey target="document" keys="i" action="togglePictureInPicture" />
    </>
  );
}
