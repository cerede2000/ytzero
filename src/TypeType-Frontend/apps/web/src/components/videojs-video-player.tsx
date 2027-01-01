import { I18nProvider } from "@videojs/react/i18n";
import { type CSSProperties, useCallback, useEffect, useRef, useState } from "react";
import { useInterfaceLocale } from "../hooks/use-interface-locale";
import { usePolicyMutedSave } from "../hooks/use-policy-muted-save";
import { applyCaptionStyles } from "../lib/caption-styles";
import { type PlayerKeySignal, PlayerKeySignalContext } from "../lib/player-key-signal";
import { createStationaryPointerFilter } from "../lib/stationary-pointer";
import type { VideoJsSource } from "../lib/video-js-source";
import { AudioCenterToggle } from "./audio-center-toggle";
import { AudioOnlyPoster } from "./audio-only-poster";
import { ServerStatusNotice } from "./server-status-notice";
import type { VideoPlayerProps } from "./video-player-types";
import { VideoJsAutoplay } from "./videojs-autoplay";
import { VideoJsCaptionsHotkey } from "./videojs-captions-hotkey";
import { VideoJsKeyboardFeedback } from "./videojs-keyboard-feedback";
import { VideoJsLiveSkin } from "./videojs-live-skin";
import { VideoJsLiveStallWatchdog } from "./videojs-live-stall-watchdog";
import { VideoJsMedia } from "./videojs-media";
import { VideoJsPlaybackSpeedDefault } from "./videojs-playback-speed-default";
import { VideoJsPlaybackTools } from "./videojs-playback-tools";
import { VideoJsPlayerBridge } from "./videojs-player-bridge";
import { VideoJsPlayerEngine } from "./videojs-player-engine";
import { VideoJsPlayerMedia } from "./videojs-player-media";
import { VideoJsLivePlayer, VideoJsOnDemandPlayer } from "./videojs-players";
import { VideoJsRecoveryCover } from "./videojs-recovery-cover";
import { VideoJsSabrEngine } from "./videojs-sabr-engine";
import { VideoJsShortsSkin } from "./videojs-shorts-skin";
import { VideoJsSingleSubtitle } from "./videojs-single-subtitle";
import { VideoJsWatchSkin, WatchSkinOptionsContext } from "./videojs-watch-skin";
import { YoutubeRepairCover } from "./youtube-repair-cover";

export type VideoJsVideoPlayerProps = VideoPlayerProps & {
  source: VideoJsSource;
  defaultPlaybackSpeed?: number;
  ownSkin?: boolean;
  liveRecording?: boolean;
  shorts?: boolean;
};

const SKIN_STYLE = {
  width: "100%",
  height: "100%",
  "--media-accent-color": "var(--typetype-player-brand, #ff174d)",
  "--media-border-radius": "0.75rem",
  "--media-border-color": "transparent",
} as CSSProperties;

function playerLocale(locale: string): string {
  if (locale.startsWith("zh")) return "zh-CN";
  return locale.split("-")[0] ?? "en";
}

