import type { ReactNode } from "react";
import { useCurrentSettings } from "../hooks/use-current-settings";
import { useMobile } from "../hooks/use-mobile";
import type { WatchAudioOnlyControls } from "../hooks/use-watch-audio-only-playback";
import { watchSecondaryPanelClassName } from "../lib/layout-preferences";
import { useLiveChatStore } from "../lib/live-chat-store";
import { detectProvider } from "../lib/provider";
import type { VideoStream } from "../types/stream";
import { LiveChatPanel } from "./live-chat-panel";
import { RelatedVideos } from "./related-videos";
import { getWatchSecondaryMetaContainerClass } from "./watch-layout-classes";
import { WatchMeta } from "./watch-meta";

type Props = {
  cinemaMode: boolean;
  stream: VideoStream;
  relatedStreams: VideoStream[];
  relatedPending: boolean;
  showComments: boolean;
  playlistPanel?: ReactNode;
  onSeekTimestamp: (seconds: number) => void;
  audioOnly: WatchAudioOnlyControls;
};

export function WatchSecondaryContent({
  cinemaMode,
  stream,
  relatedStreams,
  relatedPending,
  showComments,
  playlistPanel,
  onSeekTimestamp,
  audioOnly,
}: Props) {
  const { settings } = useCurrentSettings();
  const isMobile = useMobile();
  const liveChatOpen = useLiveChatStore((state) => state.open && state.videoId === stream.id);
  const chatEnded = useLiveChatStore((state) => state.endedVideoId === stream.id);
  const closeLiveChat = useLiveChatStore((state) => state.close);
  const streamIsLive =
    stream.streamType === "live_stream" || stream.streamType === "audio_live_stream";
  const showLiveChat = streamIsLive && detectProvider(stream.id) === "youtube" && liveChatOpen;
  const liveChat = showLiveChat ? (
    <LiveChatPanel
      videoUrl={stream.id}
      ended={chatEnded}
      onClose={closeLiveChat}
      className={
        isMobile
          ? "h-[62dvh] max-h-[62dvh] w-full"
          : "h-[calc(100dvh-8rem)] min-h-[24rem] max-h-[44rem] w-full"
      }
    />
  ) : null;
  const liveChatOverlay =
    isMobile && liveChat ? (
      <div className="fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-40 px-2 pb-2">
        {liveChat}
      </div>
    ) : null;
  const hasPlaylistPanel = Boolean(playlistPanel);
  const related =
    relatedPending || relatedStreams.length > 0 ? (
      <RelatedVideos
        streams={relatedStreams}
        isLoading={relatedStreams.length === 0}
        videoUrl={stream.id}
      />
    ) : null;
  const panelClassName = watchSecondaryPanelClassName(
    settings.relatedVideoSize,
    showLiveChat && !isMobile,
  );

  if (!cinemaMode) {
    if (!(hasPlaylistPanel || related || (liveChat && !isMobile))) return liveChatOverlay;

    return (
      <>
        <div className={panelClassName}>
          {!isMobile && liveChat}
          {playlistPanel}
          {related}
        </div>
        {liveChatOverlay}
      </>
    );
  }

  const hasSideContent = hasPlaylistPanel || related !== null || Boolean(liveChat && !isMobile);
  const metaContainerClassName = getWatchSecondaryMetaContainerClass(hasSideContent);

  return (
    <>
      <div className="watch-cinema-content mx-auto flex w-full max-w-[1700px] flex-col gap-6 px-4 lg:flex-row lg:items-start">
        <div className={metaContainerClassName}>
          <WatchMeta
            stream={stream}
            showComments={showComments}
            onSeekTimestamp={onSeekTimestamp}
            audioOnly={audioOnly}
          />
        </div>
        {hasSideContent && (
          <div className={panelClassName}>
            {!isMobile && liveChat}
            {playlistPanel}
            {related}
          </div>
        )}
      </div>
      {liveChatOverlay}
    </>
  );
}
