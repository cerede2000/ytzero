import type { QueryClient } from "@tanstack/react-query";
import { readCachedSettings, settingsQueryOptions } from "../hooks/use-current-settings";
import { useAuthStore } from "../stores/auth-store";
import { blockedQueries } from "./blocked-queries";
import { historyQueryOptions, homeRecommendationsQueryOptions } from "./home-queries";
import { readSettingsCache } from "./settings-cache";

/** Asks for the content of the home page while its code loads, with the queries the page uses. */
export function startHome(client: QueryClient): void {
  const { token, me } = useAuthStore.getState();
  if (!token || !me) return;
  void client.prefetchQuery(settingsQueryOptions(me.id));
  if (!readSettingsCache(me.id)) return;
  const settings = readCachedSettings(me.id);
  if (!settings.hideContinueWatching) {
    const blocked = blockedQueries(me.id);
    void client.prefetchQuery(blocked.channels);
    void client.prefetchQuery(blocked.videos);
    void client.prefetchQuery(blocked.keywords);
    void client.prefetchInfiniteQuery(historyQueryOptions(""));
  }
  if (!settings.hideHomeRecommendations) {
    void client.prefetchInfiniteQuery(
      homeRecommendationsQueryOptions(settings.defaultService, me.id),
    );
  }
}
