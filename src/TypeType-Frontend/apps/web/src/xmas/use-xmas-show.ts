import { type RefObject, useEffect, useMemo, useRef } from "react";
import { artSize } from "./art-scale";
import { loadSprites } from "./assets";
import { createSfx, type Sfx } from "./audio";
import { drawShow } from "./draw";
import { buildMosaic } from "./mosaic";
import { createShow, type Show } from "./show";
import { leaveCursor, moveCursor, shoot } from "./show-input";
import { beginClose, updateShow } from "./show-update";

type Callbacks = { onShot: () => void; onDark: () => void; onClosed: () => void };

export type ShowControl = { close: () => void; stop: () => void };

function navBottom(scale: number): number {
  const nav = document.querySelector(".typetype-navbar");
  return (nav ? nav.getBoundingClientRect().bottom : 56) / scale;
}

export function useXmasShow(
  canvasRef: RefObject<HTMLCanvasElement | null>,
  callbacks: Callbacks,
): ShowControl {
  const latest = useRef(callbacks);
  latest.current = callbacks;
  const showRef = useRef<Show | null>(null);
  const stopRef = useRef<() => void>(() => undefined);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    let cancelled = false;
    let frameId = 0;
    let sfx: Sfx | null = null;
    let scale = 3;

    const fit = (show: Show | null): void => {
      const size = artSize(window.innerWidth, window.innerHeight);
      scale = size.scale;
      canvas.width = size.width;
      canvas.height = size.height;
      canvas.style.width = `${size.width * size.scale}px`;
      canvas.style.height = `${size.height * size.scale}px`;
      if (!show) return;
      show.width = size.width;
      show.height = size.height;
      show.scale = size.scale;
      show.mosaic = buildMosaic(size.width, size.height, size.scale, show.random);
    };
    fit(null);

    const toArt = (event: PointerEvent): { x: number; y: number } => {
      const rect = canvas.getBoundingClientRect();
      return { x: (event.clientX - rect.left) / scale, y: (event.clientY - rect.top) / scale };
    };

    const start = async (): Promise<void> => {
      const [sprites, audio] = await Promise.all([loadSprites(), createSfx()]);
      if (cancelled) {
        audio.dispose();
        return;
      }
      sfx = audio;
      const show = createShow({
        width: canvas.width,
        height: canvas.height,
        scale,
        navBottom: navBottom(scale),
        reduced: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
        hooks: {
          sfx: audio,
          onShot: () => latest.current.onShot(),
          onDark: () => latest.current.onDark(),
          onClosed: () => latest.current.onClosed(),
        },
      });
      showRef.current = show;
      let last = performance.now();
      const frame = (now: number): void => {
        const dt = Math.min((now - last) / 1000, 0.1);
        last = now;
        updateShow(show, dt);
        drawShow(ctx, sprites, show);
        frameId = requestAnimationFrame(frame);
      };
      frameId = requestAnimationFrame(frame);
    };
    void start();

    const onMove = (event: PointerEvent): void => {
      const show = showRef.current;
      if (!show) return;
      const at = toArt(event);
      moveCursor(show, at.x, at.y);
    };
    const onDown = (event: PointerEvent): void => {
      const show = showRef.current;
      if (!show) return;
      sfx?.resume();
      const at = toArt(event);
      moveCursor(show, at.x, at.y);
      shoot(show, at.x, at.y);
    };
    const onLeave = (): void => {
      const show = showRef.current;
      if (show) leaveCursor(show);
    };
    const onResize = (): void => fit(showRef.current);
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerdown", onDown);
    canvas.addEventListener("pointerleave", onLeave);
    window.addEventListener("resize", onResize);
    stopRef.current = () => {
      cancelAnimationFrame(frameId);
      sfx?.dispose();
      sfx = null;
    };

    return () => {
      cancelled = true;
      cancelAnimationFrame(frameId);
      sfx?.dispose();
      showRef.current = null;
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("resize", onResize);
    };
  }, [canvasRef]);

  return useMemo(
    () => ({
      close: () => {
        const show = showRef.current;
        if (show) beginClose(show);
        else latest.current.onClosed();
      },
      stop: () => stopRef.current(),
    }),
    [],
  );
}
