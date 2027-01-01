import { useEffect, useMemo } from "react";
import { usePlayerStartVolume } from "../hooks/use-player-start-volume";
import { useSabrPlayerState } from "../hooks/use-sabr-player-state";
import { BILIBILI_FLV_VIDEO_PROVIDER_LOADERS } from "../lib/bilibili-flv-loader";
import { isIosDevice } from "../lib/ios-device";
import { mediaSourceViewType } from "../lib/media-source-view-type";
import { SABR_VIDEO_PROVIDER_LOADERS, sabrMediaSrc } from "../lib/sabr-vidstack-loader";
import { MediaPlayer, MediaProvider } from "../lib/vidstack";
import { patchVidstackProviderLoaders } from "../lib/vidstack-provider-loader-patch";
import { AudioCenterToggle } from "./audio-center-toggle";
import { AudioOnlyPoster } from "./audio-only-poster";
import { CaptionStyleRestorer } from "./caption-style-restorer";
import { FragmentBoundarySeeker } from "./fragment-boundary-seeker";
import { MediaProgressEvents } from "./media-progress-events";
import { MediaSessionSync } from "./media-session-sync";
import { SeekBridge } from "./player-internals";
import { PlayerSeeker } from "./player-seeker";
import { SabrMsePlayer } from "./sabr-mse-player";
import { videoPlayerClassName } from "./video-player-class";
import { useVideoPlayerEvents } from "./video-player-events";
import { VideoPlayerLayout } from "./video-player-layout";
import { VideoPlayerPlaybackTools } from "./video-player-playback-tools";
import { VideoPlayerTracks } from "./video-player-tracks";
import type { VideoPlayerProps } from "./video-player-types";
import { VidstackPlayerEngine } from "./vidstack-player-engine";
import { VidstackPlayerMedia } from "./vidstack-player-media";
import { VolumeRestorer } from "./volume-restorer";
import { YoutubeRepairCover } from "./youtube-repair-cover";

patchVidstackProviderLoaders();

