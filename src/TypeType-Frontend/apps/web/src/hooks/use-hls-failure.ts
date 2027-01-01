import type { HlsJsAdapter } from "@videojs/react/media/hlsjs-video";
import Hls, { type ErrorData } from "hls.js";
import { type RefObject, useEffect, useRef } from "react";
import { isHlsFailure } from "../lib/hls-failure";

// The Video.js adapter shows the errors of hls.js in its dialog and never raises them on the video element, so the
// page did not know that it had to start again.
export function useHlsFailure(adapter: RefObject<HlsJsAdapter | null>, onFailure: () => void) {
  const report = useRef(onFailure);
  report.current = onFailure;

  useEffect(() => {
    const media = adapter.current;
    if (!media) return;
    let engine: Hls | null = null;
    let reported = false;
    const onError = (_event: string, data: ErrorData) => {
      if (reported || !isHlsFailure(data)) return;
      reported = true;
      report.current();
    };
    const attach = () => {
      reported = false;
      const next = media.engine;
      if (next === engine) return;
      engine?.off(Hls.Events.ERROR, onError);
      engine = next;
      engine?.on(Hls.Events.ERROR, onError);
    };
    media.addEventListener("loadstart", attach);
    attach();
    return () => {
      media.removeEventListener("loadstart", attach);
      engine?.off(Hls.Events.ERROR, onError);
    };
  }, [adapter]);
}
