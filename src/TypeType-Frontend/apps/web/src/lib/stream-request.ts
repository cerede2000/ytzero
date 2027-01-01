import { API_BASE as BASE } from "./env";
import { detectProvider } from "./provider";

// Asks for the qualities of a live that YouTube's HLS leaves out; a server that does not know it answers HLS alone.
const LIVE_SABR = "&liveSabr=true";

export function streamEndpoint(url: string, knownLive = false, preview = false): string {
  const provider = detectProvider(url);
  const path = providerStreamPath(provider, knownLive);
  const live = provider === "youtube" ? LIVE_SABR : "";
  return `${BASE}${path}?url=${encodeURIComponent(url)}${live}${preview ? "&intent=preview" : ""}`;
}

/** Where the player will start, and the usual codecs this browser lacks: the server prepares that very playback. */
export type BootstrapStart = { linkSeconds?: number; savedMs?: number; without?: string[] };

export function sabrBootstrapEndpoint(
  url: string,
  quality?: number,
  start: BootstrapStart = {},
): string | null {
  if (detectProvider(url) !== "youtube") return null;
  const asked = quality ? `&quality=${quality}` : "";
  const from = start.linkSeconds
    ? `&t=${Math.floor(start.linkSeconds)}`
    : start.savedMs
      ? `&savedMs=${Math.round(start.savedMs)}`
      : "";
  const without = start.without?.length ? `&without=${start.without.join(",")}` : "";
  return `${BASE}/streams/youtube/sabr/bootstrap?url=${encodeURIComponent(url)}${LIVE_SABR}${asked}${from}${without}`;
}

function providerStreamPath(provider: ReturnType<typeof detectProvider>, knownLive: boolean) {
  if (provider === "youtube") return knownLive ? "/streams/youtube/live" : "/streams/youtube/sabr";
  if (provider === "nicovideo") return "/streams/niconico";
  if (provider === "bilibili") return "/streams/bilibili";
  // Any other link belongs to a plugin service: the server finds the plugin that claims its host.
  return "/streams/plugin";
}

export function streamQueryKey(
  url: string,
  authenticated: boolean,
  ownerId?: string | null,
  knownLive = false,
): readonly ["stream", string, string] {
  const scope = authenticated && ownerId ? `auth:${ownerId}` : authenticated ? "auth" : "anon";
  return ["stream", url, knownLive ? `live:${scope}` : scope];
}

export function sabrBootstrapQueryKey(
  url: string,
  authenticated: boolean,
  ownerId?: string | null,
): readonly ["stream-bootstrap", string, string] {
  const scope = authenticated && ownerId ? `auth:${ownerId}` : authenticated ? "auth" : "anon";
  return ["stream-bootstrap", url, scope];
}
