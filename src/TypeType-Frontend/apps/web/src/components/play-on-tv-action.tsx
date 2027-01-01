import { TvMinimalPlay } from "lucide-react";
import { useTvs } from "../hooks/use-tvs";
import { m } from "../paraglide/messages.js";
import { useTvCastStore } from "../stores/tv-cast-store";
import { WatchActionButton } from "./watch-action-button";

export function PlayOnTvAction({ videoUrl }: { videoUrl: string }) {
  const { data: tvs = [] } = useTvs(videoUrl, false);
  const choosing = useTvCastStore((state) => state.choosing);
  const setChoosing = useTvCastStore((state) => state.setChoosing);
  const casting = useTvCastStore((state) => state.cast?.videoUrl === videoUrl);
  if (tvs.length === 0 && !choosing && !casting) return null;

  return (
    <WatchActionButton onClick={() => setChoosing(true)} active={choosing || casting}>
      <TvMinimalPlay size={16} aria-hidden="true" />
      <span className="typetype-adaptive-label">{m.tv_play()}</span>
    </WatchActionButton>
  );
}
