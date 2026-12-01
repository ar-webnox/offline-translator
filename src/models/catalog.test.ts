import { describe, expect, it } from "vitest";
import { CatalogError, validateCatalog } from "./catalog";
import { canTransition } from "./types";
import catalog from "../../public/catalog.json";

describe("shipped catalog", () => {
  const c = validateCatalog(catalog);
  it("is valid and lists real Bergamot models", () => { expect(c.models.length).toBeGreaterThan(30); expect(c.models.every((m) => m.engine === "bergamot")).toBe(true); });
  it("pins every file to an immutable commit and records unpacked hashes", () => {
    for (const m of c.models) for (const f of m.files) { expect(f.url).toMatch(/raw\.githubusercontent\.com\/[^/]+\/[^/]+\/[0-9a-f]{40}\//); expect(f.sha256).toMatch(/^[0-9a-f]{64}$/); expect(f.compression).toBe("gzip"); }
  });
  it("sizes add up", () => { for (const m of c.models) { expect(m.bytes).toBe(m.files.reduce((a, f) => a + f.bytes, 0)); expect(m.downloadBytes).toBe(m.files.reduce((a, f) => a + (f.downloadBytes ?? 0), 0)); } });
  it("never points at Vercel-hosted model files", () => { expect(JSON.stringify(c)).not.toMatch(/vercel\.app/); });
  it("has no English-Urdu model (not available from Mozilla)", () => { expect(c.models.some((m) => m.from === "ur" || m.to === "ur")).toBe(false); });
});
describe("catalog validation", () => {
  it("rejects bad schema and bad hashes", () => {
    expect(() => validateCatalog({ schema: 2, models: [] })).toThrow(CatalogError);
    expect(() => validateCatalog({ schema: 1, models: [{ id: "x", engine: "e", from: "a", to: "b", version: "1", bytes: 1, license: "l", files: [{ path: "p", url: "u", bytes: 1, sha256: "nope" }] }] })).toThrow(/invalid file record/);
  });
});
describe("model lifecycle", () => {
  it("only allows legal transitions", () => { expect(canTransition("downloading", "verifying")).toBe(true); expect(canTransition("failed", "installed")).toBe(false); expect(canTransition("removing", "queued")).toBe(false); });
});
