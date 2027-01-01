import { type CSSProperties, useEffect, useRef, useState } from "react";
import { useShortPicture } from "../hooks/use-short-picture";
import { useShortsStream } from "../hooks/use-shorts-stream";
import { useShortsWatch } from "../hooks/use-shorts-watch";
import { PORTRAIT_RATIO } from "../lib/shorts-ratio";
import type { ShortPlayed } from "../types/shorts";
import type { VideoStream } from "../types/stream";
import type { SettingsItem } from "../types/user";
import { ShortsActions } from "./shorts-actions";
import { ShortsCover } from "./shorts-cover";
import { ShortsInfoOverlay } from "./shorts-info-overlay";
import { ShortsPlayback } from "./shorts-playback";

type Props = {
  short: VideoStream;
  active: boolean;
  // The active Short, and the one sliding out until the list is still.
  mounted: boolean;
  streamEnabled: boolean;
  authenticated: boolean;
  settings: SettingsItem;
  settingsReady: boolean;
  commentsOpen: boolean;
  onToggleComments?: () => void;
  refused: boolean;
  onToggleRefused: () => void;
  onLeft: (played: ShortPlayed) => void;
  onNext: () => void;
  onVolumeChange: (volume: number, muted: boolean) => void;
};

export function ShortsSlide({
  short: item,
  active,
  mounted,
  streamEnabled,
  authenticated,
  settings,
  settingsReady,
  commentsOpen,
  onToggleComments,
  refused,
  onToggleRefused,
  onLeft,
  onNext,
  onVolumeChange,
}: Props) {
  const [slide, setSlide] = useState<HTMLDivElement | null>(null);
  const short = useShortsStream({
    short: item,
    useAuthenticatedStream: authenticated,
    enabled: mounted && streamEnabled,
  });
  const heldRef = useRef(false);
  const { ratio, playing } = useShortPicture(slide, mounted);
  useShortsWatch(slide, active, { ...short.current, id: item.id }, onLeft);
  const waiting = active && !short.failed && !playing;

  useEffect(() => {
    const video = mounted ? slide?.querySelector("video") : null;
    if (!video) {
      heldRef.current = false;
    } else if (!active && !video.paused) {
      heldRef.current = true;
      video.pause();
    } else if (active && heldRef.current) {
      heldRef.current = false;
      void video.play().catch(() => {});
    }
  }, [slide, mounted, active]);

  return (
    <div
      ref={setSlide}
      className="shorts-slide-content"
      data-portrait={ratio === PORTRAIT_RATIO || undefined}
      style={{ "--shorts-ratio": ratio } as CSSProperties}
    >
      <div className="shorts-frame">
        {mounted && (
          <ShortsPlayback
            short={short}
            settings={settings}
            settingsReady={settingsReady}
            onNext={onNext}
            onVolumeChange={onVolumeChange}
          />
        )}
        <ShortsCover short={item} waiting={waiting} hidden={mounted && (playing || short.failed)} />
        {mounted && short.current.title && <ShortsInfoOverlay stream={short.current} />}
      </div>
      {mounted && short.current.title && (
        <ShortsActions
          stream={short.current}
          commentsOpen={commentsOpen}
          onToggleComments={onToggleComments}
          refused={refused}
          onToggleRefused={onToggleRefused}
        />
      )}
    </div>
  );
}
