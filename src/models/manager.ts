import * as Comlink from "comlink";
import { create } from "zustand";
import { db } from "@/db/db";
import type { DownloadWorkerApi, FileJob } from "./download.worker";
import { modelFileSize, readModelFile, removeAllModelFiles, removeModelFiles } from "./opfs";
import { checkCompat } from "@/lib/compat";
import { ACTIVE, canTransition, type CatalogEntry, type CatalogFile, type InstalledModel, type ModelStatus } from "./types";
import { useSettings } from "@/stores/settings";
import { ensureEnginePack } from "@/engines/enginePack";

interface ModelStore {
  loaded: boolean;
  /** Set when the local database itself can't be opened (e.g. private browsing). Models can't be managed then. */
  error: string | null;
  installed: InstalledModel[];
  progress: Record<string, { received: number; total: number }>;
  refresh: () => Promise<void>;
}
export const useModelStore = create<ModelStore>((set) => ({
  loaded: false,
  error: null,
  installed: [],
  progress: {},
  refresh: async () => {
    try { set({ installed: await db.models.toArray(), loaded: true, error: null }); }
    catch { set({ loaded: true, error: "Browser storage for model records isn’t available. Private or restricted windows often block it." }); }
  },
}));

let worker: Comlink.Remote<DownloadWorkerApi> | undefined;
const api = () => (worker ??= Comlink.wrap<DownloadWorkerApi>(new Worker(new URL("./download.worker.ts", import.meta.url), { type: "module" })));

async function setStatus(id: string, to: ModelStatus, extra: Partial<InstalledModel> = {}) {
  const cur = await db.models.get(id);
  if (cur && !canTransition(cur.status, to) && cur.status !== to) return;
  await db.models.update(id, { status: to, ...extra });
  await useModelStore.getState().refresh();
}
const clearProgress = (id: string) => useModelStore.setState((s) => { const { [id]: _drop, ...rest } = s.progress; void _drop; return { progress: rest }; });
const toJob = (id: string, f: CatalogFile): FileJob => ({ modelId: id, path: f.path, url: f.url, bytes: f.bytes, sha256: f.sha256, compression: f.compression, downloadBytes: f.downloadBytes });
const wireBytes = (f: CatalogFile) => (f.compression === "gzip" ? (f.downloadBytes ?? f.bytes) : f.bytes);

const running = new Map<string, CatalogEntry>();
const RETRIES = 2;
const verifiedThisSession = new Set<string>();
async function attempt(entry: CatalogEntry, f: CatalogFile, done: Record<string, number>, wire: number) {
  return api().downloadFile(
    toJob(entry.id, f),
    Comlink.proxy((received: number) => {
      done[f.path] = received;
      useModelStore.setState((s) => ({ progress: { ...s.progress, [entry.id]: { received: Object.values(done).reduce((a, b) => a + b, 0), total: wire } } }));
    }),
    Comlink.proxy(() => { void setStatus(entry.id, "verifying"); }),
  );
}
export type InstallResult = { ok: true } | { ok: false; message: string; paused?: boolean };

function record(entry: CatalogEntry): InstalledModel {
  return { id: entry.id, engine: entry.engine, from: entry.from, to: entry.to, version: entry.version, bytes: entry.bytes, downloadBytes: entry.downloadBytes, license: entry.license,
    attribution: entry.attribution, files: entry.files, metrics: entry.metrics, status: "queued" };
}

/** A catalog-shaped entry rebuilt from an installed record, so repair/resume works with no catalog available (offline). */
export function entryOf(m: InstalledModel): CatalogEntry | null {
  if (!m.files?.length) return null;
  return { id: m.id, engine: m.engine, from: m.from, to: m.to, version: m.version, bytes: m.bytes, downloadBytes: m.downloadBytes, license: m.license, attribution: m.attribution, metrics: m.metrics, files: m.files };
}

