import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  fetchInstalledPlugins,
  fetchPluginCatalog,
  fetchPluginSources,
  fetchPluginSystem,
  installPlugin,
  removePlugin,
  rollbackPlugin,
  savePluginSettings,
  setDeniedPermissions,
  setPluginEnabled,
  setPluginSource,
  setPluginSystem,
  updatePlugin,
} from "../lib/api-plugins";
import type { PluginPermission, PluginPolicy } from "../types/plugins";

const PLUGINS_KEY = ["admin-plugins"];

type Approvable = { id: string; approve: PluginPolicy | null };

export function useAdminPlugins(enabled: boolean, query: string) {
  const queryClient = useQueryClient();
  // Installing, removing or pausing a plugin changes the services every picker offers, not only the admin list.
  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: PLUGINS_KEY }),
      queryClient.invalidateQueries({ queryKey: ["services"] }),
    ]);
  const system = useQuery({
    queryKey: [...PLUGINS_KEY, "system"],
    queryFn: fetchPluginSystem,
    enabled,
  });
  const on = enabled && system.data?.enabled === true;
  const installed = useQuery({
    queryKey: [...PLUGINS_KEY, "installed"],
    queryFn: fetchInstalledPlugins,
    enabled,
  });
  const sources = useQuery({
    queryKey: [...PLUGINS_KEY, "sources"],
    queryFn: fetchPluginSources,
    enabled: on,
  });
  const catalog = useQuery({
    queryKey: [...PLUGINS_KEY, "catalog", query],
    queryFn: () => fetchPluginCatalog(query),
    enabled: on,
    placeholderData: keepPreviousData,
  });
  const turn = useMutation({ mutationFn: setPluginSystem, onSuccess: refresh });
  const install = useMutation({
    mutationFn: ({ id, approve }: Approvable) => installPlugin(id, approve),
    onSuccess: refresh,
  });
  const update = useMutation({
    mutationFn: ({ id, approve }: Approvable) => updatePlugin(id, approve),
    onSuccess: refresh,
  });
  const settings = useMutation({
    mutationFn: ({ id, approve, value }: Approvable & { value: Record<string, unknown> }) =>
      savePluginSettings(id, value, approve),
    onSuccess: refresh,
  });
  const rollback = useMutation({ mutationFn: rollbackPlugin, onSuccess: refresh });
  const remove = useMutation({ mutationFn: removePlugin, onSuccess: refresh });
  const toggle = useMutation({
    mutationFn: ({ id, value }: { id: string; value: boolean }) => setPluginEnabled(id, value),
    onSuccess: refresh,
  });
  const deny = useMutation({
    mutationFn: ({ id, denied }: { id: string; denied: PluginPermission[] }) =>
      setDeniedPermissions(id, denied),
    onSuccess: refresh,
  });
  const source = useMutation({
    mutationFn: ({
      url,
      value,
      acknowledge,
    }: {
      url: string;
      value: boolean;
      acknowledge: boolean;
    }) => setPluginSource(url, value, acknowledge),
    onSuccess: refresh,
  });
  return {
    system,
    turn,
    installed,
    sources,
    catalog,
    install,
    update,
    settings,
    rollback,
    remove,
    toggle,
    deny,
    source,
  };
}
