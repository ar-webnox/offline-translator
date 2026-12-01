import { db } from "@/db/db";
import { modelFileSize, readModelFile } from "@/models/opfs";
import { modelManager, useModelStore } from "@/models/manager";
import type { InstalledModel } from "@/models/types";
import type { TranslateRequest, TranslateResult, TranslationEngine } from "../types";
import { BERGAMOT_DIR, ensureEnginePack } from "../enginePack";
import { isAbort, TranslateError } from "../errors";
import { BATCH_LINES, ENGINE_IDLE_MS, MAX_INPUT_CHARS, maxLoadedModels } from "../limits";

const WORKER_URL = `${BERGAMOT_DIR}translator-worker.js`;
const T_INIT = 30_000, T_LOAD = 90_000, T_TRANSLATE = 240_000;

interface Pending { res: (v: unknown) => void; rej: (e: Error) => void; timer: ReturnType<typeof setTimeout> }
/** The worker stopped or never answered (as opposed to the engine rejecting the request). */
class WorkerLost extends Error { constructor(m: string) { super(m); this.name = "WorkerLost"; } }

/** Owns the single Bergamot Worker: lazy start, per-call timeouts, replacement after a crash, release when idle. */
class Client {
  private worker?: Worker;
  private pending = new Map<number, Pending>();
  private seq = 0;
  private ready?: Promise<void>;
  private idle?: ReturnType<typeof setTimeout>;
  loaded: string[] = []; // LRU order, oldest first

  private spawn(): Promise<void> {
    this.loaded = [];
    const w = new Worker(WORKER_URL);
    this.worker = w;
    w.onmessage = (e: MessageEvent<{ id: number; result?: unknown; error?: { message?: string } }>) => {
      const p = this.pending.get(e.data.id);
      if (!p) return;
      clearTimeout(p.timer); this.pending.delete(e.data.id);
      e.data.error ? p.rej(new Error(e.data.error.message || "Engine error")) : p.res(e.data.result);
    };
    w.onerror = () => this.die("The translation engine stopped unexpectedly.");
    return this.call("initialize", [{ cacheSize: 0 }], T_INIT).then(() => undefined);
  }
  private die(message: string) {
    clearTimeout(this.idle);
    this.worker?.terminate(); this.worker = undefined; this.ready = undefined; this.loaded = [];
    const pend = [...this.pending.values()]; this.pending.clear();
    for (const p of pend) { clearTimeout(p.timer); p.rej(new WorkerLost(message)); }
  }
  private call(name: string, args: unknown[], timeoutMs: number, transfer: Transferable[] = []): Promise<unknown> {
    return new Promise((res, rej) => {
      if (!this.worker) return rej(new WorkerLost("Engine not running"));
      const id = ++this.seq;
      const timer = setTimeout(() => this.die(`The engine did not respond within ${Math.round(timeoutMs / 1000)} s.`), timeoutMs);
      this.pending.set(id, { res, rej, timer });
      this.worker.postMessage({ id, name, args }, transfer);
    });
  }
  private touch() {
    clearTimeout(this.idle);
    this.idle = setTimeout(() => { if (this.pending.size === 0) this.die("idle"); else this.touch(); }, ENGINE_IDLE_MS);
  }
  async ensure() {
    this.touch();
    if (!this.ready) this.ready = this.spawn();
    try { await this.ready; } catch (e) { this.die("start failed"); throw e; }
  }
  isRunning() { return !!this.worker; }

  async load(m: InstalledModel) {
    this.touch();
    if (this.loaded.includes(m.id)) { this.loaded = [...this.loaded.filter((k) => k !== m.id), m.id]; return; }
    const files = m.files ?? [];
    const pick = (role: string) => { const f = files.find((x) => x.role === role); if (!f) throw new TranslateError("model-damaged", `This model has no ${role} file listed.`, m.id); return f; };
    const [fm, fl, fv] = [pick("model"), pick("lex"), pick("vocab")];
    // Cheap integrity pre-check: a missing or truncated file is reported as damage instead of crashing the engine.
    for (const f of [fm, fl, fv]) {
      const size = await modelFileSize(m.id, f.path);
      if (size !== f.bytes) throw new TranslateError("model-damaged", size === null ? `${f.path} is missing from this device.` : `${f.path} has the wrong size (${size} instead of ${f.bytes} bytes).`, m.id);
    }
    const intact = await modelManager.ensureIntact(m);
    if (!intact.ok) throw new TranslateError("model-damaged", `${intact.message} The model failed its integrity check.`, m.id);
    const [model, shortlist, vocab] = await Promise.all([readModelFile(m.id, fm.path), readModelFile(m.id, fl.path), readModelFile(m.id, fv.path)]);
    if (this.loaded.length >= maxLoadedModels()) {
      const oldest = this.loaded[0]; const parts = oldest.split("-");
      await this.call("freeTranslationModel", [{ from: parts[1], to: parts[2] }], T_LOAD).catch(() => undefined);
      this.loaded = this.loaded.slice(1);
    }
    // Buffers are TRANSFERRED, not copied: no second 40 MB allocation while loading.
    await this.call("loadTranslationModel", [{ from: m.from, to: m.to }, { model, shortlist, vocabs: [vocab] }], T_LOAD, [model, shortlist, vocab]);
    this.loaded.push(m.id);
  }
  translate(models: { from: string; to: string }[], texts: string[]) {
    return this.call("translate", [{ models, texts: texts.map((text) => ({ text, html: false })) }], T_TRANSLATE) as Promise<{ target: { text: string } }[]>;
  }
  reset() { this.die("reset"); }
}

