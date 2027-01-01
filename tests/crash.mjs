import { execSync } from "node:child_process";
import { open, page, load, read, sleep, BASE } from "./lib.mjs";
// Tue le moteur pendant la lecture : le conteneur doit redémarrer seul et la lecture reprendre.
const C = "sabr-test-sabr-test-1", NAME = process.argv[2] ?? "sabr-test", b = await open(), p = await page(b);
await load(p, "https://youtu.be/dQw4w9WgXcQ?t=60"); await sleep(4000); const a = await read(p);
execSync(`docker exec ${C} pkill -KILL -x ${NAME}`); const t0 = Date.now(); let up = null, t = [];
while (Date.now() - t0 < 30000) { await sleep(1000); if (!up) try { if ((await fetch(BASE + "/healthz")).ok) up = Date.now() - t0; } catch {} const s = await read(p); t.push(Math.round(s.t)); }
const z = await read(p); console.log(`avant ${a.t}s, service revenu en ${up} ms, redémarrages ${execSync(`docker inspect -f '{{.RestartCount}}' ${C}`)}positions ${t}\nfin ${z.t} tampon ${z.ahead} attentes ${z.waits} erreur: ${z.err}`);
const r = await load(p, "https://youtu.be/dQw4w9WgXcQ?t=100"); await sleep(5000); const y = await read(p); console.log("rechargement", r.start, y.t, y.size, y.err); await b.close();
