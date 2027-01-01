import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import {
  type FeedWait,
  feedWait,
  subscriptionFeedProgressQueryOptions,
  waitingTvChannels,
} from "../lib/subscription-feed-wait";
import { m } from "../paraglide/messages.js";
import type { SubscriptionItem } from "../types/user";
import { VideoGridSkeleton } from "./video-grid-skeleton";
import { WaitingTv } from "./waiting-tv";

/** Grey cards for a short wait, the TV for a long one. The server goes on reading when the user leaves the page. */
export function SubscriptionFeedWaiting({
  waiting,
  subscriptions,
}: {
  waiting: boolean;
  subscriptions: SubscriptionItem[];
}) {
  const { data: progress } = useQuery(subscriptionFeedProgressQueryOptions());
  const wait = useMemo(() => (waiting ? feedWait(progress) : null), [waiting, progress]);
  const [last, setLast] = useState<FeedWait | null>(null);
  useEffect(() => {
    if (wait) setLast(wait);
  }, [wait]);
  const channels = useMemo(() => waitingTvChannels(subscriptions), [subscriptions]);
  const shown = wait ?? last;
  const leaving = !waiting && last !== null;

  return (
    <div className={waiting ? "relative" : "relative -mb-5 h-0"}>
      {waiting && (
        <div
          className={
            shown
              ? "opacity-30 [mask-image:linear-gradient(#000,transparent_85%)] *:*:animate-none"
              : undefined
          }
        >
          <VideoGridSkeleton idPrefix="subscriptions" />
        </div>
      )}
      {shown && (waiting || leaving) && (
        <div
          role="status"
          onAnimationEnd={(event) => {
            if (leaving && event.target === event.currentTarget) setLast(null);
          }}
          className={`pointer-events-none absolute inset-x-0 top-0 z-10 flex flex-col items-center px-4 pt-6 text-center ${leaving ? "waiting-tv-leaving" : "waiting-tv-entering"}`}
        >
          <WaitingTv channels={channels} noSignal={shown.held} />
          <p className="mt-1.5 text-balance text-xl font-semibold text-fg">
            {shown.held
              ? m.subscriptions_wait_refused_title()
              : m.subscriptions_wait_title({ count: shown.channels })}
          </p>
          <p className="mt-1 max-w-[46ch] text-fg-muted">
            {shown.held
              ? m.subscriptions_wait_refused()
              : shown.seconds > 5
                ? m.subscriptions_wait_seconds({ seconds: shown.seconds })
                : m.subscriptions_wait_almost()}
          </p>
        </div>
      )}
    </div>
  );
}
