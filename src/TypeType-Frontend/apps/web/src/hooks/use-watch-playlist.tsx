import { useNavigate } from "@tanstack/react-router";
import { type ReactNode, useCallback, useEffect } from "react";
import { WatchPlaylistPanel } from "../components/watch-playlist-panel";
import { isBilibiliCollectionUrl } from "../lib/api-bilibili-channel-collections";
import { playlistShuffleSeed } from "../lib/continuous-playlist";
import { applyCustomOrder } from "../lib/playlist-shuffle";
import { isManagedPlaylistId, niconicoPlaylistUrl } from "../lib/playlist-url";
import {
  activeStreamCollection,
  streamCollectionPlaylistItems,
  streamCollectionSectionGroups,
} from "../lib/stream-collections";
import { streamPartPlaylistItems } from "../lib/stream-parts";
import { markWatchAutoplayIntent } from "../lib/watch-autoplay-intent";
import { toPublicWatchParam } from "../lib/watch-url";
import { m } from "../paraglide/messages.js";
import { usePlaylistOrderStore } from "../stores/playlist-order-store";
import type { WatchPlaylistItem } from "../types/playlist";
import type { StreamCollectionItem } from "../types/stream-collection";
import type { StreamPartItem } from "../types/stream-parts";
import { useBlockedFilter } from "./use-blocked-filter";
import { usePlaylist } from "./use-playlist";
import { usePlaylistAudioOnly } from "./use-playlist-audio-only";
import { usePlaylistShuffle } from "./use-playlist-shuffle";
import { usePlaylists } from "./use-playlists";
import { usePublicPlaylist } from "./use-public-playlist";

const MISSING_CURRENT_PREFETCH_LIMIT = 5;
const PREFETCH_REMAINING_ITEMS = 10;

type WatchPlaylist = {
  nextParam: string | null;
  nextVideo: WatchPlaylistItem | null;
  playPrevious?: () => void;
  playNext?: () => void;
  audioOnlyEnabled: boolean;
  panel: ReactNode;
};

