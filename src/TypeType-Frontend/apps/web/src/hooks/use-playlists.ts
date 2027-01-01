import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError } from "../lib/api";
import {
  addVideoToPlaylist,
  createPlaylist,
  deletePlaylist,
  fetchPlaylist,
  fetchPlaylists,
  removeVideoFromPlaylist,
  reorderPlaylist,
  updatePlaylist,
} from "../lib/api-playlists";
import {
  holdPlaylist,
  PLAYLISTS_KEY as KEY,
  pendingVideo,
  refreshPlaylist,
  reorderByUrl,
  updateDetail,
} from "../lib/playlist-cache";
import type { PlaylistItem, PlaylistVideoItem } from "../types/user";
import { useAuth } from "./use-auth";

type RenamePayload = { id: string; name: string; description?: string };

type AddVideoPayload = {
  playlistId: string;
  video: Pick<
    PlaylistVideoItem,
    | "url"
    | "title"
    | "thumbnail"
    | "channelName"
    | "channelUrl"
    | "channelAvatar"
    | "viewCount"
    | "duration"
  >;
};

type RemoveVideoPayload = {
  playlistId: string;
  videoUrl: string;
};

/**
 * Whether a video is in each playlist, from the playlists' full video lists. `undefined` while a
 * list is still loading: callers should not let the user toggle until it is known.
 */
export function usePlaylistMembership(playlistIds: string[], enabled: boolean) {
  const results = useQueries({
    queries: playlistIds.map((id) => ({
      queryKey: [...KEY, id],
      queryFn: () => fetchPlaylist(id),
      enabled,
      staleTime: 30_000,
    })),
  });

  return (playlistId: string, videoUrl: string): boolean | undefined => {
    const i = playlistIds.indexOf(playlistId);
    const data = i >= 0 ? results[i]?.data : undefined;
    return data ? (data.videos ?? []).some((v) => v.url === videoUrl) : undefined;
  };
}

export function usePlaylists() {
  const qc = useQueryClient();
  const { authReady, isAuthed } = useAuth();

  const query = useQuery({
    queryKey: KEY,
    queryFn: fetchPlaylists,
    enabled: authReady && isAuthed,
  });

  const create = useMutation({
    mutationFn: (name: string) =>
      isAuthed
        ? createPlaylist(name)
        : Promise.reject(new ApiError("Authentication required", 401)),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY, exact: true }),
  });

  const remove = useMutation({
    mutationFn: (id: string) => (isAuthed ? deletePlaylist(id) : Promise.resolve()),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });

  const rename = useMutation({
    mutationFn: ({ id, name, description }: RenamePayload) =>
      isAuthed ? updatePlaylist(id, { name, description }) : Promise.resolve(),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });

  const addVideo = useMutation({
    mutationFn: ({ playlistId, video }: AddVideoPayload) =>
      isAuthed
        ? addVideoToPlaylist(playlistId, video)
        : Promise.reject(new ApiError("Authentication required", 401)),
    onMutate: async ({ playlistId, video }) => {
      await holdPlaylist(qc, playlistId);
      const snapshot = qc.getQueryData<PlaylistItem[]>(KEY);
      qc.setQueryData<PlaylistItem[]>(KEY, (old) =>
        (old ?? []).map((p) => {
          if (p.id !== playlistId) return p;
          const videos = p.videos ?? [];
          return {
            ...p,
            videoCount: (p.videoCount ?? videos.length) + 1,
            videos: p.videos ? [...videos, pendingVideo(video, videos.length)] : undefined,
          };
        }),
      );
      const detail = updateDetail(qc, playlistId, (videos) => [
        ...videos,
        pendingVideo(video, videos.length),
      ]);
      return { snapshot, ...detail };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.snapshot !== undefined) qc.setQueryData(KEY, ctx.snapshot);
      if (ctx?.detailSnapshot) qc.setQueryData(ctx.detailKey, ctx.detailSnapshot);
    },
    onSuccess: (_d, { playlistId }) => refreshPlaylist(qc, playlistId),
  });

  const removeVideo = useMutation({
    mutationFn: ({ playlistId, videoUrl }: RemoveVideoPayload) =>
      isAuthed ? removeVideoFromPlaylist(playlistId, videoUrl) : Promise.resolve(),
    onMutate: async ({ playlistId, videoUrl }) => {
      await holdPlaylist(qc, playlistId);
      const snapshot = qc.getQueryData<PlaylistItem[]>(KEY);
      qc.setQueryData<PlaylistItem[]>(KEY, (old) =>
        (old ?? []).map((p) => {
          if (p.id !== playlistId) return p;
          const videos = p.videos?.filter((v) => v.url !== videoUrl);
          return {
            ...p,
            videoCount: Math.max(0, (p.videoCount ?? p.videos?.length ?? 1) - 1),
            videos,
          };
        }),
      );
      const detail = updateDetail(qc, playlistId, (videos) =>
        videos.filter((v) => v.url !== videoUrl),
      );
      return { snapshot, ...detail };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.snapshot !== undefined) qc.setQueryData(KEY, ctx.snapshot);
      if (ctx?.detailSnapshot) qc.setQueryData(ctx.detailKey, ctx.detailSnapshot);
    },
    onSuccess: (_d, { playlistId }) => refreshPlaylist(qc, playlistId),
  });

  const reorder = useMutation({
    mutationFn: ({ id, order }: { id: string; order: string[] }) =>
      isAuthed ? reorderPlaylist(id, order) : Promise.resolve(),
    onMutate: async ({ id, order }) => {
      const detailKey = [...KEY, id];
      await qc.cancelQueries({ queryKey: detailKey });
      const snapshot = qc.getQueryData<PlaylistItem>(detailKey);
      qc.setQueryData<PlaylistItem>(detailKey, (old) =>
        old ? { ...old, videos: reorderByUrl(old.videos ?? [], order) } : old,
      );
      return { snapshot, detailKey };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.snapshot) qc.setQueryData(ctx.detailKey, ctx.snapshot);
    },
    onSuccess: (_d, { id }) => qc.invalidateQueries({ queryKey: [...KEY, id] }),
  });

  return { query, create, remove, rename, addVideo, removeVideo, reorder };
}
