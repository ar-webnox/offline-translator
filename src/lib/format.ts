export function formatBytes(bytes: number, digits = 1): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const v = bytes / 1024 ** i;
  return `${v >= 100 || i === 0 ? Math.round(v) : v.toFixed(digits)} ${units[i]}`;
}

/** Word count that respects scripts without spaces (CJK, Thai) by using Intl.Segmenter when present. */
export function countWords(text: string, locale?: string): number {
  const t = text.trim();
  if (!t) return 0;
  if (typeof Intl !== "undefined" && "Segmenter" in Intl) {
    const seg = new Intl.Segmenter(locale, { granularity: "word" });
    let n = 0;
    for (const s of seg.segment(t)) if (s.isWordLike) n++;
    return n;
  }
  return t.split(/\s+/).length;
}

export function countChars(text: string): number {
  // Count user-perceived characters (grapheme clusters), not UTF-16 units.
  if (typeof Intl !== "undefined" && "Segmenter" in Intl) {
    let n = 0;
    for (const _ of new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(text)) { void _; n++; }
    return n;
  }
  return Array.from(text).length;
}

export function formatDate(ts: number, locale?: string): string {
  return new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(ts);
}
