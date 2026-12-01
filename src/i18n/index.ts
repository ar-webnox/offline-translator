import { dictionaries, en, LOCALES, type StringKey, type UiLocale } from "./strings";
import { useSettings } from "@/stores/settings";

export function translate(locale: UiLocale, key: StringKey, vars?: Record<string, string | number>): string {
  let s = dictionaries[locale][key] ?? en[key];
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v));
  return s;
}
export const dirOf = (locale: UiLocale): "ltr" | "rtl" => LOCALES.find((l) => l.code === locale)?.dir ?? "ltr";

/** React hook: returns a `t()` bound to the current interface language. */
export function useT() {
  const locale = useSettings((s) => s.uiLocale);
  return (key: StringKey, vars?: Record<string, string | number>) => translate(locale, key, vars);
}
export type { StringKey, UiLocale };
