import type { VideoStream } from "../types/stream";
import { shortsRouteKey } from "./shorts-route";

// The Short an address leads to within a visit. When it is hidden since, its channel being blocked for instance, the
// next one that still shows takes its place.
export function resumedShort(
  visit: VideoStream[],
  shown: VideoStream[],
  target: string | undefined,
): string | undefined {
  if (!target) return undefined;
  const key = shortsRouteKey(target);
  const place = visit.findIndex((short) => shortsRouteKey(short.id) === key);
  if (place < 0) return undefined;
  const visible = new Set(shown.map((short) => short.id));
  const after = visit.slice(place).find((short) => visible.has(short.id));
  return (after ?? shown.at(-1))?.id;
}
