import { Rabbit } from "lucide-react";
import { useCurrentSettings } from "../hooks/use-current-settings";
import { normalizeHoldPlaybackSpeed, playbackSpeedLabel } from "../lib/playback-speed";

export function PlayerFastForwardIndicator({ rate }: { rate?: number }) {
  const { settings } = useCurrentSettings();
  return (
    <div className="pointer-events-none absolute bottom-18 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 rounded-full bg-black/70 px-3.5 py-2 text-sm font-semibold text-white shadow-lg ring-1 ring-white/20 backdrop-blur-sm sm:bottom-24 sm:px-4 sm:text-base">
      <Rabbit className="player-rabbit-hop h-5 w-5" aria-hidden="true" />
      <span className="tabular-nums">
        {playbackSpeedLabel(rate ?? normalizeHoldPlaybackSpeed(settings.holdPlaybackSpeed))}
      </span>
    </div>
  );
}
