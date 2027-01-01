import { useEffect, useRef } from "react";

const WIDTH = 64;
const HEIGHT = 72;
const FRAME_MS = 50;
const BURST_MS = 170;

function draw(context: CanvasRenderingContext2D, image: ImageData) {
  for (let i = 0; i < image.data.length; i += 4) {
    image.data.fill(Math.random() * 210, i, i + 3);
    image.data[i + 3] = 255;
  }
  context.putImageData(image, 0, 0);
}

/** Snow on the screen: a burst each time `channel` changes, or all the time while there is no signal. */
export function TvSnow({ channel, noSignal }: { channel: number; noSignal: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);

  // biome-ignore lint/correctness/useExhaustiveDependencies: a new channel is what starts the burst
  useEffect(() => {
    const context = canvas.current?.getContext("2d");
    if (!context) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const clear = () => context.clearRect(0, 0, WIDTH, HEIGHT);
    if (calm && !noSignal) return;
    const image = context.createImageData(WIDTH, HEIGHT);
    draw(context, image);
    if (calm) return clear;
    const frames = window.setInterval(() => draw(context, image), FRAME_MS);
    const stop = () => {
      window.clearInterval(frames);
      clear();
    };
    const end = noSignal ? undefined : window.setTimeout(stop, BURST_MS);
    return () => {
      window.clearTimeout(end);
      stop();
    };
  }, [channel, noSignal]);

  return (
    <canvas
      ref={canvas}
      width={WIDTH}
      height={HEIGHT}
      className="absolute inset-0 size-full [image-rendering:pixelated]"
    />
  );
}
