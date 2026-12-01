import { useEffect, useMemo, useRef } from "react";
import { Link } from "react-router-dom";
import { ArrowLeftRight, ArrowRightLeft, ClipboardPaste, Copy, Eraser, Languages, Square, Star, TriangleAlert } from "lucide-react";
import { LanguagePicker } from "@/components/LanguagePicker";
import { Button, IconButton } from "@/components/ui/Button";
import { Tip } from "@/components/ui/Tooltip";
import { Dot, Notice, Spinner } from "@/components/ui/primitives";
import { cn } from "@/lib/cn";
import { useT } from "@/i18n";
import { AUTO, getLanguage, isRtl, type LangChoice } from "@/lib/langs";
import { detectLanguage } from "@/lib/detect";
import { countChars, countWords } from "@/lib/format";
import { useDebounced } from "@/lib/hooks";
import { resolveRoute } from "@/engines/registry";
import { MAX_INPUT_CHARS } from "@/engines/limits";
import type { TranslateErrorKind } from "@/engines/errors";
import { catalogSupport, missingDirections, type PairSupport } from "@/models/support";
import { useCatalog } from "@/models/useCatalog";
import { checkCompat } from "@/lib/compat";
import type { InstalledModel } from "@/models/types";
import { useModelStore } from "@/models/manager";
import { useSettings } from "@/stores/settings";
import { useTranslator } from "@/stores/translator";
import { toast } from "@/stores/toasts";
import { db } from "@/db/db";

