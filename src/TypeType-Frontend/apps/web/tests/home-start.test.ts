import { afterEach, beforeEach, expect, test } from "bun:test";
import { QueryClient } from "@tanstack/react-query";
import { readCachedSettings } from "../src/hooks/use-current-settings";
import { startHome } from "../src/lib/home-start";
import { writeSettingsCache } from "../src/lib/settings-cache";
import { useAuthStore } from "../src/stores/auth-store";
import type { AuthMe } from "../src/types/auth";
import type { SettingsItem } from "../src/types/user";

const USER = "home-start-user";
const realFetch = globalThis.fetch;
let asked: string[] = [];
let client: QueryClient;

beforeEach(() => {
  asked = [];
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    asked.push(new URL(String(input), "http://localhost").pathname.replace(/^\/api/, ""));
    return Response.json({ items: [], total: 0 });
  }) as typeof fetch;
  useAuthStore.setState({
    token: "token",
    me: { id: USER, role: "user" } as AuthMe,
    status: "authenticated",
  });
});

afterEach(() => {
  client.clear();
  globalThis.fetch = realFetch;
  localStorage.clear();
  useAuthStore.setState({ token: null, me: null, status: "signed_out" });
});

function remember(settings: Partial<SettingsItem>): void {
  writeSettingsCache({ ...readCachedSettings(USER), ...settings }, USER);
}

test("asks for nothing without a session", () => {
  useAuthStore.setState({ token: null, me: null, status: "signed_out" });
  startHome(client);
  expect(asked).toEqual([]);
});

test("asks only for the settings when they are not known yet", () => {
  startHome(client);
  expect(asked).toEqual(["/settings"]);
});

test("asks for all the content once, with the settings of the last visit", () => {
  remember({});
  startHome(client);
  startHome(client);
  expect(asked.toSorted()).toEqual([
    "/blocked/channels",
    "/blocked/keywords",
    "/blocked/videos",
    "/history",
    "/recommendations/home",
    "/settings",
  ]);
});

test("does not ask for the sections that are hidden", () => {
  remember({ hideContinueWatching: true, hideHomeRecommendations: true });
  startHome(client);
  expect(asked).toEqual(["/settings"]);
});
