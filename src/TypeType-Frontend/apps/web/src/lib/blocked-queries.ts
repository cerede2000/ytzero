import { queryOptions } from "@tanstack/react-query";
import { fetchBlockedChannels, fetchBlockedKeywords, fetchBlockedVideos } from "./api-collections";

const STALE_MS = 5 * 60 * 1000;

export function blockedQueries(owner: string) {
  return {
    channels: queryOptions({
      queryKey: ["blocked-channels", owner] as const,
      queryFn: fetchBlockedChannels,
      staleTime: STALE_MS,
    }),
    videos: queryOptions({
      queryKey: ["blocked-videos", owner] as const,
      queryFn: fetchBlockedVideos,
      staleTime: STALE_MS,
    }),
    keywords: queryOptions({
      queryKey: ["blocked-keywords", owner] as const,
      queryFn: fetchBlockedKeywords,
      staleTime: STALE_MS,
    }),
  };
}
