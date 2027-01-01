import type { PublicPlaylistInfo } from "./playlist";
import type { HomeRecommendationRow } from "./recommender";
import type { StreamCollectionItem } from "./stream-collection";
import type {
  AudioStreamItem,
  PreviewFrameItem,
  SponsorBlockSegmentItem,
  StreamSegmentItem,
  SubtitleItem,
  VideoStreamItem,
} from "./stream-items";
import type { StreamPartItem } from "./stream-parts";

export type {
  AudioStreamItem,
  PreviewFrameItem,
  SponsorBlockSegmentItem,
  StreamSegmentItem,
  SubtitleItem,
  VideoStreamItem,
};

export type VideoItem = {
  id: string;
  title: string;
  url: string;
  thumbnailUrl: string;
  uploaderName: string;
  uploaderUrl: string;
  uploaderAvatarUrl: string;
  uploaderVerified: boolean;
  duration: number;
  viewCount: number;
  publishedAt?: number | null;
  uploadDate: string;
  uploaded: number;
  streamType: string;
  isLive: boolean;
  isPostLive: boolean;
  isLiveContent: boolean;
  requiresMembership: boolean;
  isShortFormContent: boolean;
  shortDescription: string | null;
};

export type StreamResponse = {
  id: string;
  title: string;
  uploaderName: string;
  uploaderUrl: string;
  uploaderAvatarUrl: string;
  thumbnailUrl: string;
  description: string;
  duration: number;
  viewCount: number;
  likeCount: number;
  dislikeCount: number;
  publishedAt?: number | null;
  uploadDate: string;
  uploaded: number;
  uploaderSubscriberCount: number;
  uploaderVerified: boolean;
  category: string;
  license: string;
  visibility: string;
  tags: string[];
  streamType: string;
  isLive: boolean;
  isPostLive: boolean;
  isLiveContent: boolean;
  hasLiveManifest: boolean;
  isShortFormContent: boolean;
  requiresMembership: boolean;
  startPosition: number;
  streamSegments: StreamSegmentItem[];
  hlsUrl: string;
  dashMpdUrl: string;
  originalAudioTrackId: string | null;
  preferredDefaultAudioTrackId: string | null;
  videoStreams: VideoStreamItem[];
  audioStreams: AudioStreamItem[];
  videoOnlyStreams: VideoStreamItem[];
  sponsorBlockSegments: SponsorBlockSegmentItem[];
  sponsorBlockAvailable?: boolean;
  subtitles: SubtitleItem[];
  previewFrames: PreviewFrameItem[];
  relatedStreams: VideoItem[];
  collections?: StreamCollectionItem[];
  parts?: StreamPartItem[];
  endScreenElements?: EndScreenItem[];
};

export type EndScreenItem = {
  id: string;
  type: "video" | "playlist" | "channel" | "website";
  title: string;
  url: string;
  thumbnailUrl: string;
  startMs: number;
  endMs: number;
  left: number;
  top: number;
  width: number;
  aspectRatio: number;
};

export type ChannelResultItem = {
  id: string;
  name: string;
  url: string;
  thumbnailUrl: string;
  description: string;
  subscriberCount: number;
  streamCount: number;
  isVerified: boolean;
  verification?: ChannelVerification | null;
};

export type SearchPageResponse = {
  items: VideoItem[];
  channels: ChannelResultItem[];
  playlists: PublicPlaylistInfo[];
  nextpage: string | null;
  searchSuggestion: string | null;
  isCorrectedSearch: boolean;
};

export type SearchFilterOption = {
  value: string;
  label: string;
  isDefault?: boolean;
};

export type SearchFilterGroup = {
  key: string;
  label: string;
  multiSelect: boolean;
  options: SearchFilterOption[];
};

export type SearchFiltersResponse = {
  contentFilters: SearchFilterOption[];
  sortFilters: SearchFilterOption[];
  filterGroups?: SearchFilterGroup[];
};

export type HomeRecommendationsResponse = {
  items: VideoItem[];
  nextCursor: string | null;
  hasMore: boolean;
  algorithm?: string | null;
  rows?: HomeRecommendationRow[] | null;
  preparing?: boolean | null;
};

export type SubscriptionFeedProgress = {
  channels: number;
  left: number;
  elapsedMs: number;
  remainingMs: number;
  held: boolean;
};

export type SubscriptionFeedPage = {
  videos: VideoItem[];
  nextpage: string | null;
  generation?: number | null;
  generatedAt?: number | null;
  refreshing?: boolean;
};

export type CommentItem = {
  id: string;
  text: string;
  author: string;
  authorUrl: string;
  authorAvatarUrl: string;
  likeCount: number;
  textualLikeCount: string;
  publishedTime: string;
  publishedAt?: number | null;
  isHeartedByUploader: boolean;
  isPinned: boolean;
  uploaderVerified: boolean;
  replyCount: number;
  repliesPage: string | null;
  image?: CommentImage | null;
  voiceReply?: CommentVoiceReply | null;
};

export type CommentImage = {
  url: string | null;
  animated: boolean;
  unavailableText?: string | null;
};

export type CommentVoiceReply = {
  url: string;
  durationMs: number;
  transcript: string;
  playable: boolean;
  unavailableText?: string | null;
};

export type CommentsPageResponse = {
  comments: CommentItem[];
  nextpage: string | null;
  commentsDisabled: boolean;
};

export type CommentSearchResponse = {
  comments: CommentItem[];
  nextpage: string | null;
  scannedPages: number;
  commentsDisabled: boolean;
};

export type BulletCommentItem = {
  text: string;
  argbColor: number;
  position: "REGULAR" | "TOP" | "BOTTOM" | "SUPERCHAT";
  relativeFontSize: number;
  durationMs: number;
  isLive: boolean;
};

export type BulletCommentsPageResponse = {
  comments: BulletCommentItem[];
  nextpage: string | null;
};

export type ChannelVerification = "personal" | "organization";

export type ChannelResponse = {
  name: string;
  description: string;
  avatarUrl: string;
  bannerUrl: string;
  subscriberCount: number;
  isVerified: boolean;
  videos: VideoItem[];
  nextpage: string | null;
  verification?: ChannelVerification | null;
  hasCourses?: boolean;
  focusArchiveDays?: number | null;
  focusBlocked?: boolean;
  focusStudyUnlockAt?: number | null;
  focusBlockCode?: string | null;
};

export type PodcastItem = {
  id: string;
  title: string;
  url: string;
  thumbnailUrl: string;
  uploaderName: string;
  streamCount: number;
  playlistType: string;
};

export type PodcastPageResponse = {
  channelName: string;
  channelUrl: string;
  podcasts: PodcastItem[];
  episodes: VideoItem[];
  nextpage: string | null;
};

export type PodcastEpisodesResponse = {
  podcast: PodcastItem;
  episodes: VideoItem[];
  nextpage: string | null;
};

export type SubscriptionFeedOrder = "newest" | "oldest";
