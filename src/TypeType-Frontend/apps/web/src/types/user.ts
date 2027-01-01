export type PlayerEngine = "vidstack" | "videojs";

export type ServiceId = number;
export type SponsorBlockMode = "auto_skip" | "mark_only" | "disabled";
export type SponsorBlockCategoryAction = "auto_skip" | "mark_only" | "disabled";
export type AccessMode = "unrestricted" | "allow_list";
export type DeArrowTitleMode = "original" | "dearrow";
export type DeArrowThumbnailMode = "original" | "dearrow" | "random" | "dearrow_or_random";
export type DeArrowTrustMode = "accepted" | "locked";
type SponsorBlockCategoryActions = Record<string, SponsorBlockCategoryAction>;

export type HistoryItem = {
  id: string;
  url: string;
  title: string;
  thumbnail: string;
  channelName: string;
  channelUrl: string;
  channelAvatar?: string;
  uploaderVerified?: boolean;
  duration: number;
  progress: number;
  watchedAt: number;
  publishedAt?: number;
  viewCount?: number;
  hiddenFromContinue?: boolean;
};

export type HiddenVideoPlace = "continue" | "subscriptions";

export type SubscriptionItem = {
  channelUrl: string;
  name: string;
  avatarUrl: string;
  subscribedAt: number;
};

export type PlaylistVideoItem = {
  id: string;
  url: string;
  title: string;
  thumbnail: string;
  channelName?: string;
  channelUrl?: string;
  channelAvatar?: string;
  viewCount?: number;
  duration: number;
  position: number;
  addedAt?: number;
  publishedAt?: number;
  watchPosition: number;
  watched: boolean;
  progressUpdatedAt: number;
};

export type PlaylistItem = {
  id: string;
  name: string;
  description: string;
  videos?: PlaylistVideoItem[];
  videoCount?: number;
  createdAt: number;
};

export type FavoriteItem = {
  videoUrl: string;
  favoritedAt: number;
  title?: string;
  thumbnail?: string;
  duration?: number;
  channelName?: string;
  channelUrl?: string;
  channelAvatar?: string;
  viewCount?: number;
  publishedAt?: number;
};

export type WatchLaterItem = {
  url: string;
  title: string;
  thumbnail: string;
  duration: number;
  addedAt: number;
  channelName?: string;
  channelUrl?: string;
  channelAvatar?: string;
  viewCount?: number;
  publishedAt?: number;
};

export type ProgressItem = {
  videoUrl: string;
  position: number;
  updatedAt: number;
};

export type CaptionStyles = {
  fontFamily: string;
  fontSize: string;
  textColor: string;
  textOpacity: string;
  textShadow: string;
  textBg: string;
  textBgOpacity: string;
  displayBg: string;
  displayBgOpacity: string;
};

export type VideoGridColumns = 0 | 4 | 5 | 6 | 7;
export type RelatedVideoSize = "default" | "large";
export type SettingsItem = {
  defaultService: ServiceId;
  defaultLandingPage: string;
  defaultQuality: string;
  defaultPlaybackSpeed: number;
  holdPlaybackSpeed: number;
  autoplay: boolean;
  autoplayOnOpen: boolean;
  autoplayCountdownSeconds: number;
  skipPlaylistAutoplayScreen: boolean;
  hideUpcomingPlaylistVideos: boolean;
  ambientLight: boolean;
  ambientLightSpread: number;
  ambientLightBlur: number;
  ambientLightBrightness: number;
  ambientLightSubtle: boolean;
  shortsAutoAdvance: boolean;
  shortsLearning: boolean;
  audioOnlyPlayback: boolean;
  videoGridColumns: VideoGridColumns;
  relatedVideoSize: RelatedVideoSize;
  volume: number;
  muted: boolean;
  notificationPopupsEnabled: boolean;
  subtitlesEnabled: boolean;
  defaultSubtitleLanguage: string;
  defaultAudioLanguage: string;
  preferOriginalLanguage: boolean;
  enableHighQualityPlayback: boolean;
  sponsorBlockMode: SponsorBlockMode;
  sponsorBlockCategoryActions: SponsorBlockCategoryActions;
  sponsorBlockMinimumDuration: number;
  sponsorBlockShowCurrentSegment: boolean;
  sponsorBlockShowChapters: boolean;
  sponsorBlockShowFullVideoLabels: boolean;
  sponsorBlockManualSkipOnFullVideo: boolean;
  sponsorBlockSkipNonMusicOnlyOnMusicVideos: boolean;
  sponsorBlockMuteInsteadOfSkip: boolean;
  disableWatchHistory: boolean;
  deArrowEnabled: boolean;
  deArrowTitleMode: DeArrowTitleMode;
  deArrowThumbnailMode: DeArrowThumbnailMode;
  deArrowTrustMode: DeArrowTrustMode;
  hideContinueWatching: boolean;
  hideHomeRecommendations: boolean;
  hideRelatedVideos: boolean;
  hideEndScreens: boolean;
  hideComments: boolean;
  hideShorts: boolean;
  hideSubscriptionLiveStreams: boolean;
  hideSubscriptionUpcomingStreams: boolean;
  hideMembersOnlyContent: boolean;
  accessMode: AccessMode;
  captionStyles: CaptionStyles;
  seekbarIcon: SeekbarIcon;
  seekbarIconUrl: string;
  playerEngine: PlayerEngine;
  hideWatchedSubscriptionVideos: boolean;
  watchedThresholdPercent: number;
  miniPlayerEnabled: boolean;
  hideSearchShorts: boolean;
  hideAiLabeledVideos: boolean;
  hideMusicOnHome: boolean;
};

export type SeekbarIcon = "typetype" | "custom" | "none";

export type SearchHistoryItem = {
  id: string;
  term: string;
  searchedAt: number;
};

export type BlockedItem = {
  url: string;
  name?: string;
  thumbnailUrl?: string;
  blockedAt: number;
  global?: boolean;
};

export type BlockedKeywordItem = {
  keyword: string;
  blockedAt: number;
  global?: boolean;
};

export type AllowedChannelItem = {
  url: string;
  name: string | null;
  thumbnailUrl: string | null;
  allowedAt: number;
  global?: boolean;
};
