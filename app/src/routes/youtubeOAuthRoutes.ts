import type { Context, Hono } from "hono";
import { isChildUser } from "../childTime";
import { log } from "../logger";
import { beginDeviceAuth, getOAuthStatus, pendingDeviceCode, pollDeviceAuth, revokeAndDisconnect } from "../youtubeOAuthTV";

type ApiEnvironment = { Variables: { userId: number; sessionAdmin?: boolean; profileAdmin?: boolean } };

export function registerYouTubeOAuthRoutes(api: Hono<ApiEnvironment>, currentUserId: (context: Context<ApiEnvironment>) => number): void {
  const failed = (context: Context<ApiEnvironment>, error: unknown) => {
    log.warn("youtube.oauth_request_failed", { error: error instanceof Error ? error.message : String(error) });
    return context.json({ error: "YouTube sign-in unavailable" }, 502);
  };

  api.post("/youtube-oauth/start", async (c) => {
    const uid = currentUserId(c);
    if (await isChildUser(uid)) return c.json({ error: "not allowed" }, 403);
    try {
      const { userCode, verificationUrl, expiresAt } = await beginDeviceAuth(uid);
      return c.json({ status: "pending", userCode, verificationUrl, expiresAt });
    } catch (error) {
      return failed(c, error);
    }
  });

  api.post("/youtube-oauth/poll", async (c) => {
    const uid = currentUserId(c);
    if (await isChildUser(uid)) return c.json({ error: "not allowed" }, 403);
    const deviceCode = pendingDeviceCode(uid);
    // Another tab may have completed the sign-in this one is still waiting for.
    if (!deviceCode) return c.json({ status: getOAuthStatus(uid).connected ? "success" : "expired" });
    try {
      return c.json(await pollDeviceAuth(uid, deviceCode));
    } catch (error) {
      return failed(c, error);
    }
  });

  api.get("/youtube-oauth/status", async (c) => {
    const uid = currentUserId(c);
    if (await isChildUser(uid)) return c.json({ error: "not allowed" }, 403);
    return c.json(getOAuthStatus(uid));
  });

  api.post("/youtube-oauth/disconnect", async (c) => {
    const uid = currentUserId(c);
    if (await isChildUser(uid)) return c.json({ error: "not allowed" }, 403);
    await revokeAndDisconnect(uid);
    return c.json({ status: "disconnected" });
  });
}
