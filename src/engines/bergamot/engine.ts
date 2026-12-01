import { db } from "@/db/db";
import { readModelFile } from "@/models/opfs";
import type { InstalledModel } from "@/models/types";
import type { TranslateRequest, TranslateResult, TranslationEngine } from "../types";
import { ensureEnginePack } from "../enginePack";

const WORKER_URL = `${import.meta.env.BASE_URL}engines/bergamot/translator-worker.js`;
const MAX_LOADED_MODELS = 3;      // each loaded model holds ~40-60 MB of WASM memory
const BATCH = 32;                  // paragraphs per call so long texts stay cancellable

interface Pending { res: (v: unknown) => void; rej: (e: Error) => void }

/** Owns the Bergamot Worker. If the WASM instance aborts (it does on corrupt input) the worker is replaced. */
class Client {
  private worker?: Worker;
  private pending = new Map<number, Pending>();
  private seq = 0;
  private ready?: Promise<void>;
  loaded: string[] = []; // LRU order, oldest first

  private spawn(): Promise<void> {
    this.loaded = [];
    const w = new Worker(WORKER_URL);
    this.worker = w;
    w.onmessage = (e: MessageEvent<{ id: number; result?: unknown; error?: { message?: string } }>) => {
      const p = this.pending.get(e.data.id);
      if (!p) return;
      this.pending.delete(e.data.id);
      e.data.error ? p.rej(new Error(e.data.error.message || "Engine error")) : p.res(e.data.result);
    };
    w.onerror = () => this.die("The translation engine stopped unexpectedly.");
    return this.call("initialize", { cacheSize: 0 }).then(() => undefined);
  }
  private die(message: string) {
    this.worker?.terminate(); this.worker = undefined; this.ready = undefined; this.loaded = [];
    for (const p of this.pending.values()) p.rej(new Error(message));
    this.pending.clear();
  }
  private call(name: string, ...args: unknown[]): Promise<unknown> {
    return new Promise((res, rej) => {
      if (!this.worker) return rej(new Error("Engine not running"));
      const id = ++this.seq;
      this.pending.set(id, { res, rej });
      this.worker.postMessage({ id, name, args });
    });
  }
  async ensure() { if (!this.ready) this.ready = this.spawn(); try { await this.ready; } catch (e) { this.die("The translation engine could not start."); throw e; } }

  async load(m: InstalledModel) {
    const key = m.id;
    if (this.loaded.includes(key)) { this.loaded = [...this.loaded.filter((k) => k !== key), key]; return; }
    const files = m.files ?? [];
    const read = (role: string) => { const f = files.find((x) => x.role === role); if (!f) throw new Error(`Model ${m.id} has no ${role} file.`); return readModelFile(m.id, f.path); };
    const [model, shortlist, vocab] = await Promise.all([read("model"), read("lex"), read("vocab")]);
    if (this.loaded.length >= MAX_LOADED_MODELS) {
      const oldest = this.loaded[0];
      const [from, to] = [oldest.split("-")[1], oldest.split("-")[2]];
      await this.call("freeTranslationModel", { from, to }).catch(() => undefined);
      this.loaded = this.loaded.slice(1);
    }
    await this.call("loadTranslationModel", { from: m.from, to: m.to }, { model, shortlist, vocabs: [vocab] });
    this.loaded.push(key);
  }
  translate(models: { from: string; to: string }[], texts: string[]) {
    return this.call("translate", { models, texts: texts.map((text) => ({ text, html: false })) }) as Promise<{ target: { text: string } }[]>;
  }
  reset() { this.die("reset"); }
}

const client = new Client();
const modelFor = async (from: string, to: string) => (await db.models.where({ engine: "bergamot", from, to }).first());

/** Bergamot (Marian) neural MT running fully in a Worker. Models come from OPFS via the Model Manager. */
export const bergamotEngine: TranslationEngine = {
  id: "bergamot",
  supports(from, to, installed) {
    const have = (a: string, b: string) => installed.some((m) => m.engine === "bergamot" && m.status === "installed" && m.from === a && m.to === b);
    return have(from, to) || (from !== "en" && to !== "en" && have(from, "en") && have("en", to));
  },
  async translate(req: TranslateRequest): Promise<TranslateResult> {
    await ensureEnginePack("bergamot").catch(() => undefined);
    const attempt = async (): Promise<TranslateResult> => {
      await client.ensure();
      const direct = await modelFor(req.from, req.to);
      const hops: InstalledModel[] = [];
      if (direct?.status === "installed") hops.push(direct);
      else {
        const a = await modelFor(req.from, "en"), b = await modelFor("en", req.to);
        if (a?.status !== "installed" || b?.status !== "installed") throw new Error(`No installed model for ${req.from} → ${req.to}.`);
        hops.push(a, b);
      }
      for (const h of hops) await client.load(h);
      const lines = req.text.split("\n");
      const idx = lines.map((l, i) => (l.trim() ? i : -1)).filter((i) => i >= 0);
      const out = [...lines];
      for (let i = 0; i < idx.length; i += BATCH) {
        if (req.signal?.aborted) throw new DOMException("Aborted", "AbortError");
        const slice = idx.slice(i, i + BATCH);
        const res = await client.translate(hops.map((h) => ({ from: h.from, to: h.to })), slice.map((n) => lines[n]));
        slice.forEach((n, k) => { out[n] = res[k].target.text; });
      }
      return { text: out.join("\n"), engineId: "bergamot", via: hops.length > 1 ? "en" : undefined };
    };
    try { return await attempt(); }
    catch (e) {
      if ((e as Error).name === "AbortError" || /^No installed model/.test((e as Error).message)) throw e;
      client.reset(); // WASM instance may have aborted: start clean once, then surface the failure
      return attempt();
    }
  },
};
