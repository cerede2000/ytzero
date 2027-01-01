import { createRootRoute, Outlet, useRouterState } from "@tanstack/react-router";
import { useEffect, useLayoutEffect } from "react";
import { AmbientLightHost } from "../components/ambient-light";
import { AppFooter } from "../components/app-footer";
import { AuthBackdrop } from "../components/auth-backdrop";
import { EmbedFrame } from "../components/embed-frame";
import { GuestDisabledScreen } from "../components/guest-disabled-screen";
import { HiddenVideoToast } from "../components/hidden-video-toast";
import { MobileTabBar } from "../components/mobile-tab-bar";
import { Navbar } from "../components/navbar";
import { NotFoundPage } from "../components/not-found-page";
import { PersistentWatchPlayer } from "../components/persistent-watch-player";
import { ReleaseNotice } from "../components/release-notice";
import { ServerStatusHost } from "../components/server-status-notice";
import { Sidebar } from "../components/sidebar";
import { useAuth } from "../hooks/use-auth";
import { useEarlyWatchStream } from "../hooks/use-early-watch-stream";
import { useInstance } from "../hooks/use-instance";
import { useMobile } from "../hooks/use-mobile";
import { useRegisterStatus } from "../hooks/use-register-status";
import { useSeekbarIcon } from "../hooks/use-seekbar-icon";
import { useSessionActivityReporting } from "../hooks/use-session-activity-reporting";
import { releaseAppLoader } from "../lib/app-loader";
import {
  isAdminRoute,
  isAuthPage,
  isPublicPage,
  requiresAuth,
  shouldEnforceBootstrapRegistration,
} from "../lib/auth-routes";
import { bootstrapSession } from "../lib/auth-session";
import { isEmbeddedFrame } from "../lib/embed-access";
import { applyPlayerColor } from "../lib/player-color";
import { applyTheme } from "../lib/theme";
import { m } from "../paraglide/messages.js";
import { subscribeAuthStorage, useAuthStore } from "../stores/auth-store";
import { usePlayerColorStore } from "../stores/player-color-store";
import { useThemeStore } from "../stores/theme-store";
import { useUiStore } from "../stores/ui-store";
import { useWatchLayoutStore } from "../stores/watch-layout-store";

function AuthShell() {
  return (
    <AuthBackdrop contentClassName="flex min-h-screen items-center justify-center px-4 py-8">
      <Outlet />
    </AuthBackdrop>
  );
}

