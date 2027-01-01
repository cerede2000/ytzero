import { useEffect, useRef, useState } from "react";
import { SabrPlaybackRatePreference } from "../lib/sabr-playback-rate-preference";
import type { SabrPlaybackConfig } from "../lib/sabr-source";
import type { VideoJsSource } from "../lib/video-js-source";
import { m } from "../paraglide/messages.js";
import type { SubtitleItem } from "../types/api";
import { LazyVideoJsVideoPlayer } from "./lazy-videojs-video-player";
import { Toast } from "./toast";
import { VideoJsShortsControls } from "./videojs-shorts-skin";
import { VideoJsTrackDefaults } from "./videojs-watch-defaults";

type Props = {
  source: VideoJsSource;
  config: SabrPlaybackConfig | null;
  title?: string;
  poster?: string;
  subtitles?: SubtitleItem[];
  initialVolume?: number;
  initialMuted?: boolean;
  settingsReady?: boolean;
  defaultAudioLanguage?: string;
  defaultPlaybackSpeed?: number;
  originalAudioTrackId?: string | null;
  preferredDefaultAudioTrackId?: string | null;
  originalAudioLocale?: string | null;
  defaultSubtitleLanguage?: string;
  subtitlesEnabled?: boolean;
  onVolumeChange?: (volume: number, muted: boolean) => void;
  onError?: () => void;
  onEnded?: () => void;
};

// Shorts always play in Video.js, whichever player the viewer chose for the videos.
export function ShortsVideoPlayer({
  source,
  config,
  title,
  poster,
  subtitles,
  initialVolume = 1,
  initialMuted = false,
  settingsReady = false,
  defaultAudioLanguage,
  defaultPlaybackSpeed = 1,
  originalAudioTrackId,
  preferredDefaultAudioTrackId,
  originalAudioLocale,
  defaultSubtitleLanguage,
  subtitlesEnabled = false,
  onVolumeChange,
  onError,
  onEnded,
}: Props) {
  const [toast, setToast] = useState<string | null>(null);
  const playbackRate = useRef(new SabrPlaybackRatePreference(defaultPlaybackSpeed));

  useEffect(() => {
    playbackRate.current.setPreferredRate(defaultPlaybackSpeed);
  }, [defaultPlaybackSpeed]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(timer);
  }, [toast]);

  return (
    <div className="absolute inset-0 bg-black">
      <LazyVideoJsVideoPlayer
        source={source}
        src={source.src}
        sabrConfig={config}
        sabrPlaybackRatePreference={playbackRate.current}
        title={title}
        poster={poster}
        subtitles={subtitles}
        initialVolume={initialVolume}
        initialMuted={initialMuted}
        settingsReady={settingsReady}
        autoplay
        defaultPlaybackSpeed={defaultPlaybackSpeed}
        shorts
        className="shorts-video-player"
        mediaClassName="shorts-video-media"
        overlay={
          <>
            <VideoJsShortsControls />
            <VideoJsTrackDefaults
              audio={{
                forceOriginal: true,
                originalId: originalAudioTrackId,
                preferredId: preferredDefaultAudioTrackId,
                originalLocale: originalAudioLocale,
                preferredLanguage: defaultAudioLanguage,
              }}
              subtitlesEnabled={subtitlesEnabled}
              subtitleLanguage={defaultSubtitleLanguage}
              onOriginalLanguageUnavailable={() => setToast(m.ui_original_audio_unavailable())}
            />
          </>
        }
        onVolumeChange={onVolumeChange}
        onError={onError}
        onEnded={onEnded}
      />
      <Toast message={toast} />
    </div>
  );
}
