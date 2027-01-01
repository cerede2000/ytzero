import type { RecommenderCapability } from "../types/recommender";
import type { RssInstanceCapability } from "../types/rss";
import { ApiError, request } from "./api";
import { API_BASE as BASE } from "./env";

export type InstanceCapabilities = {
  version: string | null;
  guestAllowed: boolean;
  parentalControlsEnabled: boolean;
  rss: RssInstanceCapability;
  recommender: RecommenderCapability;
  twitch: { enabled: boolean };
  activeSessions: { enabled: boolean };
  returnYoutubeDislike: { enabled: boolean };
  aiLabels: { enabled: boolean };
  oidcEnabled: boolean;
  privacyNotice: string | null;
};

const RECOMMENDER_ABSENT: RecommenderCapability = {
  installed: false,
  enabled: false,
};

function isRecommenderCapability(value: unknown): value is RecommenderCapability {
  if (!value || typeof value !== "object") return false;
  const capability = value as Partial<RecommenderCapability>;
  return typeof capability.installed === "boolean" && typeof capability.enabled === "boolean";
}

const RSS_DISABLED: RssInstanceCapability = {
  enabled: false,
  maxFeedsPerUser: 0,
  maxItems: 0,
  minimumPollMinutes: 0,
  rateLimitPerMinute: 0,
};

function isRssCapability(value: unknown): value is RssInstanceCapability {
  if (!value || typeof value !== "object") return false;
  const rss = value as Partial<RssInstanceCapability>;
  return (
    typeof rss.enabled === "boolean" &&
    typeof rss.maxFeedsPerUser === "number" &&
    typeof rss.maxItems === "number" &&
    typeof rss.minimumPollMinutes === "number" &&
    typeof rss.rateLimitPerMinute === "number"
  );
}

function isEnabledCapability(value: unknown): boolean {
  return !!value && typeof value === "object" && (value as { enabled?: unknown }).enabled === true;
}

function isInstanceCapabilities(value: unknown): value is {
  version?: unknown;
  guestAllowed: boolean;
  parentalControlsEnabled?: unknown;
  rss?: unknown;
  recommender?: unknown;
  twitch?: unknown;
  activeSessions?: unknown;
  returnYoutubeDislike?: unknown;
  aiLabels?: unknown;
  oidcEnabled?: unknown;
  privacyNotice?: unknown;
} {
  return (
    !!value &&
    typeof value === "object" &&
    "guestAllowed" in value &&
    typeof value.guestAllowed === "boolean"
  );
}

export function normalizeInstanceCapabilities(value: unknown): InstanceCapabilities | null {
  if (!isInstanceCapabilities(value)) return null;
  return {
    ...value,
    version: typeof value.version === "string" ? value.version : null,
    parentalControlsEnabled:
      "parentalControlsEnabled" in value && typeof value.parentalControlsEnabled === "boolean"
        ? value.parentalControlsEnabled
        : false,
    rss: isRssCapability(value.rss) ? value.rss : RSS_DISABLED,
    recommender: isRecommenderCapability(value.recommender)
      ? { ...RECOMMENDER_ABSENT, ...value.recommender }
      : RECOMMENDER_ABSENT,
    twitch: { enabled: isEnabledCapability(value.twitch) },
    activeSessions: { enabled: isEnabledCapability(value.activeSessions) },
    returnYoutubeDislike: { enabled: isEnabledCapability(value.returnYoutubeDislike) },
    aiLabels: { enabled: isEnabledCapability(value.aiLabels) },
    oidcEnabled: value.oidcEnabled === true,
    privacyNotice: typeof value.privacyNotice === "string" ? value.privacyNotice : null,
  };
}

export async function fetchInstanceCapabilities(): Promise<InstanceCapabilities> {
  const payload = await request<unknown>(`${BASE}/instance`);
  const capabilities = normalizeInstanceCapabilities(payload);
  if (!capabilities) throw new ApiError("Invalid instance payload", 500);
  return capabilities;
}
