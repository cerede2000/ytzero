import { withBilibiliBvid } from "./bilibili-av";

// Other address forms of the supported sites, rewritten as the ordinary page of the same video, list or channel.
const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;
const YOUTUBE_ID_PATHS = new Set(["embed", "v", "e", "watch"]);
const NICONICO_SHORT_VIDEO = /^(?:sm|nm|so)\d{1,12}$/;
const NICONICO_SHORT_LIVE = /^lv\d{1,12}$/;
const NICONICO_SHORT_CHANNEL = /^ch\d{1,12}$/;
const NUMBER = /^\d{1,20}$/;
const BILIBILI_ID = /^BV[A-Za-z0-9]{10}$/;
const TWITCH_LOGIN = /^[a-z0-9_]{1,25}$/i;
const TWITCH_CLIP = /^[A-Za-z0-9_-]{4,100}$/;

function hostIs(url: URL, domain: string): boolean {
  const host = url.hostname.toLowerCase();
  return host === domain || host.endsWith(`.${domain}`);
}

function youtubeUrl(url: URL, kind?: string, id?: string): string | null {
  const embedHost = hostIs(url, "youtube-nocookie.com");
  if (!embedHost && !hostIs(url, "youtube.com")) return null;
  const list = url.searchParams.get("list");
  const listOnly = kind === "embed" ? id === "videoseries" : kind === "watch" && !id;
  if (list && listOnly && !url.searchParams.get("v")) {
    return `https://www.youtube.com/playlist?${new URLSearchParams({ list }).toString()}`;
  }
  if (!kind || !YOUTUBE_ID_PATHS.has(kind) || !id || !YOUTUBE_ID.test(id)) return null;
  const search = new URLSearchParams({ v: id });
  const start = url.searchParams.get("t") ?? url.searchParams.get("start");
  if (list) search.set("list", list);
  if (start) search.set("t", start);
  return `https://www.youtube.com/watch?${search.toString()}`;
}

function niconicoUrl(url: URL, kind?: string, id?: string, rest?: string): string | null {
  if (!hostIs(url, "nico.ms") || !kind || rest) return null;
  if (id) {
    const known = kind === "mylist" || kind === "series" || kind === "user";
    return known && NUMBER.test(id) ? `https://www.nicovideo.jp/${kind}/${id}` : null;
  }
  if (NICONICO_SHORT_VIDEO.test(kind)) return `https://www.nicovideo.jp/watch/${kind}`;
  if (NICONICO_SHORT_LIVE.test(kind)) return `https://live.nicovideo.jp/watch/${kind}`;
  return NICONICO_SHORT_CHANNEL.test(kind) ? `https://ch.nicovideo.jp/channel/${kind}` : null;
}

function bilibiliUrl(url: URL, kind?: string, id?: string): string | null {
  if (!hostIs(url, "bilibili.com")) return null;
  if (hostIs(url, "m.bilibili.com") && kind === "space" && id && NUMBER.test(id)) {
    return `https://space.bilibili.com/${id}`;
  }
  const aid = url.searchParams.get("aid");
  const inPath = kind === "s" && id === "video" ? url.pathname.split("/")[3] : kind;
  const candidate = url.searchParams.get("bvid") ?? (aid ? `av${aid}` : inPath);
  const bvid = candidate ? withBilibiliBvid(candidate) : "";
  if (!BILIBILI_ID.test(bvid)) return null;
  const page = url.searchParams.get("p") ?? url.searchParams.get("page");
  return `https://www.bilibili.com/video/${bvid}${page && NUMBER.test(page) ? `?p=${page}` : ""}`;
}

function twitchUrl(url: URL, kind?: string, id?: string, rest?: string): string | null {
  if (!hostIs(url, "twitch.tv")) return null;
  if (hostIs(url, "clips.twitch.tv") && kind === "embed") {
    const clip = url.searchParams.get("clip") ?? "";
    return TWITCH_CLIP.test(clip) ? `https://clips.twitch.tv/${clip}` : null;
  }
  const time = url.searchParams.get("t");
  const suffix = time ? `?${new URLSearchParams({ t: time }).toString()}` : "";
  if (hostIs(url, "player.twitch.tv")) {
    const channel = url.searchParams.get("channel") ?? "";
    const video = url.searchParams.get("video")?.replace(/^v/, "") ?? "";
    if (NUMBER.test(video)) return `https://www.twitch.tv/videos/${video}${suffix}`;
    return TWITCH_LOGIN.test(channel) ? `https://www.twitch.tv/${channel}` : null;
  }
  const channelVideo = (id === "v" || id === "video") && rest && NUMBER.test(rest);
  return kind && channelVideo ? `https://www.twitch.tv/videos/${rest}${suffix}` : null;
}

export function canonicalLink(url: URL): URL {
  const [kind, id, rest] = url.pathname.split("/").filter(Boolean);
  const href =
    youtubeUrl(url, kind, id) ??
    niconicoUrl(url, kind, id, rest) ??
    bilibiliUrl(url, kind, id) ??
    twitchUrl(url, kind, id, rest);
  return href ? new URL(href) : url;
}
