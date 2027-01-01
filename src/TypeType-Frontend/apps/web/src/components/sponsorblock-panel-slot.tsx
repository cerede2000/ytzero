import { youtubeVideoId } from "../lib/watch-url";
import { useSponsorBlockEditorStore } from "../stores/sponsorblock-editor-store";
import type { VideoStream } from "../types/stream";
import { SponsorBlockPanel } from "./sponsorblock-panel";

export function SponsorBlockPanelSlot({ stream }: { stream: VideoStream }) {
  const open = useSponsorBlockEditorStore((state) => state.openFor === stream.id);
  const videoId = youtubeVideoId(stream.id);
  if (!open || !videoId) return null;
  return (
    <SponsorBlockPanel
      key={stream.id}
      videoUrl={stream.id}
      videoId={videoId}
      duration={stream.duration}
    />
  );
}
