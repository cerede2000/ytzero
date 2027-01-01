import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "../hooks/use-auth";
import { useInstance } from "../hooks/use-instance";
import { useSettings } from "../hooks/use-settings";
import { useShortsFeed } from "../hooks/use-shorts-feed";
import { useShortsPrefetch } from "../hooks/use-shorts-prefetch";
import { useShortsRouteSync } from "../hooks/use-shorts-route-sync";
import { useShortsScroll } from "../hooks/use-shorts-scroll";
import { useVolumeSync } from "../hooks/use-volume-sync";
import { shortsRouteKey } from "../lib/shorts-route";
import { ShortsCommentsPanel } from "./shorts-comments-panel";
import { ShortsEmpty } from "./shorts-empty";
import { ShortsNavigation } from "./shorts-navigation";
import { ShortsSkeleton } from "./shorts-skeleton";
import { ShortsSlide } from "./shorts-slide";

// The next Shorts are asked for while this many are still ahead: late enough to follow what was just watched, early
// enough that the list never stops.
const AHEAD = 3;

type Props = {
  targetUrl?: string;
};

export function ShortsPlayerShell({ targetUrl }: Props) {
  const feed = useShortsFeed(targetUrl);
  return <ShortsStage key={feed.visit} feed={feed} address={targetUrl} />;
}

type StageProps = { feed: ReturnType<typeof useShortsFeed>; address?: string };

function ShortsStage({ feed, address }: StageProps) {
  const { shorts, target, more, left } = feed;
  const { authReady, isAuthed } = useAuth();
  const { isPending: instancePending } = useInstance();
  const { settings, update, settingsReady } = useSettings();
  const scroller = useRef<HTMLDivElement>(null);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const closeComments = useCallback(() => setCommentsOpen(false), []);
  const streamEnabled = authReady && !instancePending && (!isAuthed || settingsReady);
  const onVolumeChange = useVolumeSync(update.mutate, settings);

  const { index, leaving, moveBy, moveTo } = useShortsScroll({
    scroller,
    count: shorts.length,
  });
  const active = shorts[index];
  const low = shorts.length > 0 && index >= shorts.length - AHEAD;

  // biome-ignore lint/correctness/useExhaustiveDependencies: every Short passed near the end asks again
  useEffect(() => {
    if (low) more();
  }, [low, index, shorts.length, more]);

  useShortsPrefetch(
    shorts.map((item) => item.id),
    index,
    isAuthed,
    streamEnabled,
  );
  const settled = leaving === null;
  useShortsRouteSync({ address, targetUrl: target, shorts, index, settled, moveTo });

  if (!active) {
    if (feed.failed && !feed.loading) return <ShortsEmpty onRetry={more} />;
    return feed.ended ? <ShortsEmpty /> : <ShortsSkeleton />;
  }

  return (
    <section className="shorts-viewport">
      <div className="shorts-stage">
        <div ref={scroller} className="shorts-list">
          {shorts.map((short, position) => (
            <div key={shortsRouteKey(short.id)} data-shorts-slide="" className="shorts-slide">
              {((position >= index - 1 && position <= index + 2) || position === leaving) && (
                <ShortsSlide
                  short={short}
                  active={position === index}
                  mounted={position === index || position === leaving}
                  streamEnabled={streamEnabled}
                  authenticated={isAuthed}
                  settings={settings}
                  settingsReady={settingsReady}
                  commentsOpen={commentsOpen}
                  onToggleComments={
                    settings.hideComments ? undefined : () => setCommentsOpen((open) => !open)
                  }
                  refused={feed.refused.has(short.id)}
                  onToggleRefused={() => feed.toggleRefused(short.id)}
                  onLeft={left}
                  onNext={() => moveBy(1)}
                  onVolumeChange={onVolumeChange}
                />
              )}
            </div>
          ))}
        </div>
        <ShortsNavigation
          onPrev={() => moveBy(-1)}
          onNext={() => moveBy(1)}
          hasPrev={index > 0}
          hasNext={index < shorts.length - 1}
        />
      </div>
      {!settings.hideComments && (
        <ShortsCommentsPanel
          videoUrl={settled ? active.id : null}
          open={commentsOpen}
          onClose={closeComments}
        />
      )}
    </section>
  );
}
