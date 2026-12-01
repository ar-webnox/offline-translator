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
const ALL_ISO3 = Object.keys(ISO3);

export interface Detection {
  code: string;
  confidence: "likely" | "uncertain";
  /** Alternatives that scored close, e.g. Urdu vs Arabic vs Persian for short Arabic-script text. */
  alternatives: string[];
}
export const MIN_DETECT_CHARS = 12;
/** Only the first part of long text is analysed: detection cost stays flat for 20,000-character inputs. */
const SAMPLE_CHARS = 3000;

/* Why two layers: trigram detection (franc) is unreliable on a single short sentence – it ranks Romanian first for
 * "I would like a cup of coffee, please." – so Latin- and Cyrillic-script text is scored first on common function words
 * and script-specific letters and franc is used to break ties and for languages without a word list. */
const STOP: Record<string, string> = {
  en: "the and of to a in is it you that he was for on are with as i his they be at one have this from or had by not would like please we will can what do",
  es: "el la de que y en un una los las por con no para es se del al lo como más pero su me mi favor gustaría está son muy qué",
  fr: "le la les de des du un une et en que qui dans pour pas sur au est il elle je vous nous ce se voudrais s plaît avec l d qu j ne",
  de: "der die das und ist nicht ein eine zu den mit ich sie es auf für von dem im wir sind bitte möchte auch aber wie was",
  it: "il lo la i gli le di che e un una per non con del della in è sono mi ti vorrei favore questo come più anche ma",
  pt: "o a os as de que e do da em um uma para com não por mais se na no eu você gostaria favor é são ao como mas",
  nl: "de het een en van ik te dat die in is niet op met voor zijn wil graag kopje alstublieft ook maar aan er je",
  pl: "i w nie na z to się że do jest o jak ale po co tak za od przez proszę poproszę dla czy już tylko",
  cs: "a v se na je že s z do to o i ale jak pro by už tak který prosím být ve si jsem",
  fi: "ja on ei että se oli hän mutta kun ovat jos kuin mitä tämä olen kiitos haluaisin kahvia ne tai myös vain",
  hu: "a az és hogy nem is egy van meg de volt ez kérem kérek csésze szeretnék már még csak mint el ki",
  sv: "och att det en är som på för med inte jag den av har till ett tack vill ha kan men om vi",
  ro: "și de în la cu nu o un pe să este care pentru mai din dori vă rog aș ce sunt dar sau",
  sq: "dhe të në për e një me që nga është si do por ka janë dua lutem ose më këtë kafe",
  tr: "bir ve bu için ile de da ne ama çok gibi daha var mi ben istiyorum lütfen kadar olarak mı ki",
  da: "og i at det er en til af på for med den som ikke jeg vi har kan men et vil gerne tak",
  no: "og i det er en til av på for med den som ikke jeg vi har kan men et vil gjerne takk å",
  ca: "el la de que i en un una els les per amb no és es del al com més però vull si us plau",
  hr: "i u je se na da za su od s ne to kao ali bi sam molim hvala želim šalicu kave ili",
  id: "yang dan di ke dari untuk ini itu dengan tidak saya akan ada pada juga mau tolong secangkir kopi adalah",
  ru: "и в не на я что он с как это по но они к у из за от бы хотел чашку пожалуйста мы вы для то все",
  uk: "і в у не на я що він з як це по але вони до від за би хотів чашку кави будь ласка ми ви для та й є то",
  bg: "и в не на аз че той с как това по но те до от за бих искал чаша кафе моля ние вие да се е са ще си",
};
const STOPSETS = Object.fromEntries(Object.entries(STOP).map(([k, v]) => [k, new Set(v.split(" "))]));
/** Letters that strongly suggest a language within its script. */
const HINTS: Record<string, RegExp> = {
  pl: /[ąęłńśźż]/gi, cs: /[řěůčšž]/gi, hu: /[őű]/gi, ro: /[ăâîșțşţ]/gi, tr: /[ğışç]/gi, sq: /[ëç]/gi, es: /[ñ¿¡]/gi, fr: /[œçèêàùû]/gi,
  pt: /[ãõç]/gi, de: /[ß]/gi, sv: /[å]/gi, da: /[æø]/gi, no: /[æø]/gi, hr: /[đćčšž]/gi, fi: /[äö]/gi,
  uk: /[іїєґ]/gi, ru: /[ыэё]/gi, bg: /[ъ]/gi,
};