const client = new Client();
const installedModel = (from: string, to: string) => db.models.where({ engine: "bergamot", from, to }).filter((m) => m.status === "installed").first();

async function markDamaged(id: string, message: string) {
  await db.models.update(id, { status: "failed", error: `${message} Verify or re-download this model.` }).catch(() => undefined);
  await useModelStore.getState().refresh().catch(() => undefined);
}
const hasLetters = (s: string) => /\p{L}/u.test(s);

/** Bergamot (Marian) neural MT running fully in a Worker. Models come from OPFS via the Model Manager. */
export const bergamotEngine: TranslationEngine = {
  id: "bergamot",
  supports(from, to, installed) {
    const have = (a: string, b: string) => installed.some((m) => m.engine === "bergamot" && m.status === "installed" && m.from === a && m.to === b);
    return have(from, to) || (from !== "en" && to !== "en" && have(from, "en") && have("en", to));
  },

  async translate(req: TranslateRequest): Promise<TranslateResult> {
    if (req.text.length > MAX_INPUT_CHARS) throw new TranslateError("input-too-large", `Text is longer than ${MAX_INPUT_CHARS.toLocaleString()} characters. Translate it in parts.`);
    const abortNow = () => { if (req.signal?.aborted) throw new DOMException("Aborted", "AbortError"); };
    const onAbort = () => client.reset(); // stops CPU work immediately; models reload from disk next time
    req.signal?.addEventListener("abort", onAbort, { once: true });

    const run = async (): Promise<TranslateResult> => {
      abortNow();
      try { await ensureEnginePack("bergamot"); }
      catch { throw new TranslateError("engine-unavailable", "The translation engine files could not be loaded. Connect once so they can be saved for offline use, then try again."); }
      try { await client.ensure(); }
      catch { throw new TranslateError("engine-unavailable", "The translation engine could not start in this browser."); }

      const direct = await installedModel(req.from, req.to);
      const hops: InstalledModel[] = [];
      if (direct) hops.push(direct);
      else {
        const [a, b] = req.from !== "en" && req.to !== "en" ? await Promise.all([installedModel(req.from, "en"), installedModel("en", req.to)]) : [undefined, undefined];
        if (!a || !b) throw new TranslateError("missing-model", `No installed model for ${req.from} → ${req.to}.`);
        hops.push(a, b);
      }
      for (const h of hops) {
        abortNow();
        try { await client.load(h); }
        catch (e) {
          if (e instanceof TranslateError) { if (e.kind === "model-damaged") await markDamaged(h.id, e.message); throw e; }
          if (e instanceof WorkerLost) throw new TranslateError("engine-failed", "The translation engine stopped while loading the model.");
          // The engine rejected the file contents (sizes were fine): treat as damaged/incompatible, never as success.
          const msg = "The engine could not read this model’s files.";
          await markDamaged(h.id, msg); throw new TranslateError("model-damaged", msg, h.id);
        }
      }

      const lines = req.text.split("\n");
      const idx = lines.map((l, i) => (l.trim() ? i : -1)).filter((i) => i >= 0);
      const out = [...lines];
      for (let i = 0; i < idx.length; i += BATCH_LINES) {
        abortNow();
        const slice = idx.slice(i, i + BATCH_LINES);
        let res: { target: { text: string } }[];
        try { res = await client.translate(hops.map((h) => ({ from: h.from, to: h.to })), slice.map((n) => lines[n])); }
        catch (e) { abortNow(); throw e instanceof WorkerLost ? new TranslateError("engine-failed", "The translation engine stopped unexpectedly.") : new TranslateError("engine-failed", (e as Error).message || "The translation engine failed."); }
        slice.forEach((n, k) => {
          const t = res[k]?.target?.text ?? "";
          if (hasLetters(lines[n]) && !t.trim()) throw new TranslateError("engine-failed", "The engine returned an empty result.");
          out[n] = t;
        });
        req.onProgress?.(Math.min(i + BATCH_LINES, idx.length), idx.length);
      }
      const checked = idx.filter((n) => hasLetters(lines[n]));
      const unchanged = checked.length > 0 && checked.every((n) => out[n].trim() === lines[n].trim());
      return { text: out.join("\n"), engineId: "bergamot", via: hops.length > 1 ? "en" : undefined, unchanged };
    };

    try {
      try { return await run(); }
      catch (e) {
        if (isAbort(e) || req.signal?.aborted) throw new DOMException("Aborted", "AbortError");
        if (e instanceof TranslateError && e.kind === "engine-failed") { client.reset(); return await run(); } // one clean retry
        throw e;
      }
    } finally { req.signal?.removeEventListener("abort", onAbort); }
  },
};

/** For diagnostics and tests. */
export const engineDebug = { isRunning: () => client.isRunning(), loaded: () => [...client.loaded], reset: () => client.reset() };
