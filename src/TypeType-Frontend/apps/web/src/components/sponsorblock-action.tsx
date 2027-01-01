import { ShieldCheck } from "lucide-react";
import { useAuth } from "../hooks/use-auth";
import { youtubeVideoId } from "../lib/watch-url";
import { m } from "../paraglide/messages.js";
import { useSponsorBlockEditorStore } from "../stores/sponsorblock-editor-store";
import { WatchActionButton } from "./watch-action-button";

export function SponsorBlockAction({ videoUrl }: { videoUrl: string }) {
  const { isAuthed, isGuest } = useAuth();
  const open = useSponsorBlockEditorStore((state) => state.openFor === videoUrl);
  const toggle = useSponsorBlockEditorStore((state) => state.toggle);
  if (!isAuthed || isGuest || !youtubeVideoId(videoUrl)) return null;
  return (
    <WatchActionButton onClick={() => toggle(videoUrl)} pressed={open} active={open}>
      <ShieldCheck size={16} aria-hidden="true" />
      <span className="typetype-adaptive-label">{m.ui_sponsorblock()}</span>
    </WatchActionButton>
  );
}
