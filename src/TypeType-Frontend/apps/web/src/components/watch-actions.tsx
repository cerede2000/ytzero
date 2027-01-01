import { MessageCircle } from "lucide-react";
import { useRef, useState } from "react";
import { useAuth } from "../hooks/use-auth";
import { useCurrentSettings } from "../hooks/use-current-settings";
import { useInterfaceLocale } from "../hooks/use-interface-locale";
import { useShareUrl } from "../hooks/use-share-url";
import type { WatchAudioOnlyControls } from "../hooks/use-watch-audio-only-playback";
import { prepareAudioSpectrum } from "../lib/audio-spectrum";
import { useLiveChatStore } from "../lib/live-chat-store";
import { detectProvider, supportsBulletComments } from "../lib/provider";
import { toPublicWatchUrl } from "../lib/watch-url";
import { m } from "../paraglide/messages.js";
import type { VideoStream } from "../types/stream";
import { DanmakuControls } from "./danmaku-controls";
import { DownloadSheet } from "./download-sheet";
import { PlayOnTvAction } from "./play-on-tv-action";
import { PlaylistAddDropdown } from "./playlist-add-dropdown";
import { ReportBugModal } from "./report-bug-modal";
import { ShareSheet } from "./share-sheet";
import { SponsorBlockAction } from "./sponsorblock-action";
import { Toast } from "./toast";
import { WatchActionButton } from "./watch-action-button";
import { BugIcon, DownloadIcon, HeadphonesIcon, ListPlusIcon, ShareIcon } from "./watch-icons";
import { WatchMoreActions } from "./watch-more-actions";

type Props = {
  stream: VideoStream;
  audioOnly: WatchAudioOnlyControls;
};
export function WatchActions({ stream, audioOnly }: Props) {
  const { settings } = useCurrentSettings();
  const { locale } = useInterfaceLocale();
  const { copied, share } = useShareUrl();
  const [playlistOpen, setPlaylistOpen] = useState(false);
  const [downloadOpen, setDownloadOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [toastLabel, setToastLabel] = useState<string | null>(null);
  const saveAnchorRef = useRef<HTMLButtonElement>(null);
  const shareAnchorRef = useRef<HTMLButtonElement>(null);
  const { authReady, isAuthed } = useAuth();
  const isLive = stream.streamType === "live_stream" || stream.streamType === "audio_live_stream";
  const liveChatOpen = useLiveChatStore((state) => state.open && state.videoId === stream.id);
  const toggleLiveChat = useLiveChatStore((state) => state.toggle);
  const audioOnlyAvailable = !isLive;
  const audioOnlyDisabled = !authReady || audioOnly.loading;

  function handleSaved(label: string) {
    setToastLabel(label);
    setTimeout(() => setToastLabel(null), 2000);
  }

  function handleDownloadMock() {
    setDownloadOpen(true);
  }

  function handleAudioOnly() {
    if (!audioOnly.active) prepareAudioSpectrum();
    audioOnly.onToggle();
  }

  const showSave = true;
  const showReport = true;
  const showDanmaku = !settings.hideComments && supportsBulletComments(stream.id);

  return (
    <div className="flex items-center gap-1 flex-wrap">
      <WatchActionButton onClick={handleDownloadMock}>
        <DownloadIcon />
        <span className="typetype-adaptive-label">{m.watch_download({}, { locale })}</span>
      </WatchActionButton>
      {audioOnlyAvailable && (
        <WatchActionButton
          onClick={handleAudioOnly}
          disabled={audioOnlyDisabled}
          pressed={audioOnly.active}
          active={audioOnly.active}
        >
          <HeadphonesIcon />
          <span className="typetype-adaptive-label">
            {audioOnly.loading
              ? m.watch_audio_loading({}, { locale })
              : m.watch_audio_only({}, { locale })}
          </span>
        </WatchActionButton>
      )}
      {isLive && detectProvider(stream.id) === "youtube" && (
        <WatchActionButton
          onClick={() => toggleLiveChat(stream.id)}
          pressed={liveChatOpen}
          active={liveChatOpen}
        >
          <MessageCircle size={16} aria-hidden="true" />
          <span className="typetype-adaptive-label">{m.watch_live_chat({}, { locale })}</span>
        </WatchActionButton>
      )}
      <PlayOnTvAction videoUrl={stream.id} />
      <WatchActionButton buttonRef={shareAnchorRef} onClick={() => setShareOpen(true)}>
        <ShareIcon />
        <span className="typetype-adaptive-label">{m.watch_share({}, { locale })}</span>
      </WatchActionButton>
      <Toast message={copied ? m.watch_link_copied({}, { locale }) : toastLabel} />
      {shareOpen && (
        <ShareSheet
          anchorEl={shareAnchorRef.current}
          sourceUrl={stream.id}
          typetypeUrl={toPublicWatchUrl(stream.id, window.location.origin)}
          title={stream.title}
          onShare={(url, title) => void share(url, title)}
          onClose={() => setShareOpen(false)}
        />
      )}
      {showSave && (
        <button
          ref={saveAnchorRef}
          type="button"
          onClick={() => setPlaylistOpen((o) => !o)}
          disabled={!isAuthed}
          className={`typetype-adaptive-control inline-flex min-h-8 min-w-0 max-w-full flex-wrap items-center justify-center gap-2 rounded-lg px-3 py-1.5 text-center text-sm leading-tight transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
            playlistOpen
              ? "text-fg bg-surface-strong"
              : "text-fg-muted hover:text-fg hover:bg-surface-strong"
          }`}
        >
          <ListPlusIcon />
          <span className="typetype-adaptive-label">{m.watch_save({}, { locale })}</span>
        </button>
      )}
      <WatchMoreActions
        stream={stream}
        isAuthed={isAuthed}
        onSaved={handleSaved}
        className="typetype-adaptive-control inline-flex min-h-8 min-w-0 max-w-full flex-wrap items-center justify-center gap-2 rounded-lg px-3 py-1.5 text-center text-sm leading-tight text-fg-muted transition-colors hover:bg-surface-strong hover:text-fg"
      />
      {!isLive && <SponsorBlockAction videoUrl={stream.id} />}
      {showDanmaku && <DanmakuControls />}
      {showReport && isAuthed && (
        <WatchActionButton onClick={() => setReportOpen(true)}>
          <BugIcon />
          <span className="typetype-adaptive-label">{m.watch_report({}, { locale })}</span>
        </WatchActionButton>
      )}
      {playlistOpen && (
        <PlaylistAddDropdown
          stream={stream}
          anchorEl={saveAnchorRef.current}
          onClose={() => setPlaylistOpen(false)}
          onSaved={handleSaved}
        />
      )}
      {downloadOpen && (
        <DownloadSheet
          stream={stream}
          onClose={() => setDownloadOpen(false)}
          onDone={(message) => handleSaved(message)}
        />
      )}
      {reportOpen && <ReportBugModal videoUrl={stream.id} onClose={() => setReportOpen(false)} />}
    </div>
  );
}
