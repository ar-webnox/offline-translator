import { create } from "zustand";
import { translateText } from "@/engines/registry";
import { NoEngineError } from "@/engines/types";
import { useModelStore } from "@/models/manager";
import { db } from "@/db/db";
import { useSettings } from "./settings";

type Status = "idle" | "translating" | "done" | "error";
interface TranslatorState {
  text: string;
  output: string;
  status: Status;
  error: string | null;
  engineId: string | null;
  via: string | null;
  setText: (t: string) => void;
  setOutput: (t: string) => void;
  clear: () => void;
  run: (from: string, to: string) => Promise<void>;
}

let controller: AbortController | undefined;

/** Text lives in memory only. It is never written to disk unless the person has enabled history. */
export const useTranslator = create<TranslatorState>((set, get) => ({
  text: "", output: "", status: "idle", error: null, engineId: null, via: null,
  setText: (text) => set({ text, ...(text.trim() ? {} : { output: "", status: "idle", error: null }) }),
  setOutput: (output) => set({ output }),
  clear: () => { controller?.abort(); set({ text: "", output: "", status: "idle", error: null, via: null }); },
  run: async (from, to) => {
    const { text } = get();
    if (!text.trim()) return;
    controller?.abort();
    controller = new AbortController();
    set({ status: "translating", error: null });
    try {
      const res = await translateText({ text, from, to, signal: controller.signal }, useModelStore.getState().installed);
      set({ output: res.text, status: "done", engineId: res.engineId, via: res.via ?? null });
      if (useSettings.getState().keepHistory) await db.history.add({ createdAt: Date.now(), from, to, source: text, target: res.text, engineId: res.engineId });
    } catch (e) {
      if ((e as Error).name === "AbortError") return;
      set({ status: "error", error: e instanceof NoEngineError ? "No translation engine is installed yet." : (e as Error).message });
    }
  },
}));
