import { brand } from "@/config/brand";
import type { Catalog, CatalogEntry } from "./types";

export class CatalogError extends Error {
  constructor(message: string, readonly kind: "not-configured" | "network" | "invalid") { super(message); }
}

const isStr = (v: unknown): v is string => typeof v === "string" && v.length > 0;
const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v >= 0;

export function validateCatalog(raw: unknown): Catalog {
  const o = raw as { schema?: unknown; models?: unknown; generatedAt?: unknown };
  if (!o || o.schema !== 1 || !Array.isArray(o.models)) throw new CatalogError("Catalog schema is not supported (expected schema 1).", "invalid");
  const models: CatalogEntry[] = o.models.map((m: Record<string, unknown>, i: number) => {
    const files = m.files as Record<string, unknown>[] | undefined;
    if (!isStr(m.id) || !isStr(m.engine) || !isStr(m.from) || !isStr(m.to) || !isStr(m.version) || !isNum(m.bytes) || !isStr(m.license) || !Array.isArray(files) || !files.length)
      throw new CatalogError(`Catalog entry #${i + 1} is missing required fields.`, "invalid");
    for (const f of files) if (!isStr(f.path) || !isStr(f.url) || !isNum(f.bytes) || !/^[a-f0-9]{64}$/i.test(String(f.sha256))) throw new CatalogError(`Catalog entry "${m.id}" has an invalid file record (path, url, bytes and a SHA-256 are required).`, "invalid");
    return m as unknown as CatalogEntry;
  });
  return { schema: 1, generatedAt: typeof o.generatedAt === "string" ? o.generatedAt : undefined, models };
}

const CACHE_KEY = `${brand.storageKey}.catalog.v1`;
export interface CatalogResult { catalog: Catalog; /** true = served from the copy saved on this device (offline or catalog host unreachable) */ stale: boolean }

function readSaved(): Catalog | null {
  try { const raw = localStorage.getItem(CACHE_KEY); return raw ? validateCatalog(JSON.parse(raw)) : null; } catch { return null; }
}
/** The last catalog that loaded successfully, for browsing and manual import while offline. */
export const savedCatalog = readSaved;

/** Loads the catalog from the configured URL and keeps a copy on this device. With no URL configured nothing is invented. */
export async function fetchCatalog(signal?: AbortSignal): Promise<CatalogResult> {
  if (!brand.catalogUrl) throw new CatalogError("No model catalog is connected.", "not-configured");
  try {
    const res = await fetch(brand.catalogUrl, { signal, cache: "no-cache" });
    if (!res.ok) throw new CatalogError(`The model catalog responded with HTTP ${res.status}.`, "network");
    const text = await res.text();
    let catalog: Catalog;
    try { catalog = validateCatalog(JSON.parse(text)); }
    catch (e) { throw e instanceof CatalogError ? e : new CatalogError("The model catalog is not valid JSON.", "invalid"); }
    try { localStorage.setItem(CACHE_KEY, text); } catch { /* storage full: still usable this session */ }
    return { catalog, stale: false };
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e;
    const saved = readSaved();
    if (saved && !(e instanceof CatalogError && e.kind === "invalid")) return { catalog: saved, stale: true };
    throw e instanceof CatalogError ? e : new CatalogError("The model catalog could not be reached. Check your connection and try again.", "network");
  }
}
