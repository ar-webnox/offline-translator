/** Model lifecycle (see architecture §4):
 *  available → queued → downloading → verifying → installed → (removing)
 *  plus `paused` and `failed`. A model is usable only in `installed`. */
export type ModelStatus = "queued" | "downloading" | "verifying" | "installed" | "paused" | "failed" | "removing";

export type FileRole = "model" | "lex" | "vocab" | "srcvocab" | "trgvocab";
/** `bytes`/`sha256` always describe the UNPACKED file as the engine will read it (Mozilla publishes these hashes).
 *  `url` may point at a gzip of it (`compression: "gzip"`, `downloadBytes` = size on the wire). */
export interface CatalogFile { path: string; url: string; bytes: number; sha256: string; role?: FileRole; compression?: "gzip"; downloadBytes?: number }
export interface CatalogEntry {
  id: string;
  engine: string;
  from: string;
  to: string;
  version: string;
  bytes: number;
  license: string;
  attribution?: string;
  quality?: "high" | "good" | "basic";
  downloadBytes?: number;
  architecture?: string;
  metrics?: { comet22?: number; bleu?: number };
  files: CatalogFile[];
}
export interface Catalog { schema: 1; generatedAt?: string; source?: { mirror?: string; ref?: string; registry?: string; registryGenerated?: string }; models: CatalogEntry[] }

export interface InstalledModel {
  id: string;
  engine: string;
  from: string;
  to: string;
  version: string;
  bytes: number;
  license: string;
  attribution?: string;
  files?: CatalogFile[];
  downloadBytes?: number;
  metrics?: { comet22?: number; bleu?: number };
  /** true when files were imported manually and verified against the catalog hashes */
  imported?: boolean;
  status: ModelStatus;
  installedAt?: number;
  lastUsedAt?: number;
  error?: string;
}

export const ACTIVE: ReadonlySet<ModelStatus> = new Set(["queued", "downloading", "verifying"]);

const ALLOWED: Record<ModelStatus, ModelStatus[]> = {
  queued: ["downloading", "paused", "failed", "removing"],
  downloading: ["verifying", "paused", "failed", "removing"],
  verifying: ["installed", "failed", "removing", "paused"],
  installed: ["removing", "queued"], // queued again = update/repair
  paused: ["queued", "downloading", "removing", "failed"],
  failed: ["queued", "removing"],
  removing: [],
};
export function canTransition(from: ModelStatus, to: ModelStatus): boolean { return ALLOWED[from].includes(to); }