export default function Translator() {
  const t = useT();
  const source = useSettings((s) => s.lastSource) as LangChoice;
  const target = useSettings((s) => s.lastTarget);
  const setSettings = useSettings((s) => s.set);
  const { text, output, status, error, errorKind, errorModelId, via, unchanged, progress, setText, setOutput, clear, stop, run } = useTranslator();
  const catalog = useCatalog();
  const compat = useMemo(checkCompat, []);
  const installed = useModelStore((s) => s.installed);
  const area = useRef<HTMLTextAreaElement>(null);

  const debounced = useDebounced(text, 250);
  const detection = useMemo(() => detectLanguage(debounced), [debounced]);
  const effectiveSource = source === AUTO ? (detection?.code ?? null) : source;
  const route = effectiveSource ? resolveRoute(effectiveSource, target, installed) : null;
  const support: PairSupport = effectiveSource ? catalogSupport(catalog, effectiveSource, target) : "unknown";
  const sameLang = !!effectiveSource && effectiveSource === target;
  const tooLong = text.length > MAX_INPUT_CHARS;
  const canTranslate = compat.ok && route?.kind === "ready" && !sameLang && !tooLong && text.trim().length > 0 && status !== "translating";
  const srcLang = effectiveSource ? getLanguage(effectiveSource) : undefined;
  const tgtLang = getLanguage(target);

  // Reflect a confident, differing detection when the person picked a language manually.
  const mismatch = source !== AUTO && detection && detection.confidence === "likely" && detection.code !== source ? detection.code : null;

  // Autofocus only where it helps: on touch devices it would open the on-screen keyboard unprompted.
  useEffect(() => { if (matchMedia("(pointer: fine)").matches) area.current?.focus(); }, []);

  const reason = !compat.ok ? "This browser can’t run offline translation." : !text.trim() ? "Enter some text first." : tooLong ? `Text is over ${MAX_INPUT_CHARS.toLocaleString()} characters.` : !effectiveSource ? "The source language couldn’t be detected yet. Pick it manually." : sameLang ? "Source and target language are the same." : route?.kind === "no-engine" ? "No translation engine is available." : route?.kind === "missing-model" ? (support === "none" ? "No offline model exists for this pair." : `Install the ${getLanguage(route.from)?.name ?? route.from} → ${tgtLang?.name ?? target} model first.`) : "";

  const swap = () => {
    if (!effectiveSource) return;
    setSettings({ lastSource: target, lastTarget: effectiveSource });
    if (output) { setText(output); setOutput(""); }
  };
  const paste = async () => {
    try { const s = await navigator.clipboard.readText(); if (s) { setText(s); area.current?.focus(); } }
    catch { toast.warning(t("tr.pasteFailed")); }
  };
  const copy = async () => { try { await navigator.clipboard.writeText(output); toast.success(t("common.copied")); } catch { toast.error("Copy was blocked by the browser."); } };
  const favorite = async () => {
    if (!effectiveSource || !output) return;
    await db.favorites.add({ createdAt: Date.now(), from: effectiveSource, to: target, source: text, target: output });
    toast.success("Saved to Favorites");
  };
  const go = () => { if (canTranslate && effectiveSource) void run(effectiveSource, target); };

  return (
    <div className="mx-auto max-w-[1040px]">
      <h1 className="sr-only">{t("nav.translate")}</h1>
      <section aria-label={t("nav.translate")} className="overflow-hidden rounded-2xl border border-line bg-surface">
        {/* Language bar */}
        <div className="flex items-center gap-1 border-b border-line px-2 py-2 sm:px-3">
          <div className="min-w-0 flex-1">
            <LanguagePicker value={source} onChange={(c) => setSettings({ lastSource: c })} kind="from" label={t("tr.from")} allowAuto detected={detection?.code ?? null} exclude={target} />
          </div>
          <Tip label={effectiveSource ? t("tr.swap") : "Enter text so the language can be detected or pick one."}>
            <span>
              <IconButton label={t("tr.swap")} onClick={swap} disabled={!effectiveSource} className="border border-line">
                <ArrowLeftRight size={17} className="hidden sm:block" aria-hidden /><ArrowRightLeft size={17} className="sm:hidden" aria-hidden />
              </IconButton>
            </span>
          </Tip>
          <div className="min-w-0 flex-1">
            <LanguagePicker value={target} onChange={(c) => setSettings({ lastTarget: c })} kind="to" label={t("tr.to")} exclude={effectiveSource} align="end" />
          </div>
        </div>

        {/* Panes */}
        <div className="grid md:grid-cols-2">
          <div className="flex min-h-[260px] flex-col transition-shadow focus-within:shadow-[inset_0_2px_0_var(--accent)] md:min-h-[380px]">
            <label htmlFor="source-text" className="sr-only">{t("tr.source")}</label>
            <textarea id="source-text" ref={area} value={text} dir="auto" lang={effectiveSource ?? undefined} spellCheck={false}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); go(); } }}
              placeholder={t("tr.placeholder")}
              className="min-h-[180px] w-full flex-1 resize-none bg-transparent px-5 focus-visible:outline-none pb-3 pt-5 font-serif text-[20px] leading-[1.6] outline-none placeholder:text-ink-3 sm:px-6 md:text-[22px]" />
            {mismatch ? (
              <div className="mx-4 mb-2 flex items-center gap-2 rounded-lg bg-accent-soft px-3 py-2 text-[13px] text-accent">
                <span className="flex-1">Looks like {getLanguage(mismatch)?.name}.</span>
                <button className="font-semibold underline underline-offset-2" onClick={() => setSettings({ lastSource: mismatch })}>{t("tr.useDetected", { lang: getLanguage(mismatch)?.name ?? mismatch })}</button>
              </div>
            ) : null}
            {source === AUTO && detection?.confidence === "uncertain" && detection.alternatives.length ? (
              <p className="mx-5 mb-2 text-[13px] text-ink-3">Could also be {detection.alternatives.map((c) => getLanguage(c)?.name).join(", ")}. Pick the language manually if this looks wrong.</p>
            ) : null}
            <div className="flex items-center gap-1 px-3 pb-3 sm:px-4">
              <Tip label="Paste from clipboard"><Button size="sm" variant="ghost" onClick={paste}><ClipboardPaste size={15} aria-hidden />{t("common.paste")}</Button></Tip>
              <Button size="sm" variant="ghost" onClick={() => { clear(); area.current?.focus(); }} disabled={!text}><Eraser size={15} aria-hidden />{t("common.clear")}</Button>
              <p className="tabular ms-auto text-xs text-ink-3" aria-live="polite">{countWords(debounced, effectiveSource ?? undefined)} {t("tr.words")} · {tooLong ? <span className="font-medium text-danger">{text.length.toLocaleString()} / {MAX_INPUT_CHARS.toLocaleString()}</span> : countChars(debounced)} {t("tr.chars")}</p>
            </div>
          </div>

          <div className="flex min-h-[220px] flex-col border-t border-line bg-sunken/50 md:min-h-[380px] md:border-s md:border-t-0">
            <div className="flex-1 px-5 pb-3 pt-5 sm:px-6" aria-live="polite" aria-busy={status === "translating"}>
              {status === "translating" ? <div className="flex items-center gap-2 text-sm text-ink-3"><Spinner />Translating…{progress && progress.total > 1 ? ` ${progress.done} of ${progress.total} paragraphs` : ""}</div>
                : output ? <p lang={target} dir={isRtl(target) ? "rtl" : "ltr"} className="whitespace-pre-wrap break-words font-serif text-[20px] leading-[1.6] md:text-[22px]">{output}</p>
                : <p className="text-[15px] text-ink-3">{t("tr.outputEmpty")}</p>}
            </div>
            {unchanged && status === "done" ? (
              <div className="mx-4 mb-2"><Notice tone="warn" icon={<TriangleAlert size={16} />} title="The result is identical to your text">It may already be in {tgtLang?.name ?? target} or this model couldn’t translate it. It was not saved to history.</Notice></div>
            ) : null}
            <div className="flex items-center gap-1 px-3 pb-3 sm:px-4">
              <Tip label={t("common.copy")}><IconButton label={t("common.copy")} onClick={copy} disabled={!output}><Copy size={16} /></IconButton></Tip>
              <Tip label="Save to Favorites"><IconButton label="Save to Favorites" onClick={favorite} disabled={!output}><Star size={16} /></IconButton></Tip>
              <p className="tabular ms-auto text-xs text-ink-3">{output ? `${via ? `via ${getLanguage(via)?.name ?? via} · ` : ""}${countWords(output, target)} ${t("tr.words")}` : ""}</p>
            </div>
          </div>
        </div>

        {/* Status + primary action */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3 border-t border-line px-4 py-3 sm:px-5">
          <StatusLine info={{ route, support, sameLang, tooLong, compatMissing: compat.missing.map((m) => m.label), effectiveSource, target, hasText: !!text.trim(), errorKind: status === "error" ? errorKind : null, error: status === "error" ? error : null, errorModelId, installed }} />
          {status === "translating" ? (
            <span className="ms-auto max-sm:w-full"><Button size="lg" onClick={stop} className="max-sm:w-full"><Square size={15} aria-hidden />Stop</Button></span>
          ) : (
            <Tip label={canTranslate ? "Translate (Ctrl/⌘ + Enter)" : reason}>
              <span className="ms-auto max-sm:w-full">
                <Button variant="primary" size="lg" disabled={!canTranslate} onClick={go} className="max-sm:w-full"><Languages size={18} aria-hidden />{status === "error" && errorKind === "engine-failed" ? "Try again" : t("common.translate")}</Button>
              </span>
            </Tip>
          )}
        </div>
      </section>
      <p className="mt-3 px-1 text-[13px] text-ink-3">
        {srcLang && tgtLang ? <>{srcLang.name} → {tgtLang.name}. </> : null}Text stays on this device. It isn’t saved unless you turn on history in <Link className="text-accent underline underline-offset-2" to="/settings">Settings</Link>.
      </p>
    </div>
  );
}

