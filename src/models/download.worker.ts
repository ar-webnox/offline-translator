/// <reference lib="webworker" />
/** Resumable, verified model installation into OPFS.
 *  Pipeline per file:  download (HTTP Range, resumable) → [gunzip] → streaming SHA-256 of the final bytes → compare with
 *  the catalog hash (Mozilla's published hash). A file that fails verification is deleted and never becomes usable.
 *  Runs in a worker because sync access handles are worker-only (validated by Phase 0 spike S3). */
import * as Comlink from "comlink";
import { createSHA256 } from "hash-wasm";

export interface FileJob { modelId: string; path: string; url: string; bytes: number; sha256: string; compression?: "gzip"; downloadBytes?: number }
export type FailReason = "aborted" | "stalled" | "unsupported" | "size-mismatch" | "hash-mismatch" | "http" | "storage" | "decode";
export type FileResult = { ok: true; skippedDownload?: boolean } | { ok: false; reason: FailReason; message: string };

const controllers = new Map<string, AbortController>();
const STALL_MS = 30_000; // no bytes for this long = the connection is dead; partial data is kept for resume
const keyOf = (j: { modelId: string; path: string }) => `${j.modelId}:${j.path}`;

async function dirFor(modelId: string, path: string, create: boolean): Promise<{ dir: FileSystemDirectoryHandle; name: string }> {
  let dir = await (await navigator.storage.getDirectory()).getDirectoryHandle("models", { create });
  dir = await dir.getDirectoryHandle(modelId, { create });
  const parts = path.split("/");
  const name = parts.pop() as string;
  for (const p of parts) dir = await dir.getDirectoryHandle(p, { create });
  return { dir, name };
}
async function handle(modelId: string, path: string, create = true) { const { dir, name } = await dirFor(modelId, path, create); return dir.getFileHandle(name, { create }); }
async function removeFile(modelId: string, path: string) { try { const { dir, name } = await dirFor(modelId, path, false); await dir.removeEntry(name); } catch { /* absent */ } }

async function sha256Of(file: Blob): Promise<string> {
  const h = await createSHA256();
  const r = file.stream().getReader();
  for (;;) { const { value, done } = await r.read(); if (done) break; h.update(value); }
  return h.digest("hex");
}

/** Writes `stream` to the final path while hashing it; verifies size and hash. Used for gunzip, import and plain files. */
async function writeVerified(job: FileJob, stream: ReadableStream<Uint8Array>): Promise<FileResult> {
  const fh = await handle(job.modelId, job.path);
  const ah = await fh.createSyncAccessHandle();
  try {
    ah.truncate(0);
    const h = await createSHA256();
    let at = 0;
    const r = stream.getReader();
    for (;;) {
      const { value, done } = await r.read();
      if (done) break;
      ah.write(value, { at }); at += value.byteLength; h.update(value);
    }
    ah.flush();
    if (at !== job.bytes) return { ok: false, reason: "size-mismatch", message: `Expected ${job.bytes} bytes but the file has ${at}.` };
    if (h.digest("hex") !== job.sha256.toLowerCase()) return { ok: false, reason: "hash-mismatch", message: "The file failed its integrity check." };
    return { ok: true };
  } finally { try { ah.close(); } catch { /* closed */ } }
}

async function fail(e: unknown, aborted: boolean): Promise<FileResult> {
  if (aborted) return { ok: false, reason: "aborted", message: "Download paused." };
  const err = e as Error;
  if (err.name === "QuotaExceededError") return { ok: false, reason: "storage", message: "Not enough storage space on this device." };
  if (/gzip|decompress|incorrect header|unexpected end/i.test(err.message)) return { ok: false, reason: "decode", message: "The downloaded file is damaged." };
  return { ok: false, reason: "http", message: err.message || "The download failed." };
}

