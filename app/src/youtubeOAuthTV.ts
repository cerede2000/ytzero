import { database } from "./database";
import { getUserSetting, setUserSetting } from "./db";
import { log } from "./logger";
import { youtubeFetch } from "./youtubeFetch";

/**
 * Signing a profile in the way a television does: the server shows a code, the
 * reader types it at google.com/device, and Google hands back tokens.
 *
 * The client is the public one the YouTube TV app ships with; it is not a
 * secret of this instance. The tokens are, and they stay in `user_settings`
 * under keys that no settings response or portable backup lists.
 */
const CLIENT_ID = "861556708454-d6dlm3lh05idd8npek18k6be8ba3oc68.apps.googleusercontent.com";
const CLIENT_SECRET = "SboVhoG9s0rNafixCSGGKXAT";
const SCOPE = "http://gdata.youtube.com https://www.googleapis.com/auth/youtube-paid-content";
const MODEL_NAME = "ytlr::";
const DEVICE_GRANT_TYPE = "http://oauth.net/grant_type/device/1.0";
const DEVICE_CODE_URL = "https://www.youtube.com/o/oauth2/device/code";
const TOKEN_URL = "https://www.youtube.com/o/oauth2/token";
const REVOKE_URL = "https://oauth2.googleapis.com/revoke";
const VERIFY_URL = "https://www.google.com/device";
const ACCOUNTS_LIST_URL = "https://www.youtube.com/youtubei/v1/account/accounts_list";
const TV_CLIENT_VERSION = "7.20250120.19.00";

const TIMEOUT_MS = 10_000;
const REFRESH_MARGIN_MS = 5 * 60_000;
const REFRESH_INTERVAL_MS = 60_000;

const KEYS = {
  accessToken: "youtube_oauth_access_token",
  refreshToken: "youtube_oauth_refresh_token",
  expiresAt: "youtube_oauth_expires_at",
  email: "youtube_oauth_email",
  channelName: "youtube_oauth_channel_name",
  channelThumb: "youtube_oauth_channel_thumb",
} as const;

export const YOUTUBE_OAUTH_SETTING_KEYS: readonly string[] = Object.values(KEYS);

type PendingAuth = { deviceCode: string; expiresAt: number; intervalMs: number; nextPollAt: number };

// A code lives half an hour at most, so a restart only costs asking for another.
const pending = new Map<number, PendingAuth>();
const refreshes = new Map<number, Promise<boolean>>();

export type YouTubeOAuthPollStatus = "pending" | "slow_down" | "denied" | "expired" | "success" | "error";
export type YouTubeOAuthStatus =
  | { connected: false }
  | { connected: true; email: string; channelName: string; channelThumb: string; expiresAt: number };

const read = (userId: number, key: string): string => getUserSetting(userId, key) ?? "";

async function postJson(url: string, body: unknown, headers: Record<string, string> = {}): Promise<{ status: number; data: any }> {
  const response = await youtubeFetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
  }, TIMEOUT_MS);
  return { status: response.status, data: await response.json().catch(() => null) };
}

export async function beginDeviceAuth(userId: number): Promise<{ userCode: string; verificationUrl: string; deviceCode: string; expiresAt: number }> {
  const { status, data } = await postJson(DEVICE_CODE_URL, {
    client_id: CLIENT_ID,
    device_id: crypto.randomUUID(),
    model_name: MODEL_NAME,
    scope: SCOPE,
  });
  if (!data?.device_code || !data?.user_code) throw new Error(`device code refused (HTTP ${status})`);
  const expiresAt = Date.now() + (Number(data.expires_in) || 1800) * 1000;
  const intervalMs = (Number(data.interval) || 5) * 1000;
  pending.set(userId, { deviceCode: data.device_code, expiresAt, intervalMs, nextPollAt: 0 });
  return { userCode: data.user_code, verificationUrl: data.verification_url || VERIFY_URL, deviceCode: data.device_code, expiresAt };
}

export function pendingDeviceCode(userId: number): string | null {
  const entry = pending.get(userId);
  if (!entry) return null;
  if (entry.expiresAt > Date.now()) return entry.deviceCode;
  pending.delete(userId);
  return null;
}