export const modelManager = {
  /** On startup: interrupted downloads become `paused` (resumable) and installed models whose files vanished
   *  (the browser cleared storage) are flagged `failed` – never deleted – so the person can re-download or remove them. */
  async recover() {
    try {
      const stale = await db.models.where("status").anyOf([...ACTIVE]).toArray();
      for (const m of stale) await db.models.update(m.id, { status: "paused" });
      for (const m of await db.models.where("status").equals("installed").toArray()) {
        for (const f of m.files ?? []) {
          const size = await modelFileSize(m.id, f.path);
          if (size !== f.bytes) { await db.models.update(m.id, { status: "failed", error: size === null ? `${f.path} is missing from this device. The browser may have cleared storage. Download this model again.` : `${f.path} has the wrong size. Verify or re-download this model.` }); break; }
        }
      }
    } catch { /* surfaced by refresh() below */ }
    await useModelStore.getState().refresh();
  },

  /** Storage left on this device, from the browser's own estimate. */
  async freeBytes(): Promise<number | null> {
    const est = await navigator.storage?.estimate?.();
    return est?.quota !== undefined && est.usage !== undefined ? est.quota - est.usage : null;
  },

  async install(entry: CatalogEntry): Promise<InstallResult> {
    if (running.has(entry.id)) return { ok: true };
    const compat = checkCompat();
    if (!compat.ok) return { ok: false, message: `This browser can’t install models (${compat.missing.map((m) => m.label).join(", ")}).` };
    if (useSettings.getState().wifiOnlyDownloads) {
      const conn = (navigator as Navigator & { connection?: { type?: string } }).connection;
      if (conn?.type === "cellular") return { ok: false, message: "Downloads are limited to Wi-Fi. Change this in Settings." };
    }
    const existing = await db.models.get(entry.id);
    const wire = entry.files.reduce((a, f) => a + wireBytes(f), 0);
    const free = await modelManager.freeBytes();
    // Needs the download plus room to unpack; a half-finished earlier attempt already holds some of it.
    if (free !== null && existing?.status !== "installed" && free < (wire + entry.bytes) * 1.05) {
      return { ok: false, message: `Not enough free storage. This model needs about ${Math.ceil((wire + entry.bytes) / 1048576)} MB while installing.` };
    }

    running.set(entry.id, entry);
    verifiedThisSession.delete(entry.id + entry.version);
    const wasInstalled = existing?.status === "installed";
    if (existing) await db.models.update(entry.id, { ...record(entry), status: existing.status === "installed" ? "installed" : "queued" }); else await db.models.add(record(entry));
    await setStatus(entry.id, "downloading", { error: undefined });
    try {
      await ensureEnginePack(entry.engine); // engine runtime is cached once so translation works offline
    } catch { /* engine pack is cached again at first translation; not fatal for the download */ }

    const done: Record<string, number> = {};
    for (const f of entry.files) {
      // Transient network failures retry automatically (resuming from the bytes already saved); anything else stops.
      let res = await attempt(entry, f, done, wire);
      for (let n = 1; !res.ok && (res.reason === "http" || res.reason === "stalled") && n <= RETRIES && running.has(entry.id); n++) {
        await new Promise((r) => setTimeout(r, 1500 * n));
        if (!running.has(entry.id)) break;
        res = await attempt(entry, f, done, wire);
      }
      if (!res.ok) {
        running.delete(entry.id);
        if (res.reason === "aborted") { await setStatus(entry.id, "paused"); return { ok: false, message: res.message, paused: true }; }
        // Out of space: free what this attempt wrote – but never touch a model that was already installed and working.
        if (res.reason === "storage" && !existing) await removeModelFiles(entry.id);
        await setStatus(entry.id, "failed", { error: wasInstalled ? `Repair failed: ${res.message}` : res.message });
        clearProgress(entry.id);
        return { ok: false, message: res.message };
      }
      done[f.path] = wireBytes(f);
      await setStatus(entry.id, "downloading");
    }
    running.delete(entry.id);
    clearProgress(entry.id);
    await setStatus(entry.id, "verifying");
    await setStatus(entry.id, "installed", { installedAt: Date.now(), error: undefined });
    return { ok: true };
  },

  /** Hash-checks a model the first time it is used in this page session (a few hundred ms), so silent corruption can never
   *  reach the engine and produce plausible-looking garbage. */
  async ensureIntact(m: InstalledModel): Promise<{ ok: true } | { ok: false; message: string }> {
    if (verifiedThisSession.has(m.id + m.version)) return { ok: true };
    for (const f of m.files ?? []) {
      const r = await api().verifyFile(toJob(m.id, f));
      if (!r.ok) return { ok: false, message: r.message };
    }
    verifiedThisSession.add(m.id + m.version);
    return { ok: true };
  },

  /** Re-checks every file of an installed model against its catalog hash. Reports; never deletes. */
  async verify(id: string): Promise<{ ok: boolean; message: string }> {
    const m = await db.models.get(id);
    if (!m?.files) return { ok: false, message: "This model has no file list to check." };
    verifiedThisSession.delete(m.id + m.version);
    for (const f of m.files) {
      const r = await api().verifyFile(toJob(id, f));
      if (!r.ok) {
        await db.models.update(id, { status: "failed", error: `${r.message} Choose “Try again” to repair it.` });
        await useModelStore.getState().refresh();
        return { ok: false, message: r.message };
      }
    }
    verifiedThisSession.add(m.id + m.version);
    if (m.status === "failed") await db.models.update(id, { status: "installed", error: undefined });
    await useModelStore.getState().refresh();
    return { ok: true, message: "All files match their official checksums." };
  },

  /** Stops the transfer but keeps what was downloaded so it can resume. */
  pause(entry: Pick<CatalogEntry, "id" | "files">) { for (const f of entry.files) void api().cancel(`${entry.id}:${f.path}`); },

  /** Stops the transfer and deletes everything for this model. */
  async cancel(entry: Pick<CatalogEntry, "id" | "files">) {
    modelManager.pause(entry);
    await new Promise((r) => setTimeout(r, 150));
    await modelManager.remove(entry.id);
  },

  async remove(id: string) {
    running.delete(id);
    for (const k of [...verifiedThisSession]) if (k.startsWith(id)) verifiedThisSession.delete(k);
    await db.models.update(id, { status: "removing" });
    await removeModelFiles(id);
    await db.models.delete(id);
    clearProgress(id);
    await useModelStore.getState().refresh();
  },

  async removeAll() {
    running.clear();
    await removeAllModelFiles();
    await db.models.clear();
    useModelStore.setState({ progress: {} });
    await useModelStore.getState().refresh();
  },

  /** Manual import. Every file must match the catalog hash for this model, so an import is as trustworthy as a download. */
  async importFiles(entry: CatalogEntry, picked: File[]): Promise<InstallResult> {
    const byName = (f: CatalogFile) => picked.find((p) => p.name === f.path || p.name === `${f.path}.gz`);
    const missing = entry.files.filter((f) => !byName(f));
    if (missing.length) return { ok: false, message: `Missing: ${missing.map((m) => m.path).join(", ")}` };
    await db.models.put({ ...record(entry), status: "downloading" });
    await useModelStore.getState().refresh();
    for (const f of entry.files) {
      const file = byName(f)!;
      const res = await api().importFile(toJob(entry.id, f), file, file.name.endsWith(".gz"));
      if (!res.ok) {
        await removeModelFiles(entry.id);
        await db.models.delete(entry.id);
        await useModelStore.getState().refresh();
        return { ok: false, message: res.reason === "hash-mismatch" ? `“${file.name}” isn’t the official file for ${entry.from} → ${entry.to} (integrity check failed).` : res.message };
      }
    }
    await db.models.update(entry.id, { status: "installed", installedAt: Date.now(), imported: true, error: undefined });
    await useModelStore.getState().refresh();
    return { ok: true };
  },

  /** Saves an installed model's files (unpacked, exactly as verified) so they can be imported on another device. */
  async exportFiles(id: string): Promise<{ ok: boolean; message?: string }> {
    const m = await db.models.get(id);
    if (!m?.files || m.status !== "installed") return { ok: false, message: "Only installed models can be exported." };
    for (const f of m.files) {
      const blob = new Blob([await readModelFile(id, f.path)], { type: "application/octet-stream" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = f.path; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
      await new Promise((r) => setTimeout(r, 400));
    }
    return { ok: true };
  },
};
