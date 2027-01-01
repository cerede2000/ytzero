import { type SyntheticEvent, useEffect, useState } from "react";
import { shortsPosterUrl } from "../lib/shorts-poster";
import type { VideoStream } from "../types/stream";
import { ReactionGif } from "./reaction-gif";

const MASCOT_DELAY_MS = 900;
// For a video that is not a real Short, YouTube answers 404 with a small grey picture, which a browser shows.
const SMALLEST_POSTER = 200;

type Props = { short: VideoStream; waiting: boolean; hidden: boolean };

// The picture is there before the slide starts and stays until the first frame plays, so no Short opens on black.
export function ShortsCover({ short, waiting, hidden }: Props) {
  const [wide, setWide] = useState(false);
  const [shown, setShown] = useState(false);
  const [late, setLate] = useState(false);
  const tall = wide ? null : shortsPosterUrl(short.id);

  useEffect(() => {
    setLate(false);
    if (!waiting) return;
    const timer = setTimeout(() => setLate(true), MASCOT_DELAY_MS);
    return () => clearTimeout(timer);
  }, [waiting]);

  const check = (event: SyntheticEvent<HTMLImageElement>) => {
    if (tall && event.currentTarget.naturalWidth < SMALLEST_POSTER) setWide(true);
    else setShown(true);
  };

  return (
    <div
      className="shorts-cover"
      data-hidden={hidden || undefined}
      data-waiting={waiting || undefined}
    >
      {(tall || short.thumbnail) && (
        <img
          src={tall ?? short.thumbnail}
          alt=""
          decoding="async"
          draggable={false}
          onLoad={check}
          onError={() => setWide(true)}
          className={`h-full w-full ${tall ? "object-cover" : "object-contain"} ${shown ? "" : "opacity-0"}`}
        />
      )}
      {late && (
        <div className="absolute inset-0 grid place-content-center bg-black/45">
          <ReactionGif kind="loading" size={96} className="loading-mascot size-24" />
        </div>
      )}
    </div>
  );
}
