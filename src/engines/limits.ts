/** Input guard: keeps low-end phones responsive. Roughly 3,500 words. */
export const MAX_INPUT_CHARS = 20_000;
/** Paragraphs sent to the engine per call, so long texts stay cancellable and show progress. */
export const BATCH_LINES = 24;
/** Worker is released after this long without use; models reload from disk in well under a second. */
export const ENGINE_IDLE_MS = 5 * 60_000;

/** Loaded models stay in WASM memory (~40–60 MB each). Fewer on low-memory devices. */
export function maxLoadedModels(): number {
  const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  if (mem !== undefined && mem <= 2) return 1;
  if (mem !== undefined && mem <= 4) return 2;
  return 3;
}
