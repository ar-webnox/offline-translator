/**
 * Single source of truth for product identity. The name is deliberately configuration:
 * set VITE_APP_NAME in .env (see .env.example) when final branding is chosen. Nothing else in the
 * codebase may hard-code a product name.
 */
export const brand = {
  name: (import.meta.env.VITE_APP_NAME as string | undefined) || "Offline Translator",
  shortName: (import.meta.env.VITE_APP_SHORT_NAME as string | undefined) || "Translator",
  tagline: (import.meta.env.VITE_APP_TAGLINE as string | undefined) || "Translate privately, on your own device.",
  /** Optional model catalog endpoint. Empty string = no catalog connected. */
  catalogUrl: ((import.meta.env.VITE_CATALOG_URL as string | undefined) || "").trim(),
  /** Prefix for browser storage keys and database names. */
  storageKey: "studio",
  version: __APP_VERSION__,
} as const;
