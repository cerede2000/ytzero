import { ErrorDialog, Gesture } from "@videojs/react";
import type { CSSProperties, ReactNode } from "react";
import { BAR_PILL } from "../lib/videojs-menu-classes";
import { ShortsControls } from "./shorts-controls";
import { VideoJsPageHotkeys } from "./videojs-page-hotkeys";
import { useShortsLoop } from "./videojs-shorts-advance";
import { SkinFrame, SkinFullscreenButton, SkinPipButton } from "./videojs-skin-controls";
import { SkinCaptionsButton } from "./videojs-watch-buttons";
import { VideoJsWatchSettings } from "./videojs-watch-settings";

// The frame around the player has its own corners.
const SQUARE = { "--media-border-radius": "0" } as CSSProperties;

type Props = { children: ReactNode; style?: CSSProperties };

export function VideoJsShortsSkin({ children, style }: Props) {
  return (
    <SkinFrame style={{ ...style, ...SQUARE }} bare>
      {children}
      <VideoJsPageHotkeys />
      <Gesture type="tap" action="togglePaused" />
      <ErrorDialog.Root>
        <ErrorDialog.Popup className="absolute inset-0 z-40 grid place-content-center gap-3 bg-black/85 p-6 text-center text-white [&:not([data-open])]:hidden">
          <ErrorDialog.Title className="font-semibold text-base" />
          <ErrorDialog.Description className="text-sm text-white/80" />
          <ErrorDialog.Close className="mx-auto cursor-pointer rounded-md bg-white/15 px-3 py-1.5 text-sm hover:bg-white/25" />
        </ErrorDialog.Popup>
      </ErrorDialog.Root>
    </SkinFrame>
  );
}

export function VideoJsShortsControls() {
  useShortsLoop();
  return (
    <ShortsControls>
      <span className={BAR_PILL}>
        <SkinCaptionsButton />
        <VideoJsWatchSettings danmaku={false} shorts />
        <SkinPipButton />
        <SkinFullscreenButton />
      </span>
    </ShortsControls>
  );
}
