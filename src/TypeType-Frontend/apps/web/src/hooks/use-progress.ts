import {
  type QueryClient,
  queryOptions,
  type UseQueryResult,
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useCallback, useMemo } from "react";
import { fetchProgress, fetchProgressBatch, updateProgress } from "../lib/api-collections";
import { debugConsole } from "../lib/debug-console";
import { updateHistoryProgress } from "../lib/history-progress-cache";
import {
  getBatchLocalProgress,
  getLocalProgress,
  progressCacheScope,
  saveLocalProgress,
} from "../lib/local-progress";
import {
  progressChunks,
  progressItemsByUrl,
  updateProgressItems,
  videoProgressUrl,
} from "../lib/video-progress";
import { reconcileProgressItem } from "../lib/watch-resume";
import { useAuthStore } from "../stores/auth-store";
import type { VideoStream } from "../types/stream";
import type { ProgressItem } from "../types/user";
import { useAuth } from "./use-auth";

type ProgressViewer = {
  authReady: boolean;
  isAuthed: boolean;
  userId: string | null | undefined;
};

// A position asked for at the click is still the right one when the watch page mounts a moment later.
const FRESH_PROGRESS_MS = 5_000;

export function progressQueryOptions(videoUrl: string, viewer: ProgressViewer) {
  const { authReady, isAuthed, userId } = viewer;
  const queryScope = progressCacheScope(userId);
  const localCacheAvailable = authReady && (!isAuthed || Boolean(userId));
  return queryOptions({
    queryKey: ["progress", videoUrl, queryScope],
    initialData: () => {
      if (!localCacheAvailable) return undefined;
      const cached = getLocalProgress(videoUrl, userId);
      if (cached && cached.position > 0) {
        debugConsole("progress.frame0_hit", {
          videoUrl,
          position: cached.position,
          updatedAt: cached.updatedAt,
        });
        return cached;
      }
      return undefined;
    },
    queryFn: async () => {
      const local = localCacheAvailable ? getLocalProgress(videoUrl, userId) : null;
      if (!isAuthed) {
        return local ?? { videoUrl, position: 0, updatedAt: 0 };
      }
      if (!userId || useAuthStore.getState().me?.id !== userId) {
        return { videoUrl, position: 0, updatedAt: 0 };
      }
      try {
        const server = await fetchProgress(videoUrl);
        if (useAuthStore.getState().me?.id !== userId) {
          return local ?? { videoUrl, position: 0, updatedAt: 0 };
        }
        const { chosen, shouldSyncServer, shouldSyncLocal } = reconcileProgressItem(local, server);
        if (shouldSyncServer) {
          void updateProgress(videoUrl, chosen.position, false).catch(() => {});
        }
        if (shouldSyncLocal) {
          saveLocalProgress(videoUrl, chosen.position, chosen.updatedAt, userId);
        }
        return chosen;
      } catch {
        return local ?? { videoUrl, position: 0, updatedAt: 0 };
      }
    },
    retry: false,
    staleTime: 0,
    refetchOnMount: (query) =>
      query.state.dataUpdateCount > 0 && Date.now() - query.state.dataUpdatedAt < FRESH_PROGRESS_MS
        ? false
        : "always",
    refetchOnReconnect: false,
    refetchOnWindowFocus: false,
    enabled: localCacheAvailable && videoUrl.length > 0,
  });
}

/** Whether the saved position is the one of this visit: fetched, by this reader or by another a moment ago. */
export function isProgressCurrent(query: Pick<UseQueryResult, "isFetched" | "isFetching">) {
  return query.isFetched && !query.isFetching;
}

/** Asks for the saved position before the watch page does: the player waits for it to start. */
export function prefetchProgress(queryClient: QueryClient, videoUrl: string): void {
  const { token, me } = useAuthStore.getState();
  if (!token || !me?.id) return;
  void queryClient.prefetchQuery(
    progressQueryOptions(videoUrl, { authReady: true, isAuthed: true, userId: me.id }),
  );
}

export function useProgress(videoUrl: string) {
  const { authReady, isAuthed, me } = useAuth();
  return useQuery(
    progressQueryOptions(videoUrl, { authReady, isAuthed, userId: isAuthed ? me?.id : null }),
  );
}

export type VideoProgress = {
  byUrl: Map<string, ProgressItem>;
  pending: ReadonlySet<string>;
};

