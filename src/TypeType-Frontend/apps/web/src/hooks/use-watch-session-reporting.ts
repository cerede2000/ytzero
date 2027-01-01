import { useCallback, useEffect, useRef } from "react";
import {
  reportPlaybackProgress,
  reportPlaybackStart,
  reportPlaybackStop,
  type SessionPlaybackPayload,
} from "../lib/api-admin-sessions";
import { getSessionDevicePayload } from "../lib/session-device";
import { type SessionVideo, sessionPlaybackPayload } from "../lib/session-playback-payload";
import { useAuth } from "./use-auth";

const PROGRESS_INTERVAL_MS = 15_000;

// Every player of a watch page sits in a player root; previews and dialogs do not.
function playerMedia(): HTMLMediaElement | null {
  return document.querySelector<HTMLMediaElement>("[data-player-root] :is(video, audio)");
}

type Args = {
  stream: SessionVideo;
  isLive: boolean;
  onTimeUpdate: (positionMs: number) => void;
  onPause: () => void;
  onSeeked: () => void;
  onEnded: () => void;
};

export function useWatchSessionReporting({
  stream,
  isLive,
  onTimeUpdate,
  onPause,
  onSeeked,
  onEnded,
}: Args) {
  const { status } = useAuth();
  const enabled = status === "authenticated";
  const startedRef = useRef(false);
  const lastReportRef = useRef(0);
  const positionRef = useRef(0);
  const reportedRef = useRef({ paused: false, speed: 1 });

  const buildPayload = useCallback(
    (positionMs: number, paused: boolean) => {
      const speed = playerMedia()?.playbackRate || 1;
      reportedRef.current = { paused, speed };
      return sessionPlaybackPayload(
        stream,
        isLive,
        positionMs,
        paused,
        speed,
        getSessionDevicePayload(),
      );
    },
    [stream, isLive],
  );

  const start = useCallback(
    (positionMs: number) => {
      if (!enabled || startedRef.current) return;
      startedRef.current = true;
      lastReportRef.current = Date.now();
      void reportPlaybackStart(buildPayload(positionMs, false)).catch(() => {});
    },
    [buildPayload, enabled],
  );

  const progress = useCallback(
    (positionMs: number, paused: boolean, force: boolean) => {
      if (!enabled) return;
      if (!startedRef.current) start(positionMs);
      const now = Date.now();
      const resumed = reportedRef.current.paused && !paused;
      if (!force && !resumed && now - lastReportRef.current < PROGRESS_INTERVAL_MS) return;
      lastReportRef.current = now;
      const payload: SessionPlaybackPayload = buildPayload(positionMs, paused);
      void reportPlaybackProgress(payload).catch(() => {});
    },
    [buildPayload, enabled, start],
  );

  const handleTimeUpdate = useCallback(
    (positionMs: number) => {
      positionRef.current = positionMs;
      onTimeUpdate(positionMs);
      progress(positionMs, playerMedia()?.paused ?? false, false);
    },
    [onTimeUpdate, progress],
  );

  const handlePause = useCallback(() => {
    onPause();
    progress(positionRef.current, true, true);
  }, [onPause, progress]);

  const handleSeeked = useCallback(() => {
    onSeeked();
    progress(positionRef.current, playerMedia()?.paused ?? false, true);
  }, [onSeeked, progress]);

  const handleEnded = useCallback(() => {
    if (enabled && startedRef.current) {
      startedRef.current = false;
      void reportPlaybackStop(getSessionDevicePayload()).catch(() => {});
    }
    onEnded();
  }, [enabled, onEnded]);

  useEffect(() => {
    if (!enabled || isLive) return;
    const handleRateChange = (event: Event) => {
      const media = playerMedia();
      if (!startedRef.current || !media || event.target !== media) return;
      if (media.playbackRate === reportedRef.current.speed) return;
      progress(positionRef.current, media.paused, true);
    };
    document.addEventListener("ratechange", handleRateChange, true);
    return () => document.removeEventListener("ratechange", handleRateChange, true);
  }, [enabled, isLive, progress]);

  useEffect(() => {
    const videoUrl = stream.id;
    startedRef.current = false;
    lastReportRef.current = 0;
    positionRef.current = 0;
    if (!enabled) return;
    const stop = () => {
      if (!startedRef.current || !videoUrl) return;
      startedRef.current = false;
      void reportPlaybackStop(getSessionDevicePayload()).catch(() => {});
    };
    window.addEventListener("pagehide", stop);
    return () => {
      window.removeEventListener("pagehide", stop);
      stop();
    };
  }, [enabled, stream.id]);

  return { handleTimeUpdate, handlePause, handleSeeked, handleEnded };
}
