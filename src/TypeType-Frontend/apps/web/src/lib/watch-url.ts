import { withBilibiliBvid } from "./bilibili-av";

const YOUTUBE_VIDEO_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;
const NICONICO_VIDEO_ID_PATTERN = /^(sm|nm|so)\d+$/i;
const BILIBILI_VIDEO_ID_PATTERN = /^BV[A-Za-z0-9]{10}$/i;
const BILIBILI_WATCH_PARAM_PATTERN = /^(BV[A-Za-z0-9]{10})(?:\?p=(\d+))?$/i;
// Lives get a short watch param too, never a full URL. The dot keeps it apart from an 11 character YouTube id, which
// a NicoNico live id such as lv345678912 would otherwise look like.
const NICONICO_LIVE_ID_PATTERN = /^(?:lv|ch)\d{1,12}$/i;
const NICONICO_LIVE_PARAM_PATTERN = /^nicolive\.((?:lv|ch)\d{1,12})$/i;
const BILIBILI_LIVE_PARAM_PATTERN = /^bililive\.(\d{1,12})$/i;
// Plugin videos keep their own address in the watch param, only without "https://": framatube.org/w/eJnnfc8qq5.
const PLUGIN_WATCH_PARAM_PATTERN = /^[a-z0-9-]+(?:\.[a-z0-9-]+)+(?::\d{1,5})?\/\S+$/i;

type WatchRouteSearch = {
  v: string;
};

function hostMatches(host: string, domain: string): boolean {
  return host === domain || host.endsWith(`.${domain}`);
}

function parseUrl(value: string): URL | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  try {
    return new URL(trimmed);
  } catch {
    try {
      if (trimmed.startsWith("/")) {
        return new URL(trimmed, "https://www.youtube.com");
      }
      return new URL(`https://${trimmed}`);
    } catch {
      return null;
    }
  }
}

function isSupportedVideoHost(host: string): boolean {
  return (
    host === "youtu.be" ||
    hostMatches(host, "youtube.com") ||
    host === "nico.ms" ||
    hostMatches(host, "nicovideo.jp") ||
    host === "b23.tv" ||
    hostMatches(host, "bilibili.com")
  );
}

function niconicoLiveIdFromUrl(value: string): string | null {
  const parsed = parseUrl(value);
  if (parsed?.hostname.toLowerCase() !== "live.nicovideo.jp") return null;
  const [kind, id] = parsed.pathname.split("/").filter(Boolean);
  return kind === "watch" && id && NICONICO_LIVE_ID_PATTERN.test(id)
    ? `nicolive.${id.toLowerCase()}`
    : null;
}

function bilibiliLiveParamFromUrl(value: string): string | null {
  const parsed = parseUrl(value);
  if (parsed?.hostname.toLowerCase() !== "live.bilibili.com") return null;
  const [room, extra] = parsed.pathname.split("/").filter(Boolean);
  return room && !extra && /^\d{1,12}$/.test(room) ? `bililive.${room}` : null;
}

function isValidWatchQueryParam(host: string, v: string): boolean {
  if (host === "youtu.be" || hostMatches(host, "youtube.com")) {
    return YOUTUBE_VIDEO_ID_PATTERN.test(v);
  }
  if (host === "nico.ms" || hostMatches(host, "nicovideo.jp")) {
    return NICONICO_VIDEO_ID_PATTERN.test(v);
  }
  if (host === "b23.tv" || hostMatches(host, "bilibili.com")) {
    return BILIBILI_WATCH_PARAM_PATTERN.test(withBilibiliBvid(v));
  }
  return false;
}

function youtubeIdFromPath(pathname: string, short: boolean): string | null {
  const segments = pathname.split("/").filter(Boolean);
  const nestedVideoPath =
    segments[0] === "shorts" || segments[0] === "embed" || segments[0] === "live";
  // Only youtu.be puts the id first: youtube.com/name is a channel, even with a name of 11 characters.
  const candidate = nestedVideoPath ? segments[1] : short ? segments[0] : undefined;
  return candidate && YOUTUBE_VIDEO_ID_PATTERN.test(candidate) ? candidate : null;
}

