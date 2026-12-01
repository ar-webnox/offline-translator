/** Every way a translation can fail, so the UI can tell "this pair is not supported" apart from "try again". */
export type TranslateErrorKind =
  | "unsupported-pair"   // no model exists for this pair (even via English) – not fixable by retrying
  | "missing-model"      // a model exists but is not installed
  | "model-damaged"      // installed files are missing or corrupt – verify or re-download
  | "engine-unavailable" // engine files could not be loaded (offline before first use, blocked, unsupported browser)
  | "engine-failed"      // temporary runtime failure – retry usually works
  | "input-too-large"
  | "no-engine";

export class TranslateError extends Error {
  constructor(readonly kind: TranslateErrorKind, message: string, readonly modelId?: string) { super(message); this.name = "TranslateError"; }
  get retryable() { return this.kind === "engine-failed" || this.kind === "engine-unavailable"; }
}
export const isAbort = (e: unknown) => (e as Error)?.name === "AbortError";
