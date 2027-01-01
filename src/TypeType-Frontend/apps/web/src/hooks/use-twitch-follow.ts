import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { fetchTwitchFollow, setTwitchFollow } from "../lib/api-twitch";
import { twitchFollowStatus } from "../lib/twitch-follow-status";
import type { TwitchFollowState } from "../types/twitch";
import { useTwitchAccount } from "./use-twitch";

// Only an answer is kept for staleTime: a failed lookup holds no data, so the next page that shows the button asks again.
export function twitchFollowQuery(login: string) {
  return {
    queryKey: ["twitch", "follow", login],
    queryFn: () => fetchTwitchFollow(login),
    staleTime: 60_000,
  };
}

export function useTwitchFollow(login: string) {
  const account = useTwitchAccount();
  const linked = account.data?.linked === true;
  const client = useQueryClient();
  const query = twitchFollowQuery(login);
  const key = query.queryKey;
  const state = useQuery({ ...query, enabled: linked && login.length > 0 });
  const mutation = useMutation({
    mutationFn: (follow: boolean) => setTwitchFollow(login, follow),
    onMutate: async (follow) => {
      await client.cancelQueries({ queryKey: key });
      const previous = client.getQueryData<TwitchFollowState>(key);
      if (previous) client.setQueryData(key, { ...previous, following: follow });
      return { previous };
    },
    onError: (_error, _follow, context) => {
      if (context?.previous) client.setQueryData(key, context.previous);
    },
    onSuccess: (next) => {
      client.setQueryData(key, next);
      void client.invalidateQueries({ queryKey: ["twitch", "followed-live"] });
    },
  });
  const status = twitchFollowStatus(
    account.isLoading ? undefined : linked,
    state.data,
    state.isError,
  );
  return {
    linked,
    status,
    loading: status === "checking",
    following: status === "following",
    unknown: status === "unknown",
    checking: state.isFetching,
    followedAt: state.data?.followedAt,
    subscription: state.data?.subscription,
    pending: mutation.isPending,
    failed: mutation.isError,
    toggle: () => mutation.mutate(!(state.data?.following === true)),
    retry: () => void state.refetch(),
  };
}
