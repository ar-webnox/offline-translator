import { francAll } from "franc-min";
import { getLanguage } from "./langs";

/** franc (ISO 639-3) → our language codes. Anything unmapped is reported as unrecognised, never guessed. */
const ISO3: Record<string, string> = {
  afr: "af", arb: "ar", arz: "ar", apc: "ar", bul: "bg", ben: "bn", cat: "ca", ces: "cs", dan: "da", deu: "de", ell: "el", eng: "en", spa: "es",
  est: "et", pes: "fa", prs: "fa", fin: "fi", fra: "fr", guj: "gu", heb: "he", hin: "hi", hrv: "hr", hun: "hu", ind: "id", ita: "it", jpn: "ja",
  kor: "ko", lit: "lt", lvs: "lv", mar: "mr", zlm: "ms", zsm: "ms", npi: "ne", nld: "nl", nob: "no", nno: "no", pan: "pa", pol: "pl", por: "pt",
  ron: "ro", rus: "ru", slk: "sk", slv: "sl", srp: "sr", swe: "sv", swh: "sw", tam: "ta", tel: "te", tha: "th", tur: "tr", ukr: "uk", urd: "ur",
  vie: "vi", cmn: "zh", zho: "zh",
};

export interface Detection {
  code: string;
  confidence: "likely" | "uncertain";
  /** Alternatives that scored close, e.g. Urdu vs Arabic vs Persian for short Arabic-script text. */
  alternatives: string[];
}

export const MIN_DETECT_CHARS = 12;

/** Offline language identification (trigram model shipped in the app bundle). Returns null when unsure. */
export function detectLanguage(text: string): Detection | null {
  const t = text.trim();
  if (t.length < MIN_DETECT_CHARS) return null;
  const ranked = francAll(t, { minLength: MIN_DETECT_CHARS })
    .map(([iso3, score]) => ({ code: ISO3[iso3], score }))
    .filter((r): r is { code: string; score: number } => !!r.code && !!getLanguage(r.code));
  if (!ranked.length) return null;
  // De-duplicate language codes (arb/arz both map to ar) keeping the best score.
  const seen = new Set<string>();
  const uniq = ranked.filter((r) => (seen.has(r.code) ? false : (seen.add(r.code), true)));
  const top = uniq[0];
  const close = uniq.slice(1, 4).filter((r) => top.score - r.score < 0.04).map((r) => r.code);
  return { code: top.code, confidence: close.length === 0 && top.score - (uniq[1]?.score ?? 0) > 0.08 ? "likely" : "uncertain", alternatives: close };
}