interface StatusInfo {
  route: ReturnType<typeof resolveRoute> | null; support: PairSupport; sameLang: boolean; tooLong: boolean; compatMissing: string[];
  effectiveSource: string | null; target: string; hasText: boolean; errorKind: TranslateErrorKind | null; error: string | null; errorModelId: string | null; installed: InstalledModel[];
}
const linkCls = "font-medium text-accent underline underline-offset-2";

/** One line that always says the truth about what will happen if Translate is pressed. */
function StatusLine({ info: i }: { info: StatusInfo }) {
  const row = "flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-ink-2";
  const name = (c: string) => getLanguage(c)?.name ?? c;
  if (i.compatMissing.length) return <p className={row}><Dot tone="danger" /><span>This browser can’t store models or run the engine ({i.compatMissing.join(", ")}).</span><Link to="/models?tab=engines" className={linkCls}>Details</Link></p>;
  if (i.error) return (
    <p role="alert" className={cn(row, "text-danger")}><Dot tone="danger" /><span>{i.error}</span>
      {i.errorKind === "model-damaged" ? <Link to="/models?tab=installed" className={linkCls}>Verify or re-download</Link> : null}
      {i.errorKind === "missing-model" || i.errorKind === "unsupported-pair" ? <Link to="/models?tab=available" className={linkCls}>See models</Link> : null}
      {i.errorKind === "engine-failed" || i.errorKind === "engine-unavailable" ? <span className="text-ink-3">This is usually temporary.</span> : null}
    </p>
  );
  if (i.tooLong) return <p className={cn(row, "text-danger")}><Dot tone="danger" />Text is over {MAX_INPUT_CHARS.toLocaleString()} characters. Translate it in parts to keep your device responsive.</p>;
  if (!i.route) return <p className={row}><Dot />{i.hasText ? "Detecting the language…" : "Choose languages and enter text to begin."}</p>;
  if (i.sameLang) return <p className={row}><Dot tone="warn" />Source and target are both {name(i.target)}. Choose a different target language.</p>;
  const src = i.effectiveSource!;
  if (i.route.kind === "ready") return <p className={row}><Dot tone="ok" />Ready offline · {name(src)} → {name(i.target)}</p>;
  if (i.route.kind === "no-engine") return <p className={row}><Dot tone="danger" />No translation engine is available in this browser.</p>;
  if (i.support === "none") return (
    <p className={row}><Dot tone="warn" /><span>No offline model exists yet for {name(src)} → {name(i.target)}. This pair isn’t supported.</span><Link to="/models?tab=available" className={linkCls}>See supported pairs</Link></p>
  );
  const dirs = missingDirections(src, i.target, i.installed);
  const first = dirs[0] ?? [src, i.target];
  return (
    <p className={row}><Dot tone="warn" /><span>{dirs.length ? dirs.map(([a, b]) => `${name(a)} → ${name(b)}`).join(" and ") : `${name(src)} → ${name(i.target)}`} model{dirs.length > 1 ? "s" : ""} not installed{i.support === "pivot" ? " (this pair translates through English)" : ""}.</span>
      <Link to={`/models?tab=available&from=${first[0]}&to=${first[1]}`} className={linkCls}>Get model</Link></p>
  );
}
