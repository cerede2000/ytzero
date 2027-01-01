import { expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

test("SABR routes apply profile and video access, proxy only playback paths and bind sessions to profiles", async () => {
  const root = mkdtempSync(join(tmpdir(), "ytzero-sabr-routes-"));
  try {
    const child = Bun.spawn([process.execPath, "app/tests/sabrRoutesHarness.ts"], {
      cwd: resolve(import.meta.dir, "../.."),
      env: { ...Bun.env, SABR_ENABLED: "0", DB_PATH: join(root, "db/source.db"), AVATAR_DIR: join(root, "avatars"), DOWNLOADS_DIR: join(root, "downloads"), DOWNLOAD_COOKIES_DIR: join(root, "cookies") },
      stdout: "pipe", stderr: "pipe",
    });
    const [stdout, stderr, code] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited]);
    if (code !== 0) throw new Error(stderr || stdout || `Harness exited with ${code}`);
    expect(stdout, stderr).toContain("RESULT sabr routes");
  } finally { rmSync(root, { recursive: true, force: true }); }
}, 30_000);