async function loadProgressChunk(
  videoUrls: string[],
  isAuthed: boolean,
  userId: string | null | undefined,
  localCacheAvailable: boolean,
): Promise<ProgressItem[]> {
  const localMap = localCacheAvailable
    ? getBatchLocalProgress(videoUrls, userId)
    : new Map<string, ProgressItem>();
  if (!isAuthed) return Array.from(localMap.values());
  if (!userId || useAuthStore.getState().me?.id !== userId) {
    return Array.from(localMap.values());
  }
  try {
    const serverItems = await fetchProgressBatch(videoUrls);
    if (useAuthStore.getState().me?.id !== userId) {
      return Array.from(localMap.values());
    }
    const merged = new Map(localMap);
    for (const item of serverItems) {
      const loc = localMap.get(item.videoUrl);
      const { chosen, shouldSyncLocal } = reconcileProgressItem(loc, item);
      merged.set(item.videoUrl, chosen);
      if (shouldSyncLocal) {
        saveLocalProgress(item.videoUrl, chosen.position, chosen.updatedAt, userId);
      }
    }
    return Array.from(merged.values());
  } catch {
    return Array.from(localMap.values());
  }
}

export function useVideoProgress(streams: VideoStream[]): VideoProgress {
  const { authReady, isAuthed, me } = useAuth();
  const userId = isAuthed ? me?.id : null;
  const queryScope = progressCacheScope(userId);
  const localCacheAvailable = authReady && (!isAuthed || Boolean(userId));
  const chunks = useMemo(() => progressChunks(streams.map(videoProgressUrl)), [streams]);
  return useQueries({
    queries: chunks.map((videoUrls) => ({
      queryKey: ["progress-batch", queryScope, videoUrls],
      queryFn: () => loadProgressChunk(videoUrls, isAuthed, userId, localCacheAvailable),
      enabled: localCacheAvailable,
      staleTime: 30_000,
      refetchOnReconnect: true,
      refetchOnWindowFocus: false,
    })),
    combine: useCallback(
      (results: UseQueryResult<ProgressItem[]>[]) => combineProgress(chunks, results),
      [chunks],
    ),
  });
}

function combineProgress(
  chunks: string[][],
  results: UseQueryResult<ProgressItem[]>[],
): VideoProgress {
  const items: ProgressItem[] = [];
  const pending = new Set<string>();
  results.forEach((result, index) => {
    if (result.data) items.push(...result.data);
    else for (const videoUrl of chunks[index] ?? []) pending.add(videoUrl);
  });
  return { byUrl: progressItemsByUrl(items), pending };
}

export function useVideoProgressMap(streams: VideoStream[]): Map<string, ProgressItem> {
  return useVideoProgress(streams).byUrl;
}

export function useSaveProgress(videoUrl: string) {
  const { authReady, isAuthed, me } = useAuth();
  const userId = isAuthed ? me?.id : null;
  const queryScope = progressCacheScope(userId);
  const qc = useQueryClient();
  return useMutation({
    onMutate: async ({ position }) => {
      if (authReady && (!isAuthed || userId)) {
        saveLocalProgress(videoUrl, position, Date.now(), userId);
      }
      const next: ProgressItem = {
        videoUrl,
        position: Math.round(position),
        updatedAt: Date.now(),
      };
      qc.setQueryData(["progress", videoUrl, queryScope], next);
      qc.setQueriesData<ProgressItem[]>({ queryKey: ["progress-batch", queryScope] }, (items) =>
        updateProgressItems(items, next),
      );
      if (authReady && isAuthed) updateHistoryProgress(qc, videoUrl, position);
    },
    mutationFn: ({ position, keepalive }: { position: number; keepalive: boolean }) => {
      const auth = useAuthStore.getState();
      if (!authReady || (auth.me?.id ?? null) !== userId) return Promise.resolve();
      const token = auth.token;
      return token ? updateProgress(videoUrl, position, keepalive) : Promise.resolve();
    },
    onSuccess: (_, { position }) => {
      const auth = useAuthStore.getState();
      if (!authReady || !isAuthed || !userId || auth.me?.id !== userId || !auth.token) return;
      const next: ProgressItem = {
        videoUrl,
        position: Math.round(position),
        updatedAt: Date.now(),
      };
      qc.setQueryData(["progress", videoUrl, queryScope], next);
    },
  });
}
