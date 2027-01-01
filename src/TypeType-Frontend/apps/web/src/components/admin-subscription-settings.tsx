import { m } from "../paraglide/messages.js";
import type { AdminSettings } from "../types/admin";
import { ADMIN_SECTION, AdminSelectRow, SectionTitle } from "./admin-setting-controls";

const DEFAULT_VIDEOS = 30;
const CHOICES = [DEFAULT_VIDEOS, 60, 90, 150, 300];

type Props = {
  value: number;
  patch: <Key extends keyof AdminSettings>(key: Key, value: AdminSettings[Key]) => void;
};

export function AdminSubscriptionSettings({ value, patch }: Props) {
  const choices = CHOICES.includes(value) ? CHOICES : [...CHOICES, value].sort((a, b) => a - b);
  return (
    <section>
      <SectionTitle
        title={m.admin_subscriptions_label()}
        description={m.admin_subscriptions_description()}
      />
      <div className={ADMIN_SECTION}>
        <AdminSelectRow
          label={m.admin_videos_per_channel_label()}
          description={m.admin_videos_per_channel_description()}
          value={String(value)}
          options={choices.map((count) => ({
            value: String(count),
            label:
              count === DEFAULT_VIDEOS
                ? m.admin_videos_per_channel_default({ count })
                : m.admin_videos_per_channel_count({ count }),
          }))}
          onChange={(next) => patch("subscriptionVideosPerChannel", Number(next))}
        />
      </div>
    </section>
  );
}