function youtubeVideoIdFromUrl(value: string): string | null {
  const parsed = parseUrl(value);
  if (!parsed) return null;
  const host = parsed.hostname.toLowerCase();
  if (host === "youtu.be") return youtubeIdFromPath(parsed.pathname, true);
  if (!hostMatches(host, "youtube.com")) return null;
  const watchId = parsed.searchParams.get("v");
  if (watchId && YOUTUBE_VIDEO_ID_PATTERN.test(watchId)) return watchId;
  return youtubeIdFromPath(parsed.pathname, false);
}

function niconicoVideoIdFromUrl(value: string): string | null {
  const parsed = parseUrl(value);
  if (!parsed || !hostMatches(parsed.hostname.toLowerCase(), "nicovideo.jp")) return null;
  const segments = parsed.pathname.split("/").filter(Boolean);
  const candidate = segments[0] === "watch" ? segments[1] : null;
  return candidate && NICONICO_VIDEO_ID_PATTERN.test(candidate) ? candidate : null;
}

function bilibiliWatchParamFromUrl(value: string): string | null {
  const parsed = parseUrl(value);
  if (!parsed || !hostMatches(parsed.hostname.toLowerCase(), "bilibili.com")) return null;
  const segments = parsed.pathname.split("/").filter(Boolean);
  const candidate = segments[0] === "video" && segments[1] ? withBilibiliBvid(segments[1]) : null;
  if (!candidate || !BILIBILI_VIDEO_ID_PATTERN.test(candidate)) return null;
  const page = Number(parsed.searchParams.get("p") ?? "1");
  return Number.isSafeInteger(page) && page > 1 ? `${candidate}?p=${page}` : candidate;
}

export function isYoutubeShortShareUrl(value: string): boolean {
  const parsed = parseUrl(value);
  return Boolean(
    parsed &&
      parsed.hostname.toLowerCase() === "youtu.be" &&
      youtubeIdFromPath(parsed.pathname, true),
  );
}

export function youtubeVideoId(value: string): string | null {
  const trimmed = value.trim();
  return YOUTUBE_VIDEO_ID_PATTERN.test(trimmed) ? trimmed : youtubeVideoIdFromUrl(trimmed);
}

export function youtubeThumbnailUrl(value: string): string | null {
  const videoId = youtubeVideoId(value);
  return videoId ? `https://i.ytimg.com/vi/${videoId}/hq720.jpg` : null;
}

export function toWatchSourceUrl(value: string): string {
  const trimmed = withBilibiliBvid(value.trim());
  const niconicoLive = trimmed.match(NICONICO_LIVE_PARAM_PATTERN);
  if (niconicoLive) return `https://live.nicovideo.jp/watch/${niconicoLive[1]?.toLowerCase()}`;
  const bilibiliLive = trimmed.match(BILIBILI_LIVE_PARAM_PATTERN);
  if (bilibiliLive) return `https://live.bilibili.com/${bilibiliLive[1]}`;
  if (YOUTUBE_VIDEO_ID_PATTERN.test(trimmed)) {
    return `https://www.youtube.com/watch?v=${trimmed}`;
  }
  if (NICONICO_VIDEO_ID_PATTERN.test(trimmed)) {
    return `https://www.nicovideo.jp/watch/${trimmed}`;
  }
  const bilibili = trimmed.match(BILIBILI_WATCH_PARAM_PATTERN);
  if (bilibili) {
    const page = Number(bilibili[2] ?? "1");
    const suffix = Number.isSafeInteger(page) && page > 1 ? `?p=${page}` : "";
    return `https://www.bilibili.com/video/${bilibili[1]}${suffix}`;
  }
  const parsed = parseUrl(trimmed);
  if (parsed) {
    const host = parsed.hostname.toLowerCase();
    const v = parsed.searchParams.get("v");
    if (v && v !== trimmed && isValidWatchQueryParam(host, v)) {
      return toWatchSourceUrl(v);
    }
    const bilibili = bilibiliWatchParamFromUrl(trimmed);
    if (bilibili && /^\/video\/av/i.test(parsed.pathname)) return toWatchSourceUrl(bilibili);
    if (isSupportedVideoHost(host)) {
      return `${parsed.origin}${parsed.pathname}${parsed.search}${parsed.hash}`;
    }
  }
  return PLUGIN_WATCH_PARAM_PATTERN.test(trimmed) ? `https://${trimmed}` : trimmed;
}

