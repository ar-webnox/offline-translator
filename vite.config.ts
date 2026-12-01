/// <reference types="vitest/config" />
import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";
import { fileURLToPath } from "node:url";
import { readFileSync } from "node:fs";

// The product name is configuration (VITE_APP_NAME). This plugin applies it to the HTML shell.
function brandHtml(name: string, tagline: string): Plugin {
  return {
    name: "brand-html",
    transformIndexHtml: (html) => html.replaceAll("%APP_NAME%", name).replaceAll("%APP_TAGLINE%", tagline),
  };
}

import pkg from "./package.json" with { type: "json" };

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "VITE_");
  const name = env.VITE_APP_NAME || "Offline Translator";
  const shortName = env.VITE_APP_SHORT_NAME || name;
  const tagline = env.VITE_APP_TAGLINE || "Translate privately, on your own device.";
  return {
    define: {
      __APP_VERSION__: JSON.stringify(pkg.version),
      __BERGAMOT_VERSION__: JSON.stringify(JSON.parse(readFileSync("node_modules/@mkljczk/bergamot-translator/package.json", "utf8")).version),
    },
    resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
    plugins: [
      react(),
      tailwindcss(),
      brandHtml(name, tagline),
      VitePWA({
        registerType: "prompt",
        includeAssets: ["favicon.svg"],
        manifest: {
          name,
          short_name: shortName,
          description: tagline,
          start_url: "/",
          scope: "/",
          display: "standalone",
          background_color: "#F4F5F3",
          theme_color: "#F4F5F3",
          icons: [
            { src: "icon-192.png", sizes: "192x192", type: "image/png" },
            { src: "icon-512.png", sizes: "512x512", type: "image/png" },
            { src: "icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
          ],
        },
        workbox: {
          globPatterns: ["**/*.{js,css,html,svg,png,woff2,webmanifest}"],
          globIgnores: ["engines/**"], // engine runtime is cached explicitly (src/engines/enginePack.ts)
          runtimeCaching: [{ urlPattern: ({ url }: { url: URL }) => url.pathname.includes("/engines/"), handler: "CacheFirst", options: { cacheName: "engine-packs" } }],
          navigateFallback: "/index.html",
          maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
          cleanupOutdatedCaches: true,
        },
        devOptions: { enabled: false },
      }),
    ],
    build: { target: "es2022", sourcemap: false },
    worker: { format: "es" },
    test: { environment: "jsdom", include: ["src/**/*.test.ts"] },
  };
});
