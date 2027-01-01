import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import type { SimpleIcon } from "simple-icons";
import type { Plugin } from "vite";

const IMPORT = /(?:^|\n)\s*(?:import|export)\s+(?!type\b)(?:[^"';]*?\sfrom\s+)?["']([^"']+)["']/g;
const LUCIDE_IMPORT = /import\s*\{([^}]*)\}\s*from\s*["']lucide-react["']/g;
const LUCIDE_FILE = /export \{([^}]*)\} from '\.\/icons\/([\w-]+)\.mjs'/g;
const BRAND_IMPORT = /import\s*\{([^}]*)\}\s*from\s*["']simple-icons["'];?/g;
const BRAND_MODULE = "virtual:brand-icon/";
// The channel routes check the order asked in their address before their page is loaded.
const FIRST_FILES = ["main.tsx", "routes/index.tsx", "lib/channel-sort.ts"];

export type FirstLoad = { messages: Set<string>; icons: Set<string> };

/**
 * The texts and icons that the page around every route and the home page use. Without this list, a text shared by two
 * pages that are not open is downloaded with the first page all the same.
 */
export function firstLoad(src: string): FirstLoad {
  const found: FirstLoad = { messages: new Set(), icons: new Set() };
  const seen = new Set<string>();
  const icons = iconFiles();
  const queue = FIRST_FILES.map((file) => join(src, file));
  for (let file = queue.pop(); file; file = queue.pop()) {
    if (seen.has(file)) continue;
    seen.add(file);
    const code = readFileSync(file, "utf8");
    for (const [, name] of code.matchAll(/\bm\.(\w+)/g)) if (name) found.messages.add(name);
    for (const [, names] of code.matchAll(LUCIDE_IMPORT)) {
      for (const name of importedNames(names)) found.icons.add(icons.get(name) ?? name);
    }
    for (const [, target] of code.matchAll(IMPORT)) {
      const next = target?.startsWith(".") ? sourceFile(resolve(dirname(file), target)) : null;
      if (next && !isOtherPage(src, next)) queue.push(next);
    }
  }
  return found;
}

/** The router loads the content of every other page when it opens. */
function isOtherPage(src: string, file: string): boolean {
  const routes = join(src, "routes/");
  return (
    file.startsWith(routes) && !["__root.tsx", "index.tsx"].includes(file.slice(routes.length))
  );
}

function sourceFile(path: string): string | null {
  const names = [
    path,
    `${path}.ts`,
    `${path}.tsx`,
    join(path, "index.ts"),
    join(path, "index.tsx"),
  ];
  return names.find((name) => /\.tsx?$/.test(name) && existsSync(name)) ?? null;
}

function importedNames(list = ""): string[] {
  return list
    .split(",")
    .map(
      (name) =>
        name
          .replace(/^\s*type\s.*/, "")
          .split(/\sas\s/)[0]
          ?.trim() ?? "",
    )
    .filter(Boolean);
}

/** The file of each lucide icon, which also goes by its former names. */
function iconFiles(): Map<string, string> {
  const entry = createRequire(import.meta.url)
    .resolve("lucide-react")
    .replace(/cjs[\\/].*$/, "esm/lucide-react.mjs");
  const files = new Map<string, string>();
  for (const [, names, file] of readFileSync(entry, "utf8").matchAll(LUCIDE_FILE)) {
    for (const [, name] of (names ?? "").matchAll(/default as (\w+)/g))
      if (name && file) files.set(name, file);
  }
  return files;
}

/** Which shared file a text or an icon goes to. */
export function sharedFile(id: string, first: FirstLoad): string | null {
  const message = /paraglide[\\/][^\\/]+[\\/]messages[\\/](\w+)\.js$/.exec(id)?.[1];
  if (message) return first.messages.has(message) ? "messages" : "page-messages";
  const icon = /lucide-react[\\/].*[\\/]icons[\\/]([\w-]+)\.m?js$/.exec(id)?.[1];
  if (icon) return first.icons.has(icon) ? "icons" : "page-icons";
  return null;
}

/** simple-icons is one file with every brand: each logo becomes its own module, so a page loads those it shows. */
export function brandIcons(): Plugin {
  return {
    name: "brand-icons",
    apply: "build",
    enforce: "pre",
    transform(code, id) {
      if (!/\.tsx?$/.test(id) || !code.includes('"simple-icons"')) return null;
      return {
        code: code.replace(BRAND_IMPORT, (whole, names) =>
          /^import\s+type/.test(whole)
            ? whole
            : importedNames(names)
                .map((name) => `import { ${name} } from "${BRAND_MODULE}${name}";`)
                .join(" "),
        ),
        map: null,
      };
    },
    resolveId: (id) => (id.startsWith(BRAND_MODULE) ? `\0${id}` : null),
    async load(id) {
      if (!id.startsWith(`\0${BRAND_MODULE}`)) return null;
      const name = id.slice(BRAND_MODULE.length + 1);
      const icons: Record<string, unknown> = await import("simple-icons");
      const icon = icons[name] as SimpleIcon | undefined;
      if (!icon) throw new Error(`simple-icons has no ${name}`);
      const { title, slug, hex, path } = icon;
      return {
        code: `export const ${name} = ${JSON.stringify({ title, slug, hex, path })};`,
        moduleType: "js",
      };
    },
  };
}
