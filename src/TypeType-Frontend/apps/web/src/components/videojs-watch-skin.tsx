import { Controls, ErrorDialog, Gesture, Hotkey, Time } from "@videojs/react";
import { type CSSProperties, createContext, type ReactNode, useContext, useState } from "react";
import { PlayerBarSlotContext } from "../hooks/use-player-bar-slot";
import { BAR_BUTTON, BAR_PILL } from "../lib/videojs-menu-classes";
import type { SponsorBlockSegmentItem } from "../types/api";
import type { CaptionStyles } from "../types/user";
import { PlayerReactionButtons } from "./player-reaction-buttons";
import { PlayerTvButton } from "./player-tv-button";
import { VideoJsChapterMenu } from "./videojs-chapter-menu";
import { VideoJsMiniControls } from "./videojs-mini-controls";
import { VideoJsPageHotkeys } from "./videojs-page-hotkeys";
import { SkinRemoteButtons } from "./videojs-remote-buttons";
import {
  SKIN_HIDDEN_WHEN_IDLE,
  SkinFrame,
  SkinFullscreenButton,
  SkinPipButton,
  SkinPlayButton,
  SkinPoster,
  SkinSeekButton,
  SkinVolume,
} from "./videojs-skin-controls";
import {
  SkinCaptionsButton,
  SkinCinemaButton,
  SkinTrackButton,
  SkinWebFullscreenButton,
} from "./videojs-watch-buttons";
import { VideoJsWatchSettings } from "./videojs-watch-settings";
import { VideoJsWatchTimeline } from "./videojs-watch-timeline";

export type WatchSkinOptions = {
  segments?: readonly SponsorBlockSegmentItem[];
  danmaku: boolean;
  autoplay: boolean;
  captionStyles?: CaptionStyles;
  onCaptionStylesChange?: (styles: CaptionStyles) => void;
  onPrevious?: () => void;
  onNext?: () => void;
  // Twitch keeps a flat bar like its own player, with the times at both ends of the timeline; the pills are the
  // YouTube layout.
  flat?: boolean;
  // Audio only drops the picture controls and puts 10 second seeks around play, like the Vidstack audio layout.
  audioOnly?: boolean;
};

export const WatchSkinOptionsContext = createContext<WatchSkinOptions>({
  danmaku: false,
  autoplay: false,
});

const SEEK_JUMP = 10;
const FLAT_GROUP = "flex items-center";

