import { open, page, load, read, quality, qualities, sleep } from "./lib.mjs";
const [id, label] = process.argv.slice(2);
const b = await open(); const p = await page(b);
await load(p, id);
if (label) { const q = (await qualities(p)).find(([, l]) => l.startsWith(label)); await quality(p, q[0]); }
const t0 = Date.now(); let low = 99, last = 0, frozen = 0, s;
while (Date.now() - t0 < 14 * 60000) {
  await sleep(1000); s = await read(p);
  if (s.ended || s.err) break;
  if (s.t - last < 0.3) frozen++;
  last = s.t; if (s.t > 5) low = Math.min(low, s.ahead || 99);
}
console.log(`${s.title} ${s.size} : ${s.ended ? "fin atteinte" : "ARRET"} à ${s.t}s en ${((Date.now() - t0) / 1000).toFixed(0)} s, attentes ${s.waits}, gels ${frozen}, perdues ${s.dropped}/${s.frames}, ${s.err}`, p.errors);
await b.close();