export function VideoPlayer({
  src,
  provider,
  sabrConfig,
  sabrRetryKey = 0,
  sabrPlaybackRatePreference,
  title,
  poster,
  streamType = "on-demand",
  startTime = 0,
  seekIntervalSeconds,
  subtitles,
  sponsorBlockSegments,
  autoSkipSponsorBlockSegments,
  manualSkipSponsorBlockSegments,
  autoSkipSponsorBlock = true,
  muteSponsorBlockInsteadOfSkip = false,
  showCurrentSponsorBlockSegment = false,
  thumbnailVtt,
  chaptersVtt,
  initialVolume = 1,
  initialMuted = false,
  settingsReady = false,
  autoplay = false,
  audioOnly = false,
  hideCinemaMode = false,
  originalAudioLocale,
  overlay,
  captionStyles,
  onCaptionStylesChange,
  onVolumeChange,
  onTimeUpdate,
  onPlay,
  onPause,
  onSeeking,
  onSeeked,
  onError,
  onSeekReady,
  onPositionReaderChange,
  onEnded,
  onPreviousVideo,
  onNextVideo,
  onAudioPosterChange,
  className,
  mediaClassName,
}: VideoPlayerProps) {
  const ios = isIosDevice();
  const playerClassName = videoPlayerClassName(audioOnly, className);
  const sabrVideoId = sabrConfig?.videoId;
  const sabrSrc = useMemo(() => (sabrVideoId ? sabrMediaSrc(sabrVideoId) : null), [sabrVideoId]);
  const activeSrc = sabrSrc ?? src;
  const viewType = mediaSourceViewType(audioOnly, Boolean(sabrConfig), activeSrc);
  const hlsLiveSource =
    typeof activeSrc === "object" &&
    activeSrc !== null &&
    !Array.isArray(activeSrc) &&
    "type" in activeSrc &&
    activeSrc.type === "application/x-mpegurl";
  const canSeek = streamType !== "live" || Boolean(sabrConfig) || hlsLiveSource;
  const { handleProviderChange, handleError, handleEnded } = useVideoPlayerEvents({
    src: activeSrc,
    sourceProvider: provider,
    onError,
    onEnded,
    startTime,
  });

  const startVolume = usePlayerStartVolume(activeSrc, settingsReady, initialVolume, initialMuted);
  const sabrState = useSabrPlayerState(Boolean(sabrConfig), handleProviderChange);
  const audioPosterVisible = audioOnly || sabrState.modeSwitching;
  useEffect(
    () => onAudioPosterChange?.(audioPosterVisible),
    [audioPosterVisible, onAudioPosterChange],
  );

  return (
    <MediaPlayer
      className={playerClassName}
      src={activeSrc}
      viewType={viewType}
      streamType={streamType}
      currentTime={!sabrConfig && startTime > 0 ? startTime / 1000 : undefined}
      logLevel="warn"
      crossOrigin
      playsInline
      preload="auto"
      {...(ios ? { "webkit-playsinline": "true" } : {})}
      autoPlay={sabrConfig ? false : autoplay}
      storage={null}
      volume={startVolume.volume}
      muted={startVolume.muted}
      title={title}
      poster={poster}
      onProviderChange={sabrState.handleProviderChange}
      onError={sabrConfig ? undefined : handleError}
      aria-busy={sabrState.seeking}
      data-sabr-seeking={sabrState.seeking ? "true" : undefined}
      data-player-root=""
    >
      <MediaProvider
        loaders={sabrConfig ? SABR_VIDEO_PROVIDER_LOADERS : BILIBILI_FLV_VIDEO_PROVIDER_LOADERS}
        className={mediaClassName ?? "h-full w-full"}
        mediaProps={mediaClassName ? { className: mediaClassName } : undefined}
      >
        <VideoPlayerTracks subtitles={subtitles} chaptersVtt={chaptersVtt} />
      </MediaProvider>
      {sabrConfig && <YoutubeRepairCover video={sabrState.video} poster={poster} />}
      <VidstackPlayerMedia>
        {sabrConfig && (
          <SabrMsePlayer
            config={sabrConfig}
            retryKey={sabrRetryKey}
            playbackRatePreference={sabrPlaybackRatePreference}
            video={sabrState.video}
            startTime={startTime}
            autoplay={autoplay}
            initialVolume={initialVolume}
            initialMuted={initialMuted}
            settingsReady={settingsReady}
            onVolumeChange={onVolumeChange}
            onError={onError ?? (() => undefined)}
            onSeekStateChange={sabrState.setSeeking}
            onModeSwitchChange={sabrState.setModeSwitching}
            onSeekReady={onSeekReady ?? (() => undefined)}
            onPositionReaderChange={onPositionReaderChange ?? (() => undefined)}
          />
        )}
        {audioPosterVisible && (
          <AudioOnlyPoster poster={poster} title={title} media={sabrState.media} />
        )}
        {audioOnly && <AudioCenterToggle video={sabrState.video} />}
        <MediaProgressEvents
          suppressPlaybackEvents={sabrState.seeking}
          onTimeUpdate={onTimeUpdate}
          onPlay={onPlay}
          onPause={onPause}
          onSeeking={onSeeking}
          onSeeked={onSeeked}
          onEnded={handleEnded}
          onPositionReaderChange={onPositionReaderChange}
        />
        <VideoPlayerLayout
          audioOnly={audioOnly}
          hideCinemaMode={hideCinemaMode}
          audioUsesVideoProvider={audioOnly && viewType === "video"}
          sabr={Boolean(sabrConfig)}
          sabrVideo={sabrState.video}
          seeking={sabrState.seeking}
          thumbnailVtt={thumbnailVtt}
          originalAudioLocale={originalAudioLocale}
          onPreviousVideo={onPreviousVideo}
          onNextVideo={onNextVideo}
        />
        {!sabrConfig && <PlayerSeeker startTime={startTime} />}
        {!sabrConfig && <FragmentBoundarySeeker intervalSeconds={seekIntervalSeconds} />}
        <VolumeRestorer
          initialVolume={initialVolume}
          initialMuted={initialMuted}
          settingsReady={settingsReady}
          onVolumeChange={onVolumeChange}
        />
        {captionStyles && onCaptionStylesChange && (
          <CaptionStyleRestorer
            captionStyles={captionStyles}
            settingsReady={settingsReady}
            onChange={onCaptionStylesChange}
          />
        )}
        <MediaSessionSync
          title={title}
          artwork={poster}
          canSeek={canSeek}
          isLive={streamType === "live"}
          sabrVideo={sabrState.video}
          onPreviousTrack={onPreviousVideo}
          onNextTrack={onNextVideo}
        />
        <VidstackPlayerEngine sabrVideo={sabrConfig ? sabrState.video : null}>
          {overlay}
          <VideoPlayerPlaybackTools
            canSeek={canSeek}
            audioOnly={audioOnly}
            segments={sponsorBlockSegments}
            autoSkipSegments={autoSkipSponsorBlockSegments}
            manualSkipSegments={manualSkipSponsorBlockSegments}
            autoSkip={autoSkipSponsorBlock}
            mutedSkip={muteSponsorBlockInsteadOfSkip}
            showCurrent={showCurrentSponsorBlockSegment}
          />
        </VidstackPlayerEngine>
        {onSeekReady && <SeekBridge onSeekReady={onSeekReady} />}
      </VidstackPlayerMedia>
    </MediaPlayer>
  );
}
