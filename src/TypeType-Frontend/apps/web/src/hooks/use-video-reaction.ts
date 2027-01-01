import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import {
  addFavorite,
  fetchDislikes,
  fetchFavoriteStatus,
  removeFavorite,
  setDislike,
} from "../lib/api-collections";
import { m } from "../paraglide/messages.js";
import { useAuth } from "./use-auth";

const FAVORITES_KEY = ["favorites"] as const;
const DISLIKES_KEY = ["dislikes"] as const;

export type VideoReaction = "like" | "dislike";

export function reactionMessage(next: VideoReaction | null): string {
  if (next === "like") return m.watch_saved_favorites();
  return next === "dislike" ? m.watch_disliked() : m.watch_removed_favorites();
}

/**
 * The thumbs of a video. Likes are the favorites of Server, which turns a like into a dislike and back by itself;
 * the provider is never told.
 */
export function useVideoReaction(videoUrl: string) {
  const { authReady, isAuthed } = useAuth();
  const queryClient = useQueryClient();
  const [intent, setIntent] = useState<{ reaction: VideoReaction | null } | null>(null);
  const enabled = authReady && isAuthed && videoUrl !== "";
  const likeKey = [...FAVORITES_KEY, videoUrl];
  const liked = useQuery({
    queryKey: likeKey,
    queryFn: () => fetchFavoriteStatus(videoUrl),
    enabled,
  });
  const disliked = useQuery({ queryKey: DISLIKES_KEY, queryFn: fetchDislikes, enabled });
  const saved: VideoReaction | null = liked.data
    ? "like"
    : disliked.data?.includes(videoUrl)
      ? "dislike"
      : null;
  const reaction = intent ? intent.reaction : saved;

  function store(next: VideoReaction | null) {
    queryClient.setQueryData<boolean>(likeKey, next === "like");
    queryClient.setQueryData<string[]>(DISLIKES_KEY, (urls = []) => [
      ...urls.filter((url) => url !== videoUrl),
      ...(next === "dislike" ? [videoUrl] : []),
    ]);
    return queryClient.invalidateQueries({
      queryKey: FAVORITES_KEY,
      exact: true,
      refetchType: "none",
    });
  }

  /** Presses a thumb: the one already on is taken back. Resolves to the reaction the video is left with. */
  async function press(thumb: VideoReaction): Promise<VideoReaction | null> {
    const next = reaction === thumb ? null : thumb;
    setIntent({ reaction: next });
    try {
      if (next === "like") await addFavorite(videoUrl);
      else if (next === "dislike") await setDislike(videoUrl, true);
      else if (thumb === "like") await removeFavorite(videoUrl);
      else await setDislike(videoUrl, false);
      await store(next);
    } finally {
      setIntent(null);
    }
    return next;
  }

  return {
    reaction,
    press,
    isPending: (enabled && (liked.isPending || disliked.isPending)) || intent !== null,
  };
}
