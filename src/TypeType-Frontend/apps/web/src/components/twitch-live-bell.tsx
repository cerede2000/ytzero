import { Bell, BellOff } from "lucide-react";
import { useTwitchLiveNotifications } from "../hooks/use-twitch-live-notifications";
import { m } from "../paraglide/messages.js";

// The same switch as Settings > Notifications > Twitch channels, next to the button of a followed channel.
export function TwitchLiveBell({ login }: { login: string }) {
  const { linked, query, updateChannel } = useTwitchLiveNotifications();
  if (!linked || query.data?.enabled !== true) return null;
  const on = !query.data.mutedChannels.includes(login.toLowerCase());
  const label = on ? m.twitch_live_bell_off() : m.twitch_live_bell_on();
  const Icon = on ? Bell : BellOff;
  return (
    <button
      type="button"
      onClick={() => updateChannel.mutate({ login, enabled: !on })}
      aria-pressed={on}
      aria-label={label}
      title={label}
      className={`inline-flex size-8 items-center justify-center rounded-lg border border-border bg-surface-strong transition-colors hover:text-fg ${on ? "text-fg" : "text-fg-muted"}`}
    >
      <Icon className={`size-4 ${on ? "fill-current" : ""}`} aria-hidden="true" />
    </button>
  );
}
