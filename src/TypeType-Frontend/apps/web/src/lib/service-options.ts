import { siBilibili, siNiconico, siTwitch, siYoutube } from "simple-icons";
import type { ServiceId } from "../types/user";

export type ServiceOption = {
  id: ServiceId;
  label: string;
  path?: string;
  image?: string;
  color: string;
};

export const SERVICE_OPTIONS: ServiceOption[] = [
  { id: 0, label: "YouTube", path: siYoutube.path, color: "#FF0000" },
  { id: 6, label: "NicoNico", path: siNiconico.path, color: "#aaaaaa" },
  { id: 5, label: "BiliBili", path: siBilibili.path, color: "#00A1D6" },
];

export function serviceAlternatives(
  options: ServiceOption[],
  activeService: ServiceId,
): ServiceOption[] {
  return options.filter((service) => service.id !== activeService);
}

export const TWITCH_SEARCH_OPTION = { label: "Twitch", path: siTwitch.path, color: "#9146FF" };

export type ServiceNavigation =
  | { to: "/search"; search: { q: string; service: ServiceId } }
  | { to: "/twitch/search"; search: { q: string } }
  | { to: "/bilibili-session"; search: { redirect: undefined } }
  | { to: "/youtube-session"; search: { returnTo: undefined } };

export function nextServiceRoute(
  pathname: string,
  searchStr: string,
  service: ServiceId,
): ServiceNavigation | null {
  if (pathname === "/youtube-session" && service === 5) {
    return { to: "/bilibili-session", search: { redirect: undefined } };
  }
  if (pathname === "/bilibili-session" && service === 0) {
    return { to: "/youtube-session", search: { returnTo: undefined } };
  }
  if (pathname !== "/search" && pathname !== "/twitch/search") return null;
  const q = new URLSearchParams(searchStr).get("q") ?? "";
  return { to: "/search", search: { q, service } };
}

export function nextTwitchSearchRoute(
  pathname: string,
  searchStr: string,
): ServiceNavigation | null {
  if (pathname !== "/search") return null;
  return { to: "/twitch/search", search: { q: new URLSearchParams(searchStr).get("q") ?? "" } };
}

// The search page keeps the service its link names, plugin services included; a missing or broken id falls back to
// the viewer's default service.
export function searchRouteService(
  pathname: string,
  searchStr: string,
  fallback: ServiceId,
): ServiceId {
  const params = new URLSearchParams(searchStr);
  const requested =
    pathname === "/search" && params.has("service") ? Number(params.get("service")) : fallback;
  return Number.isInteger(requested) && requested >= 0 ? requested : 0;
}