export default function VideoJsVideoPlayer(props: VideoJsVideoPlayerProps) {
  const {
    source,
    title,
    poster,
    streamType = "on-demand",
    startTime = 0,
    autoplay = false,
  } = props;
  const { locale } = useInterfaceLocale();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [video, setVideo] = useState<HTMLVideoElement | null>(null);
  const sabr = source.kind === "sabr";
  const [root, setRoot] = useState<HTMLDivElement | null>(null);
  const [ignoreStationaryPointer] = useState(createStationaryPointerFilter);
  const { policyMuted, saveVolume } = usePolicyMutedSave(props.onVolumeChange);
  const live = streamType === "live";
  const followsLiveEdge = live && !props.liveRecording;
  const Player = live ? VideoJsLivePlayer : VideoJsOnDemandPlayer;
  const captionStyles = props.captionStyles;
  useEffect(() => {
    if (root && captionStyles) applyCaptionStyles(root, captionStyles);
  }, [root, captionStyles]);
  const Skin = live ? VideoJsLiveSkin : props.shorts ? VideoJsShortsSkin : VideoJsWatchSkin;
  const watchOptions = {
    segments: props.sponsorBlockSegments,
    danmaku: props.provider === "bilibili" || props.provider === "nicovideo",
    autoplay,
    captionStyles: props.captionStyles,
    onCaptionStylesChange: props.onCaptionStylesChange,
    onPrevious: props.onPreviousVideo,
    onNext: props.onNextVideo,
    audioOnly: Boolean(props.audioOnly),
    flat: Boolean(props.ownSkin),
  };
  const keySignal = useRef<PlayerKeySignal>({ key: "", at: Number.NEGATIVE_INFINITY });
  const { onPositionReaderChange } = props;

  useEffect(() => {
    if (sabr) return;
    onPositionReaderChange?.(() => {
      const video = videoRef.current;
      return video ? video.currentTime * 1000 : null;
    });
    return () => onPositionReaderChange?.(null);
  }, [onPositionReaderChange, sabr]);

  const positionMs = () => (videoRef.current?.currentTime ?? 0) * 1000;
  const mediaRef = useCallback((element: HTMLVideoElement | null) => {
    videoRef.current = element;
    setVideo(element);
  }, []);
  const mediaProps = {
    playsInline: true,
    autoPlay: autoplay,
    crossOrigin: "anonymous" as const,
    preload: "auto" as const,
    className: props.mediaClassName ?? "h-full w-full",
    onLoadedMetadata: () => {
      const element = videoRef.current;
      if (element && !sabr && !followsLiveEdge && startTime > 0 && element.currentTime < 1)
        element.currentTime = startTime / 1000;
    },
    onTimeUpdate: () => props.onTimeUpdate?.(positionMs()),
    onPlay: () => props.onPlay?.(),
    onPause: () => props.onPause?.(),
    onSeeking: () => props.onSeeking?.(positionMs()),
    onSeeked: () => props.onSeeked?.(),
    onEnded: () => props.onEnded?.(),
    onError: () => props.onError?.(positionMs()),
  };

  return (
    <div
      ref={setRoot}
      className={`h-full w-full ${props.className ?? ""}`}
      data-player-engine="videojs"
      data-player-root=""
      onPointerMoveCapture={ignoreStationaryPointer}
      onMouseMoveCapture={ignoreStationaryPointer}
    >
      <I18nProvider locale={playerLocale(locale)}>
        <PlayerKeySignalContext.Provider value={keySignal}>
          <WatchSkinOptionsContext.Provider value={watchOptions}>
            <Player title={title} poster={poster}>
              <Skin style={SKIN_STYLE}>
                <VideoJsMedia
                  source={source}
                  provider={props.provider}
                  live={followsLiveEdge}
                  liveLatency={Boolean(props.ownSkin)}
                  startTime={startTime}
                  subtitles={props.subtitles}
                  thumbnailVtt={props.thumbnailVtt}
                  chaptersVtt={props.chaptersVtt}
                  mediaRef={mediaRef}
                  mediaProps={mediaProps}
                  onFailure={() => props.onError?.(positionMs())}
                />
                <VideoJsAutoplay
                  enabled={autoplay && !sabr}
                  mutedFallback={Boolean(props.ownSkin)}
                  policyMuted={policyMuted}
                />
                <VideoJsRecoveryCover />
                {sabr && <YoutubeRepairCover video={video} poster={poster} />}
                <VideoJsKeyboardFeedback video={video} />
                <VideoJsCaptionsHotkey />
                <VideoJsSingleSubtitle video={video} />
                {followsLiveEdge && (
                  <VideoJsLiveStallWatchdog
                    video={videoRef}
                    onStall={() => props.onError?.(positionMs())}
                  />
                )}
                <ServerStatusNotice variant="player" />
                <VideoJsPlayerMedia root={root}>
                  <VideoJsPlayerEngine root={root}>
                    {props.overlay}
                    <VideoJsPlaybackTools player={props} sabrVideo={sabr ? video : null} />
                    {props.audioOnly && (
                      <>
                        <AudioOnlyPoster poster={poster} title={title} media={video} />
                        <AudioCenterToggle video={sabr ? video : null} />
                      </>
                    )}
                  </VideoJsPlayerEngine>
                </VideoJsPlayerMedia>
              </Skin>
              <VideoJsPlaybackSpeedDefault speed={props.defaultPlaybackSpeed} />
              {sabr ? (
                <VideoJsSabrEngine video={video} player={props} />
              ) : (
                <VideoJsPlayerBridge
                  initialVolume={props.initialVolume ?? 1}
                  initialMuted={props.initialMuted ?? false}
                  settingsReady={props.settingsReady ?? false}
                  onVolumeChange={saveVolume}
                  onSeekReady={props.onSeekReady}
                />
              )}
            </Player>
          </WatchSkinOptionsContext.Provider>
        </PlayerKeySignalContext.Provider>
      </I18nProvider>
    </div>
  );
}
