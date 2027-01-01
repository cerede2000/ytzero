import { useEffect } from "react";
import { useTvs } from "../hooks/use-tvs";
import type { RemoteTv } from "../lib/api-remote";
import { castPosition } from "../lib/tv-cast";
import { tvStartPosition } from "../lib/tv-start-position";
import { usePagePlayerStore } from "../stores/page-player-store";
import { useTvCastStore } from "../stores/tv-cast-store";
import type { VideoStream } from "../types/stream";
import { TvPicker } from "./tv-picker";

type Props = { stream: VideoStream; isLive: boolean };

/** The choice of a TV for the video of the page, wherever it was asked from. */
export function TvChooser({ stream, isLive }: Props) {
  const choosing = useTvCastStore((state) => state.choosing);
  const setChoosing = useTvCastStore((state) => state.setChoosing);
  const start = useTvCastStore((state) => state.start);
  const { data: tvs = [] } = useTvs(stream.id, choosing);

  // biome-ignore lint/correctness/useExhaustiveDependencies: another video is another choice
  useEffect(() => () => setChoosing(false), [stream.id, setChoosing]);

  if (!choosing) return null;

  function send(tv: RemoteTv) {
    setChoosing(false);
    const player = usePagePlayerStore.getState().player;
    const { cast } = useTvCastStore.getState();
    const here = player?.videoUrl === stream.id ? player.positionMs() : 0;
    const reached =
      cast?.videoUrl === stream.id && cast.showing ? castPosition(cast, Date.now()) : here;
    void start(stream.id, tv, tvStartPosition(reached, stream.duration, isLive));
  }

  return <TvPicker tvs={tvs} onChoose={send} onClose={() => setChoosing(false)} />;
}
