import { useRef } from "react";
import { clampPlayerVolume, type PlayerVolumeState } from "../lib/player-volume-state";

// Vidstack sets its own volume once a video is ready, and that is full volume unless it is given one. The settings
// are read once per video: a later change of theirs must not move the sound of the video that is playing.
export function usePlayerStartVolume(
  source: unknown,
  settingsReady: boolean,
  volume: number,
  muted: boolean,
): PlayerVolumeState {
  const start = useRef<{ source: unknown; ready: boolean; state: PlayerVolumeState } | null>(null);
  const known = start.current;
  if (known && known.source === source && known.ready === settingsReady) return known.state;
  const state = { volume: clampPlayerVolume(volume), muted };
  start.current = { source, ready: settingsReady, state };
  return state;
}
