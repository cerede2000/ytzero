import type { HlsJsAdapter } from "@videojs/react/media/hlsjs-video";
import Hls, { type BufferFlushingData, type CuesParsedData } from "hls.js";
import { type RefObject, useEffect } from "react";
import { dropPlayedCaptions, placeEmbeddedCues } from "../lib/embedded-captions";

export function useEmbeddedCaptions(
  video: RefObject<HTMLVideoElement | null>,
  adapter: RefObject<HlsJsAdapter | null>,
) {
  useEffect(() => {
    const media = adapter.current;
    if (!media) return;
    let engine: Hls | null = null;
    const onCues = (_event: string, { type, cues }: CuesParsedData) => {
      if (type === "captions") placeEmbeddedCues(cues);
    };
    const onFlush = (_event: string, { startOffset, endOffset, type }: BufferFlushingData) => {
      if (video.current && type !== "audio") {
        dropPlayedCaptions(video.current, startOffset, endOffset);
      }
    };
    const release = () => {
      engine?.off(Hls.Events.CUES_PARSED, onCues);
      engine?.off(Hls.Events.BUFFER_FLUSHING, onFlush);
    };
    const attach = () => {
      const next = media.engine;
      if (next === engine) return;
      release();
      engine = next;
      engine?.on(Hls.Events.CUES_PARSED, onCues);
      engine?.on(Hls.Events.BUFFER_FLUSHING, onFlush);
    };
    media.addEventListener("loadstart", attach);
    attach();
    return () => {
      media.removeEventListener("loadstart", attach);
      release();
    };
  }, [video, adapter]);
}