function pluginWatchParamFromUrl(value: string): string | null {
  const parsed = value.startsWith("https://") ? parseUrl(value) : null;
  const host = parsed?.hostname.toLowerCase();
  // Saved Twitch videos keep their full address: the watch route reads it to send them to the Twitch player.
  if (!host || isSupportedVideoHost(host) || hostMatches(host, "twitch.tv")) return null;
  const param = value.slice("https://".length);
  return PLUGIN_WATCH_PARAM_PATTERN.test(param) ? param : null;
}

export function toPublicWatchParam(sourceUrl: string): string {
  const trimmed = withBilibiliBvid(sourceUrl.trim());
  const bilibiliMatch = trimmed.match(BILIBILI_WATCH_PARAM_PATTERN);
  if (bilibiliMatch) {
    const page = Number(bilibiliMatch[2] ?? "1");
    return Number.isSafeInteger(page) && page > 1
      ? `${bilibiliMatch[1]}?p=${page}`
      : bilibiliMatch[1];
  }
  if (YOUTUBE_VIDEO_ID_PATTERN.test(trimmed)) return trimmed;
  const parsed = parseUrl(trimmed);
  if (parsed) {
    const host = parsed.hostname.toLowerCase();
    const v = parsed.searchParams.get("v");
    if (v && v !== trimmed && isValidWatchQueryParam(host, v)) {
      return toPublicWatchParam(v);
    }
  }
  return (
    youtubeVideoIdFromUrl(trimmed) ??
    niconicoVideoIdFromUrl(trimmed) ??
    niconicoLiveIdFromUrl(trimmed) ??
    bilibiliWatchParamFromUrl(trimmed) ??
    bilibiliLiveParamFromUrl(trimmed) ??
    pluginWatchParamFromUrl(trimmed) ??
    trimmed
  );
}

export function watchServiceId(sourceUrl: string, fallback: number): number {
  const value = withBilibiliBvid(sourceUrl.trim());
  if (youtubeVideoId(value)) return 0;
  if (NICONICO_VIDEO_ID_PATTERN.test(value) || niconicoVideoIdFromUrl(value)) return 1;
  if (NICONICO_LIVE_PARAM_PATTERN.test(value) || niconicoLiveIdFromUrl(value)) return 1;
  if (BILIBILI_WATCH_PARAM_PATTERN.test(value) || bilibiliWatchParamFromUrl(value)) return 2;
  if (BILIBILI_LIVE_PARAM_PATTERN.test(value) || bilibiliLiveParamFromUrl(value)) return 2;
  return fallback;
}

export function watchRouteSearch(sourceUrl: string): WatchRouteSearch {
  return { v: toPublicWatchParam(sourceUrl) };
}

export function watchListSearch(
  sourceUrl: string,
  listId?: string,
): WatchRouteSearch & {
  list?: string;
} {
  const base = watchRouteSearch(sourceUrl);
  return listId ? { ...base, list: listId } : base;
}

export function toPublicWatchUrl(sourceUrl: string, origin: string): string {
  const url = new URL("/watch", origin);
  url.searchParams.set("v", toPublicWatchParam(sourceUrl));
  return url.toString();
}
