import { useEffect, useMemo, useRef, useState } from "react";
import * as P from "@radix-ui/react-popover";
import { Check, ChevronDown, ScanSearch, Search } from "lucide-react";
import { AUTO, getLanguage, searchLanguages, type LangChoice } from "@/lib/langs";
import { cn } from "@/lib/cn";
import { useT } from "@/i18n";

interface Props {
  value: LangChoice;
  onChange: (code: LangChoice) => void;
  label: string;
  allowAuto?: boolean;
  detected?: string | null;
  exclude?: string | null;
  align?: "start" | "end";
  /** Stable hook for tests and analytics; the accessible name comes from the visible text. */
  kind: "from" | "to";
}

export function LanguagePicker({ value, onChange, label, allowAuto, detected, exclude, align = "start", kind }: Props) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const list = useRef<HTMLUListElement>(null);
  const items = useMemo(() => searchLanguages(q), [q]);
  useEffect(() => { if (!open) setQ(""); }, [open]);

  const current = value === AUTO ? (detected ? getLanguage(detected) : undefined) : getLanguage(value);
  const text = value === AUTO ? (current ? `${current.name}` : t("tr.detect")) : (current?.name ?? value);

  const pick = (code: LangChoice) => { onChange(code); setOpen(false); };
  const focusOption = (i: number) => (list.current?.querySelectorAll<HTMLButtonElement>("button")[i])?.focus();
  const onKey = (e: React.KeyboardEvent) => {
    const btns = [...(list.current?.querySelectorAll<HTMLButtonElement>("button") ?? [])];
    const idx = btns.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === "ArrowDown") { e.preventDefault(); focusOption(Math.min(btns.length - 1, idx + 1)); }
    if (e.key === "ArrowUp") { e.preventDefault(); if (idx <= 0) (e.currentTarget.querySelector("input") as HTMLInputElement | null)?.focus(); else focusOption(idx - 1); }
  };

  return (
    <P.Root open={open} onOpenChange={setOpen}>
      <P.Trigger asChild>
        <button data-picker={kind}
          className="group flex min-w-0 max-w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-start transition-colors hover:bg-sunken data-[state=open]:bg-sunken">
          <span className="min-w-0">
            <span className="block text-[11px] font-medium leading-none text-ink-3">{label}</span>
            <span className="display mt-1 flex items-center gap-2 text-[22px] font-medium leading-tight sm:text-2xl">
              {value === AUTO && !current ? <ScanSearch size={20} className="shrink-0 text-accent max-sm:hidden" aria-hidden /> : null}
              <span className="truncate">{value === AUTO && !current ? <><span className="max-sm:hidden">{text}</span><span className="sm:hidden">{t("tr.detectShort")}</span></> : text}</span>
              {value === AUTO && current ? <span className="rounded-full bg-accent-soft px-2 py-0.5 font-sans text-[11px] font-medium tracking-normal text-accent max-sm:hidden">{t("tr.detected")}</span> : null}
            </span>
          </span>
          <ChevronDown size={16} className="shrink-0 text-ink-3 transition-transform group-data-[state=open]:rotate-180" aria-hidden />
        </button>
      </P.Trigger>
      <P.Portal>
        <P.Content align={align} sideOffset={6} collisionPadding={12} onKeyDown={onKey}
          className="anim-pop z-[75] w-[min(20rem,calc(100vw-1.5rem))] rounded-xl border border-line bg-surface shadow-pop outline-none">
          <div className="flex items-center gap-2 border-b border-line px-3">
            <Search size={16} className="text-ink-3" aria-hidden />
            <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("tr.searchLang")} aria-label={t("tr.searchLang")}
              onKeyDown={(e) => { if (e.key === "Enter" && items[0]) pick(items[0].code); if (e.key === "ArrowDown") { e.preventDefault(); focusOption(0); } }}
              className="h-11 w-full bg-transparent text-sm outline-none placeholder:text-faint" />
          </div>
          <ul ref={list} role="listbox" aria-label={label} className="max-h-72 overflow-y-auto p-1.5">
            {allowAuto && !q ? (
              <li role="presentation">
                <button role="option" aria-selected={value === AUTO} onClick={() => pick(AUTO)}
                  className={cn("flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-start text-sm hover:bg-sunken", value === AUTO && "bg-accent-soft text-accent")}>
                  <ScanSearch size={16} aria-hidden /><span className="flex-1 font-medium">{t("tr.detect")}</span>{value === AUTO ? <Check size={16} aria-hidden /> : null}
                </button>
              </li>
            ) : null}
            {items.filter((l) => l.code !== exclude).map((l) => (
              <li key={l.code} role="presentation">
                <button role="option" aria-selected={value === l.code} onClick={() => pick(l.code)}
                  className={cn("flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-start text-sm hover:bg-sunken", value === l.code && "bg-accent-soft text-accent")}>
                  <span className="flex-1 font-medium">{l.name}</span>
                  <span lang={l.code} dir={l.rtl ? "rtl" : "ltr"} className="text-[13px] text-ink-3">{l.native}</span>
                  {value === l.code ? <Check size={16} aria-hidden /> : null}
                </button>
              </li>
            ))}
            {items.length === 0 ? <li className="px-3 py-6 text-center text-sm text-ink-3">{t("tr.noLang")}</li> : null}
          </ul>
        </P.Content>
      </P.Portal>
    </P.Root>
  );
}
