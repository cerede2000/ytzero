import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  blockChannel,
  blockKeyword,
  blockVideo,
  unblockChannel,
  unblockKeyword,
  unblockVideo,
} from "../lib/api-collections";
import { blockedQueries } from "../lib/blocked-queries";
import { useAuth } from "./use-auth";

type BlockChannelArgs = {
  url: string;
  name?: string;
  thumbnailUrl?: string;
  global?: boolean;
};

type BlockVideoArgs = {
  url: string;
  global?: boolean;
};

export function useBlocked() {
  const qc = useQueryClient();
  const { authReady, isAuthed, me } = useAuth();
  const owner = isAuthed ? (me?.id ?? "authenticated") : "signed-out";
  const queries = blockedQueries(owner);
  const channelsKey = queries.channels.queryKey;
  const keywordsKey = queries.keywords.queryKey;
  const videosKey = queries.videos.queryKey;
  const enabled = authReady && isAuthed;

  const channels = useQuery({ ...queries.channels, enabled });
  const videos = useQuery({ ...queries.videos, enabled });
  const keywords = useQuery({ ...queries.keywords, enabled });

  const addChannel = useMutation({
    mutationFn: ({ url, name, thumbnailUrl, global }: BlockChannelArgs) =>
      isAuthed ? blockChannel(url, name, thumbnailUrl, global) : Promise.resolve(),
    onSuccess: () => qc.invalidateQueries({ queryKey: channelsKey }),
  });

  const removeChannel = useMutation({
    mutationFn: (url: string) => (isAuthed ? unblockChannel(url) : Promise.resolve()),
    onSuccess: () => qc.invalidateQueries({ queryKey: channelsKey }),
  });

  const addVideo = useMutation({
    mutationFn: ({ url, global }: BlockVideoArgs) =>
      isAuthed ? blockVideo(url, global) : Promise.resolve(),
    onSuccess: () => qc.invalidateQueries({ queryKey: videosKey }),
  });

  const removeVideo = useMutation({
    mutationFn: (url: string) => (isAuthed ? unblockVideo(url) : Promise.resolve()),
    onSuccess: () => qc.invalidateQueries({ queryKey: videosKey }),
  });

  const addKeyword = useMutation({
    mutationFn: (keyword: string) =>
      isAuthed ? blockKeyword(keyword).then(() => undefined) : Promise.resolve(),
    onSuccess: () => qc.invalidateQueries({ queryKey: keywordsKey }),
  });

  const removeKeyword = useMutation({
    mutationFn: (keyword: string) => (isAuthed ? unblockKeyword(keyword) : Promise.resolve()),
    onSuccess: () => qc.invalidateQueries({ queryKey: keywordsKey }),
  });

  return {
    channels,
    videos,
    keywords,
    addChannel,
    removeChannel,
    addVideo,
    removeVideo,
    addKeyword,
    removeKeyword,
  };
}
