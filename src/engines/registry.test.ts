import { beforeAll, describe, expect, it } from "vitest";
import { registerEngine, resolveRoute } from "./registry";
import type { InstalledModel } from "@/models/types";

const m = (from: string, to: string, status: InstalledModel["status"] = "installed"): InstalledModel => ({ id: `${from}-${to}`, engine: "bergamot", from, to, version: "1", bytes: 1, license: "MPL-2.0", status });
describe("routing", () => {
  it("reports no engine before one is registered", () => { expect(resolveRoute("en", "es", [m("en", "es")]).kind).toBe("no-engine"); });
  describe("with an engine", () => {
    beforeAll(() => registerEngine({ id: "bergamot", translate: async () => ({ text: "", engineId: "bergamot" }),
      supports: (f, t, inst) => { const h = (a: string, b: string) => inst.some((x) => x.from === a && x.to === b); return h(f, t) || (f !== "en" && t !== "en" && h(f, "en") && h("en", t)); } }));
    it("is ready for a direct model", () => { expect(resolveRoute("en", "es", [m("en", "es")])).toEqual({ kind: "ready", engineId: "bergamot" }); });
    it("pivots through English when both halves are installed", () => { expect(resolveRoute("es", "fr", [m("es", "en"), m("en", "fr")]).kind).toBe("ready"); });
    it("asks for a model when one half is missing", () => { expect(resolveRoute("es", "fr", [m("es", "en")]).kind).toBe("missing-model"); });
    it("ignores models that are not fully installed", () => { expect(resolveRoute("en", "es", [m("en", "es", "downloading")]).kind).toBe("missing-model"); });
  });
});
