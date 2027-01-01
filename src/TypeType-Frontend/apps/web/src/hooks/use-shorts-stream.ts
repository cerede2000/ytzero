import { youtubeSessionActionForError } from "../lib/api-youtube-session";
import { selectProgressiveWatchStream } from "../lib/progressive-watch-stream";
import { detectProvider } from "../lib/provider";
import { resolveStreamErrorMessage } from "../lib/stream-error-message";
import { toPublicWatchParam } from "../lib/watch-url";
import { isYoutubeRepairing } from "../lib/youtube-repair";
import { m } from "../paraglide/messages.js";
import type { VideoStream } from "../types/stream";
import { isMemberOnlyApiError, useSabrBootstrap, useStream } from "./use-stream";

type Params = {
  short: VideoStream;
  useAuthenticatedStream: boolean;
  enabled: boolean;
};

export function useShortsStream({ short, useAuthenticatedStream, enabled }: Params) {
  const activeId = short.id;
  const youtube = detectProvider(activeId) === "youtube";
  const streamQuery = useStream(activeId, useAuthenticatedStream, enabled);
  const bootstrapQuery = useSabrBootstrap(activeId, useAuthenticatedStream, enabled && youtube);
  const stream = selectProgressiveWatchStream(
    streamQuery.isPlaceholderData ? undefined : streamQuery.data,
    youtube ? bootstrapQuery.data : undefined,
    toPublicWatchParam(activeId),
    [],
  );
  const pending =
    !enabled ||
    (youtube
      ? !stream && (streamQuery.isFetching || bootstrapQuery.isFetching)
      : !stream && streamQuery.isFetching);
  const failed = youtube
    ? !stream && streamQuery.isError && bootstrapQuery.isError
    : streamQuery.isError;
  const error = streamQuery.error ?? bootstrapQuery.error;
  const youtubeSessionAction = youtubeSessionActionForError(error);
  const errorMessage =
    youtubeSessionAction === "reconnect"
      ? m.ui_reconnect_youtube_to_access_this_video()
      : youtubeSessionAction === "connect"
        ? m.ui_connect_youtube_to_access_this_video()
        : (resolveStreamErrorMessage(error) ?? m.ui_this_short_stopped_playing());

  return {
    stream,
    current: stream ?? short,
    loading: pending,
    repairing:
      pending && isYoutubeRepairing(streamQuery.failureReason ?? bootstrapQuery.failureReason),
    failed,
    retry: () => {
      void streamQuery.refetch();
      if (youtube) void bootstrapQuery.refetch();
    },
    errorMessage: isMemberOnlyApiError(error)
      ? m.ui_this_short_is_only_available_for_members()
      : errorMessage,
    youtubeSessionAction: youtubeSessionAction ?? undefined,
  };
}
