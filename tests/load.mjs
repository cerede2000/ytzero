import { open, page, load, advances, quality, qualities, seek, read, sleep, BASE } from "./lib.mjs";
const b = await open(); const IDS = ["hUYP14z7zOQ", "aqz-KE-bpKQ", "dQw4w9WgXcQ", "LXb3EKWsInQ", "9bZkp7q19f0", "kJQP7kiw5Fk", "rrEVrNoHiyc", "6C-xmYnZ_Rc"];
let maxM = 0, maxA = 0, maxS = 0, cpu0, t0, cpu1, t1, on = true;
const poll = (async () => { while (on) { const s = await (await fetch(BASE + "/api/status")).json(); maxM = Math.max(maxM, s.container.memoryBytes); maxA = Math.max(maxA, s.container.memoryAnonBytes); maxS = Math.max(maxS, s.engine.sessionBytes); cpu0 ??= s.container.cpuUsec; t0 ??= s.uptimeMs; cpu1 = s.container.cpuUsec; t1 = s.uptimeMs; await sleep(500); } })();
const r = await Promise.all(IDS.map(async (id) => { const p = await page(b); const s = await load(p, id); const q = (await qualities(p))[0]; await quality(p, q[0]); await sleep(8000); await seek(p, 120); await sleep(4000); const a = await advances(p, 20000); const e = await read(p); return `${a.ok ? "OK" : "ECHEC"} ${s.title} démarrage ${s.start} ${a.size} tampon ${a.ahead} attentes ${e.waits} ${a.err}`; }));
on = false; await poll; console.log(r.join("\n")); const M = (x) => Math.round(x / 1048576) + " Mio";
console.log(`8 lectures : RAM max ${M(maxM)} (anon ${M(maxA)}), cache moteur max ${M(maxS)}, CPU moyen ${(100 * (cpu1 - cpu0) / ((t1 - t0) * 1000)).toFixed(0)} % d'un coeur`);
await b.close();
