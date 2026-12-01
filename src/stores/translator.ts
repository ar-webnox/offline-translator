import { create } from "zustand";
import { translateText } from "@/engines/registry";
import { isAbort, TranslateError, type TranslateErrorKind } from "@/engines/errors";
import { useModelStore } from "@/models/manager";
import { db } from "@/db/db";
import { useSettings } from "./settings";

type Status = "idle" | "translating" | "done" | "error";
interface TranslatorState {
  text: string;
  output: string;
  status: Status;
  error: string | null;
  errorKind: TranslateErrorKind | null;
  errorModelId: string | null;
  engineId: string | null;
  via: string | null;
  /** Result identical to input: shown as a warning, never as a successful translation, never saved to history. */
  unchanged: boolean;
  progress: { done: number; total: number } | null;
  setText: (t: string) => void;
  setOutput: (t: string) => void;
  clear: () => void;
  stop: () => void;
  run: (from: string, to: string) => Promise<void>;
}

let controller: AbortController | undefined;
const reset = { output: "", status: "idle" as Status, error: null, errorKind: null, errorModelId: null, unchanged: false, progress: null, via: null };

/** Text lives in memory only. It is never written to disk unless the person has enabled history. */
export const useTranslator = create<TranslatorState>((set, get) => ({
  text: "", engineId: null, ...reset,
  setText: (text) => set((st) => ({ text, ...(text.trim() ? (st.status === "error" ? { status: "idle" as Status, error: null, errorKind: null, errorModelId: null } : {}) : reset) })),
  setOutput: (output) => set({ output, unchanged: false }),
  clear: () => { controller?.abort(); set({ text: "", ...reset }); },
  stop: () => { controller?.abort(); set({ status: "idle", progress: null }); },
  run: async (from, to) => {
    const { text } = get();
    if (!text.trim()) return;
    controller?.abort();
    const mine = (controller = new AbortController());
    set({ status: "translating", error: null, errorKind: null, errorModelId: null, unchanged: false, progress: null });
    try {
      const res = await translateText({ text, from, to, signal: mine.signal, onProgress: (done, total) => { if (controller === mine) set({ progress: { done, total } }); } }, useModelStore.getState().installed);
      if (controller !== mine) return;
      set({ output: res.text, status: "done", engineId: res.engineId, via: res.via ?? null, unchanged: !!res.unchanged, progress: null });
      if (!res.unchanged && useSettings.getState().keepHistory) await db.history.add({ createdAt: Date.now(), from, to, source: text, target: res.text, engineId: res.engineId });
    } catch (e) {
      if (isAbort(e) || controller !== mine) return;
      const te = e instanceof TranslateError ? e : new TranslateError("engine-failed", (e as Error).message || "Translation failed.");
      set({ status: "error", error: te.message, errorKind: te.kind, errorModelId: te.modelId ?? null, output: "", progress: null });
    }
  },
}));
