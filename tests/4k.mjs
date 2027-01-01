import { open, page, load, read, seek, quality, qualities, sleep } from "./lib.mjs";
const b = await open();
const ids = process.argv.slice(2);
// Une vidéo à la fois : deux décodages 4K se voleraient les images.
for (const id of ids) {
  const p = await page(b);
  await load(p, id);
  const q = (await qualities(p)).find(([, l]) => l.startsWith("2160"));
  if (!q) { console.log(id, "pas de 4K", await qualities(p)); continue; }
  await quality(p, q[0]);
  for (let i = 0; i < 80 && !(await read(p)).size.match(/2160|^3840/); i++) await sleep(100);
  await sleep(500);
  const a = await read(p); const aheads = []; let low = 99;
  for (let i = 0; i < 25; i++) { await sleep(1000); const s = await read(p); low = Math.min(low, s.ahead); aheads.push(Math.round(s.ahead)); }
  const z = await read(p);
  console.log(`\n${z.title} | ${q[1]} ${z.codecs} | réel ${z.size} | passage 4K ${a.sw}`);
  console.log(`  25 s : avancé de ${(z.t - a.t).toFixed(1)} s, images ${z.frames - a.frames}, perdues ${z.dropped - a.dropped}, attentes ${z.waits}, tampon min ${low} s [${aheads}] ${z.err}`);
  for (const s of [150, 60, 180]) { await seek(p, s); await sleep(4000); const r = await read(p); console.log(`  4K saut ${s}s -> ${r.t} en ${r.seek}, ${r.size}, tampon ${r.ahead} ${r.err}`); }
  console.log("  erreurs JS:", p.errors.length, p.errors[0] ?? "");
  await p.context().close();
}
await b.close();
