import { paraglideVitePlugin } from "@inlang/paraglide-js";
import tailwindcss from "@tailwindcss/vite";
import { TanStackRouterVite } from "@tanstack/router-plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";
import { brandIcons, firstLoad, sharedFile } from "./first-load";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const apiTarget = env.VITE_DEV_PROXY_TARGET ?? "http://localhost:8080";
  const first = firstLoad(`${import.meta.dirname}/src`);
  const liveTarget = env.VITE_DEV_LIVE_PROXY_TARGET ?? "http://localhost:8090";

  return {
    plugins: [
      TanStackRouterVite({ target: "react", autoCodeSplitting: true }),
      paraglideVitePlugin({
        project: "./project.inlang",
        outdir: "./src/paraglide",
        strategy: ["localStorage", "preferredLanguage", "baseLocale"],
        emitTsDeclarations: true,
      }),
      brandIcons(),
      react(),
      tailwindcss(),
    ],
    build: {
      rolldownOptions: {
        output: {
          // Paraglide compiles one module per message and lucide one per icon: each one shared by two pages became a
          // file of a few hundred bytes, and a watch page start fetched and preloaded dozens of them. What the first
          // page needs is kept apart from the rest.
          codeSplitting: {
            groups: [{ name: (id) => sharedFile(id, first), minShareCount: 2 }],
          },
          // Content blockers drop files whose name starts like an advertisement's.
          chunkFileNames: (chunk) => `assets/${chunk.name.replace(/^ad-/, "interlude-")}-[hash].js`,
          assetFileNames: (asset) =>
            `assets/${(asset.names[0] ?? "asset").replace(/^ad-/, "interlude-").replace(/\.[^.]+$/, "")}-[hash][extname]`,
        },
      },
    },
    server: {
      allowedHosts: true,
      proxy: {
        "/api/bilibili": {
          target: "https://api.bilibili.com",
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/api\/bilibili/, ""),
          headers: {
            Authorization: "",
            Cookie: "",
            Referer: "https://space.bilibili.com/",
            "User-Agent":
              "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
          },
        },
        "/api": {
          target: apiTarget,
          rewrite: (path) => path.replace(/^\/api/, ""),
          ws: true,
        },
        "/proxy": {
          target: apiTarget,
        },
        "/live/hls": {
          target: liveTarget,
          rewrite: (path) => path.replace(/^\/live/, ""),
        },
        "/streams/hls-manifest": {
          target: apiTarget,
        },
        "/streams/manifest": {
          target: apiTarget,
        },
        "/sabr": {
          target: apiTarget,
          ws: true,
        },
      },
    },
  };
});
