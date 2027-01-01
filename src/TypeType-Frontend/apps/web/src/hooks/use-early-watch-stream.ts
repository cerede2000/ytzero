import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect } from "react";
import {
  type EarlyWatchStream,
  earlyWatchStream,
  pressedWatchStream,
} from "../lib/early-watch-stream";
import { preloadPlaybackRuntime } from "../lib/playback-runtime-preload";
import { useAuthStore } from "../stores/auth-store";
import { useLatestValue } from "./use-latest-value";
import { prefetchProgress } from "./use-progress";
import { sabrBootstrapQueryOptions, streamQueryOptions } from "./use-stream";

/**
 * The watch page asks for its stream only once its own code is loaded and rendered, and a
 * visitor's first page also waits for the instance settings. Asking for the stream, the saved
 * position and the player code as soon as the mouse button goes down on a video, or else when the
 * location changes, with the same query keys as the watch page, saves those round trips: close to
 * a second on a slow device.
 */
export function useEarlyWatchStream(
  pathname: string,
  search: Record<string, unknown>,
  authReady: boolean,
  isAuthed: boolean,
) {
  const queryClient = useQueryClient();
  const userId = useAuthStore((state) => state.me?.id);
  const early = earlyWatchStream(pathname, search, authReady);
  const url = early?.url ?? null;
  const startSeconds = useLatestValue(early?.startSeconds ?? 0);

  const prepare = useCallback(
    (video: EarlyWatchStream) => {
      void queryClient.prefetchQuery(streamQueryOptions(video.url, isAuthed));
      void preloadPlaybackRuntime(video.url).catch(() => undefined);
      const bootstrap = sabrBootstrapQueryOptions(
        video.url,
        isAuthed,
        true,
        isAuthed ? userId : null,
        video.startSeconds,
      );
      if (bootstrap.enabled) void queryClient.prefetchQuery(bootstrap);
      if (isAuthed && userId && video.startSeconds <= 0) prefetchProgress(queryClient, video.url);
    },
    [isAuthed, queryClient, userId],
  );

  useEffect(() => {
    if (url !== null) prepare({ url, startSeconds: startSeconds() });
  }, [prepare, startSeconds, url]);

  useEffect(() => {
    const onPress = (event: PointerEvent) => {
      const link = event.target instanceof Element ? event.target.closest("a") : null;
      const video = pressedWatchStream(event, link, window.location.origin, authReady);
      if (video && video.url !== url) prepare(video);
    };
    document.addEventListener("pointerdown", onPress, { capture: true, passive: true });
    return () => document.removeEventListener("pointerdown", onPress, { capture: true });
  }, [authReady, prepare, url]);
}