export function useWatchPlaylist(
  list: string | undefined,
  shuffle: string | undefined,
  currentParam: string,
  collections?: StreamCollectionItem[],
  parts?: StreamPartItem[],
  defaultAudioOnlyEnabled = false,
  channelUrl?: string,
): WatchPlaylist {
  const navigate = useNavigate();
  const { filter } = useBlockedFilter();
  const managedList = list && isManagedPlaylistId(list) ? list : "";
  const publicListUrl =
    list && !isManagedPlaylistId(list)
      ? list.startsWith("http") || isBilibiliCollectionUrl(list)
        ? list
        : (niconicoPlaylistUrl(list) ?? `https://www.youtube.com/playlist?list=${list}`)
      : "";
  const managedPlaylist = usePlaylist(managedList);
  const publicPlaylist = usePublicPlaylist(publicListUrl);
  const { reorder } = usePlaylists();
  const setOrder = usePlaylistOrderStore((state) => state.setOrder);
  const customOrder = usePlaylistOrderStore((state) => (list ? state.orders[list] : undefined));
  const isManaged = managedList.length > 0;
  const collection = activeStreamCollection(collections, currentParam);
  const audioOnlyPlaylistId = list
    ? `list:${list}`
    : collection
      ? `collection:${collection.id}`
      : undefined;
  const audioOnly = usePlaylistAudioOnly(audioOnlyPlaylistId, defaultAudioOnlyEnabled);
  const collectionVideos = streamCollectionPlaylistItems(collection, channelUrl);
  const collectionSections = streamCollectionSectionGroups(collection, channelUrl).map((sec) => ({
    ...sec,
    videos: filter(sec.videos),
  }));
  const partVideos = streamPartPlaylistItems(parts, channelUrl);
  const name = isManaged
    ? (managedPlaylist.data?.name ?? "")
    : (publicPlaylist.data?.pages[0]?.playlist.title ??
      collection?.title ??
      (partVideos.length > 0 ? m.ui_video_parts() : ""));
  const publicItems: WatchPlaylistItem[] = (
    publicPlaylist.data?.pages.flatMap((page) => page.streams) ?? []
  ).map((item, index) => ({
    key: `${index}-${item.id}`,
    url: item.id,
    title: item.title,
    thumbnail: item.thumbnail,
    channelName: item.channelName,
    channelUrl:
      item.channelUrl || (isBilibiliCollectionUrl(publicListUrl) ? channelUrl : undefined),
  }));
  const publicHasCurrent = publicItems.some(
    (video) => toPublicWatchParam(video.url) === currentParam,
  );
  const collectionHasCurrent = collectionVideos.some(
    (video) => toPublicWatchParam(video.url) === currentParam,
  );
  const base: WatchPlaylistItem[] = isManaged
    ? (managedPlaylist.data?.videos ?? []).map((item) => ({
        key: item.id,
        url: item.url,
        title: item.title,
        thumbnail: item.thumbnail,
        channelName: item.channelName,
        channelUrl: item.channelUrl,
      }))
    : publicItems.length > 0 && (publicHasCurrent || !collectionHasCurrent)
      ? publicItems
      : collectionVideos.length > 0
        ? collectionVideos
        : partVideos;
  const visibleBase = filter(base);
  const arranged =
    !isManaged && customOrder ? applyCustomOrder(visibleBase, customOrder) : visibleBase;
  const { plan, videos } = usePlaylistShuffle(arranged, list, shuffle, currentParam);
  const inPlaylist =
    (Boolean(list) || Boolean(collection) || partVideos.length > 0) && videos.length > 0;
  const currentIdx = inPlaylist
    ? videos.findIndex((video) => toPublicWatchParam(video.url) === currentParam)
    : -1;
  const loadedPublicPageCount = publicPlaylist.data?.pages.length ?? 0;
  const canLoadPublicPage =
    !isManaged && Boolean(publicPlaylist.hasNextPage) && !publicPlaylist.isFetchingNextPage;
  const loadMorePublic = useCallback(() => {
    if (canLoadPublicPage) void publicPlaylist.fetchNextPage();
  }, [canLoadPublicPage, publicPlaylist.fetchNextPage]);
  const previousVideo = plan ? plan.previous : currentIdx > 0 ? videos[currentIdx - 1] : undefined;
  const nextVideo = plan ? plan.next : currentIdx >= 0 ? videos[currentIdx + 1] : undefined;
  const previousParam = previousVideo ? toPublicWatchParam(previousVideo.url) : null;
  const nextParam = nextVideo ? toPublicWatchParam(nextVideo.url) : null;
  const playPrevious = useCallback(() => {
    if (!previousParam) return;
    markWatchAutoplayIntent();
    navigate({
      to: "/watch",
      search: { v: previousParam, list, ...(shuffle ? { shuffle } : {}) },
      resetScroll: false,
    });
  }, [previousParam, list, shuffle, navigate]);
  const playNext = useCallback(() => {
    if (!nextParam) return;
    markWatchAutoplayIntent();
    navigate({
      to: "/watch",
      search: { v: nextParam, list, ...(shuffle ? { shuffle } : {}) },
      resetScroll: false,
    });
  }, [nextParam, list, shuffle, navigate]);

  useEffect(() => {
    if (!canLoadPublicPage || videos.length === 0) return;
    const missingCurrent = currentIdx < 0 && loadedPublicPageCount < MISSING_CURRENT_PREFETCH_LIMIT;
    const nearEnd = currentIdx >= 0 && currentIdx >= videos.length - PREFETCH_REMAINING_ITEMS;
    if (missingCurrent || nearEnd) void publicPlaylist.fetchNextPage();
  }, [
    canLoadPublicPage,
    currentIdx,
    loadedPublicPageCount,
    videos.length,
    publicPlaylist.fetchNextPage,
  ]);

  const panel =
    inPlaylist && (list || collection || partVideos.length > 0) ? (
      <WatchPlaylistPanel
        name={name}
        videos={videos}
        sections={collectionSections.length > 1 && !shuffle ? collectionSections : undefined}
        listId={list}
        currentParam={currentParam}
        shuffle={shuffle}
        isLoadingMore={publicPlaylist.isFetchingNextPage}
        onLoadMore={canLoadPublicPage ? loadMorePublic : undefined}
        allowContinuous={isManaged}
        audioOnlyEnabled={audioOnly.enabled}
        onAudioOnlyToggle={audioOnlyPlaylistId ? audioOnly.toggle : undefined}
        onShuffleChange={
          list || collection
            ? (mode) =>
                navigate({
                  to: "/watch",
                  search: {
                    v: currentParam,
                    list,
                    shuffle: playlistShuffleSeed(mode, currentParam),
                  },
                  resetScroll: false,
                })
            : undefined
        }
        onReorder={(items) => {
          if (isManaged && list) {
            const reordered = [...items];
            const visibleKeys = new Set(visibleBase.map((item) => item.key));
            const fullOrder = base.map((item) =>
              visibleKeys.has(item.key) ? (reordered.shift() ?? item).url : item.url,
            );
            reorder.mutate({ id: list, order: fullOrder });
          } else if (list)
            setOrder(
              list,
              items.map((v) => v.key),
            );
          if (shuffle) {
            navigate({ to: "/watch", search: { v: currentParam, list }, resetScroll: false });
          }
        }}
      />
    ) : null;

  return {
    nextParam,
    nextVideo: nextVideo ?? null,
    playPrevious: previousParam ? playPrevious : undefined,
    playNext: nextParam ? playNext : undefined,
    audioOnlyEnabled: audioOnly.enabled,
    panel,
  };
}
