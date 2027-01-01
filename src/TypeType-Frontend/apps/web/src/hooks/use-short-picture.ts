import { useEffect, useState } from "react";
import { PORTRAIT_RATIO, shortsFrameRatio } from "../lib/shorts-ratio";

type Picture = { ratio: number; playing: boolean };

// Media events do not bubble, so the slide listens to them on the way down, whichever player is inside.
export function useShortPicture(slide: HTMLElement | null, mounted: boolean): Picture {
  const [ratio, setRatio] = useState(PORTRAIT_RATIO);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (!slide || !mounted) return;
    setPlaying(false);
    const measure = (event: Event) => {
      const video = event.target;
      if (video instanceof HTMLVideoElement && video.videoWidth > 0)
        setRatio(shortsFrameRatio(video.videoWidth, video.videoHeight));
    };
    const start = (event: Event) => {
      if (event.target instanceof HTMLVideoElement) setPlaying(true);
    };
    slide.addEventListener("loadedmetadata", measure, true);
    slide.addEventListener("resize", measure, true);
    slide.addEventListener("playing", start, true);
    return () => {
      slide.removeEventListener("loadedmetadata", measure, true);
      slide.removeEventListener("resize", measure, true);
      slide.removeEventListener("playing", start, true);
    };
  }, [slide, mounted]);

  return { ratio, playing };
}