function RootLayoutContent() {
  const isMobile = useMobile();
  const collapsed = useUiStore((s) => s.sidebarCollapsed);
  const setSidebarCollapsed = useUiStore((s) => s.setSidebarCollapsed);
  const closeMobileSidebar = useUiStore((s) => s.closeMobileSidebar);
  const theme = useThemeStore((s) => s.theme);
  const playerColor = usePlayerColorStore((s) => s.color);
  const cinemaMode = useWatchLayoutStore((s) => s.cinemaMode);
  const webFullscreen = useWatchLayoutStore((s) => s.webFullscreen);
  const { isAuthed, isAdmin, isGuest, status, authReady } = useAuth();
  const setSignedOut = useAuthStore((s) => s.setSignedOut);
  const { data: instance, isLoading: instanceLoading } = useInstance();
  const location = useRouterState({ select: (state) => state.location });
  const notFoundPage = useRouterState({
    select: (state) => state.matches.some((match) => match.status === "notFound"),
  });
  const pathname = location.pathname;
  useEarlyWatchStream(pathname, location.search, authReady, isAuthed);
  const pathWithSearch = `${pathname}${location.searchStr}`;
  const hideEverythingPage = pathname === "/hide-everything";
  const shortsPage = pathname === "/shorts";
  const embedPage = pathname.startsWith("/embed/");
  const embedAutoplay = new URLSearchParams(location.searchStr).get("autoplay") === "1";
  const publicPage = isPublicPage(pathname);
  const framedEmbedPage = embedPage && isEmbeddedFrame();
  const registerStatus = useRegisterStatus(status !== "loading" && !framedEmbedPage);
  const watchPage = pathname === "/watch";
  const watchCinemaPage = pathname === "/watch" && cinemaMode;
  const watchWebFullscreenPage = pathname === "/watch" && webFullscreen;
  useSessionActivityReporting(!framedEmbedPage);

  useEffect(() => {
    if (framedEmbedPage) return;
    void bootstrapSession();
  }, [framedEmbedPage]);

  useEffect(() => subscribeAuthStorage(), []);

  useEffect(() => applyPlayerColor(playerColor), [playerColor]);
  useSeekbarIcon();

  useEffect(() => {
    applyTheme(theme);

    if (theme !== "system" || typeof window === "undefined" || !window.matchMedia) {
      return;
    }

    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
    const handleChange = () => {
      applyTheme("system");
    };

    if (mediaQuery.addEventListener) {
      mediaQuery.addEventListener("change", handleChange);
      return () => mediaQuery.removeEventListener("change", handleChange);
    }
    mediaQuery.addListener(handleChange);
    return () => mediaQuery.removeListener(handleChange);
  }, [theme]);

  useEffect(() => {
    releaseAppLoader();
  }, []);

  useEffect(() => {
    if (!isMobile) closeMobileSidebar();
  }, [isMobile, closeMobileSidebar]);

  useLayoutEffect(() => {
    if (watchPage && !isMobile) setSidebarCollapsed(true);
  }, [watchPage, isMobile, setSidebarCollapsed]);

  useEffect(() => {
    if (status === "loading" || (instanceLoading && (!isAuthed || isGuest))) return;
    if (registerStatus.data?.bootstrapAvailable && shouldEnforceBootstrapRegistration(pathname)) {
      setSignedOut();
      if (pathname !== "/register") {
        const redirect = isAuthPage(pathname)
          ? ""
          : `?redirect=${encodeURIComponent(pathWithSearch)}`;
        window.location.replace(`/register${redirect}`);
      }
      return;
    }
    const isGuestDisabled = instance?.guestAllowed === false;
    const isRegistrationDisabled = Boolean(
      registerStatus.data &&
        !registerStatus.data.allowRegistration &&
        !registerStatus.data.bootstrapAvailable,
    );
    if (isGuestDisabled && isRegistrationDisabled && (!isAuthed || isGuest)) {
      if (!isAuthPage(pathname) && !embedPage && !publicPage) {
        const redirect =
          pathname === "/" && !location.searchStr
            ? ""
            : `?redirect=${encodeURIComponent(pathWithSearch)}`;
        window.location.replace(`/login${redirect}`);
        return;
      }
      if (pathname === "/register") {
        const redirect = location.searchStr || "";
        window.location.replace(`/login${redirect}`);
        return;
      }
    }
    if (!isAuthed && isAdminRoute(pathname)) {
      const redirect = encodeURIComponent(pathWithSearch);
      window.location.replace(`/login?redirect=${redirect}`);
      return;
    }
    if (!isAuthed && requiresAuth(pathname)) {
      const redirect = encodeURIComponent(pathWithSearch);
      window.location.replace(`/login?redirect=${redirect}`);
      return;
    }
    if (isAdminRoute(pathname) && !isAdmin) {
      window.location.replace("/");
      return;
    }
  }, [
    isAuthed,
    isAdmin,
    isGuest,
    instanceLoading,
    instance?.guestAllowed,
    registerStatus.data,
    status,
    pathname,
    pathWithSearch,
    location.searchStr,
    embedPage,
    publicPage,
    setSignedOut,
  ]);

  const authPage = isAuthPage(pathname);

  if (
    (status === "loading" && (requiresAuth(pathname) || isAdminRoute(pathname))) ||
    (instanceLoading && (!isAuthed || isGuest) && !authPage && !embedPage)
  ) {
    return (
      <div className="min-h-screen bg-app text-fg flex items-center justify-center">
        <p className="text-sm text-fg-muted">{m.ui_loading_session()}</p>
      </div>
    );
  }

  if (notFoundPage) {
    return <NotFoundPage />;
  }

  const isGuestDisabled = instance?.guestAllowed === false;
  const isRegistrationDisabled = Boolean(
    registerStatus.data &&
      !registerStatus.data.allowRegistration &&
      !registerStatus.data.bootstrapAvailable,
  );

  if (
    isGuestDisabled &&
    authReady &&
    (!isAuthed || isGuest) &&
    !authPage &&
    !embedPage &&
    !publicPage
  ) {
    if (
      isRegistrationDisabled ||
      registerStatus.isLoading ||
      (!registerStatus.data && !registerStatus.isError)
    ) {
      return (
        <div className="min-h-screen bg-app text-fg flex items-center justify-center">
          <p className="text-sm text-fg-muted">{m.ui_loading_session()}</p>
        </div>
      );
    }
    return <GuestDisabledScreen />;
  }

  if (authPage) {
    return <AuthShell />;
  }

  if (publicPage && !isAuthed) {
    return (
      <div className="min-h-screen bg-app text-fg">
        <Outlet />
      </div>
    );
  }

  if (hideEverythingPage) {
    return (
      <div className="min-h-screen bg-[#050806] text-white">
        <Outlet />
      </div>
    );
  }

  if (shortsPage) {
    const shortsMainClass = `transition-[margin] duration-200 ${
      isMobile ? "ml-0" : collapsed ? "ml-14" : "typetype-sidebar-offset"
    }`;
    return (
      <div className="min-h-screen bg-app text-fg">
        <ServerStatusHost />
        <ReleaseNotice announces={false} />
        <Navbar />
        <Sidebar />
        <main
          className={shortsMainClass}
          style={{ paddingTop: "calc(3.5rem + env(safe-area-inset-top, 0px))" }}
        >
          <Outlet />
        </main>
      </div>
    );
  }

  if (embedPage) {
    return (
      <EmbedFrame autoplay={embedAutoplay}>
        <Outlet />
      </EmbedFrame>
    );
  }

  const topPadding = watchPage
    ? undefined
    : { paddingTop: "calc(3.5rem + env(safe-area-inset-top, 0px))" };
  const showTabBar =
    isMobile && !shortsPage && !watchCinemaPage && !watchWebFullscreenPage && !embedPage;
  const mainBottomPad = showTabBar ? "" : "pb-5 sm:pb-6";
  const mainStyle: React.CSSProperties = {
    ...topPadding,
    ...(showTabBar ? { paddingBottom: "calc(4.5rem + env(safe-area-inset-bottom, 0px))" } : {}),
    ...(isMobile
      ? {
          paddingLeft: "max(0.5rem, env(safe-area-inset-left, 0px))",
          paddingRight: "max(0.5rem, env(safe-area-inset-right, 0px))",
        }
      : {}),
  };
  const mainClasses = watchWebFullscreenPage
    ? "watch-page-main p-0 m-0 w-full h-full"
    : watchCinemaPage
      ? "watch-page-main transition-all duration-200 ml-0"
      : `watch-page-main px-2 sm:px-3 ${mainBottomPad} transition-all duration-200 ${
          isMobile ? "ml-0" : collapsed ? "ml-14" : "typetype-sidebar-offset"
        }`;

  return (
    <div
      className={`typetype-shell min-h-screen bg-app text-fg relative ${watchPage ? "watch-page-shell watch-page-shell-dark" : ""} ${
        watchWebFullscreenPage ? "watch-web-fullscreen" : ""
      }`}
    >
      <PersistentWatchPlayer />
      <ServerStatusHost />
      <HiddenVideoToast />
      {!watchWebFullscreenPage && <ReleaseNotice />}
      <AmbientLightHost disabled={watchWebFullscreenPage} />
      {!watchWebFullscreenPage && (
        <div className="watch-page-chrome">
          <Navbar />
        </div>
      )}
      {!watchWebFullscreenPage &&
        (watchCinemaPage ? !isMobile && <Sidebar overlay /> : <Sidebar />)}
      <main
        className={`${mainClasses} ${pathname === "/subscriptions/groups" ? "sg-page" : ""}`}
        style={mainStyle}
      >
        <Outlet />
        {!watchWebFullscreenPage && <AppFooter />}
      </main>
      {showTabBar && (
        <div className="watch-page-chrome">
          <MobileTabBar />
        </div>
      )}
    </div>
  );
}
export const Route = createRootRoute({ component: RootLayoutContent });
