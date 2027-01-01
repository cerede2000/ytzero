import { infiniteQueryOptions } from "@tanstack/react-query";
import { fetchHomeRecommendations, type RecommendationIntent } from "./api-recommendations";
import { fetchHistory } from "./api-user";
import { profileScopedQueryKey } from "./profile-scoped-query-key";

const RECOMMENDATIONS_PAGE = 30;
const HISTORY_PAGE = 40;
export const HOME_INTENT: RecommendationIntent = "auto";

export function homeRecommendationsQueryOptions(service: number, profileId: string | null) {
  return infiniteQueryOptions({
    queryKey: profileScopedQueryKey(
      ["home-recommendations", "v2", service, HOME_INTENT],
      profileId,
    ),
    queryFn: ({ pageParam }) =>
      fetchHomeRecommendations(service, RECOMMENDATIONS_PAGE, pageParam, HOME_INTENT),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => (last.hasMore ? (last.nextCursor ?? undefined) : undefined),
    staleTime: 90 * 1000,
  });
}

export function historyQueryOptions(search: string) {
  return infiniteQueryOptions({
    queryKey: ["history", search],
    queryFn: ({ pageParam }) =>
      fetchHistory({ q: search || undefined, limit: HISTORY_PAGE, offset: pageParam }),
    getNextPageParam: (lastPage, pages) => {
      const fetched = pages.reduce((sum, page) => sum + page.items.length, 0);
      return fetched < lastPage.total ? fetched : undefined;
    },
    initialPageParam: 0,
    staleTime: 30 * 1000,
    gcTime: 10 * 60 * 1000,
    refetchOnWindowFocus: false,
  });
}