type Script = "latin" | "cyrillic" | "arabic" | "greek" | "other";
function scriptOf(t: string): Script {
  const count = (re: RegExp) => t.match(re)?.length ?? 0;
  const c = { latin: count(/\p{Script=Latin}/gu), cyrillic: count(/\p{Script=Cyrillic}/gu), arabic: count(/\p{Script=Arabic}/gu), greek: count(/\p{Script=Greek}/gu) };
  const total = c.latin + c.cyrillic + c.arabic + c.greek + count(/\p{L}/gu) * 0; // other scripts fall through to franc
  const letters = count(/\p{L}/gu) || 1;
  const best = (Object.entries(c) as [Script, number][]).sort((a, b) => b[1] - a[1])[0];
  return total > 0 && best[1] / letters > 0.6 ? best[0] : "other";
}

function byFranc(t: string, only: string[]): { code: string; score: number }[] {
  const iso = ALL_ISO3.filter((i) => only.includes(ISO3[i]));
  const seen = new Set<string>();
  return francAll(t, { minLength: MIN_DETECT_CHARS, only: iso })
    .map(([i, score]) => ({ code: ISO3[i], score }))
    .filter((r) => !!r.code && !!getLanguage(r.code) && (seen.has(r.code) ? false : (seen.add(r.code), true)));
}

/** Offline language identification. Returns null when there is not enough signal; marks weak results "uncertain". */
export function detectLanguage(text: string): Detection | null {
  const t = text.trim().slice(0, SAMPLE_CHARS);
  if (t.length < MIN_DETECT_CHARS) return null;
  if ((t.match(/\p{L}/gu)?.length ?? 0) < 8) return null; // digits, punctuation and emoji carry no language signal
  const script = scriptOf(t);
  if (script === "greek") return { code: "el", confidence: "likely", alternatives: [] };

  if (script === "latin" || script === "cyrillic") {
    const words = t.toLowerCase().split(/[^\p{L}]+/u).filter(Boolean);
    const cands = Object.keys(STOP).filter((l) => (script === "cyrillic") === ["ru", "uk", "bg"].includes(l));
    const scores = cands.map((code) => {
      const stop = STOPSETS[code];
      let s = words.reduce((a, w) => a + (stop.has(w) ? 1 : 0), 0);
      const h = HINTS[code] ? Math.min(2, (t.match(HINTS[code])?.length ?? 0) * 0.5) : 0;
      // Cyrillic hints are decisive: ы/э/ё never occur in Ukrainian or Bulgarian, і/ї/є/ґ never in Russian or Bulgarian.
      s += h * (script === "cyrillic" ? 2 : 1);
      return { code, s };
    }).sort((a, b) => b.s - a.s);
    const [a, b] = scores;
    if (a.s >= 2 && a.s >= b.s + 1) return { code: a.code, confidence: a.s >= 3 || a.s >= b.s * 2 ? "likely" : "uncertain", alternatives: scores.slice(1, 3).filter((x) => a.s - x.s < 1.5).map((x) => x.code) };
  }

  // Everything else (and weak word evidence): trigram ranking restricted to the same script family.
  const family = script === "latin" ? Object.values(ISO3).filter((c) => !["ru", "uk", "bg", "ar", "fa", "ur", "el", "he", "hi", "bn", "pa", "ta", "te", "mr", "gu", "ne", "th", "ko", "ja", "zh", "sr"].includes(c))
    : script === "cyrillic" ? ["ru", "uk", "bg", "sr"] : script === "arabic" ? ["ar", "fa", "ur"] : Object.values(ISO3);
  const ranked = byFranc(t, [...new Set(family)]);
  if (!ranked.length) return null;
  const top = ranked[0];
  const close = ranked.slice(1, 4).filter((r) => top.score - r.score < 0.04).map((r) => r.code);
  // Short text with only trigram evidence is never reported as certain.
  const long = t.length >= 80;
  return { code: top.code, confidence: long && close.length === 0 && top.score - (ranked[1]?.score ?? 0) > 0.08 ? "likely" : "uncertain", alternatives: close };
}
