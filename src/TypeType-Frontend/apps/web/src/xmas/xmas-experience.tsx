import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { m } from "../paraglide/messages.js";
import { useXmasFrame } from "./use-xmas-frame";
import { useXmasLock } from "./use-xmas-lock";
import { useXmasShow } from "./use-xmas-show";
import { XmasCloseButton } from "./xmas-close-button";
import { XmasError } from "./xmas-error";
import { XmasFrame } from "./xmas-frame";
import { XmasGraphicsNotice } from "./xmas-graphics-notice";

type Props = {
  onClose: () => void;
};

const SLOW_AFTER_MS = 800;

export function XmasExperience({ onClose }: Props) {
  const [started, setStarted] = useState(false);
  return createPortal(
    started ? (
      <XmasStage onClose={onClose} />
    ) : (
      <XmasGraphicsNotice onContinue={() => setStarted(true)} onClose={onClose} />
    ),
    document.body,
  );
}

function XmasStage({ onClose }: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [dark, setDark] = useState(false);
  const [shot, setShot] = useState(false);
  const [slow, setSlow] = useState(false);
  const frame = useXmasFrame(frameRef, dark, onClose);
  const revealed = dark && frame.ready && !frame.failed;
  const show = useXmasShow(canvasRef, {
    onShot: () => setShot(true),
    onDark: () => setDark(true),
    onClosed: onClose,
  });
  useXmasLock(rootRef, !revealed, show.close);

  useEffect(() => {
    if (!dark) return;
    const timer = window.setTimeout(() => setSlow(true), SLOW_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [dark]);

  useEffect(() => {
    if (!revealed) return;
    show.stop();
    frameRef.current?.focus();
  }, [revealed, show]);

  const waiting = slow && !frame.ready && !frame.failed;
  return (
    <div
      ref={rootRef}
      role="dialog"
      aria-modal="true"
      aria-label={m.xmas_overlay_label()}
      className="fixed inset-0 z-[100] overflow-hidden"
    >
      {dark && <XmasFrame frameRef={frameRef} revealed={revealed} onFail={frame.fail} />}
      {!revealed && (
        <>
          <canvas
            ref={canvasRef}
            className="absolute top-0 left-0 touch-none"
            style={{ imageRendering: "pixelated", cursor: dark ? "default" : "none" }}
          />
          {!dark && !shot && (
            <p className="pointer-events-none absolute bottom-6 left-1/2 -translate-x-1/2 border-2 border-[#fff6e0] bg-black px-3 py-1 font-mono text-sm font-bold tracking-widest text-[#fff6e0] uppercase">
              {m.xmas_hint()}
            </p>
          )}
          {waiting && (
            <p
              role="status"
              className="pointer-events-none absolute top-[calc(50%+3rem)] left-1/2 -translate-x-1/2 font-mono text-sm text-[#fff6e0]"
            >
              {m.xmas_loading()}
            </p>
          )}
          {dark && frame.failed && <XmasError onClose={show.close} />}
          <XmasCloseButton onClose={show.close} />
        </>
      )}
    </div>
  );
}
