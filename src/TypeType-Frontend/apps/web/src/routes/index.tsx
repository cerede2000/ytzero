import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ContinueWatching } from "../components/continue-watching";
import { HomeFallbackSection } from "../components/home-fallback-section";
import { HomeRecommendationsSection } from "../components/home-recommendations-section";
import { HomeRecommenderWelcome } from "../components/home-recommender-welcome";
import { useAuth } from "../hooks/use-auth";
import {
  readCachedSettings,
  settingsQueryOptions,
  useCurrentSettings,
} from "../hooks/use-current-settings";
import {
  defaultLandingPath,
  isDefaultLandingRedirectPending,
  markDefaultLandingRedirectApplied,
  readStoredDefaultLandingPath,
} from "../lib/default-landing";
import { startHome } from "../lib/home-start";
import { queryClient } from "../lib/query-client";
import { readSettingsCache } from "../lib/settings-cache";
import { m } from "../paraglide/messages.js";
import { useAuthStore } from "../stores/auth-store";

function HomePage() {
  const { authReady, isAuthed, me } = useAuth();
  const { settings, settingsReady } = useCurrentSettings();
  const [remembered] = useState(() => readSettingsCache(me?.id) !== null);
  const navigate = useNavigate();
  const target = defaultLandingPath(settings.defaultLandingPage);

  useEffect(() => {
    if (!isDefaultLandingRedirectPending() || !settingsReady) return;
    markDefaultLandingRedirectApplied();
    if (target) navigate({ to: target, replace: true });
  }, [settingsReady, target, navigate]);

  // If a non-home landing page is active, do not render homepage contents to avoid flash
  if (isDefaultLandingRedirectPending() && target) {
    return null;
  }

  if (!authReady || (!settingsReady && !remembered)) {
    return (
      <div className="min-h-[40vh] flex items-center justify-center">
        <p className="text-sm text-fg-muted">{m.ui_loading_session()}</p>
      </div>
    );
  }
  const title = isAuthed ? m.ui_recommended() : m.ui_trending();
  const showRecommendations = !isAuthed || !settings.hideHomeRecommendations;

  return (
    <div className="flex flex-col gap-6 sm:gap-8">
      {isAuthed && <HomeRecommenderWelcome />}
      {!settings.hideContinueWatching && <ContinueWatching />}
      {showRecommendations && (
        <section className="flex flex-col gap-3">
          <p className="text-xs font-medium uppercase tracking-wider text-fg-soft">{title}</p>
          {isAuthed ? <HomeRecommendationsSection /> : <HomeFallbackSection />}
        </section>
      )}
    </div>
  );
}

export const Route = createFileRoute("/")({
  beforeLoad: async () => {
    if (!isDefaultLandingRedirectPending()) return;
    const { token, me } = useAuthStore.getState();
    const userId = me?.id ?? null;
    let target = readStoredDefaultLandingPath(userId);
    if (!target) {
      const cached = readCachedSettings(userId);
      target = defaultLandingPath(cached.defaultLandingPage);
    }
    if (!target && token && userId) {
      // The page opens with the settings of the last visit, and leaves by itself if they changed elsewhere since.
      if (readSettingsCache(userId)) return;
      try {
        const settings = await queryClient.fetchQuery(settingsQueryOptions(userId));
        target = defaultLandingPath(settings.defaultLandingPage);
      } catch {
        return;
      }
    }
    if (!target && token && !userId) return;
    markDefaultLandingRedirectApplied();
    if (target) {
      throw redirect({ to: target, replace: true });
    }
  },
  loader: () => startHome(queryClient),
  component: HomePage,
});
