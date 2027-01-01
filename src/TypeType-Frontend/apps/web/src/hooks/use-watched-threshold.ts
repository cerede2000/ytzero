import { useCurrentSettings } from "./use-current-settings";

export function useWatchedThreshold(): number {
  return useCurrentSettings().settings.watchedThresholdPercent;
}
