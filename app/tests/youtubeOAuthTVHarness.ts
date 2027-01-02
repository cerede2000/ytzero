import { db, SETTING_DEFAULTS } from "../src/db";
import { youtubeAuthHeader } from "../src/youtubeCookieHeader";
import { beginDeviceAuth, getOAuthStatus, pendingDeviceCode, pollDeviceAuth, refreshAccessToken, revokeAndDisconnect, YOUTUBE_OAUTH_SETTING_KEYS } from "../src/youtubeOAuthTV";

const uid = (db.prepare("INSERT INTO users (name) VALUES ('oauth') RETURNING id").get() as { id: number }).id;
const replies: Record<string, any> = {};
const revoked: string[] = [];
globalThis.fetch = (async (input: any, init: any) => {
  const url = String(input);
  if (url.includes("/revoke")) { revoked.push(new URLSearchParams(init.body).get("token")!); return Response.json({}); }
  const name = url.includes("/device/code") ? "code" : url.includes("/token") ? "token" : "account";
  return Response.json(replies[name]);
}) as typeof fetch;

replies.code = { device_code: "device", user_code: "ABC-DEF", expires_in: 1800, interval: 0.001 };
const begun = await beginDeviceAuth(uid);
replies.token = { error: "authorization_pending" };
const waiting = (await pollDeviceAuth(uid, begun.deviceCode)).status;
replies.token = { access_token: "first", refresh_token: "refresh", expires_in: 60 };
replies.account = { contents: [{ header: { googleAccountHeaderRenderer: { email: { simpleText: "a@example.test" } } }, contents: [{ accountItem: { isSelected: true, accountName: { runs: [{ text: "Chaine" }] }, accountPhoto: { thumbnails: [{ url: "https://yt3.ggpht.com/a" }] } } }] }] };
await Bun.sleep(5);
const done = await pollDeviceAuth(uid, begun.deviceCode);
const status = getOAuthStatus(uid);
// The first token is within the refresh margin, so asking for a header renews it.
replies.token = { access_token: "second", expires_in: 3600 };
const header = await youtubeAuthHeader(uid);
replies.token = { error: "server_error" };
await refreshAccessToken(uid);
const keptOnOutage = getOAuthStatus(uid).connected;
await revokeAndDisconnect(uid);
const after = { status: getOAuthStatus(uid), header: await youtubeAuthHeader(uid) };
await beginDeviceAuth(uid);
replies.token = { error: "access_denied" };
const denied = (await pollDeviceAuth(uid, "device")).status;

console.log("RESULT " + JSON.stringify({
  waiting, done, status, header, keptOnOutage, after, revoked, denied, pendingAfterDenial: pendingDeviceCode(uid),
  registered: YOUTUBE_OAUTH_SETTING_KEYS.filter((key) => key in SETTING_DEFAULTS),
}));
process.exit(0);
