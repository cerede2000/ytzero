import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { Suspense, useEffect, useRef } from "react";
import { BiliBiliSessionGateProvider } from "../components/bilibili-session-gate";
import { LazyWatchLayout } from "../components/lazy-watch-layout";
import { ShortsHiddenScreen } from "../components/shorts-hidden-screen";
import { StreamError } from "../components/stream-error";
import { WatchPageSkeleton } from "../components/watch-page-skeleton";
import { WatchStreamError } from "../components/watch-stream-error";
import { useAuth } from "../hooks/use-auth";
import { useCurrentSettings } from "../hooks/use-current-settings";
import { useDocumentTitle } from "../hooks/use-document-title";
import { useHistory } from "../hooks/use-history";
import { useInstance } from "../hooks/use-instance";
import { useLoadedComponent } from "../hooks/use-loaded-component";
import { useProgress } from "../hooks/use-progress";
import { useSabrBootstrap, useStream } from "../hooks/use-stream";
import { bilibiliSessionReturnToForWatch } from "../lib/bilibili-session-route";
import { parseStartTime } from "../lib/parse-start-time";
import { preloadPlaybackRuntime } from "../lib/playback-runtime-preload";
import { beginPlaybackTrace, playbackTraceEvent } from "../lib/playback-trace";
import { selectProgressiveWatchStream } from "../lib/progressive-watch-stream";
import { proxyImage } from "../lib/proxy";
import { hasSabrPlayback } from "../lib/stream-delivery";
import { streamRetryNotice } from "../lib/stream-error-message";
import { twitchVideoIdFromUrl } from "../lib/twitch-saved-video";
import { videoAvailabilityCopy } from "../lib/video-availability";
import { isShortFormContentHidden } from "../lib/video-visibility";
import { resolveWatchStartTime, shouldWaitForWatchProgress } from "../lib/watch-resume";
import { validateWatchSearch } from "../lib/watch-search";
import {
  canRenderWatchStream,
  canRequestWatchStream,
  isWatchStreamPending,
  shouldLoadFullWatchStream,
  shouldLoadSabrBootstrap,
} from "../lib/watch-stream-loading";
import {
  isYoutubeShortShareUrl,
  toPublicWatchParam,
  toWatchSourceUrl,
  youtubeThumbnailUrl,
} from "../lib/watch-url";
import { isYoutubeRepairing, youtubeRefusal } from "../lib/youtube-repair";
import { useWatchNavigationStore } from "../stores/watch-navigation-store";

