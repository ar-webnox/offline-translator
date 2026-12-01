import type { InstalledModel } from "@/models/types";
import { TranslateError } from "./errors";
import { type EngineDescriptor, type Route, type TranslateRequest, type TranslateResult, type TranslationEngine } from "./types";

/** Engines that are part of the approved architecture. `stage: "planned"` means NOT integrated – the UI must
 *  never present a planned engine as working. Step 3 flips Bergamot, Step 4 flips OPUS-MT. */
export const ENGINE_CATALOG: readonly EngineDescriptor[] = [
  { id: "bergamot", name: "Bergamot", summary: "Compact neural models built for consumer hardware. Runs on CPU through WebAssembly in a Worker.", licence: "MPL-2.0 (models and engine)", runtime: "WebAssembly (Worker)", stage: "available" },
  { id: "opus-onnx", name: "OPUS-MT (ONNX)", summary: "Planned for languages Bergamot lacks (such as Urdu). Needs ONNX conversions that are not published yet.", licence: "CC-BY-4.0 models", runtime: "ONNX Runtime Web (Worker)", stage: "planned" },
  { id: "chrome-builtin", name: "Browser built-in translator", summary: "Uses the on-device translator in supported desktop browsers. The browser manages its models.", licence: "Browser feature", runtime: "Browser API", stage: "planned" },
];

const engines = new Map<string, TranslationEngine>();
export const registerEngine = (e: TranslationEngine) => { engines.set(e.id, e); };
export const registeredEngines = (): TranslationEngine[] => [...engines.values()];
export const isEngineIntegrated = (id: string): boolean => engines.has(id);

/** Decides what is possible for a language pair right now, based only on registered engines and installed models. */
export function resolveRoute(from: string, to: string, installed: readonly InstalledModel[]): Route {
  if (engines.size === 0) return { kind: "no-engine" };
  const ready = installed.filter((m) => m.status === "installed");
  for (const e of engines.values()) if (e.supports(from, to, ready)) return { kind: "ready", engineId: e.id };
  return { kind: "missing-model", from, to };
}

export async function translateText(req: TranslateRequest, installed: readonly InstalledModel[]): Promise<TranslateResult> {
  const route = resolveRoute(req.from, req.to, installed);
  if (route.kind === "no-engine") throw new TranslateError("no-engine", "No translation engine is available in this browser.");
  if (route.kind === "missing-model") throw new TranslateError("missing-model", `No installed model for ${req.from} → ${req.to}.`);
  return engines.get(route.engineId)!.translate(req);
}
