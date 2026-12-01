/**
 * Language registry: the languages the UI can name and lay out correctly.
 * Listing a language here does NOT claim that a model exists for it; model availability comes from
 * the model catalog + installed models, never from this file.
 */
export type Script = "latin" | "arabic" | "devanagari" | "bengali" | "gurmukhi" | "tamil" | "telugu" | "gujarati" | "cyrillic" | "greek" | "hebrew" | "han" | "kana" | "hangul" | "thai";

export interface Language {
  code: string;      // BCP-47 primary subtag
  name: string;      // English name
  native: string;    // endonym
  rtl: boolean;
  script: Script;
}

const L = (code: string, name: string, native: string, script: Script = "latin", rtl = false): Language => ({ code, name, native, script, rtl });

export const LANGUAGES: readonly Language[] = [
  L("af", "Afrikaans", "Afrikaans"), L("ar", "Arabic", "العربية", "arabic", true), L("bg", "Bulgarian", "български", "cyrillic"),
  L("bn", "Bengali", "বাংলা", "bengali"), L("ca", "Catalan", "Català"), L("cs", "Czech", "Čeština"), L("da", "Danish", "Dansk"),
  L("de", "German", "Deutsch"), L("el", "Greek", "Ελληνικά", "greek"), L("en", "English", "English"), L("es", "Spanish", "Español"),
  L("et", "Estonian", "Eesti"), L("fa", "Persian", "فارسی", "arabic", true), L("fi", "Finnish", "Suomi"), L("fr", "French", "Français"),
  L("gu", "Gujarati", "ગુજરાતી", "gujarati"), L("he", "Hebrew", "עברית", "hebrew", true), L("hi", "Hindi", "हिन्दी", "devanagari"),
  L("hr", "Croatian", "Hrvatski"), L("hu", "Hungarian", "Magyar"), L("id", "Indonesian", "Bahasa Indonesia"), L("it", "Italian", "Italiano"),
  L("ja", "Japanese", "日本語", "kana"), L("ko", "Korean", "한국어", "hangul"), L("lt", "Lithuanian", "Lietuvių"), L("lv", "Latvian", "Latviešu"),
  L("mr", "Marathi", "मराठी", "devanagari"), L("ms", "Malay", "Bahasa Melayu"), L("ne", "Nepali", "नेपाली", "devanagari"),
  L("nl", "Dutch", "Nederlands"), L("no", "Norwegian", "Norsk"), L("pa", "Punjabi", "ਪੰਜਾਬੀ", "gurmukhi"), L("pl", "Polish", "Polski"),
  L("pt", "Portuguese", "Português"), L("ro", "Romanian", "Română"), L("ru", "Russian", "Русский", "cyrillic"), L("sk", "Slovak", "Slovenčina"),
  L("sl", "Slovenian", "Slovenščina"), L("sq", "Albanian", "Shqip"), L("sr", "Serbian", "Српски", "cyrillic"), L("sv", "Swedish", "Svenska"), L("sw", "Swahili", "Kiswahili"),
  L("ta", "Tamil", "தமிழ்", "tamil"), L("te", "Telugu", "తెలుగు", "telugu"), L("th", "Thai", "ไทย", "thai"), L("tr", "Turkish", "Türkçe"),
  L("uk", "Ukrainian", "Українська", "cyrillic"), L("ur", "Urdu", "اردو", "arabic", true), L("vi", "Vietnamese", "Tiếng Việt"), L("zh", "Chinese", "中文", "han"),
];

const byCode = new Map(LANGUAGES.map((l) => [l.code, l]));
export const getLanguage = (code: string): Language | undefined => byCode.get(code);
export const isRtl = (code: string): boolean => byCode.get(code)?.rtl ?? false;
export const AUTO = "auto" as const;
export type LangChoice = string | typeof AUTO;

export function pairKey(from: string, to: string): string { return `${from}-${to}`; }

export function searchLanguages(q: string): Language[] {
  const s = q.trim().toLowerCase();
  if (!s) return [...LANGUAGES];
  return LANGUAGES.filter((l) => l.name.toLowerCase().includes(s) || l.native.toLowerCase().includes(s) || l.code === s);
}
