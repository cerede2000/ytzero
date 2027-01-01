import { useState } from "react";
import { useSabrPlaybackConfig } from "../hooks/use-sabr-playback-config";
import type { useShortsStream } from "../hooks/use-shorts-stream";
import {
  getOriginalAudioLocale,
  getOriginalAudioTrackId,
  getPreferredDefaultAudioTrackId,
} from "../lib/audio-track";
import { detectProvider } from "../lib/provider";
import { shortsPlaybackSourceKind, shortsPlaybackState } from "../lib/shorts-playback-state";
import { resolveManifestSrc } from "../lib/stream-src";
import { type VideoJsSource, videoJsSource } from "../lib/video-js-source";
import { toPublicWatchParam } from "../lib/watch-url";
import { youtubeSessionReturnToForShorts } from "../lib/youtube-session-route";
import { m } from "../paraglide/messages.js";
import { useServerStatusStore } from "../stores/server-status-store";
import type { SettingsItem } from "../types/user";
import { ShortsError } from "./shorts-error";
import { ShortsVideoPlayer } from "./shorts-video-player";
import { YoutubeOpeningWait } from "./youtube-opening-wait";

const SABR_SOURCE: VideoJsSource = { kind: "sabr", src: "" };

type Props = {
  short: ReturnType<typeof useShortsStream>;
  settings: SettingsItem;
  settingsReady: boolean;
  onNext: () => void;
  onVolumeChange: (volume: number, muted: boolean) => void;
};

export function ShortsPlayback({ short, settings, settingsReady, onNext, onVolumeChange }: Props) {
  const { stream, current } = short;
  const [playbackError, setPlaybackError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const refused = useServerStatusStore((state) => state.youtube === "blocked");
  const provider = detectProvider(stream?.id ?? current.id);
  const youtube = provider === "youtube";
  const audioLanguage = settings.defaultAudioLanguage || undefined;
  const sabrConfig = useSabrPlaybackConfig(
    current,
    youtube && Boolean(stream),
    settings.defaultQuality,
    audioLanguage,
    settings.preferOriginalLanguage,
  );
  const manifestSource =
    stream && !youtube
      ? videoJsSource(
          resolveManifestSrc(stream, false, false, {
            compactAudioTracks: true,
            preferredAudioLanguage: settings.preferOriginalLanguage ? undefined : audioLanguage,
            preferOriginalLanguage: settings.preferOriginalLanguage,
            maxCompactAudioTracks: 3,
          }),
        )
      : null;
  const sourceKind = shortsPlaybackSourceKind(
    provider,
    Boolean(sabrConfig),
    Boolean(manifestSource),
  );
  const source = sourceKind === "sabr" ? SABR_SOURCE : manifestSource;
  const state = shortsPlaybackState({
    loading: short.loading,
    queryError: short.failed,
    hasStream: Boolean(stream),
    hasPlaybackSource: sourceKind !== null,
    playbackError,
  });

  if (state === "loading")
    return short.repairing ? (
      <div className="absolute inset-0 z-20">
        <YoutubeOpeningWait waiting poster={current.thumbnail} />
      </div>
    ) : null;

  if (state !== "ready" || !stream || !source) {
    const message =
      state === "source-unavailable"
        ? youtube
          ? m.ui_sabr_playback_is_unavailable_for_this_short()
          : m.ui_playback_unavailable_for_short()
        : state === "playback-error"
          ? refused && youtube
            ? m.player_youtube_blocked()
            : m.ui_this_short_stopped_playing()
          : short.errorMessage;
    return (
      <ShortsError
        message={message}
        onRetry={() => {
          setPlaybackError(false);
          setAttempt((count) => count + 1);
          short.retry();
        }}
        onNext={onNext}
        youtubeSessionAction={short.youtubeSessionAction}
        youtubeSessionReturnTo={
          short.youtubeSessionAction
            ? youtubeSessionReturnToForShorts(toPublicWatchParam(current.id))
            : undefined
        }
      />
    );
  }

  return (
    <ShortsVideoPlayer
      key={`${sabrConfig?.key ?? stream.id}:${attempt}`}
      source={source}
      config={sabrConfig}
      title={stream.title}
      poster={stream.thumbnail}
      subtitles={stream.subtitles}
      initialVolume={settings.volume}
      initialMuted={settings.muted}
      defaultPlaybackSpeed={settings.defaultPlaybackSpeed}
      settingsReady={settingsReady}
      defaultAudioLanguage={audioLanguage}
      originalAudioTrackId={getOriginalAudioTrackId(stream)}
      preferredDefaultAudioTrackId={getPreferredDefaultAudioTrackId(stream)}
      originalAudioLocale={getOriginalAudioLocale(stream)}
      defaultSubtitleLanguage={settings.defaultSubtitleLanguage || undefined}
      subtitlesEnabled={settings.subtitlesEnabled}
      onVolumeChange={onVolumeChange}
      onError={() => setPlaybackError(true)}
      onEnded={onNext}
    />
  );
}
