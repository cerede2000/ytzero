import { queryOptions, useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { fetchSettings } from "../lib/api-user";
import { EMPTY_CAPTION_STYLES } from "../lib/caption-styles";
import { readStoredLandingSettings, syncStoredLandingSettings } from "../lib/default-landing";
import { type ContentSnapshot, keepSameContent } from "../lib/same-content";
import { readSettingsCache, writeSettingsCache } from "../lib/settings-cache";
import { DEFAULT_SPONSORBLOCK_CATEGORY_ACTIONS } from "../lib/sponsorblock-settings";
import type { SettingsItem } from "../types/user";
import { useAuth } from "./use-auth";

const AUDIO_ONLY_STORAGE_KEY = "typetype-audio-only-playback";

export const DEFAULT_SETTINGS: SettingsItem = {
  defaultService: 0,
  defaultLandingPage: "home",
  defaultQuality: "auto",
  defaultPlaybackSpeed: 1,
  holdPlaybackSpeed: 2,
  autoplay: true,
  autoplayOnOpen: true,
  autoplayCountdownSeconds: 10,
  skipPlaylistAutoplayScreen: false,
  hideUpcomingPlaylistVideos: false,
  ambientLight: false,
  ambientLightSpread: 100,
  ambientLightBlur: 50,
  ambientLightBrightness: 100,
  ambientLightSubtle: false,
  shortsAutoAdvance: true,
  shortsLearning: true,
  audioOnlyPlayback: false,
  videoGridColumns: 0,
  relatedVideoSize: "default",
  volume: 1,
  muted: false,
  notificationPopupsEnabled: true,
  subtitlesEnabled: false,
  defaultSubtitleLanguage: "",
  defaultAudioLanguage: "",
  preferOriginalLanguage: true,
  enableHighQualityPlayback: true,
  sponsorBlockMode: "auto_skip",
  sponsorBlockCategoryActions: DEFAULT_SPONSORBLOCK_CATEGORY_ACTIONS,
  sponsorBlockMinimumDuration: 0,
  sponsorBlockShowCurrentSegment: true,
  sponsorBlockShowChapters: false,
  sponsorBlockShowFullVideoLabels: true,
  sponsorBlockManualSkipOnFullVideo: true,
  sponsorBlockSkipNonMusicOnlyOnMusicVideos: false,
  sponsorBlockMuteInsteadOfSkip: false,
  disableWatchHistory: false,
  deArrowEnabled: false,
  deArrowTitleMode: "dearrow",
  deArrowThumbnailMode: "dearrow_or_random",
  deArrowTrustMode: "accepted",
  hideContinueWatching: false,
  hideHomeRecommendations: false,
  hideRelatedVideos: false,
  hideEndScreens: false,
  hideComments: false,
  hideShorts: false,
  hideSubscriptionLiveStreams: false,
  hideSubscriptionUpcomingStreams: false,
  hideMembersOnlyContent: false,
  accessMode: "unrestricted",
  captionStyles: EMPTY_CAPTION_STYLES,
  seekbarIcon: "typetype",
  seekbarIconUrl: "",
  playerEngine: "videojs",
  hideWatchedSubscriptionVideos: false,
  watchedThresholdPercent: 0,
  miniPlayerEnabled: true,
  hideSearchShorts: true,
  hideAiLabeledVideos: false,
  hideMusicOnHome: false,
};

function readAudioOnlyPlayback(): boolean | null {
  const stored = localStorage.getItem(AUDIO_ONLY_STORAGE_KEY);
  if (stored === "true") return true;
  if (stored === "false") return false;
  return null;
}

export function writeAudioOnlyPlayback(value: boolean): void {
  localStorage.setItem(AUDIO_ONLY_STORAGE_KEY, String(value));
}

let lastRead: { stored: Partial<SettingsItem> | null; settings: SettingsItem } | null = null;

export function readCachedSettings(userId?: string | null): SettingsItem {
  const stored = readSettingsCache(userId);
  if (lastRead?.stored !== stored || !lastRead)
    lastRead = { stored, settings: { ...DEFAULT_SETTINGS, ...stored } };
  return lastRead.settings;
}

let lastStored: { settings: SettingsItem; userId?: string | null } | null = null;

export function writeCachedSettings(settings: SettingsItem, userId?: string | null): void {
  if (lastStored?.settings === settings && lastStored.userId === userId) return;
  lastStored = { settings, userId };
  writeSettingsCache(settings, userId);
  syncStoredLandingSettings(settings.defaultLandingPage, settings.hideHomeRecommendations, userId);
}

type SharedSettings = {
  data: SettingsItem | undefined;
  audioOnly: boolean | null;
  landing: ReturnType<typeof readStoredLandingSettings>;
  snapshot: ContentSnapshot<SettingsItem>;
};

const shared = new Map<string | null, SharedSettings>();

// One settings object for the whole page: every card and the player read it, and a fresh copy per reader made the
// watch page and the persistent player re-render each other until React gave up.
function sharedSettings(data: SettingsItem | undefined, userId: string | null): SettingsItem {
  const audioOnly = readAudioOnlyPlayback();
  const landing = readStoredLandingSettings(userId);
  const last = shared.get(userId);
  if (
    data &&
    last?.data === data &&
    last.audioOnly === audioOnly &&
    last.landing.defaultLandingPage === landing.defaultLandingPage &&
    last.landing.hideHomeRecommendations === landing.hideHomeRecommendations
  )
    return last.snapshot.value;
  const snapshot = keepSameContent(last?.snapshot ?? null, {
    ...DEFAULT_SETTINGS,
    ...(data ?? readSettingsCache(userId)),
    ...(audioOnly !== null ? { audioOnlyPlayback: audioOnly } : {}),
    ...landing,
  });
  shared.set(userId, { data, audioOnly, landing, snapshot });
  return snapshot.value;
}

export function settingsQueryOptions(userId: string | null) {
  return queryOptions({
    queryKey: ["settings", userId] as const,
    queryFn: async () => {
      const data = await fetchSettings();
      writeCachedSettings(data, userId);
      return data;
    },
    staleTime: 5 * 60 * 1000,
  });
}

export type CurrentSettingsOptions = {
  forceAnonymous?: boolean;
};

export function useCurrentSettings({ forceAnonymous = false }: CurrentSettingsOptions = {}) {
  const { authReady, isAuthed, me } = useAuth();
  const userId = me?.id ?? null;
  const query = useQuery({
    ...settingsQueryOptions(userId),
    enabled: authReady && isAuthed && !forceAnonymous,
    placeholderData: () => readCachedSettings(userId),
  });

  useEffect(() => {
    if (query.data && !query.isPlaceholderData) writeCachedSettings(query.data, userId);
  }, [query.data, query.isPlaceholderData, userId]);

  const settingsReady =
    forceAnonymous ||
    (authReady && !isAuthed) ||
    (query.isSuccess && !query.isPlaceholderData) ||
    query.isError;

  return { query, settings: sharedSettings(query.data, userId), settingsReady };
}