export async function pollDeviceAuth(userId: number, deviceCode: string): Promise<{ status: YouTubeOAuthPollStatus; email?: string; channelName?: string }> {
  const entry = pending.get(userId);
  if (!entry || entry.deviceCode !== deviceCode || entry.expiresAt <= Date.now()) return { status: "expired" };
  // Several tabs may be watching the same code; Google is asked at its own pace.
  if (Date.now() < entry.nextPollAt) return { status: "pending" };
  entry.nextPollAt = Date.now() + entry.intervalMs;

  const { data } = await postJson(TOKEN_URL, {
    client_id: CLIENT_ID,
    client_secret: CLIENT_SECRET,
    code: deviceCode,
    grant_type: DEVICE_GRANT_TYPE,
  });
  // Cancelled, disconnected or restarted while Google was answering.
  if (pending.get(userId) !== entry) return { status: "expired" };

  if (data?.error === "authorization_pending") return { status: "pending" };
  if (data?.error === "slow_down") {
    entry.intervalMs += 5000;
    entry.nextPollAt = Date.now() + entry.intervalMs;
    return { status: "slow_down" };
  }
  if (data?.error === "access_denied" || data?.error === "expired_token") {
    pending.delete(userId);
    return { status: data.error === "access_denied" ? "denied" : "expired" };
  }
  if (!data?.access_token || !data?.refresh_token) {
    log.warn("youtube.oauth_poll_failed", { userId, error: String(data?.error ?? "unexpected response") });
    return { status: "error" };
  }

  pending.delete(userId);
  await setUserSetting(userId, KEYS.email, "");
  await setUserSetting(userId, KEYS.channelName, "");
  await setUserSetting(userId, KEYS.channelThumb, "");
  await storeAccessToken(userId, data.access_token, data.expires_in);
  await setUserSetting(userId, KEYS.refreshToken, data.refresh_token);
  await fetchAccountInfo(userId, data.access_token);
  return { status: "success", email: read(userId, KEYS.email), channelName: read(userId, KEYS.channelName) };
}

async function storeAccessToken(userId: number, accessToken: string, expiresIn: unknown): Promise<void> {
  await setUserSetting(userId, KEYS.accessToken, accessToken);
  await setUserSetting(userId, KEYS.expiresAt, String(Date.now() + (Number(expiresIn) || 3600) * 1000));
}

async function clearTokens(userId: number): Promise<void> {
  for (const key of YOUTUBE_OAUTH_SETTING_KEYS) {
    if (read(userId, key)) await setUserSetting(userId, key, "");
  }
}

export function refreshAccessToken(userId: number): Promise<boolean> {
  let running = refreshes.get(userId);
  if (!running) {
    running = requestAccessToken(userId).finally(() => refreshes.delete(userId));
    refreshes.set(userId, running);
  }
  return running;
}

async function requestAccessToken(userId: number): Promise<boolean> {
  const refreshToken = read(userId, KEYS.refreshToken);
  if (!refreshToken) return false;
  try {
    const { status, data } = await postJson(TOKEN_URL, {
      client_id: CLIENT_ID,
      client_secret: CLIENT_SECRET,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    });
    // Disconnected or signed in again meanwhile: this answer is about an old grant.
    if (read(userId, KEYS.refreshToken) !== refreshToken) return false;
    if (data?.access_token) {
      await storeAccessToken(userId, data.access_token, data.expires_in);
      if (data.refresh_token) await setUserSetting(userId, KEYS.refreshToken, data.refresh_token);
      return true;
    }
    // Only Google saying the grant is gone ends the connection; anything else is retried.
    if (data?.error === "invalid_grant") await clearTokens(userId);
    log.warn("youtube.oauth_refresh_failed", { userId, status, error: String(data?.error ?? "unexpected response") });
  } catch (error) {
    log.warn("youtube.oauth_refresh_failed", { userId, error: error instanceof Error ? error.message : String(error) });
  }
  return false;
}

