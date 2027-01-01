import { useRef } from "react";
import { useBlockedFilter } from "../hooks/use-blocked-filter";
import { useDeArrowBranding } from "../hooks/use-dearrow";
import { useMobile } from "../hooks/use-mobile";
import { usePagePlayer } from "../hooks/use-page-player";
import { usePlayerError } from "../hooks/use-player-error";
import {
  resolvePlayerRetryStartTime,
  usePlayerErrorResume,
} from "../hooks/use-player-error-resume";
import { useSaveProgress } from "../hooks/use-progress";
import { useSabrPlaybackConfig } from "../hooks/use-sabr-playback-config";
import { useSettings } from "../hooks/use-settings";
import { useVolumeSync } from "../hooks/use-volume-sync";
import { useWatchAudioOnlyPlayback } from "../hooks/use-watch-audio-only-playback";
import { useWatchBulletComments } from "../hooks/use-watch-bullet-comments";
import { useWatchVttAssets } from "../hooks/use-watch-layout-assets";
import { useWatchLayoutFullscreenCleanup } from "../hooks/use-watch-layout-fullscreen";
import { useWatchLayoutRecommendations } from "../hooks/use-watch-layout-recommendations";
import { useWatchLiveChat } from "../hooks/use-watch-live-chat";
import { useWatchPlaybackFlow } from "../hooks/use-watch-playback-flow";
import { useWatchPlayerSourceState } from "../hooks/use-watch-player-source-state";
import { useWatchPlaylist } from "../hooks/use-watch-playlist";
import { useWatchQueue } from "../hooks/use-watch-queue";
import { useWatchSponsorBlock } from "../hooks/use-watch-sponsorblock";
import { useWatchToast } from "../hooks/use-watch-toast";
import { getOriginalAudioLocale } from "../lib/audio-track";
import { m } from "../paraglide/messages.js";
import { useDanmakuStore } from "../stores/danmaku-store";
import { useWatchLayoutStore } from "../stores/watch-layout-store";
import { Toast } from "./toast";
import { getWatchLayoutClasses } from "./watch-layout-classes";
import { WatchLayoutPlayerOverlay } from "./watch-layout-player-overlay";
import type { WatchLayoutProps } from "./watch-layout-types";
import { WatchSecondaryContent } from "./watch-secondary-content";
import { WatchStage } from "./watch-stage";
export function WatchLayout({
  stream,
  startTime,
  currentParam,
  navigating,
  list,
  shuffle,
  relatedPending,
  streamLoadedAt,
  onStreamExpired,
}: WatchLayoutProps) {
  const isMobile = useMobile();
  const save = useSaveProgress(stream.id);
  const { settings, update, settingsReady } = useSettings();
  const { filter } = useBlockedFilter();
  const branding = useDeArrowBranding(stream.id, stream.title, stream.thumbnail, stream.duration);
  const displayStream = { ...stream, ...branding };
  const isLive = stream.streamType === "live_stream" || stream.streamType === "audio_live_stream";
  const player = usePlayerError(stream, isLive, {
    loadedAt: streamLoadedAt,
    refresh: onStreamExpired,
  });
  const { on: bulletCommentsOn } = useDanmakuStore();
  const { isNicoNico, canLoadBulletComments, bulletComments } = useWatchBulletComments(
    stream.id,
    !settings.hideComments && bulletCommentsOn,
  );
  const sponsor = useWatchSponsorBlock(stream, settings);
  const relatedStreams = useWatchLayoutRecommendations(
    stream,
    settings.defaultService,
    settings.hideRelatedVideos,
    relatedPending,
    filter,
  );
  const playlist = useWatchPlaylist(
    list,
    shuffle,
    currentParam,
    stream.collections,
    stream.parts,
    settings.audioOnlyPlayback,
    stream.channelUrl,
  );
  const queue = useWatchQueue(stream, currentParam, list);
  const sidePanel = queue.panel ?? playlist.panel;
  const cinemaMode = useWatchLayoutStore((state) => state.cinemaMode);
  const webFullscreen = useWatchLayoutStore((state) => state.webFullscreen);

  useWatchLayoutFullscreenCleanup();
  const seekRef = useRef<((seconds: number) => void) | null>(null);
  const positionReaderRef = useRef<(() => number | null) | null>(null);
  usePagePlayer(stream.id, seekRef, positionReaderRef);
  const handleVolumeChange = useVolumeSync(update.mutate, settings);
  const { thumbnailVtt, chaptersVtt } = useWatchVttAssets(
    stream,
    sponsor.segments,
    settings.sponsorBlockShowChapters,
  );
  const { autoplay, playerEvents } = useWatchPlaybackFlow({
    stream,
    related: relatedStreams,
    settings,
    settingsReady,
    isLive,
    queueNext: queue.next,
    nextParam: playlist.nextParam,
    nextVideo: playlist.nextVideo,
    list,
    shuffle,
    mutate: (position, keepalive) => save.mutate({ position, keepalive }),
    onPlay: player.clearFailed,
  });
  const liveChat = useWatchLiveChat(stream.id, playerEvents.handleEnded);
  const audioOnly = useWatchAudioOnlyPlayback({
    currentParam,
    defaultEnabled: playlist.audioOnlyEnabled,
    settings,
    settingsReady,
    isLive,
    positionRef: playerEvents.positionRef,
    readPositionMs: () => positionReaderRef.current?.() ?? null,
    clearFailed: player.clearFailed,
    sabrEnabled: player.sabrEnabled,
  });
  const sabrConfig = useSabrPlaybackConfig(
    stream,
    player.sabrEnabled,
    settings.defaultQuality,
    settings.defaultAudioLanguage,
    settings.preferOriginalLanguage,
    audioOnly.active,
  );
  const { toast, setToast } = useWatchToast(audioOnly.unavailable, sponsor.unavailable);
  const { retryStartTime, handlePlayerError, startOver } = usePlayerErrorResume(
    stream.id,
    stream.duration,
    playerEvents.positionRef,
    player.handleError,
  );
  const sourceState = useWatchPlayerSourceState({
    streamId: stream.id,
    retryKey: player.retryKey,
    startTime: resolvePlayerRetryStartTime(retryStartTime, audioOnly.switchPositionMs ?? startTime),
    manifestSrc: audioOnly.src ?? player.manifestSrc,
    positionRef: playerEvents.positionRef,
    highQuality: true,
    audioOnlyEnabled: audioOnly.enabled,
    audioOnlyLoading: audioOnly.loading,
    hasAudioOnlySource: Boolean(audioOnly.src),
    sabrEnabled: player.sabrEnabled,
    settingsReady,
    autoplayEnabled: settings.autoplay,
    autoplayOnOpen: settings.autoplayOnOpen,
    navigating,
    playbackIntent: playerEvents.playbackIntent,
  });
  const hasRelated = relatedStreams.length > 0 || relatedPending;
  const classes = getWatchLayoutClasses(
    cinemaMode,
    Boolean(!isMobile && (sidePanel || hasRelated || liveChat.open)),
    webFullscreen,
  );
  const secondaryContent = (
    <WatchSecondaryContent
      cinemaMode={cinemaMode}
      stream={displayStream}
      relatedStreams={relatedStreams}
      relatedPending={relatedPending}
      showComments={!settings.hideComments}
      playlistPanel={isMobile ? null : sidePanel}
      onSeekTimestamp={(seconds) => seekRef.current?.(seconds)}
      audioOnly={audioOnly.controls}
    />
  );
  return (
    <div className={classes.containerClass}>
      <WatchStage
        classes={classes}
        stream={displayStream}
        settings={settings}
        manifestSrc={audioOnly.src ?? player.manifestSrc}
        sabrConfig={sabrConfig}
        audioOnly={audioOnly.active}
        playerKey={sourceState.playerKey}
        sabrRetryKey={player.retryKey}
        startTime={player.seekStartTime ?? sourceState.startTime}
        seekIntervalSeconds={isNicoNico ? 6 : undefined}
        isLive={isLive}
        settingsReady={settingsReady}
        autoplay={sourceState.autoplay}
        navigating={navigating || sourceState.waitForInitialAudioSource || player.manifestLoading}
        originalLocale={getOriginalAudioLocale(stream)}
        overlay={
          <WatchLayoutPlayerOverlay
            canLoadBulletComments={canLoadBulletComments}
            hideComments={settings.hideComments}
            bulletCommentsOn={bulletCommentsOn}
            bulletComments={bulletComments}
            positionRef={playerEvents.positionRef}
            stream={stream}
            settings={settings}
            qualityFailed={player.qualityFailed}
            onOriginalLanguageUnavailable={() => setToast(m.ui_original_audio_unavailable())}
          />
        }
        autoplayState={autoplay.autoplayState}
        sponsorBlockSegments={sponsor.timelineSegments}
        autoSkipSegments={sponsor.autoSkipSegments}
        manualSkipSegments={sponsor.manualSkipSegments}
        thumbnailVtt={thumbnailVtt}
        chaptersVtt={chaptersVtt}
        playerFailed={player.playerFailed}
        cinemaMode={cinemaMode}
        webFullscreen={webFullscreen}
        hideComments={settings.hideComments}
        mobilePanel={isMobile ? sidePanel : null}
        mobileSecondaryContent={
          isMobile && !cinemaMode && !webFullscreen && (hasRelated || liveChat.open)
            ? secondaryContent
            : null
        }
        seekRef={seekRef}
        audioOnlyControls={audioOnly.controls}
        onCaptionStylesChange={(captionStyles) => update.mutate({ captionStyles })}
        onVolumeChange={handleVolumeChange}
        onTimeUpdate={playerEvents.handleTimeUpdate}
        onPlay={playerEvents.handlePlay}
        onPause={playerEvents.handlePause}
        onSeeking={audioOnly.active ? () => undefined : player.handleSeeking}
        onSeeked={playerEvents.handleSeeked}
        onEnded={liveChat.onEnded}
        onAutoplayPlayNow={autoplay.playNow}
        onAutoplayCancel={autoplay.cancel}
        onAutoplayPauseToggle={autoplay.togglePause}
        onPositionReaderChange={(reader) => (positionReaderRef.current = reader)}
        onPreviousVideo={queue.playPrevious ?? playlist.playPrevious}
        onNextVideo={queue.playNext ?? playlist.playNext}
        onError={(positionMs) =>
          audioOnly.fail() ? setToast(m.ui_audio_only_unavailable()) : handlePlayerError(positionMs)
        }
        onReset={player.reset}
        onStartOver={
          sourceState.startTime > 0
            ? () => {
                startOver();
                player.reset();
              }
            : undefined
        }
      />
      {(!isMobile || cinemaMode) && !webFullscreen && secondaryContent}
      <Toast message={toast} />
    </div>
  );
}
