import type { Catalog, InstalledModel } from "./types";

export type PairSupport = "direct" | "pivot" | "none" | "unknown";

/** What the catalog says is possible for a pair. `unknown` = no catalog available yet (never claim "unsupported" then). */
export function catalogSupport(catalog: Catalog | null, from: string, to: string): PairSupport {
  if (!catalog) return "unknown";
  const has = (a: string, b: string) => catalog.models.some((m) => m.from === a && m.to === b);
  if (has(from, to)) return "direct";
  if (from !== "en" && to !== "en" && has(from, "en") && has("en", to)) return "pivot";
  return "none";
}

/** The model directions still missing for a pair, given what is installed. */
export function missingDirections(from: string, to: string, installed: readonly InstalledModel[]): [string, string][] {
  const have = (a: string, b: string) => installed.some((m) => m.status === "installed" && m.from === a && m.to === b);
  if (have(from, to)) return [];
  if (from !== "en" && to !== "en") return ([[from, "en"], ["en", to]] as [string, string][]).filter(([a, b]) => !have(a, b));
  return [[from, to]];
}