export async function revokeAndDisconnect(userId: number): Promise<void> {
  pending.delete(userId);
  const token = read(userId, KEYS.refreshToken) || read(userId, KEYS.accessToken);
  // Forgotten first, so that an unreachable Google cannot keep a profile signed in.
  await clearTokens(userId);
  if (!token) return;
  try {
    const response = await fetch(REVOKE_URL, {
      method: "POST",
      body: new URLSearchParams({ token }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) log.warn("youtube.oauth_revoke_failed", { userId, status: response.status });
  } catch (error) {
    log.warn("youtube.oauth_revoke_failed", { userId, error: error instanceof Error ? error.message : String(error) });
  }
}

export function getOAuthStatus(userId: number): YouTubeOAuthStatus {
  if (!read(userId, KEYS.refreshToken)) return { connected: false };
  return {
    connected: true,
    email: read(userId, KEYS.email),
    channelName: read(userId, KEYS.channelName),
    channelThumb: read(userId, KEYS.channelThumb),
    expiresAt: Number(read(userId, KEYS.expiresAt)) || 0,
  };
}

const expiresSoon = (userId: number) => (Number(read(userId, KEYS.expiresAt)) || 0) - Date.now() < REFRESH_MARGIN_MS;

export async function getOAuthBearerToken(userId: number): Promise<string | null> {
  if (!read(userId, KEYS.refreshToken)) return null;
  if (expiresSoon(userId)) await refreshAccessToken(userId);
  // A refresh that failed leaves the old token usable until it actually expires.
  if ((Number(read(userId, KEYS.expiresAt)) || 0) <= Date.now()) return null;
  return read(userId, KEYS.accessToken) || null;
}

function findAll(node: unknown, key: string, found: any[] = []): any[] {
  if (!node || typeof node !== "object") return found;
  for (const [name, value] of Object.entries(node)) {
    if (name === key) found.push(value);
    else findAll(value, key, found);
  }
  return found;
}

const textOf = (value: any): string =>
  value?.simpleText ?? value?.runs?.map((run: any) => run?.text ?? "").join("") ?? "";

/** The name and picture shown next to "connected". Failing to read them does not undo the sign-in. */
export async function fetchAccountInfo(userId: number, accessToken: string): Promise<void> {
  try {
    const { status, data } = await postJson(ACCOUNTS_LIST_URL, {
      context: { client: { clientName: "TVHTML5", clientVersion: TV_CLIENT_VERSION } },
    }, { Authorization: `Bearer ${accessToken}` });
    if (status !== 200 || !data) {
      log.warn("youtube.oauth_account_failed", { userId, status });
      return;
    }
    const accounts = findAll(data, "accountItem");
    const account = accounts.find((item) => item?.isSelected) ?? accounts[0];
    const email = textOf(findAll(data, "googleAccountHeaderRenderer")[0]?.email);
    if (read(userId, KEYS.accessToken) !== accessToken) return;
    await setUserSetting(userId, KEYS.email, email);
    await setUserSetting(userId, KEYS.channelName, textOf(account?.accountName));
    await setUserSetting(userId, KEYS.channelThumb, account?.accountPhoto?.thumbnails?.at(-1)?.url ?? "");
  } catch (error) {
    log.warn("youtube.oauth_account_failed", { userId, error: error instanceof Error ? error.message : String(error) });
  }
}

async function refreshExpiringTokens(): Promise<void> {
  const rows = await database.prepare("SELECT user_id FROM user_settings WHERE key = ? AND value <> ''")
    .all(KEYS.refreshToken) as { user_id: number }[];
  for (const { user_id: userId } of rows) {
    if (expiresSoon(userId)) await refreshAccessToken(userId);
  }
}

let refreshTimer: ReturnType<typeof setInterval> | null = null;

export function startYouTubeOAuthRefresh(): void {
  if (refreshTimer) return;
  refreshTimer = setInterval(() => {
    refreshExpiringTokens().catch((error) => log.warn("youtube.oauth_refresh_failed", { error: error instanceof Error ? error.message : String(error) }));
  }, REFRESH_INTERVAL_MS);
  refreshTimer.unref();
}
