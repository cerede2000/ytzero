import type { VideoItem } from "./api";

export type ShortPlayed = {
  url: string;
  title: string;
  channelUrl: string;
  duration: number;
  watched: number;
  notInterested?: boolean;
};

export type ShortsNextRequest = {
  service: number;
  limit: number;
  played: ShortPlayed[];
  earlier: ShortPlayed[];
  pending: string[];
};

export type ShortsNextResponse = {
  items: VideoItem[];
  hasMore: boolean;
  preparing: boolean;
  kept: boolean;
};
