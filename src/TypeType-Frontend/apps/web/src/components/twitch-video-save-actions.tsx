import { useRef, useState } from "react";
import { useAuth } from "../hooks/use-auth";
import { twitchVideoStream } from "../lib/twitch-saved-video";
import { m } from "../paraglide/messages.js";
import type { TwitchVideo } from "../types/twitch";
import { PlaylistAddDropdown } from "./playlist-add-dropdown";
import { Toast } from "./toast";
import { WatchActionButton } from "./watch-action-button";
import { ListPlusIcon } from "./watch-icons";
import { WatchLikeDislike } from "./watch-like-dislike";

export function TwitchVideoSaveActions({ video }: { video: TwitchVideo }) {
  const stream = twitchVideoStream(video);
  const { isAuthed } = useAuth();
  const [playlistOpen, setPlaylistOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const saveRef = useRef<HTMLButtonElement>(null);

  function saved(label: string) {
    setToast(label);
    setTimeout(() => setToast(null), 2000);
  }

  if (!isAuthed) return null;
  return (
    <div className="flex items-center gap-1">
      <Toast message={toast} />
      <WatchLikeDislike stream={{ id: stream.id }} />
      <WatchActionButton
        buttonRef={saveRef}
        onClick={() => setPlaylistOpen((open) => !open)}
        pressed={playlistOpen}
        active={playlistOpen}
      >
        <ListPlusIcon />
        <span className="typetype-adaptive-label">{m.watch_save()}</span>
      </WatchActionButton>
      {playlistOpen && (
        <PlaylistAddDropdown
          stream={stream}
          anchorEl={saveRef.current}
          onClose={() => setPlaylistOpen(false)}
          onSaved={saved}
        />
      )}
    </div>
  );
}
