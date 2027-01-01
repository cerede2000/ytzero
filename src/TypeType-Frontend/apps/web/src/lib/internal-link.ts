import {
  isBilibiliCollectionUrl,
  parseBilibiliCollectionParams,
  toCanonicalBilibiliCollectionUrl,
} from "./api-bilibili-channel-collections";
import { canonicalLink } from "./canonical-link";
import { channelAliasLink, youtubeChannelLinkTab } from "./channel-alias-url";
import { type ChannelTab, channelRoutePath, toCanonicalChannelRoute } from "./channel-route-url";
import { externalPagePath } from "./external-page-link";
import { parseStartTime } from "./parse-start-time";
import { niconicoPlaylistParam, niconicoPlaylistUrl, youtubePlaylistId } from "./playlist-url";
import { twitchUrlTarget } from "./twitch-url";
import { toPublicWatchParam, watchServiceId } from "./watch-url";

const LIST_ID = /^[A-Za-z0-9_-]{10,64}$/;
const START_TIME = /^(?:\d{1,6}|(?=\d)(?:\d{1,3}h)?(?:\d{1,3}m)?(?:\d{1,5}s)?)$/;
const UNSUPPORTED = -1;
const BILIBILI_LIST_NUMBER = /^\d{1,20}$/;
const BILIBILI_SHORT_CODE = /^[A-Za-z0-9]{4,16}$/;

function webUrl(href: string): URL | null {
  try {
    const url = new URL(href.trim());
    return url.protocol === "https:" || url.protocol === "http:" ? url : null;
  } catch {
    return null;
  }
}

// A list the playlist page opens from its short `list` param.
export function isListParam(list: string): boolean {
  return LIST_ID.test(list) || niconicoPlaylistUrl(list) !== null;
}

function bilibiliListPath(href: string): string | null {
  const list = isBilibiliCollectionUrl(href) ? parseBilibiliCollectionParams(href) : null;
  if (!list || !BILIBILI_LIST_NUMBER.test(list.id) || !/^\d{0,20}$/.test(list.mid)) return null;
  const url = toCanonicalBilibiliCollectionUrl(href);
  return `/playlist?${new URLSearchParams({ url }).toString()}`;
}

export function watchPath(url: URL): string | null {
  if (watchServiceId(url.href, UNSUPPORTED) === UNSUPPORTED) return null;
  const search = new URLSearchParams({ v: toPublicWatchParam(url.href) });
  const list = url.searchParams.get("list");
  if (list && isListParam(list)) search.set("list", list);
  const start = url.searchParams.get("t");
  if (start && START_TIME.test(start)) search.set("t", start);
  return `/watch?${search.toString()}`;
}

function withChannelTab(path: string, tab: ChannelTab): string {
  if (tab === "videos") return path;
  return `${path}${path.includes("?") ? "&" : "?"}tab=${tab}`;
}

// YouTube wraps links in descriptions in redirects that would report the click and hide the destination.
export function unwrapRedirectLink(href: string): string {
  const url = webUrl(href);
  const host = url?.hostname.toLowerCase();
  if (!url || (host !== "youtube.com" && !host?.endsWith(".youtube.com"))) return href;
  if (url.pathname === "/redirect") {
    const target = webUrl(url.searchParams.get("q") ?? "");
    return target ? target.href : href;
  }
  if (url.pathname === "/attribution_link") {
    const path = url.searchParams.get("u") ?? "";
    if (path.startsWith("/") && !path.startsWith("//")) return `https://www.youtube.com${path}`;
  }
  return href;
}

// b23.tv share links hide their video behind a redirect that only the server follows.
export function bilibiliShortCode(href: string): string | null {
  const url = webUrl(href);
  if (url?.hostname.toLowerCase() !== "b23.tv") return null;
  const code = url.pathname.slice(1);
  return BILIBILI_SHORT_CODE.test(code) ? code : null;
}

// Only identifiers that passed a strict pattern reach the internal route, never the link itself.
export function resolveInternalLink(href: string, options: { twitch: boolean }): string | null {
  const parsed = webUrl(unwrapRedirectLink(href));
  if (!parsed) return null;
  const url = canonicalLink(parsed);
  const watch = watchPath(url);
  if (watch) return watch;
  const playlist = youtubePlaylistId(url.href);
  if (playlist && LIST_ID.test(playlist)) {
    return `/playlist?${new URLSearchParams({ list: playlist }).toString()}`;
  }
  const niconicoList = niconicoPlaylistParam(url.href);
  if (niconicoList) return `/playlist?${new URLSearchParams({ list: niconicoList }).toString()}`;
  const bilibiliList = bilibiliListPath(url.href);
  if (bilibiliList) return bilibiliList;
  const channel = toCanonicalChannelRoute(url.href);
  if (channel) {
    return withChannelTab(
      `/channel/${channel.provider}/${channel.id}`,
      youtubeChannelLinkTab(url.href),
    );
  }
  const alias = channelAliasLink(url.href);
  if (alias) return withChannelTab(channelRoutePath(alias.url), alias.tab);
  const twitch = options.twitch ? twitchUrlTarget(url.href) : null;
  if (twitch) {
    const search = new URLSearchParams(twitch);
    const start = url.searchParams.get("t") ?? "";
    if ("v" in twitch && START_TIME.test(start)) search.set("t", String(parseStartTime(start)));
    return `/twitch/watch?${search.toString()}`;
  }
  return externalPagePath(url, options);
}
