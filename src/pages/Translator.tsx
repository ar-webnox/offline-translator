import { useEffect, useMemo, useRef } from "react";
import { Link } from "react-router-dom";
import { ArrowLeftRight, ArrowRightLeft, ClipboardPaste, Copy, Eraser, Languages, Star } from "lucide-react";
import { LanguagePicker } from "@/components/LanguagePicker";
import { Button, IconButton } from "@/components/ui/Button";
import { Tip } from "@/components/ui/Tooltip";
import { Dot, Spinner } from "@/components/ui/primitives";
import { cn } from "@/lib/cn";
import { useT } from "@/i18n";
import { AUTO, getLanguage, isRtl, type LangChoice } from "@/lib/langs";
import { detectLanguage } from "@/lib/detect";
import { countChars, countWords } from "@/lib/format";
import { useDebounced } from "@/lib/hooks";
import { resolveRoute } from "@/engines/registry";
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
  const { text, output, status, error, via, setText, setOutput, clear, run } = useTranslator();
  const installed = useModelStore((s) => s.installed);
  const area = useRef<HTMLTextAreaElement>(null);

  const debounced = useDebounced(text, 250);
  const detection = useMemo(() => detectLanguage(debounced), [debounced]);
  const effectiveSource = source === AUTO ? (detection?.code ?? null) : source;
  const route = effectiveSource ? resolveRoute(effectiveSource, target, installed) : null;
  const canTranslate = route?.kind === "ready" && text.trim().length > 0 && status !== "translating";
  const srcLang = effectiveSource ? getLanguage(effectiveSource) : undefined;
  const tgtLang = getLanguage(target);

  // Reflect a confident, differing detection when the person picked a language manually.
  const mismatch = source !== AUTO && detection && detection.confidence === "likely" && detection.code !== source ? detection.code : null;

  useEffect(() => { area.current?.focus(); }, []);

  const reason = !text.trim() ? "Enter some text first." : !effectiveSource ? "The source language couldn’t be detected yet. Pick it manually." : route?.kind === "no-engine" ? "No translation engine is installed yet." : route?.kind === "missing-model" ? `Install the ${getLanguage(route.from)?.name ?? route.from} → ${tgtLang?.name ?? target} model first.` : "";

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
            <LanguagePicker value={source} onChange={(c) => setSettings({ lastSource: c })} label={t("tr.from")} allowAuto detected={detection?.code ?? null} exclude={target} />
          </div>
          <Tip label={effectiveSource ? t("tr.swap") : "Enter text so the language can be detected or pick one."}>
            <span>
              <IconButton label={t("tr.swap")} onClick={swap} disabled={!effectiveSource} className="border border-line">
                <ArrowLeftRight size={17} className="hidden sm:block" aria-hidden /><ArrowRightLeft size={17} className="sm:hidden" aria-hidden />
              </IconButton>
            </span>
          </Tip>
          <div className="min-w-0 flex-1">
            <LanguagePicker value={target} onChange={(c) => setSettings({ lastTarget: c })} label={t("tr.to")} exclude={effectiveSource} align="end" />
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
              className="min-h-[180px] w-full flex-1 resize-none bg-transparent px-5 focus-visible:outline-none pb-3 pt-5 font-serif text-[20px] leading-[1.6] outline-none placeholder:text-faint sm:px-6 md:text-[22px]" />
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
              <p className="tabular ms-auto text-xs text-ink-3" aria-live="polite">{countWords(text, effectiveSource ?? undefined)} {t("tr.words")} · {countChars(text)} {t("tr.chars")}</p>
            </div>
          </div>

          <div className="flex min-h-[220px] flex-col border-t border-line bg-sunken/50 md:min-h-[380px] md:border-s md:border-t-0">
            <div className="flex-1 px-5 pb-3 pt-5 sm:px-6" aria-live="polite" aria-busy={status === "translating"}>
              {status === "translating" ? <div className="flex items-center gap-2 text-sm text-ink-3"><Spinner />Translating…</div>
                : output ? <p lang={target} dir={isRtl(target) ? "rtl" : "ltr"} className="whitespace-pre-wrap break-words font-serif text-[20px] leading-[1.6] md:text-[22px]">{output}</p>
                : <p className="text-[15px] text-faint">{t("tr.outputEmpty")}</p>}
            </div>
            <div className="flex items-center gap-1 px-3 pb-3 sm:px-4">
              <Tip label={t("common.copy")}><IconButton label={t("common.copy")} onClick={copy} disabled={!output}><Copy size={16} /></IconButton></Tip>
              <Tip label="Save to Favorites"><IconButton label="Save to Favorites" onClick={favorite} disabled={!output}><Star size={16} /></IconButton></Tip>
              <p className="tabular ms-auto text-xs text-ink-3">{output ? `${via ? `via ${getLanguage(via)?.name ?? via} · ` : ""}${countWords(output, target)} ${t("tr.words")}` : ""}</p>
            </div>
          </div>
        </div>

        {/* Status + primary action */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3 border-t border-line px-4 py-3 sm:px-5">
          <StatusLine route={route} effectiveSource={effectiveSource} target={target} hasText={!!text.trim()} error={status === "error" ? error : null} />
          <Tip label={canTranslate ? "Translate (Ctrl/⌘ + Enter)" : reason}>
            <span className="ms-auto max-sm:w-full">
              <Button variant="primary" size="lg" disabled={!canTranslate} onClick={go} className="max-sm:w-full"><Languages size={18} aria-hidden />{t("common.translate")}</Button>
            </span>
          </Tip>
        </div>
      </section>
      <p className="mt-3 px-1 text-[13px] text-ink-3">
        {srcLang && tgtLang ? <>{srcLang.name} → {tgtLang.name}. </> : null}Text stays on this device. It isn’t saved unless you turn on history in <Link className="text-accent underline underline-offset-2" to="/settings">Settings</Link>.
      </p>
    </div>
  );
}

function StatusLine({ route, effectiveSource, target, hasText, error }: { route: ReturnType<typeof resolveRoute> | null; effectiveSource: string | null; target: string; hasText: boolean; error: string | null }) {
  const row = "flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-ink-2";
  if (error) return <p role="alert" className={cn(row, "text-danger")}><Dot tone="danger" />{error}</p>;
  if (!route) return <p className={row}><Dot />{hasText ? "Detecting the language…" : "Choose languages and enter text to begin."}</p>;
  if (route.kind === "no-engine") return (
    <p className={row}><Dot tone="warn" /><span>No translation engine is installed yet, so translation isn’t available.</span><Link to="/models?tab=engines" className="font-medium text-accent underline underline-offset-2">See engines</Link></p>
  );
  if (route.kind === "missing-model") return (
    <p className={row}><Dot tone="warn" /><span>{getLanguage(route.from)?.name} → {getLanguage(route.to)?.name} model isn’t installed.</span><Link to={`/models?tab=available&from=${route.from}&to=${route.to}`} className="font-medium text-accent underline underline-offset-2">Get model</Link></p>
  );
  return <p className={row}><Dot tone="ok" />Ready offline · {effectiveSource} → {target}</p>;
}
