import { TvMinimalPlay } from "lucide-react";
import { usePersistentWatchPlayerStore } from "../hooks/use-persistent-watch-player";
import { useTvs } from "../hooks/use-tvs";
import { m } from "../paraglide/messages.js";
import { useTvCastStore } from "../stores/tv-cast-store";

/** The way to a TV from the player bar, the only one left once the player covers the page. */
export function PlayerTvButton({
  className,
  iconClassName,
}: {
  className: string;
  iconClassName: string;
}) {
  const videoUrl = usePersistentWatchPlayerStore((state) => state.entry?.streamId ?? "");
  const { data: tvs = [] } = useTvs(videoUrl, false);
  const setChoosing = useTvCastStore((state) => state.setChoosing);
  if (!videoUrl || tvs.length === 0) return null;
  return (
    <button
      type="button"
      onClick={() => setChoosing(true)}
      aria-label={m.tv_play()}
      aria-haspopup="dialog"
      title={m.tv_play()}
      className={className}
    >
      <TvMinimalPlay className={iconClassName} aria-hidden="true" />
    </button>
  );
}
