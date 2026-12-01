import { describe, expect, it } from "vitest";
import { detectLanguage } from "./detect";
import { countWords, formatBytes } from "./format";

describe("detectLanguage", () => {
  it("recognises common languages offline", () => {
    expect(detectLanguage("The quick brown fox jumps over the lazy dog near the river bank.")?.code).toBe("en");
    expect(detectLanguage("El rápido zorro marrón salta sobre el perro perezoso junto al río.")?.code).toBe("es");
    expect(detectLanguage("Der schnelle braune Fuchs springt über den faulen Hund am Fluss.")?.code).toBe("de");
  });
  it("recognises Arabic-script languages", () => {
    expect(detectLanguage("مجھے آج بازار جا کر تازہ سبزیاں اور پھل خریدنے ہیں کیونکہ گھر میں کچھ نہیں ہے")?.code).toBe("ur");
    expect(detectLanguage("ذهبت إلى السوق هذا الصباح لشراء الخضروات الطازجة والفواكه لأن المنزل فارغ")?.code).toBe("ar");
  });
  it("refuses to guess on very short input", () => {
    expect(detectLanguage("hi")).toBeNull();
  });
});

describe("format helpers", () => {
  it("formats bytes", () => { expect(formatBytes(0)).toBe("0 B"); expect(formatBytes(1536)).toBe("1.5 KB"); expect(formatBytes(52428800)).toBe("50.0 MB"); });
  it("counts words", () => { expect(countWords("one two  three")).toBe(3); expect(countWords("")).toBe(0); });
});
