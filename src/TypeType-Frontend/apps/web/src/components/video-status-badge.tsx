import { liveStatus } from "../lib/live-status";
import { m } from "../paraglide/messages.js";
import type { VideoStream } from "../types/stream";

type Props = {
  stream: VideoStream;
  compact?: boolean;
};

export function VideoStatusBadge({ stream, compact = false }: Props) {
  const status = liveStatus(stream);
  if (!status) return null;
  return (
    <span
      className={`rounded px-1.5 py-0.5 font-semibold text-white ${
        status === "live" ? "bg-red-600" : "bg-black/80"
      } ${compact ? "text-[10px]" : "text-xs"}`}
    >
      {status === "live" ? m.ui_live() : m.ui_replay()}
    </span>
  );
}
