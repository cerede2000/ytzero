import { useRef } from "react";
import { useLastFrame } from "../hooks/use-last-frame";
import { useYoutubeRepairLine } from "../hooks/use-youtube-repair-line";
import { useYoutubeStall } from "../hooks/use-youtube-stall";
import { YoutubeRepairLine } from "./youtube-repair-line";
import { YoutubeWaitPoster } from "./youtube-wait-poster";

type Props = {
  video: HTMLVideoElement | null;
  poster?: string;
};

export function YoutubeRepairCover({ video, poster }: Props) {
  const frame = useRef<HTMLCanvasElement>(null);
  const stalled = useYoutubeStall(video);
  const line = useYoutubeRepairLine(stalled);
  useLastFrame(video, frame);
  return (
    <div
      data-youtube-repair={stalled ? "" : undefined}
      className={`pointer-events-none absolute inset-0 ${stalled ? "opacity-100" : "opacity-0 transition-opacity duration-500 motion-reduce:transition-none"}`}
    >
      {stalled && poster && (
        <YoutubeWaitPoster
          poster={poster}
          shown={line !== null && !frame.current?.width}
          size={96}
        />
      )}
      <canvas ref={frame} width={0} height={0} className="absolute inset-0 h-full w-full" />
      <YoutubeRepairLine text={line} />
    </div>
  );
}
