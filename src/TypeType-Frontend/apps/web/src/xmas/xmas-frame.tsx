import type { RefObject } from "react";
import { XMAS_GAME_URL } from "../lib/xmas-game";
import { m } from "../paraglide/messages.js";
import { getLocale } from "../paraglide/runtime.js";
import { gameSource } from "./game-locale";

type Props = {
  frameRef: RefObject<HTMLIFrameElement | null>;
  revealed: boolean;
  onFail: () => void;
};

export function XmasFrame({ frameRef, revealed, onFail }: Props) {
  return (
    <iframe
      ref={frameRef}
      src={gameSource(XMAS_GAME_URL, getLocale())}
      title={m.xmas_frame_title()}
      allow="autoplay; fullscreen; gamepad"
      onError={onFail}
      tabIndex={revealed ? 0 : -1}
      aria-hidden={!revealed}
      className="absolute inset-0 h-full w-full border-0 bg-black"
      style={{ opacity: revealed ? 1 : 0, pointerEvents: revealed ? "auto" : "none" }}
    />
  );
}