function WatchPage() {
  const { v, list, shuffle, t } = Route.useSearch();
  const navigate = useNavigate({ from: "/watch" });
  const sourceUrl = toWatchSourceUrl(v);
  const publicParam = toPublicWatchParam(sourceUrl);
  const shortShareUrl = isYoutubeShortShareUrl(v);
  const { authReady, isAuthed } = useAuth();
  const { isPending: instancePending } = useInstance();
  const { settings, settingsReady } = useCurrentSettings();
  const WatchLayout = useLoadedComponent(LazyWatchLayout);
  const navigationSnapshot = useWatchNavigationStore((state) => state.snapshot);
  const previewMatches =
    navigationSnapshot && toPublicWatchParam(navigationSnapshot.stream.id) === publicParam;
  const previewStream = previewMatches ? navigationSnapshot.stream : undefined;
  const useAuthenticatedStream = isAuthed;
  const access = { authReady, isAuthed, instancePending, settingsReady };
  const streamEnabled = canRequestWatchStream(access);
  const renderReady = canRenderWatchStream(access);
  const knownPublicLive = previewStream?.isLive === true && !previewStream.requiresMembership;
  const fullStreamEnabled = shouldLoadFullWatchStream(streamEnabled);
  const streamQuery = useStream(
    sourceUrl,
    useAuthenticatedStream,
    fullStreamEnabled,
    knownPublicLive,
  );
  const fullStream = streamQuery.isPlaceholderData ? undefined : streamQuery.data;
  const deferBootstrap =
    knownPublicLive ||
    fullStream?.isLive === true ||
    (fullStream !== undefined && hasSabrPlayback(fullStream));
  const bootstrap = useSabrBootstrap(
    sourceUrl,
    useAuthenticatedStream,
    shouldLoadSabrBootstrap(streamEnabled, deferBootstrap),
  );
  const { add } = useHistory();
  const progressFetch = useProgress(sourceUrl);
  const showRelated = !settings.hideRelatedVideos;
  const hasSecondaryContent = Boolean(list || showRelated);
  const previewRelated =
    hasSecondaryContent && previewMatches && showRelated ? navigationSnapshot.relatedStreams : [];
  const availabilityPoster = proxyImage(
    previewStream?.rawThumbnail ?? youtubeThumbnailUrl(publicParam) ?? "",
  );
  const activeStream = selectProgressiveWatchStream(
    streamQuery.isPlaceholderData ? undefined : streamQuery.data,
    bootstrap.data,
    publicParam,
    previewRelated,
  );
  // After a first refusal the wait may be long: the recommendations of the account take the place.
  const relatedPending =
    showRelated && !fullStream && streamQuery.isFetching && streamQuery.failureCount === 0;
  const shortContentHidden =
    activeStream !== undefined && isShortFormContentHidden(activeStream, settings.hideShorts);
  useDocumentTitle(activeStream?.title ?? previewStream?.title);
  const streamFailure = streamQuery.failureReason ?? bootstrap.failureReason;
  const retryStream = () => {
    void streamQuery.refetch();
    void bootstrap.refetch();
  };
  const loadingPage = (
    <WatchPageSkeleton
      stream={previewStream}
      relatedStreams={previewRelated}
      videoUrl={sourceUrl}
      showComments={!settings.hideComments}
      showRelated={showRelated}
      list={list}
      currentParam={publicParam}
      wait={{
        notice: streamRetryNotice(streamFailure, streamQuery.isFetching || bootstrap.isFetching),
        repairing: isYoutubeRepairing(streamFailure),
        poster: availabilityPoster,
        onRetry: youtubeRefusal(streamFailure) === "blocked" ? retryStream : undefined,
      }}
    />
  );

  const addToHistoryRef = useRef(add.mutate);
  addToHistoryRef.current = add.mutate;
  const historyAddedForRef = useRef<string | null>(null);
  const initialStartTimeRef = useRef<{ streamId: string; startTime: number } | null>(null);
  const urlStartTime =
    typeof t === "string" || typeof t === "number" ? parseStartTime(t) * 1000 : 0;
  const lastUrlStartTimeRef = useRef(urlStartTime);
  const resumePending =
    urlStartTime <= 0 &&
    shouldWaitForWatchProgress(
      isAuthed,
      progressFetch.isPending,
      progressFetch.isFetching,
      progressFetch.data !== undefined,
    );

  useEffect(() => {
    beginPlaybackTrace(sourceUrl, "watch_route");
    playbackTraceEvent("route_enter", { path: "/watch" });
    void preloadPlaybackRuntime(sourceUrl);
  }, [sourceUrl]);

  useEffect(() => {
    if (v.trim() && publicParam !== v.trim() && (!shortShareUrl || list || shuffle)) {
      navigate({ search: (prev) => ({ ...prev, v: publicParam }), replace: true });
    }
  }, [list, navigate, publicParam, shortShareUrl, shuffle, v]);

  useEffect(() => {
    if (!shortShareUrl || list || shuffle || !fullStream || resumePending) return;
    if (fullStream.isShortFormContent) {
      void navigate({ to: "/shorts", search: { v: publicParam }, replace: true });
      return;
    }
    void navigate({ search: (prev) => ({ ...prev, v: publicParam }), replace: true });
  }, [fullStream, list, navigate, publicParam, resumePending, shortShareUrl, shuffle]);

  useEffect(() => {
    if (!activeStream || !renderReady || shortContentHidden || resumePending) return;
    if (historyAddedForRef.current === activeStream.id) return;
    const historyPositionMs =
      progressFetch.data?.position ?? (activeStream.startPosition ?? 0) * 1000;
    const progress = Math.max(0, Math.round(historyPositionMs / 1000));
    historyAddedForRef.current = activeStream.id;
    addToHistoryRef.current({
      url: activeStream.id,
      title: activeStream.title,
      thumbnail: activeStream.rawThumbnail,
      channelName: activeStream.channelName,
      channelUrl: activeStream.channelUrl ?? "",
      channelAvatar: activeStream.rawChannelAvatar,
      duration: activeStream.duration,
      publishedAt: activeStream.publishedAt,
      viewCount: activeStream.views,
      progress,
    });
  }, [activeStream, progressFetch.data?.position, renderReady, resumePending, shortContentHidden]);

  const pending = isWatchStreamPending(
    streamQuery.isLoading,
    bootstrap.isLoading,
    streamQuery.isPlaceholderData,
  );
  if (resumePending || !renderReady) return loadingPage;
  if (!activeStream && pending) return loadingPage;

  if (!activeStream && youtubeRefusal(streamFailure) === "blocked") return loadingPage;

  if (!activeStream) {
    const activeError = streamQuery.error ?? bootstrap.error;
    return (
      <WatchStreamError
        error={activeError}
        publicParam={publicParam}
        list={list}
        shuffle={shuffle}
        poster={availabilityPoster}
        onRetry={retryStream}
      />
    );
  }

  if (shortContentHidden) {
    return <ShortsHiddenScreen />;
  }
  if (activeStream.requiresMembership) {
    return (
      <StreamError
        message={videoAvailabilityCopy("members_only").message}
        availability="members_only"
        poster={activeStream.thumbnail}
      />
    );
  }

  if (urlStartTime > 0 && urlStartTime !== lastUrlStartTimeRef.current) {
    lastUrlStartTimeRef.current = urlStartTime;
    initialStartTimeRef.current = { streamId: activeStream.id, startTime: urlStartTime };
  } else if (
    !initialStartTimeRef.current ||
    initialStartTimeRef.current.streamId !== activeStream.id
  ) {
    const resolved =
      urlStartTime > 0
        ? urlStartTime
        : (resolveWatchStartTime({
            authenticated: isAuthed,
            progressPending: resumePending,
            savedPositionMs: progressFetch.data?.position,
            serverPositionSeconds: activeStream.startPosition,
            durationSeconds: activeStream.duration,
          }) ?? 0);
    initialStartTimeRef.current = { streamId: activeStream.id, startTime: resolved };
  }

  const startTime = initialStartTimeRef.current.startTime;
  const navigating = toPublicWatchParam(activeStream.id) !== publicParam;
  const bilibiliReturnTo = bilibiliSessionReturnToForWatch(publicParam, list, shuffle);
  const skeleton = (
    <WatchPageSkeleton
      stream={activeStream}
      relatedStreams={showRelated ? activeStream.related : []}
      videoUrl={sourceUrl}
      showComments={!settings.hideComments}
      showRelated={showRelated}
      list={list}
      currentParam={publicParam}
    />
  );

  return (
    <BiliBiliSessionGateProvider sourceUrl={sourceUrl} returnTo={bilibiliReturnTo}>
      {WatchLayout === null ? (
        skeleton
      ) : (
        <Suspense fallback={skeleton}>
          <WatchLayout
            key={activeStream.id}
            stream={activeStream}
            startTime={startTime}
            currentParam={publicParam}
            navigating={navigating}
            list={list}
            shuffle={shuffle}
            relatedPending={relatedPending}
            streamLoadedAt={streamQuery.isPlaceholderData ? 0 : streamQuery.dataUpdatedAt}
            onStreamExpired={() => void streamQuery.refetch()}
          />
        </Suspense>
      )}
    </BiliBiliSessionGateProvider>
  );
}

export const Route = createFileRoute("/watch")({
  validateSearch: validateWatchSearch,
  beforeLoad: ({ search }) => {
    const twitchVideo = twitchVideoIdFromUrl(search.v);
    if (twitchVideo)
      throw redirect({ to: "/twitch/watch", search: { v: twitchVideo }, replace: true });
  },
  component: WatchPage,
});
