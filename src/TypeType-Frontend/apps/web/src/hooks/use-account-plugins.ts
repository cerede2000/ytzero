import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  fetchAccountPlugins,
  removeAccountPlugin,
  saveAccountPlugin,
} from "../lib/api-account-plugins";
import type { AccountPluginChange } from "../types/plugins";

const KEY = ["plugins", "account"];

export function useAccountPlugins(enabled: boolean) {
  return useQuery({ queryKey: KEY, queryFn: fetchAccountPlugins, enabled, staleTime: 60_000 });
}

export function useAccountPluginChanges() {
  const client = useQueryClient();
  const refresh = () => client.invalidateQueries({ queryKey: KEY });
  const save = useMutation({
    mutationFn: ({ id, change }: { id: string; change: AccountPluginChange }) =>
      saveAccountPlugin(id, change),
    onSettled: refresh,
  });
  const remove = useMutation({ mutationFn: removeAccountPlugin, onSettled: refresh });
  return { save, remove };
}
