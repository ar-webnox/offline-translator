import * as Comlink from "comlink";
import { create } from "zustand";
import { db } from "@/db/db";
import type { DownloadWorkerApi, FileJob } from "./download.worker";
import { readModelFile, removeAllModelFiles, removeModelFiles } from "./opfs";
import { ACTIVE, canTransition, type CatalogEntry, type CatalogFile, type InstalledModel, type ModelStatus } from "./types";
import { useSettings } from "@/stores/settings";
import { ensureEnginePack } from "@/engines/enginePack";

interface ModelStore {
  loaded: boolean;
  installed: InstalledModel[];
  progress: Record<string, { received: number; total: number }>;
  refresh: () => Promise<void>;
}
export const useModelStore = create<ModelStore>((set) => ({
  loaded: false,
  installed: [],
  progress: {},
  refresh: async () => set({ installed: await db.models.toArray(), loaded: true }),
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
export type InstallResult = { ok: true } | { ok: false; message: string; paused?: boolean };

function record(entry: CatalogEntry): InstalledModel {
  return { id: entry.id, engine: entry.engine, from: entry.from, to: entry.to, version: entry.version, bytes: entry.bytes, downloadBytes: entry.downloadBytes, license: entry.license,
    attribution: entry.attribution, files: entry.files, metrics: entry.metrics, status: "queued" };
}

export const modelManager = {
  /** On startup: anything mid-download when the page closed becomes `paused` (resumable). */
  async recover() {
    const stale = await db.models.where("status").anyOf([...ACTIVE]).toArray();
    for (const m of stale) await db.models.update(m.id, { status: "paused" });
    await useModelStore.getState().refresh();
  },

  /** Storage left on this device, from the browser's own estimate. */
  async freeBytes(): Promise<number | null> {
    const est = await navigator.storage?.estimate?.();
    return est?.quota !== undefined && est.usage !== undefined ? est.quota - est.usage : null;
  },

  async install(entry: CatalogEntry): Promise<InstallResult> {
    if (running.has(entry.id)) return { ok: true };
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
    if (existing) await db.models.update(entry.id, { ...record(entry), status: existing.status === "installed" ? "installed" : "queued" }); else await db.models.add(record(entry));
    await setStatus(entry.id, "downloading", { error: undefined });
    try {
      await ensureEnginePack(entry.engine); // engine runtime is cached once so translation works offline
    } catch { /* engine pack is cached again at first translation; not fatal for the download */ }

    const done: Record<string, number> = {};
    for (const f of entry.files) {
      const res = await api().downloadFile(
        toJob(entry.id, f),
        Comlink.proxy((received: number) => {
          done[f.path] = received;
          useModelStore.setState((s) => ({ progress: { ...s.progress, [entry.id]: { received: Object.values(done).reduce((a, b) => a + b, 0), total: wire } } }));
        }),
        Comlink.proxy(() => { void setStatus(entry.id, "verifying"); }),
      );
      if (!res.ok) {
        running.delete(entry.id);
        if (res.reason === "aborted") { await setStatus(entry.id, "paused"); return { ok: false, message: res.message, paused: true }; }
        if (res.reason === "storage") await removeModelFiles(entry.id);
        await setStatus(entry.id, "failed", { error: res.message });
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