const api = {
  cancel(key: string) { controllers.get(key)?.abort(); },

  async downloadFile(job: FileJob, onProgress: (received: number, total: number) => void, onVerifying: () => void): Promise<FileResult> {
    if (typeof FileSystemFileHandle === "undefined" || typeof FileSystemFileHandle.prototype.createSyncAccessHandle !== "function")
      return { ok: false, reason: "unsupported", message: "This browser can’t write model files (fast file access in Workers is missing). Update your browser or use Chrome, Edge, Safari 15.2+ or Firefox 111+." };
    const ac = new AbortController();
    controllers.set(keyOf(job), ac);
    const wire = job.compression === "gzip" ? job.path + ".gz" : job.path;
    const wireBytes = job.compression === "gzip" ? (job.downloadBytes ?? 0) : job.bytes;
    try {
      // Reuse: a finished, verified file is never downloaded again.
      try {
        const existing = await (await handle(job.modelId, job.path, false)).getFile();
        if (existing.size === job.bytes && (await sha256Of(existing)) === job.sha256.toLowerCase()) { onProgress(wireBytes, wireBytes); return { ok: true, skippedDownload: true }; }
      } catch { /* not present */ }

      const fh = await handle(job.modelId, wire);
      let ah: FileSystemSyncAccessHandle | undefined = await fh.createSyncAccessHandle();
      let have = ah.getSize();
      if (have > wireBytes) { ah.truncate(0); have = 0; }
      try {
        if (have < wireBytes) {
          let stalled = false;
          let watchdog = setTimeout(() => { stalled = true; ac.abort(); }, STALL_MS);
          const kick = () => { clearTimeout(watchdog); watchdog = setTimeout(() => { stalled = true; ac.abort(); }, STALL_MS); };
          try {
          const res = await fetch(job.url, { headers: have ? { Range: `bytes=${have}-` } : {}, signal: ac.signal });
          if (!res.ok || !res.body) return { ok: false, reason: "http", message: `The download server responded with HTTP ${res.status}.` };
          if (have && res.status !== 206) { ah.truncate(0); have = 0; } // Range ignored → restart cleanly
          const reader = res.body.getReader();
          for (;;) {
            const { value, done } = await reader.read();
            if (done) break;
            ah.write(value, { at: have }); have += value.byteLength; kick();
            onProgress(have, wireBytes);
          }
          ah.flush();
          } catch (e) { if (stalled) return { ok: false, reason: "stalled", message: "The connection stalled. Your progress is saved; try again." }; throw e; }
          finally { clearTimeout(watchdog); }
        }
        const got = ah.getSize();
        // Ended early (connection closed cleanly mid-file): progress is kept and the manager resumes with a Range request.
        if (got < wireBytes) return { ok: false, reason: "http", message: "The download ended early. Your progress is saved." };
        if (got !== wireBytes) { ah.truncate(0); return { ok: false, reason: "size-mismatch", message: `Expected ${wireBytes} bytes but received ${got}.` }; }
      } finally { try { ah.close(); } catch { /* closed */ } ah = undefined; }

      onVerifying();
      let result: FileResult;
      if (job.compression === "gzip") {
        const gz = await (await handle(job.modelId, wire, false)).getFile();
        result = await writeVerified(job, gz.stream().pipeThrough(new DecompressionStream("gzip")));
        if (result.ok) await removeFile(job.modelId, wire);
      } else {
        // Uncompressed: the downloaded file IS the final file, so verify it in place (never rewrite a file while reading it).
        const f = await (await handle(job.modelId, job.path, false)).getFile();
        result = f.size !== job.bytes ? { ok: false, reason: "size-mismatch", message: `Expected ${job.bytes} bytes but the file has ${f.size}.` }
          : (await sha256Of(f)) !== job.sha256.toLowerCase() ? { ok: false, reason: "hash-mismatch", message: "The file failed its integrity check." } : { ok: true };
      }
      if (!result.ok) { await removeFile(job.modelId, job.path); if (result.reason === "hash-mismatch" || result.reason === "size-mismatch") await removeFile(job.modelId, wire); }
      return result;
    } catch (e) {
      const r = await fail(e, ac.signal.aborted);
      if (!r.ok && (r.reason === "decode" || r.reason === "storage")) { await removeFile(job.modelId, job.path); if (r.reason === "decode") await removeFile(job.modelId, wire); }
      return r;
    } finally { controllers.delete(keyOf(job)); }
  },

  /** Re-hashes an installed file against its catalog hash (detects silent corruption). Never modifies anything. */
  async verifyFile(job: FileJob): Promise<FileResult> {
    try {
      const f = await (await handle(job.modelId, job.path, false)).getFile();
      if (f.size !== job.bytes) return { ok: false, reason: "size-mismatch", message: `${job.path} has the wrong size.` };
      return (await sha256Of(f)) === job.sha256.toLowerCase() ? { ok: true } : { ok: false, reason: "hash-mismatch", message: `${job.path} is corrupted.` };
    } catch { return { ok: false, reason: "size-mismatch", message: `${job.path} is missing.` }; }
  },

  /** Manual import: a file chosen by the person (raw or .gz). Verified against the same catalog hash. */
  async importFile(job: FileJob, file: File, gz: boolean): Promise<FileResult> {
    try {
      const src = gz ? file.stream().pipeThrough(new DecompressionStream("gzip")) : file.stream();
      const r = await writeVerified(job, src);
      if (!r.ok) await removeFile(job.modelId, job.path);
      return r;
    } catch (e) { await removeFile(job.modelId, job.path); return fail(e, false); }
  },
};
export type DownloadWorkerApi = typeof api;
Comlink.expose(api);
