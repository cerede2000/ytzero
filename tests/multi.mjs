import { open, page, load, seek, quality, qualities, read, sleep, BASE } from "./lib.mjs";
// 12 spectateurs. « calme » ne touche à rien : aucune attente n'est tolérée. « agité » saute et change de qualité. « part » ferme sa page.
const same = "hUYP14z7zOQ";
const W = [[same, "calme", 30], [same, "calme", 600], [same, "agité", 0], [same, "part", 300], ["aqz-KE-bpKQ", "calme", 60], ["dQw4w9WgXcQ", "calme", 20], ["9bZkp7q19f0", "agité", 0],
  ["kJQP7kiw5Fk", "part", 30], ["rrEVrNoHiyc", "calme", 2000], ["6C-xmYnZ_Rc", "agité", 0], ["BSmYxnvUDHw", "calme", 20000], ["4t4AQ15yj1M", "calme", 0]];
const st = async () => (await fetch(BASE + "/api/status")).json();
const b = await open(); const before = await st();
let maxM = 0, maxC = 0, on = true;
const poll = (async () => { while (on) { const s = await st(); maxM = Math.max(maxM, s.container.memoryBytes); maxC = Math.max(maxC, s.engine.sessionBytes); await sleep(500); } })();
const pages = await Promise.all(W.map(() => page(b)));
const out = await Promise.all(W.map(async ([id, role, at], i) => {
  const p = pages[i]; const s = await load(p, at ? `https://youtu.be/${id}?t=${at}` : id);
  const a = await read(p); const t0 = Date.now(); const id0 = () => p.evaluate(() => 0);
  if (role === "part") { await sleep(15000); await p.goto("about:blank"); return [true, `OK    ${role} ${s.title}`]; }
  if (role === "agité") for (let k = 0; k < 6; k++) { await sleep(6000); k % 2 ? await quality(p, (await qualities(p))[k % 4][0]) : await seek(p, 40 + k * 30); }
  await sleep(Math.max(0, 50000 - (Date.now() - t0)));
  const m = await read(p); await sleep(4000); const z = await read(p); const real = (Date.now() - t0) / 1000;
  const live = z.t - m.t > 2.8; const exact = role !== "calme" || (Math.abs(z.t - a.t - real) < 2 && z.waits.startsWith("0 "));
  return [live && exact && !z.err, `${live && exact && !z.err ? "OK   " : "ECHEC"} ${role} ${s.title} départ ${a.t} fin ${z.t} (${real.toFixed(0)} s réelles) ${z.size} attentes ${z.waits} tampon ${z.ahead} ${z.err}`];
}));
const peak = await st(); on = false; await poll;
console.log(out.map((o) => o[1]).join("\n"));
for (const p of pages) await p.goto("about:blank"); await sleep(1500); const after = await st();
const e = (s) => `${s.engine.sessions} sessions dont ${s.engine.asleep} en sommeil, ${Math.round(s.engine.sessionBytes / 1048576)} Mio`;
console.log(`${out.filter((o) => o[0]).length}/12 | RAM max ${Math.round(maxM / 1048576)} Mio, cache max ${Math.round(maxC / 1048576)} Mio\navant : ${e(before)}\npendant : ${e(peak)}\naprès fermeture : ${e(after)}`);
await b.close();
