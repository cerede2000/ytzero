import {
  type MutateOptions,
  type QueryClient,
  type UseMutationResult,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { retryApiCall } from "../lib/api-retry";
import { updateSettings } from "../lib/api-user";
import { syncStoredLandingSettings } from "../lib/default-landing";
import { SettingsWriteQueue } from "../lib/settings-write-queue";
import type { SettingsItem } from "../types/user";
import { useAuth } from "./use-auth";
import {
  type CurrentSettingsOptions,
  DEFAULT_SETTINGS,
  readCachedSettings,
  settingsQueryOptions,
  useCurrentSettings,
  writeAudioOnlyPlayback,
  writeCachedSettings,
} from "./use-current-settings";

const writeQueues = new WeakMap<QueryClient, SettingsWriteQueue>();

type QueuedSettingsPatch = {
  id: number;
  base: SettingsItem;
  patch: Partial<SettingsItem>;
};

type SettingsMutationContext = {
  patch: Partial<SettingsItem>;
};

type PublicMutateOptions = MutateOptions<
  SettingsItem,
  Error,
  Partial<SettingsItem>,
  SettingsMutationContext
>;

type PublicSettingsMutation = Omit<
  UseMutationResult<SettingsItem, Error, QueuedSettingsPatch, SettingsMutationContext>,
  "mutate" | "mutateAsync"
> & {
  mutate: (patch: Partial<SettingsItem>, options?: PublicMutateOptions) => void;
  mutateAsync: (
    patch: Partial<SettingsItem>,
    options?: PublicMutateOptions,
  ) => Promise<SettingsItem>;
};

type QueuedMutateOptions = MutateOptions<
  SettingsItem,
  Error,
  QueuedSettingsPatch,
  SettingsMutationContext
>;

function getWriteQueue(client: QueryClient): SettingsWriteQueue {
  const existing = writeQueues.get(client);
  if (existing) return existing;
  const queue = new SettingsWriteQueue();
  writeQueues.set(client, queue);
  return queue;
}

/** The settings and the way to change them; what only reads them uses useCurrentSettings, which costs much less. */
export function useSettings({ forceAnonymous = false }: CurrentSettingsOptions = {}) {
  const qc = useQueryClient();
  const writeQueue = getWriteQueue(qc);
  const { isAuthed, me } = useAuth();
  const { query, settings, settingsReady } = useCurrentSettings({ forceAnonymous });
  const userId = me?.id ?? null;
  const useAccountSettings = isAuthed && !forceAnonymous;
  const { queryKey } = settingsQueryOptions(userId);
  const mutation = useMutation<SettingsItem, Error, QueuedSettingsPatch, SettingsMutationContext>({
    mutationFn: ({ id, base }) =>
      writeQueue.execute(
        id,
        (settings) =>
          useAccountSettings
            ? retryApiCall(() => updateSettings(settings))
            : Promise.resolve(settings),
        () => base,
        (settings) => {
          writeCachedSettings(settings, userId);
          qc.setQueryData<SettingsItem>(queryKey, settings);
        },
      ),
    onMutate: async ({ patch }) => {
      await qc.cancelQueries({ queryKey });
      if (typeof patch.audioOnlyPlayback === "boolean")
        writeAudioOnlyPlayback(patch.audioOnlyPlayback);
      if (patch.defaultLandingPage !== undefined || patch.hideHomeRecommendations !== undefined) {
        syncStoredLandingSettings(patch.defaultLandingPage, patch.hideHomeRecommendations, userId);
      }
      const previous = qc.getQueryData<SettingsItem>(queryKey) ?? readCachedSettings(userId);
      const next = { ...DEFAULT_SETTINGS, ...previous, ...patch };
      writeCachedSettings(next, userId);
      qc.setQueryData<SettingsItem>(queryKey, next);
      return { patch };
    },
    onSuccess: (data, _variables, context) => {
      const current = qc.getQueryData<SettingsItem>(queryKey);
      const next = { ...DEFAULT_SETTINGS, ...data, ...context?.patch, ...current };
      writeCachedSettings(next, userId);
      qc.setQueryData<SettingsItem>(queryKey, next);
      if (
        context?.patch.hideSubscriptionLiveStreams !== undefined ||
        context?.patch.hideSubscriptionUpcomingStreams !== undefined ||
        context?.patch.hideMembersOnlyContent !== undefined
      ) {
        void qc.resetQueries({ queryKey: ["subscription-feed"] });
      }
    },
    onError: (err) => {
      console.error("[settings] PUT failed", err);
    },
  });

  function queuePatch(patch: Partial<SettingsItem>): QueuedSettingsPatch {
    const normalizedPatch = { ...patch };
    // Without an account the settings query never runs, so its cache is empty: the stored copy is the base, or a
    // change would rewrite every other setting with its default.
    const base = {
      ...DEFAULT_SETTINGS,
      ...(qc.getQueryData<SettingsItem>(queryKey) ?? readCachedSettings(userId)),
    };
    const id = writeQueue.stage(normalizedPatch, base);
    return { id, base, patch: normalizedPatch };
  }

  function mapOptions(options?: PublicMutateOptions): QueuedMutateOptions | undefined {
    if (!options) return undefined;
    return {
      onSuccess: (data, variables, context, mutationContext) =>
        options.onSuccess?.(data, variables.patch, context, mutationContext),
      onError: (error, variables, context, mutationContext) =>
        options.onError?.(error, variables.patch, context, mutationContext),
      onSettled: (data, error, variables, context, mutationContext) =>
        options.onSettled?.(data, error, variables.patch, context, mutationContext),
    };
  }

  const update: PublicSettingsMutation = {
    ...mutation,
    mutate: (patch, options) => mutation.mutate(queuePatch(patch), mapOptions(options)),
    mutateAsync: (patch, options) => mutation.mutateAsync(queuePatch(patch), mapOptions(options)),
  };

  return { query, update, settings, settingsReady };
}