// The skin of YouTube, BiliBili and NicoNico videos, built from Video.js primitives. Space, the arrows, j/l, the
// digits, t, w, d and hold to fast forward come from the shared player hotkeys; the skin only adds the Video.js
// native ones.
export function VideoJsWatchSkin({
  children,
  style,
}: {
  children: ReactNode;
  style?: CSSProperties;
}) {
  const options = useContext(WatchSkinOptionsContext);
  const [barSlot, setBarSlot] = useState<HTMLElement | null>(null);
  const group = options.flat ? FLAT_GROUP : BAR_PILL;
  return (
    <SkinFrame style={style} autoplay={options.autoplay}>
      <PlayerBarSlotContext.Provider value={barSlot}>{children}</PlayerBarSlotContext.Provider>
      <SkinPoster />
      <Controls.Root>
        <Controls.Content
          data-skin-bottom=""
          className={`@container absolute inset-x-0 bottom-0 z-20 flex flex-col bg-linear-to-t from-black/80 to-transparent px-2 pt-10 pb-1.5 contrast-more:from-black/95 [@media(prefers-reduced-transparency:reduce)]:bg-black/90 ${SKIN_HIDDEN_WHEN_IDLE}`}
        >
          {options.flat ? (
            <div className="flex items-center gap-3 px-2 text-white text-xs tabular-nums">
              <Time.Value type="current" className="shrink-0" />
              <div className="min-w-0 flex-1">
                <VideoJsWatchTimeline segments={options.segments} />
              </div>
              <Time.Value type="duration" className="shrink-0" />
            </div>
          ) : (
            <div className="flex items-center gap-3 px-2 text-white text-xs tabular-nums">
              <Time.Value type="current" className="hidden shrink-0 @max-md:inline" />
              <div className="min-w-0 flex-1">
                <VideoJsWatchTimeline segments={options.segments} />
              </div>
              <Time.Value type="duration" className="hidden shrink-0 @max-md:inline" />
            </div>
          )}
          <div
            className={options.flat ? "flex items-center gap-0.5" : "flex items-center gap-2 pt-1"}
          >
            <Controls.Group className={`flex min-w-0 items-center ${options.flat ? "" : "gap-2"}`}>
              <span data-skin-transport="" className={group}>
                <SkinTrackButton direction="previous" onClick={options.onPrevious} />
                {options.audioOnly && <SkinSeekButton seconds={-SEEK_JUMP} />}
                <SkinPlayButton />
                {options.audioOnly && <SkinSeekButton seconds={SEEK_JUMP} />}
                <SkinTrackButton direction="next" onClick={options.onNext} />
              </span>
              <span className="contents @max-md:hidden">
                <SkinVolume pill={!options.flat} />
              </span>
              {!options.flat && (
                <Time.Group
                  className={`${BAR_PILL} gap-1 px-4 font-medium text-sm text-white tabular-nums @max-md:hidden`}
                >
                  <Time.Value type="current" />
                  <Time.Separator />
                  <Time.Value type="duration" />
                </Time.Group>
              )}
              {!options.flat && <VideoJsChapterMenu />}
            </Controls.Group>
            <div aria-hidden="true" className="flex-1" />
            <Controls.Group
              data-skin-right=""
              className={options.flat ? group : `${BAR_PILL} px-1`}
            >
              <span ref={setBarSlot} className="flex items-center" />
              {!options.flat && (
                <PlayerReactionButtons className={BAR_BUTTON} iconClassName="size-5" />
              )}
              <SkinCaptionsButton />
              <VideoJsWatchSettings
                danmaku={options.danmaku}
                captionStyles={options.captionStyles}
                onCaptionStylesChange={options.onCaptionStylesChange}
              />
              {!options.audioOnly && (
                <span className="contents @max-md:hidden">
                  <SkinCinemaButton />
                  <SkinWebFullscreenButton />
                </span>
              )}
              {!options.flat && <PlayerTvButton className={BAR_BUTTON} iconClassName="size-5" />}
              <SkinRemoteButtons />
              {!options.audioOnly && <SkinPipButton />}
              {!options.audioOnly && <SkinFullscreenButton />}
            </Controls.Group>
          </div>
        </Controls.Content>
        <VideoJsMiniControls />
      </Controls.Root>
      <Hotkey keys="ArrowUp" action="volumeStep" />
      <Hotkey keys="ArrowDown" action="volumeStep" />
      <VideoJsPageHotkeys />
      <Gesture type="tap" action="togglePaused" pointer="mouse" region="center" />
      <Gesture type="tap" action="toggleControls" pointer="touch" />
      <Gesture type="doubletap" action="seekStep" value={-SEEK_JUMP} region="left" />
      <Gesture type="doubletap" action="toggleFullscreen" region="center" />
      <Gesture type="doubletap" action="seekStep" value={SEEK_JUMP} region="right" />
      <ErrorDialog.Root>
        <ErrorDialog.Popup className="absolute inset-0 z-40 grid place-content-center gap-3 bg-black/85 p-6 text-center text-white [&:not([data-open])]:hidden">
          <ErrorDialog.Title className="text-base font-semibold" />
          <ErrorDialog.Description className="text-sm text-white/80" />
          <ErrorDialog.Close className="mx-auto cursor-pointer rounded-md bg-white/15 px-3 py-1.5 text-sm hover:bg-white/25" />
        </ErrorDialog.Popup>
      </ErrorDialog.Root>
    </SkinFrame>
  );
}
