import { type RefObject, useEffect } from "react";

function pauseMedia(): void {
  for (const media of document.querySelectorAll<HTMLMediaElement>("video, audio")) media.pause();
}

export function useXmasLock(
  rootRef: RefObject<HTMLElement | null>,
  escapeCloses: boolean,
  onEscape: () => void,
): void {
  useEffect(() => {
    const app = document.getElementById("root");
    const overflow = document.body.style.overflow;
    const wasInert = app?.inert ?? false;
    document.body.style.overflow = "hidden";
    if (app) app.inert = true;
    pauseMedia();
    rootRef.current?.querySelector("button")?.focus({ preventScroll: true });

    const holdMedia = (event: Event): void => {
      if (event.target instanceof HTMLMediaElement) event.target.pause();
    };
    document.addEventListener("play", holdMedia, { capture: true });
    return () => {
      document.removeEventListener("play", holdMedia, { capture: true });
      document.body.style.overflow = overflow;
      if (app) app.inert = wasInert;
    };
  }, [rootRef]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === "Escape") {
        if (!escapeCloses) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        if (!event.repeat) onEscape();
        return;
      }
      const target = event.target;
      if (target instanceof Node && rootRef.current?.contains(target)) return;
      event.stopImmediatePropagation();
    };
    window.addEventListener("keydown", onKeyDown, { capture: true });
    return () => window.removeEventListener("keydown", onKeyDown, { capture: true });
  }, [rootRef, escapeCloses, onEscape]);
}
