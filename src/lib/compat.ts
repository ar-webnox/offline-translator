/** Feature checks that can be made on the main thread. `createSyncAccessHandle` only exists inside Workers, so it is probed
 *  there (see probeWorkerStorage) and enforced by the download worker itself, which reports a clear error if it is missing. */
export interface Compat { ok: boolean; missing: { id: string; label: string; hint: string }[] }

export function checkCompat(): Compat {
  const missing: Compat["missing"] = [];
  const need = (ok: boolean, id: string, label: string, hint: string) => { if (!ok) missing.push({ id, label, hint }); };
  need(typeof Worker !== "undefined", "worker", "Web Workers", "Update your browser.");
  need(typeof WebAssembly === "object", "wasm", "WebAssembly", "Update your browser.");
  need(typeof indexedDB !== "undefined", "idb", "IndexedDB", "Private or restricted browsing modes often disable it. Use a normal window.");
  need(!!navigator.storage?.getDirectory, "opfs", "Private file storage (OPFS)", "Use a current Chrome, Edge, Safari 15.2+ or Firefox 111+ in a normal (not private) window.");
  need(typeof DecompressionStream !== "undefined", "gzip", "Built-in gzip decompression", "Needs Chrome 80+, Safari 16.4+ or Firefox 113+.");
  return { ok: missing.length === 0, missing };
}

/** Asks a throw-away Worker whether fast OPFS writes (createSyncAccessHandle) are available. */
export function probeWorkerStorage(): Promise<boolean> {
  return new Promise((resolve) => {
    try {
      const url = URL.createObjectURL(new Blob(["postMessage(typeof FileSystemFileHandle !== 'undefined' && typeof FileSystemFileHandle.prototype.createSyncAccessHandle === 'function')"], { type: "text/javascript" }));
      const w = new Worker(url);
      const done = (v: boolean) => { w.terminate(); URL.revokeObjectURL(url); resolve(v); };
      w.onmessage = (e) => done(e.data === true);
      w.onerror = () => done(false);
      setTimeout(() => done(false), 3000);
    } catch { resolve(false); }
  });
}
