import { useMemo } from "react";
import { useBlockedFilter } from "../hooks/use-blocked-filter";
import { useChannel } from "../hooks/use-channel";
import { useDocumentTitle } from "../hooks/use-document-title";
import { useVideoProgressMap } from "../hooks/use-progress";
import { useSubscriptions } from "../hooks/use-subscriptions";
import { isChannelNotAllowedError } from "../lib/allow-list-error";
import type { ChannelSort } from "../lib/api-discovery";
import type { ChannelTab } from "../lib/channel-route-url";
import { parseFocusBlockError } from "../lib/focus-block-error";
import { detectProvider } from "../lib/provider";
import { videoProgressUrl } from "../lib/video-progress";
import { m } from "../paraglide/messages.js";
import { CardSlot } from "./card-slot";
import { ChannelFilterBar } from "./channel-filter-bar";
import { ChannelLoadError } from "./channel-load-error";
import { ChannelPageHeader } from "./channel-page-header";
import { ChannelPlaylistsSection } from "./channel-playlists-section";
import { ChannelPodcastsSection } from "./channel-podcasts-section";
import { ChannelPostsSection } from "./channel-posts-section";
import { FamilyListEmptyState } from "./family-list-empty-state";
import { FocusBlockedCard } from "./focus-blocked-card";
import { PageSpinner } from "./page-spinner";
import { ScrollSentinel } from "./scroll-sentinel";
import { VideoCard } from "./video-card";
import { VideoGridSkeleton } from "./video-grid-skeleton";

type Props = {
  sourceUrl: string;
  sort: ChannelSort;
  searchQuery: string;
  tab: ChannelTab;
  onNavigate: (sort: ChannelSort, query: string, tab: ChannelTab) => void;
};

