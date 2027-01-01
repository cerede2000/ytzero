// Pilote la page du banc d'essai dans Microsoft Edge (profil jetable) et lit ce que voit l'utilisateur.
import { createRequire } from "node:module";
const require = createRequire(process.env.PW_FROM ?? `${process.env.HOME}/Documents/NextExplorer/package.json`);
const pw = require("playwright");
export const BASE = process.env.BASE ?? "http://localhost:8099";
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const open = () => pw.chromium.launch({ channel: "msedge", args: ["--autoplay-policy=no-user-gesture-required", "--mute-audio"] });
export async function page(browser) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const p = await ctx.newPage();
  p.errors = [];
  p.on("pageerror", (e) => p.errors.push(e.message));
  await p.goto(BASE);
  return p;
}
export const read = (p) => p.evaluate(() => {
  const v = document.getElementById("video"), e = document.getElementById("error"), q = v.getVideoPlaybackQuality();
  let ahead = 0;
  for (let i = 0; i < v.buffered.length; i++) if (v.buffered.start(i) <= v.currentTime + 0.25 && v.buffered.end(i) >= v.currentTime) ahead = v.buffered.end(i) - v.currentTime;
  const m = [...document.querySelectorAll("#measures dd")].map((d) => d.textContent);
  return { t: +v.currentTime.toFixed(2), paused: v.paused, ended: v.ended, rs: v.readyState, size: `${v.videoWidth}x${v.videoHeight}`, ahead: +ahead.toFixed(1),
    dropped: q.droppedVideoFrames, frames: q.totalVideoFrames, err: e.hidden ? "" : e.textContent, title: document.getElementById("title").textContent.slice(0, 40),
    info: m[0], start: m[1], waits: m[3], seek: m[5], sw: m[6], codecs: m[9] };
});
export async function load(p, link, timeout = 30000) {
  await p.fill("#link", link);
  await p.press("#link", "Enter");
  const t0 = Date.now();
  await sleep(300);
  while (Date.now() - t0 < timeout) {
    const s = await read(p);
    if (s.err || (s.start !== "—" && s.t > 0)) return s;
    await sleep(100);
  }
  return { ...(await read(p)), timeout: true };
}
export async function seek(p, seconds) {
  const box = await p.locator("#seek").boundingBox();
  const dur = await p.evaluate(() => Number(document.getElementById("seek").getAttribute("aria-valuemax")));
  await p.mouse.click(box.x + Math.min(box.width - 1, (box.width * seconds) / dur), box.y + box.height / 2);
}
export async function advances(p, ms = 3000) {
  const a = await read(p); await sleep(ms); const b = await read(p);
  return { ok: b.t - a.t > (ms / 1000) * 0.7, from: a.t, to: b.t, ahead: b.ahead, size: b.size, err: b.err };
}
export const quality = (p, itag) => p.selectOption("#quality", String(itag));
export const qualities = (p) => p.$$eval("#quality option", (o) => o.map((x) => [x.value, x.textContent]));
