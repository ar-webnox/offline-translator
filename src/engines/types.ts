import type { InstalledModel } from "@/models/types";

export interface TranslateRequest { text: string; from: string; to: string; signal?: AbortSignal; onProgress?: (done: number, total: number) => void }
export interface TranslateResult {
  text: string; engineId: string;
  /** Set when the result was pivoted, e.g. "en". */ via?: string;
  /** True when every translated paragraph came back identical to its input. Never presented as a normal success. */ unchanged?: boolean;
}

/** Contract every translation engine implements (architecture §3). Engines run in their own Workers and
 *  receive model bytes from the Model Manager; they never fetch from the network or touch storage. */
export interface TranslationEngine {
  readonly id: string;
  supports(from: string, to: string, installed: readonly InstalledModel[]): boolean;
  translate(req: TranslateRequest): Promise<TranslateResult>;
}

export type EngineStage = "planned" | "available";
export interface EngineDescriptor { id: string; name: string; summary: string; licence: string; runtime: string; stage: EngineStage }


export type Route =
  | { kind: "no-engine" }
  | { kind: "missing-model"; from: string; to: string }
  | { kind: "ready"; engineId: string };