export function ChannelPageContent({ sourceUrl, sort, searchQuery, tab, onNavigate }: Props) {
  const live = tab === "live";
  const {
    meta,
    videos,
    isLoading,
    isError,
    error,
    refetch,
    hasNextPage,
    isFetching,
    isFetchingNextPage,
    fetchNextPage,
  } = useChannel(sourceUrl, sort, searchQuery, live);
  const { add, remove, isSubscribed } = useSubscriptions();
  const { filter, isChannelIdentityBlocked } = useBlockedFilter();
  useDocumentTitle(meta?.name);

  const subscribed = isSubscribed(sourceUrl);
  const provider = detectProvider(sourceUrl);
  const isBilibili = provider === "bilibili";
  const searchAvailable = provider === "youtube" || isBilibili;
  const tabsAvailable = provider === "youtube" || provider === "nicovideo" || isBilibili;
  const visibleVideos = useMemo(() => {
    const list = filter(videos);
    if (!isBilibili) return list;
    if (sort === "popular") {
      return [...list].sort((a, b) => (b.views ?? 0) - (a.views ?? 0));
    }
    return list;
  }, [filter, videos, isBilibili, sort]);
  const progressByUrl = useVideoProgressMap(visibleVideos);
  const isInitialLoading = isLoading && !meta;
  const isReplacingVideos = isFetching && !isFetchingNextPage && visibleVideos.length === 0;

  function handleSubscribe() {
    if (!meta) return;
    if (subscribed) {
      remove.mutate(sourceUrl);
    } else {
      add.mutate({ channelUrl: sourceUrl, name: meta.name, avatarUrl: meta.avatarUrl });
    }
  }

  function selectSort(nextSort: ChannelSort) {
    onNavigate(nextSort, searchQuery, tab);
  }

  function searchChannel(nextQuery: string) {
    onNavigate(sort, searchAvailable && tab === "videos" ? nextQuery : "", tab);
  }

  function selectTab(nextTab: ChannelTab) {
    onNavigate(sort, "", nextTab);
  }

  if (isInitialLoading) return <PageSpinner />;
  if (isError) {
    if (isChannelNotAllowedError(error)) {
      return (
        <FamilyListEmptyState
          title={m.ui_this_channel_is_outside_the_family_list()}
          description={m.ui_a_parent_can_add_this_channel_if_it_belongs_in_your_trusted_family_sp()}
        />
      );
    }
    const focusBlock = parseFocusBlockError(error);
    if (focusBlock) {
      return (
        <FocusBlockedCard
          code={focusBlock.code}
          channelUrl={focusBlock.channelUrl || sourceUrl}
          channelName={focusBlock.channelName}
          channelAvatarUrl={focusBlock.channelAvatarUrl}
          unlockAt={focusBlock.unlockAt}
        />
      );
    }
    if (!meta) return <ChannelLoadError fetching={isFetching} onRetry={() => void refetch()} />;
  }
  if (meta && isChannelIdentityBlocked({ url: sourceUrl, name: meta.name })) {
    return (
      <FamilyListEmptyState
        title={m.ui_this_channel_is_blocked()}
        description={m.ui_unblock_it_from_settings_to_see_this_channel_again()}
      />
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {meta && (
        <ChannelPageHeader
          sourceUrl={sourceUrl}
          name={meta.name}
          avatarUrl={meta.avatarUrl}
          bannerUrl={meta.bannerUrl}
          subscriberCount={meta.subscriberCount}
          isVerified={meta.isVerified}
          verification={meta.verification}
          subscribed={subscribed}
          onSubscribe={handleSubscribe}
        />
      )}
      {meta?.focusArchiveDays && (
        <p className="rounded-sm border border-border bg-surface px-3 py-2 text-sm text-fg-soft">
          {m.channel_focus_banner({ days: meta.focusArchiveDays })}
        </p>
      )}
      {meta?.focusBlocked ? (
        <FocusBlockedCard
          code={
            meta.focusBlockCode === "focus_study_pending"
              ? "focus_study_pending"
              : "focus_channel_blocked"
          }
          channelUrl={sourceUrl}
          channelName={meta.name}
          channelAvatarUrl={meta.avatarUrl}
          unlockAt={meta.focusStudyUnlockAt}
        />
      ) : (
        <>
          {tab === "videos" && (
            <ChannelPodcastsSection channelUrl={sourceUrl} channelAvatar={meta?.avatarUrl} />
          )}
          <ChannelFilterBar
            sort={sort}
            query={searchQuery}
            tab={tab}
            tabsAvailable={tabsAvailable}
            searchAvailable={searchAvailable}
            isBilibili={isBilibili}
            postsAvailable={provider === "youtube"}
            coursesAvailable={meta?.hasCourses === true || tab === "courses"}
            onSearch={searchChannel}
            onTabChange={selectTab}
            onSortChange={selectSort}
          />
          {tab === "playlists" || tab === "courses" ? (
            <ChannelPlaylistsSection key={tab} channelUrl={sourceUrl} tab={tab} />
          ) : tab === "posts" && provider === "youtube" ? (
            <ChannelPostsSection channelUrl={sourceUrl} />
          ) : (
            <>
              {isReplacingVideos ? (
                <VideoGridSkeleton idPrefix="channel-replace" />
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-4 gap-y-8">
                  {visibleVideos.map((v, index) => (
                    <CardSlot key={v.id} index={index}>
                      <VideoCard
                        stream={v}
                        progressMs={progressByUrl.get(videoProgressUrl(v))?.position}
                      />
                    </CardSlot>
                  ))}
                </div>
              )}
              {isFetchingNextPage && <VideoGridSkeleton idPrefix="channel-next" />}
              {isError && !isFetching && (
                <ChannelLoadError
                  fetching={false}
                  onRetry={() => void (videos.length > 0 ? fetchNextPage() : refetch())}
                />
              )}
              <ScrollSentinel
                onIntersect={fetchNextPage}
                enabled={hasNextPage && !isFetchingNextPage && !isReplacingVideos && !isError}
              />
            </>
          )}
        </>
      )}
    </div>
  );
}
