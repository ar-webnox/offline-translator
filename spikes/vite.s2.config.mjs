import { defineConfig } from "vite";
export default defineConfig({
  logLevel: "error",
  resolve: { conditions: ["onnxruntime-web-use-extern-wasm"] },
  build: {
    outDir: "spikes/assets", emptyOutDir: false, minify: true, assetsInlineLimit: 0, target: "es2022",
    lib: { entry: "spikes/s2-worker.src.js", formats: ["es"], fileName: () => "s2-worker.js" },
    rollupOptions: { external: [/^node:/] },
  },
});
