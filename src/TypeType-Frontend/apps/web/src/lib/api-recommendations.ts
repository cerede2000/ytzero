import { getLocale } from "../paraglide/runtime.js";
import type { HomeRecommendationsResponse } from "../types/api";
import type { ShortsNextRequest, ShortsNextResponse } from "../types/shorts";
import { clientTimezone } from "./client-timezone";
import { API_BASE as BASE } from "./env";
import { requestWithSession } from "./session-request";

export type RecommendationIntent = "quick" | "deep" | "auto";

export async function fetchHomeRecommendations(
  service: number,
  limit: number,
  cursor?: string,
  intent: RecommendationIntent = "auto",
): Promise<HomeRecommendationsResponse> {
  const search = new URLSearchParams({
    service: String(service),
    limit: String(limit),
    intent,
    locale: getLocale(),
    timezone: clientTimezone(),
  });
  if (cursor) search.set("cursor", cursor);
  return requestWithSession(`${BASE}/recommendations/home?${search.toString()}`);
}

export async function fetchShortsRecommendations(
  limit: number,
  cursor?: string,
): Promise<HomeRecommendationsResponse> {
  const search = new URLSearchParams({ service: "0", limit: String(limit) });
  if (cursor) search.set("cursor", cursor);
  return requestWithSession(`${BASE}/recommendations/shorts?${search.toString()}`);
}

export async function fetchNextShorts(
  body: ShortsNextRequest,
  keepalive = false,
): Promise<ShortsNextResponse> {
  return requestWithSession(`${BASE}/recommendations/shorts/next`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    keepalive,
  });
}

export async function forgetShortsTaste(): Promise<void> {
  return requestWithSession(`${BASE}/recommendations/shorts/taste`, { method: "DELETE" });
}
