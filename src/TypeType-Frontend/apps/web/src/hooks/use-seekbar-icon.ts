import { useEffect } from "react";
import { applySeekbarIcon, seekbarIconSource } from "../lib/seekbar-icon";
import { useCurrentSettings } from "./use-current-settings";

export function useSeekbarIcon(): string | null {
  const { settings } = useCurrentSettings();
  const source = seekbarIconSource(settings.seekbarIcon, settings.seekbarIconUrl);
  useEffect(() => applySeekbarIcon(source), [source]);
  return source;
}
