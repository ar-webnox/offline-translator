/** Engine runtime files (WASM + worker scripts) are tiny, ship with the app and are cached once so a model can
 *  run with no connection. They are NOT model weights. Cache name must match the service-worker route in vite.config.ts. */
const BASE = import.meta.env.BASE_URL;
export const ENGINE_CACHE = "engine-packs";
/** Directory of the engine runtime, versioned with the npm package so upgrades never reuse stale cached files. */
export const BERGAMOT_DIR = `${BASE}engines/bergamot-${__BERGAMOT_VERSION__}/`;
export const ENGINE_PACKS: Record<string, { dir: string; files: string[] }> = {
  bergamot: { dir: BERGAMOT_DIR, files: ["translator-worker.js", "bergamot-translator-worker.js", "bergamot-translator-worker.wasm"].map((f) => `${BERGAMOT_DIR}${f}`) },
};

export async function ensureEnginePack(engine: string): Promise<void> {
  const pack = ENGINE_PACKS[engine];
  if (!pack || typeof caches === "undefined") return;
  const cache = await caches.open(ENGINE_CACHE);
  // Drop runtime files from older engine versions (about 5 MB each) now that the current version is known.
  for (const req of await cache.keys()) if (new URL(req.url).pathname.includes(`/engines/${engine}`) && !new URL(req.url).pathname.startsWith(pack.dir)) await cache.delete(req);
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
