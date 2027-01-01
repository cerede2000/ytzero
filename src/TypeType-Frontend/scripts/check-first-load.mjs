import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

const LIMIT_KB = 250;
const dist = join(dirname(fileURLToPath(import.meta.url)), "../apps/web/dist");
const files = new Map();

function add(path) {
  if (files.has(path)) return;
  const code = readFileSync(path, "utf8");
  files.set(path, gzipSync(code).length / 1024);
  for (const [, next] of code.matchAll(/(?:from|import)\s*["'](\.\/[^"']+\.js)["']/g)) {
    add(join(dirname(path), next));
  }
}

const page = readFileSync(join(dist, "index.html"), "utf8");
for (const [, path] of page.matchAll(/(?:src|href)="\/(assets\/[^"]+\.js)"/g))
  add(join(dist, path));

const total = [...files.values()].reduce((sum, size) => sum + size, 0);
const summary = `First load: ${total.toFixed(0)} KB of compressed JavaScript in ${files.size} files, limit ${LIMIT_KB} KB`;
if (total > LIMIT_KB) {
  const heaviest = [...files].sort(([, a], [, b]) => b - a).slice(0, 8);
  console.error(summary);
  for (const [path, size] of heaviest)
    console.error(`  ${size.toFixed(1)} KB ${path.slice(dist.length + 1)}`);
  process.exit(1);
}
console.log(summary);
