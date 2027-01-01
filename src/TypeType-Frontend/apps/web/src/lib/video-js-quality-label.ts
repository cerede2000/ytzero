import type { MediaVideoRendition } from "@videojs/react";
import { useSabrQualityStore } from "../stores/sabr-quality-store";

// YouTube names a quality by its tier: the 1080p of a wide video is only 960 pixels high.
export function renditionLabel(rendition: MediaVideoRendition): string {
  const { options } = useSabrQualityStore.getState();
  const named = options.find((option) => String(option.itag) === rendition.id);
  return named?.label ?? `${rendition.height ?? rendition.width}p`;
}
