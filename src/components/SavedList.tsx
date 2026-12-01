import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, Search, Trash2 } from "lucide-react";
import { db, type FavoriteEntry, type HistoryEntry } from "@/db/db";
import { Button, IconButton } from "./ui/Button";
import { Modal } from "./ui/Modal";
import { PageHeader, Skeleton } from "./ui/primitives";
import { Tip } from "./ui/Tooltip";
import { getLanguage, isRtl } from "@/lib/langs";
import { formatDate } from "@/lib/format";
import { useSettings } from "@/stores/settings";
import { useTranslator } from "@/stores/translator";
import { toast } from "@/stores/toasts";

type Entry = HistoryEntry | FavoriteEntry;
interface Props { kind: "history" | "favorites"; title: string; description: string; empty: ReactNode }

export function SavedList({ kind, title, description, empty }: Props) {
  const table = kind === "history" ? db.history : db.favorites;
  const [rows, setRows] = useState<Entry[] | null>(null);
  const [q, setQ] = useState("");
  const [confirm, setConfirm] = useState(false);
  const nav = useNavigate();
  const setSettings = useSettings((s) => s.set);
  const setText = useTranslator((s) => s.setText);
  const setOutput = useTranslator((s) => s.setOutput);

  const load = useCallback(async () => { setRows(await (table as typeof db.history).orderBy("createdAt").reverse().toArray()); }, [table]);
  useEffect(() => { void load(); }, [load]);
  const filtered = useMemo(() => (rows ?? []).filter((r) => !q.trim() || (r.source + " " + r.target).toLowerCase().includes(q.trim().toLowerCase())), [rows, q]);

  const open = (r: Entry) => { setSettings({ lastSource: r.from, lastTarget: r.to }); setText(r.source); setOutput(r.target); nav("/translate"); };
  const del = async (id: number) => { await table.delete(id); await load(); };

  return (
    <div>
      <PageHeader title={title} description={description}
        actions={rows?.length ? <Button variant="danger" onClick={() => setConfirm(true)}><Trash2 size={16} aria-hidden />Clear all</Button> : null} />
      {rows === null ? <div className="space-y-3"><Skeleton className="h-20 rounded-xl" /><Skeleton className="h-20 rounded-xl" /><Skeleton className="h-20 rounded-xl" /></div>
        : rows.length === 0 ? empty
        : (<>
          <label className="relative mb-4 block max-w-md"><Search size={16} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-ink-3" aria-hidden /><span className="sr-only">Search {title}</span>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search saved text" className="h-10 w-full rounded-lg border border-line-strong bg-surface ps-9 pe-3 text-sm outline-none placeholder:text-faint focus:border-accent" /></label>
          {filtered.length === 0 ? <p className="py-10 text-center text-sm text-ink-3">Nothing matches “{q}”.</p> : (
            <ul className="space-y-2.5">
              {filtered.map((r) => (
                <li key={r.id} className="rounded-xl border border-line bg-surface p-4">
                  <div className="flex items-center gap-2 text-xs text-ink-3"><span className="font-medium text-ink-2">{getLanguage(r.from)?.name ?? r.from}</span><ArrowRight size={12} className="rtl:-scale-x-100" aria-hidden /><span className="font-medium text-ink-2">{getLanguage(r.to)?.name ?? r.to}</span><span aria-hidden>·</span><time>{formatDate(r.createdAt)}</time>
                    <span className="ms-auto flex gap-1"><Tip label="Open in Translator"><Button size="sm" variant="ghost" onClick={() => open(r)}>Open</Button></Tip><Tip label="Delete"><IconButton label="Delete entry" size="sm" onClick={() => void del(r.id!)}><Trash2 size={15} /></IconButton></Tip></span></div>
                  <p dir="auto" lang={r.from} className="mt-2 line-clamp-2 font-serif text-[17px] leading-snug text-ink-2">{r.source}</p>
                  <p dir={isRtl(r.to) ? "rtl" : "ltr"} lang={r.to} className="mt-1 line-clamp-2 font-serif text-[17px] leading-snug">{r.target}</p>
                </li>
              ))}
            </ul>)}
        </>)}
      <Modal open={confirm} onOpenChange={setConfirm} title={`Clear all ${kind}?`} description="This can’t be undone."
        footer={<><Button onClick={() => setConfirm(false)}>Cancel</Button><Button variant="danger" onClick={async () => { await table.clear(); setConfirm(false); await load(); toast.success(`${title} cleared`); }}>Clear all</Button></>} />
    </div>
  );
}
