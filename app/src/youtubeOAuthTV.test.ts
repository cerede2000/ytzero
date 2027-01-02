import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";

const root = mkdtempSync(resolve(tmpdir(), "ytzero-youtube-oauth-test-"));
let result: Record<string, any> = {};

beforeAll(async () => {
  const process = Bun.spawn(["bun", "app/tests/youtubeOAuthTVHarness.ts"], {
    cwd: resolve(import.meta.dir, "../.."),
    env: { ...Bun.env, DB_PATH: resolve(root, "db", "source.db"), LOG_PATH: resolve(root, "ytzero.log"), DOWNLOADS_DIR: resolve(root, "downloads"), DOWNLOAD_COOKIES_DIR: resolve(root, "cookies") },
    stdout: "pipe",
    stderr: "pipe",
  });
  const [stdout, stderr, exitCode] = await Promise.all([new Response(process.stdout).text(), new Response(process.stderr).text(), process.exited]);
  if (exitCode !== 0) throw new Error(`YouTube OAuth harness failed:\n${stderr}\n${stdout}`);
  const line = stdout.split("\n").find((entry) => entry.startsWith("RESULT "));
  if (!line) throw new Error(`YouTube OAuth harness returned no result:\n${stdout}`);
  result = JSON.parse(line.slice("RESULT ".length));
});

afterAll(() => rmSync(root, { recursive: true, force: true }));

describe("YouTube TV sign-in", () => {
  test("waits, then stores the account once the code is accepted", () => {
    expect(result.waiting).toBe("pending");
    expect(result.done).toEqual({ status: "success", email: "a@example.test", channelName: "Chaine" });
    expect(result.status).toMatchObject({ connected: true, channelThumb: "https://yt3.ggpht.com/a" });
  });

  test("renews an expiring token and survives an outage", () => {
    expect(result.header).toEqual({ type: "bearer", value: "second" });
    expect(result.keptOnOutage).toBe(true);
  });

  test("forgets everything on disconnect", () => {
    expect(result.after).toEqual({ status: { connected: false }, header: null });
    expect(result.revoked).toEqual(["refresh"]);
  });

  test("drops a refused code", () => {
    expect(result.denied).toBe("denied");
    expect(result.pendingAfterDenial).toBe(null);
  });

  test("keeps tokens out of registered settings, so out of the API and backups", () => {
    expect(result.registered).toEqual([]);
  });
});
