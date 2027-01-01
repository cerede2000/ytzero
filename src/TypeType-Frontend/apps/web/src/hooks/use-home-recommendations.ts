import { useInfiniteQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import type { RecommendationIntent } from "../lib/api-recommendations";
import { HOME_INTENT, homeRecommendationsQueryOptions } from "../lib/home-queries";
import { mapVideoItem } from "../lib/mappers";
import type { HomeRecommendationsResponse } from "../types/api";
import type { HomeRecommendationRow } from "../types/recommender";
import type { VideoStream } from "../types/stream";
import { useAuth } from "./use-auth";
import { useCurrentSettings } from "./use-current-settings";

const WAIT_MS = 10_000;

type Result = {
  streams: VideoStream[];
  rows: HomeRecommendationRow[];
  algorithm: string | null;
  isPreparing: boolean;
  serviceId: number;
  intent: RecommendationIntent;
  isLoading: boolean;
  isError: boolean;
  isFetchingNextPage: boolean;
  hasNextPage: boolean;
  fetchNextPage: () => void;
  pageCount: number;
};

function mergeRows(pages: HomeRecommendationsResponse[]): HomeRecommendationRow[] {
  const merged = new Map<string, HomeRecommendationRow>();
  for (const row of pages.flatMap((page) => page.rows ?? [])) {
    const known = merged.get(row.id);
    merged.set(
      row.id,
      known ? { ...known, videoUrls: [...known.videoUrls, ...row.videoUrls] } : row,
    );
  }
  return [...merged.values()];
}

export function useHomeRecommendations(): Result {
  const { authReady, isAuthed, me } = useAuth();
  const profileId = me?.id ?? null;
  const { settings } = useCurrentSettings();
  const query = useInfiniteQuery({
    ...homeRecommendationsQueryOptions(settings.defaultService, profileId),
    enabled: authReady && isAuthed && profileId !== null && !settings.hideHomeRecommendations,
    // Server serves the standard page while the algorithm builds its own, and says so: the
    // home page is asked again until the algorithm's page is there.
    refetchInterval: (state) => (state.state.data?.pages[0]?.preparing === true ? WAIT_MS : false),
  });

  const streams = useMemo(
    () => (query.data?.pages ?? []).flatMap((page) => page.items).map(mapVideoItem),
    [query.data],
  );

  const isPreparing = query.data?.pages[0]?.preparing === true;
  const rows = useMemo(() => mergeRows(query.data?.pages ?? []), [query.data]);

  return {
    streams,
    rows,
    algorithm: query.data?.pages[0]?.algorithm ?? null,
    isPreparing,
    serviceId: settings.defaultService,
    intent: HOME_INTENT,
    isLoading: query.isLoading,
    isError: query.isError,
    isFetchingNextPage: query.isFetchingNextPage,
    hasNextPage: query.hasNextPage,
    fetchNextPage: query.fetchNextPage,
    pageCount: query.data?.pages.length ?? 0,
  };
}
