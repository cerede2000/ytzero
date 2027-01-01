import type { VideoStream } from "../types/stream";
import { detectProvider } from "./provider";
import { proxyImage } from "./proxy";
import { toPublicWatchParam, toWatchSourceUrl, youtubeThumbnailUrl } from "./watch-url";

export type ShortsRouteTarget = {
  publicParam: string;
  sourceUrl: string;
};

export function resolveShortsRouteTarget(value: string | undefined): ShortsRouteTarget | null {
  const trimmed = value?.trim();
  if (!trimmed) return null;
  const sourceUrl = toWatchSourceUrl(trimmed);
  if (detectProvider(sourceUrl) === "unknown") return null;
  const publicParam = toPublicWatchParam(sourceUrl);
  return { publicParam, sourceUrl: toWatchSourceUrl(publicParam) };
}

export function shortsRouteKey(value: string): string {
  return resolveShortsRouteTarget(value)?.publicParam ?? value.trim();
}

export function shortsPathRedirectSearch(value: string): { v: string } | null {
  const target = resolveShortsRouteTarget(value);
  return target ? { v: target.publicParam } : null;
}

export function createShortsRouteEntry(value: string | undefined): VideoStream | null {
  const target = resolveShortsRouteTarget(value);
  if (!target) return null;
  const rawThumbnail = youtubeThumbnailUrl(target.sourceUrl) ?? "";
  return {
    id: target.sourceUrl,
    title: "",
    thumbnail: proxyImage(rawThumbnail, "poster"),
    rawThumbnail,
    rawChannelAvatar: "",
    channelName: "",
    channelAvatar: "",
    views: 0,
    duration: 0,
    isShortFormContent: true,
  };
}

export function toPublicShortsUrl(sourceUrl: string, origin: string): string {
  const url = new URL("/shorts", origin);
  url.searchParams.set("v", shortsRouteKey(sourceUrl));
  return url.toString();
}
