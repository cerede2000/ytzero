import { open, page, load, read, seek, advances, qualities, sleep } from "./lib.mjs";
const L = { "direct lofi": "4t4AQ15yj1M", "direct info": "NG7ZX42nZKc", "direct passé": "GR4KSsjcZrM", "à venir": "JARBP10eoVw", "Short": "https://www.youtube.com/shorts/NYxAFlTVv_0",
  "10 h": "BSmYxnvUDHw", "multi-langues": "hUYP14z7zOQ", "HDR 4K": "LXb3EKWsInQ", "19 s": "jNQXAC9IVRw", "limite d'âge": "HtVdAasjOgU", "lien playlist": "https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=RDdQw4w9WgXcQ&index=1", "supprimée": "AAAAAAAAAAA" };
const b = await open();
const run = async ([k, link]) => {
  const p = await page(b); const s = await load(p, link); const out = [`${k} | ${s.title} | démarrage ${s.start}`];
  if (s.err || s.timeout) out.push(`  ${s.timeout ? "DELAI" : ""} ${s.err.replaceAll("\n", " / ")}`);
  else {
    const a = await advances(p, 8000); out.push(`  avance ${a.ok} ${a.from}->${a.to} ${a.size} tampon ${a.ahead} ${a.err}`);
    const dur = await p.evaluate(() => Number(document.getElementById("seek").getAttribute("aria-valuemax")));
    for (const f of dur ? [0.95, 0.5] : []) { await seek(p, dur * f); await sleep(5000); const r = await read(p); out.push(`  saut ${Math.round(dur * f)}s -> ${r.t} en ${r.seek} paused=${r.paused} ${r.err}`); }
    const tr = await p.$$eval("#track option", (o) => o.map((x) => [x.value, x.textContent]));
    if (tr.length > 1) { out.push(`  pistes: ${tr.map((t) => t[1]).join(", ").slice(0, 200)}`);
      const fr = tr.find((t) => /fran|french/i.test(t[1])) ?? tr[1]; await p.selectOption("#track", fr[0]); await sleep(1500); const c = await advances(p); out.push(`  piste ${fr[1]} -> avance ${c.ok} ${c.err}`); }
  }
  if (p.errors.length) out.push("  JS: " + p.errors[0]);
  console.log(out.join("\n")); await p.context().close();
};
const q = Object.entries(L); await Promise.all([0, 1, 2].map(async () => { while (q.length) await run(q.shift()); }));
await b.close();
