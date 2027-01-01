import { Eye } from "lucide-react";
import { useEffect, useState } from "react";
import { useInstance } from "../hooks/use-instance";
import { useInterfaceLocale } from "../hooks/use-interface-locale";
import { useSubscriptions } from "../hooks/use-subscriptions";
import { formatPublishedDate, formatSubscribers, formatViews } from "../lib/format";
import { m } from "../paraglide/messages.js";
import type { VideoStream } from "../types/stream";
import { AllowChannelButton } from "./allow-channel-button";
import { ChannelAvatar } from "./channel-avatar";
import { ChannelRouteLink } from "./channel-route-link";
import { Toast } from "./toast";
import { VideoStatusBadge } from "./video-status-badge";
import { VerifiedBadgeIcon } from "./watch-icons";
import { WatchLikeDislike } from "./watch-like-dislike";

type Props = {
  stream: VideoStream;
};

export function WatchInfo({ stream }: Props) {
  const { locale } = useInterfaceLocale();
  const instance = useInstance();
  const { add, remove, isSubscribed } = useSubscriptions();
  const subscribed = stream.channelUrl ? isSubscribed(stream.channelUrl) : false;
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const publishedText = formatPublishedDate(stream.publishedAt, undefined, locale);

  useEffect(() => {
    if (!toastMsg) return;
    const t = setTimeout(() => setToastMsg(null), 2000);
    return () => clearTimeout(t);
  }, [toastMsg]);

  async function handleSubscribe() {
    if (!stream.channelUrl) return;
    try {
      if (subscribed) {
        await remove.mutateAsync(stream.channelUrl);
        setToastMsg(`${m.watch_unsubscribed_from({}, { locale })} ${stream.channelName}`);
      } else {
        await add.mutateAsync({
          channelUrl: stream.channelUrl,
          name: stream.channelName,
          avatarUrl: stream.channelAvatar,
        });
        setToastMsg(`${m.watch_subscribed_to({}, { locale })} ${stream.channelName}`);
      }
    } catch {
      setToastMsg(m.watch_subscription_failed({}, { locale }));
    }
  }

  const channelMeta = (
    <div className="flex flex-col min-w-0">
      <p className="text-base font-medium text-fg truncate flex items-center gap-1">
        {stream.channelName}
        {stream.uploaderVerified && <VerifiedBadgeIcon />}
      </p>
      <p className="text-sm text-fg-soft">
        {formatSubscribers(stream.uploaderSubscriberCount)}
        {publishedText && ` · ${publishedText}`}
      </p>
    </div>
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
        <h1 className="typetype-adaptive-label min-w-0 flex-1 text-lg font-semibold leading-snug text-fg">
          {stream.title}
        </h1>
        <span className="mt-0.5 flex flex-shrink-0 items-center gap-1.5 text-base text-fg-muted">
          <VideoStatusBadge stream={stream} />
          <Eye className="size-4" aria-hidden="true" />
          {formatViews(stream.views)}
        </span>
      </div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
        <div className="flex items-center gap-3 min-w-0">
          {stream.channelUrl ? (
            <ChannelRouteLink
              url={stream.channelUrl}
              className="flex items-center gap-3 min-w-0 group"
            >
              <ChannelAvatar
                src={stream.channelAvatar}
                name={stream.channelName}
                className="w-10 h-10"
                priority
              />
              <div className="flex flex-col min-w-0">
                <p className="text-base font-medium text-fg truncate group-hover:underline flex items-center gap-1">
                  {stream.channelName}
                  {stream.uploaderVerified && <VerifiedBadgeIcon />}
                </p>
                <p className="text-sm text-fg-soft">
                  {formatSubscribers(stream.uploaderSubscriberCount)}
                  {publishedText && ` · ${publishedText}`}
                </p>
              </div>
            </ChannelRouteLink>
          ) : (
            <div className="flex items-center gap-3 min-w-0">
              <ChannelAvatar
                src={stream.channelAvatar}
                name={stream.channelName}
                className="w-10 h-10"
                priority
              />
              {channelMeta}
            </div>
          )}
        </div>
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-3 sm:justify-start">
          <WatchLikeDislike stream={stream} />
          {stream.channelUrl && (
            <>
              {instance.data?.parentalControlsEnabled === true && (
                <AllowChannelButton
                  url={stream.channelUrl}
                  name={stream.channelName}
                  thumbnailUrl={stream.rawChannelAvatar}
                  compact
                />
              )}
              <button
                type="button"
                onClick={handleSubscribe}
                disabled={add.isPending || remove.isPending}
                aria-pressed={subscribed}
                className={`typetype-adaptive-control inline-flex min-h-8 max-w-full flex-wrap items-center justify-center px-4 py-1.5 text-center text-sm font-medium leading-tight rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-950 focus-visible:ring-border disabled:opacity-50 disabled:cursor-not-allowed ${
                  subscribed
                    ? "ring-1 ring-border-strong bg-surface-strong text-fg hover:bg-surface-soft"
                    : "bg-fg text-app hover:bg-fg-strong"
                }`}
              >
                <span className="typetype-adaptive-label">
                  {subscribed
                    ? m.watch_subscribed({}, { locale })
                    : m.watch_subscribe({}, { locale })}
                </span>
              </button>
            </>
          )}
        </div>
      </div>
      <div className="h-px bg-surface-strong" />
      <Toast message={toastMsg} />
    </div>
  );
}
