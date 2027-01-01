import { expect, test } from "bun:test";
import {
  nextServiceRoute,
  nextTwitchSearchRoute,
  SERVICE_OPTIONS,
  searchRouteService,
  serviceAlternatives,
} from "../src/lib/service-options";

test("exposes YouTube, NicoNico and BiliBili in the navbar order", () => {
  expect(SERVICE_OPTIONS.map((service) => service.id)).toEqual([0, 6, 5]);
});

test("excludes the active service from navbar alternatives, plugin services included", () => {
  const options = [...SERVICE_OPTIONS, { id: 1001, label: "PeerTube", color: "#8b8b93" }];
  expect(serviceAlternatives(options, 6).map((service) => service.label)).toEqual([
    "YouTube",
    "BiliBili",
    "PeerTube",
  ]);
  expect(serviceAlternatives(options, 1001).map((service) => service.id)).toEqual([0, 6, 5]);
});

test("keeps the current search query when switching service", () => {
  expect(nextServiceRoute("/search", "?q=lofi&service=0", 5)).toEqual({
    to: "/search",
    search: { q: "lofi", service: 5 },
  });
});

test("routes between the dedicated session pages", () => {
  expect(nextServiceRoute("/youtube-session", "", 5)).toEqual({
    to: "/bilibili-session",
    search: { redirect: undefined },
  });
  expect(nextServiceRoute("/bilibili-session", "?returnTo=%2Fwatch", 0)).toEqual({
    to: "/youtube-session",
    search: { returnTo: undefined },
  });
});

test("moves a search between the services and Twitch", () => {
  expect(nextTwitchSearchRoute("/search", "?q=lofi&service=0")).toEqual({
    to: "/twitch/search",
    search: { q: "lofi" },
  });
  expect(nextServiceRoute("/twitch/search", "?q=lofi", 0)).toEqual({
    to: "/search",
    search: { q: "lofi", service: 0 },
  });
  expect(nextTwitchSearchRoute("/", "")).toBeNull();
});

test("keeps a plugin service named by the search link or chosen as default", () => {
  expect(searchRouteService("/search", "?q=test&service=1001", 0)).toBe(1001);
  expect(searchRouteService("/", "", 1001)).toBe(1001);
  expect(searchRouteService("/search", "?q=test", 6)).toBe(6);
});

test("falls back to YouTube when the search link names a broken service", () => {
  expect(searchRouteService("/search", "?q=test&service=abc", 5)).toBe(0);
  expect(searchRouteService("/search", "?q=test&service=-1", 5)).toBe(0);
});
