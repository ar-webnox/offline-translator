import { describe, expect, it } from "vitest";
import { isAbort, TranslateError } from "./errors";
import { maxLoadedModels, MAX_INPUT_CHARS } from "./limits";
import { catalogSupport, missingDirections } from "@/models/support";
import type { Catalog, InstalledModel } from "@/models/types";

const cat = (pairs: [string, string][]): Catalog => ({ schema: 1, models: pairs.map(([from, to]) => ({ id: `${from}-${to}`, engine: "bergamot", from, to, version: "1", bytes: 1, license: "MPL-2.0", files: [] })) });
const inst = (from: string, to: string, status: InstalledModel["status"] = "installed"): InstalledModel => ({ id: `${from}-${to}`, engine: "bergamot", from, to, version: "1", bytes: 1, license: "x", status });

describe("error taxonomy", () => {
  it("only transient kinds are retryable", () => {
    expect(new TranslateError("engine-failed", "x").retryable).toBe(true);
    expect(new TranslateError("engine-unavailable", "x").retryable).toBe(true);
    for (const k of ["unsupported-pair", "missing-model", "model-damaged", "input-too-large", "no-engine"] as const) expect(new TranslateError(k, "x").retryable).toBe(false);
  });
  it("recognises aborts", () => { expect(isAbort(new DOMException("a", "AbortError"))).toBe(true); expect(isAbort(new Error("x"))).toBe(false); });
});
describe("pair support from the catalog", () => {
  const c = cat([["en", "es"], ["es", "en"], ["en", "fr"]]);
  it("distinguishes direct, pivot, none and unknown", () => {
    expect(catalogSupport(c, "en", "es")).toBe("direct");
    expect(catalogSupport(c, "es", "fr")).toBe("pivot");
    expect(catalogSupport(c, "ur", "en")).toBe("none");
    expect(catalogSupport(c, "fr", "es")).toBe("none"); // fr→en does not exist
    expect(catalogSupport(null, "ur", "en")).toBe("unknown"); // never claim "unsupported" without a catalog
  });
  it("lists the models still missing", () => {
    expect(missingDirections("es", "fr", [inst("es", "en")])).toEqual([["en", "fr"]]);
    expect(missingDirections("en", "es", [inst("en", "es")])).toEqual([]);
    expect(missingDirections("en", "es", [inst("en", "es", "failed")])).toEqual([["en", "es"]]);
  });
});
describe("limits", () => {
  it("has a sane input limit and device-aware model cache", () => { expect(MAX_INPUT_CHARS).toBe(20000); expect(maxLoadedModels()).toBeGreaterThanOrEqual(1); expect(maxLoadedModels()).toBeLessThanOrEqual(3); });
});
