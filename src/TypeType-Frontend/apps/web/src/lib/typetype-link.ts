import { canonicalChannelSourceUrl, toChannelSourceUrl } from "./channel-route-url";
import { isListParam, resolveInternalLink, watchPath } from "./internal-link";
import { isManagedPlaylistId } from "./playlist-url";
import { toWatchSourceUrl } from "./watch-url";

type Options = { twitch: boolean; origin: string };

const PROVIDER_HOST =
  /(?:^|\.)(?:youtube\.com|youtu\.be|nicovideo\.jp|nico\.ms|bilibili\.com|b23\.tv|twitch\.tv)$/i;
const SHORT_ID = /^[A-Za-z0-9_-]{11}$/;
const PROVIDER = /^(?:youtube|bilibili|niconico)$/;
const CHANNEL_TAB = /^(?:live|playlists|courses|posts)$/;
const TWITCH_PATH =
  /^\/twitch(?:\/(?:watch|search|channel\/[a-z0-9_]{1,25}|category\/[a-z0-9-]{1,100}|tag\/[^/]{1,150}))?$/;

function videoPath(video: string, url: URL): string | null {
  if (!video) return null;
  let source: URL;
  try {
    source = new URL(toWatchSourceUrl(video));
  } catch {
    return null;
  }
  const list = url.searchParams.get("list");
  const start = url.searchParams.get("t");
  if (list && !isManagedPlaylistId(list)) source.searchParams.set("list", list);
  if (start) source.searchParams.set("t", start);
  return watchPath(source);
}

function channelPath(url: URL, options: Options, first?: string, second?: string): string | null {
  const provider = first?.match(PROVIDER)?.[0] as "youtube" | "bilibili" | "niconico" | undefined;
  const named = provider && second ? canonicalChannelSourceUrl({ provider, id: second }) : null;
  const source = named ?? (first ? toChannelSourceUrl(first) : url.searchParams.get("url"));
  const path = source ? resolveInternalLink(source, options) : null;
  if (!path?.startsWith("/channel")) return null;
  const tab = url.searchParams.get("tab") ?? "";
  if (!CHANNEL_TAB.test(tab) || path.includes("tab=")) return path;
  return `${path}${path.includes("?") ? "&" : "?"}tab=${tab}`;
}

function playlistPath(url: URL, options: Options): string | null {
  const list = url.searchParams.get("list");
  if (list && isListParam(list)) return `/playlist?${new URLSearchParams({ list }).toString()}`;
  return resolveInternalLink(url.searchParams.get("url") ?? list ?? "", options);
}

// Links copied from TypeType: this instance opens any of its own pages, another one only what both can show.
export function typetypeLinkPath(href: string, options: Options): string | null {
  const url = new URL(href);
  if (url.origin === options.origin) return `${url.pathname}${url.search}${url.hash}`;
  if (PROVIDER_HOST.test(url.hostname)) return null;
  const [page, first, second] = url.pathname.split("/").filter(Boolean);
  if (page === "watch" && !first) return videoPath(url.searchParams.get("v") ?? "", url);
  if (page === "embed" && first) return videoPath(first, url);
  if (page === "shorts") {
    const id = first ?? url.searchParams.get("v") ?? "";
    return SHORT_ID.test(id) ? `/shorts/${id}` : null;
  }
  if (page === "channel") return channelPath(url, options, first, second);
  if (page === "playlist") return playlistPath(url, options);
  if (page === "search" && /^\d$/.test(url.searchParams.get("service") ?? "")) {
    return `/search${url.search}`;
  }
  return options.twitch && TWITCH_PATH.test(url.pathname) ? `${url.pathname}${url.search}` : null;
}
