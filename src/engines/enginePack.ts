/** Engine runtime files (WASM + worker scripts) are tiny, ship with the app and are cached once so a model can
 *  run with no connection. They are NOT model weights. Cache name must match the service-worker route in vite.config.ts. */
const BASE = import.meta.env.BASE_URL;
export const ENGINE_CACHE = "engine-packs";
export const ENGINE_PACKS: Record<string, { files: string[] }> = {
  bergamot: { files: ["translator-worker.js", "bergamot-translator-worker.js", "bergamot-translator-worker.wasm"].map((f) => `${BASE}engines/bergamot/${f}`) },
};

export async function ensureEnginePack(engine: string): Promise<void> {
  const pack = ENGINE_PACKS[engine];
  if (!pack || typeof caches === "undefined") return;
  const cache = await caches.open(ENGINE_CACHE);
  for (const url of pack.files) {
    if (await cache.match(url)) continue;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Engine file ${url} could not be loaded (HTTP ${res.status}).`);
    await cache.put(url, res);
  }
}
export async function enginePackReady(engine: string): Promise<boolean> {
  const pack = ENGINE_PACKS[engine];
  if (!pack || typeof caches === "undefined") return false;
  const cache = await caches.open(ENGINE_CACHE);
  return (await Promise.all(pack.files.map((u) => cache.match(u)))).every(Boolean);
}
