import { useEffect, useState } from "react";
import { useAuth } from "../hooks/use-auth";
import { useSubscriptions } from "../hooks/use-subscriptions";
import { m } from "../paraglide/messages.js";
import type { VideoStream } from "../types/stream";
import { ChannelAvatar } from "./channel-avatar";
import { ChannelRouteLink } from "./channel-route-link";
import { Toast } from "./toast";

type Props = { stream: VideoStream };

export function ShortsInfoOverlay({ stream }: Props) {
  const { isAuthed } = useAuth();
  const { add, remove, isSubscribed } = useSubscriptions();
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  const subscribed = stream.channelUrl ? isSubscribed(stream.channelUrl) : false;

  useEffect(() => {
    if (!toastMsg) return;
    const timer = setTimeout(() => setToastMsg(null), 2000);
    return () => clearTimeout(timer);
  }, [toastMsg]);

  async function handleSubscribe() {
    if (!stream.channelUrl) return;
    if (!isAuthed) {
      const redirect = `${window.location.pathname}${window.location.search}`;
      window.location.assign(`/login?redirect=${encodeURIComponent(redirect)}`);
      return;
    }
    try {
      if (subscribed) {
        await remove.mutateAsync(stream.channelUrl);
        setToastMsg(m.ui_unsubscribed_from({ name: stream.channelName }));
        return;
      }
      await add.mutateAsync({
        channelUrl: stream.channelUrl,
        name: stream.channelName,
        avatarUrl: stream.channelAvatar,
      });
      setToastMsg(m.ui_subscribed_to({ name: stream.channelName }));
    } catch {
      setToastMsg(m.watch_subscription_failed());
    }
  }

  return (
    <div className="shorts-info dark-surface">
      <div className="flex min-w-0 items-center gap-2.5">
        <ChannelLink url={stream.channelUrl}>
          <ChannelAvatar src={stream.channelAvatar} name={stream.channelName} className="size-9" />
        </ChannelLink>
        <ChannelLink url={stream.channelUrl}>
          <span className="block truncate font-semibold text-sm text-white">
            {stream.channelName}
          </span>
        </ChannelLink>
        {stream.channelUrl && (
          <button
            type="button"
            onClick={handleSubscribe}
            disabled={add.isPending || remove.isPending}
            aria-pressed={subscribed}
            className={`h-8 shrink-0 rounded-full px-3.5 font-semibold text-xs transition-colors disabled:opacity-60 ${
              subscribed
                ? "bg-white/20 text-white hover:bg-white/30"
                : "bg-white text-black hover:bg-white/85"
            }`}
          >
            {subscribed ? m.watch_subscribed() : m.watch_subscribe()}
          </button>
        )}
      </div>
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded((open) => !open)}
        className={`mt-2.5 block w-full text-left text-sm text-white leading-5 ${
          expanded ? "max-h-40 overflow-y-auto" : "line-clamp-2"
        }`}
      >
        {stream.title}
      </button>
      <Toast message={toastMsg} />
    </div>
  );
}

type ChannelLinkProps = {
  url?: string;
  children: React.ReactNode;
};

function ChannelLink({ url, children }: ChannelLinkProps) {
  if (!url) return <>{children}</>;
  return (
    <ChannelRouteLink url={url} className="min-w-0 transition-opacity hover:opacity-80">
      {children}
    </ChannelRouteLink>
  );
}
