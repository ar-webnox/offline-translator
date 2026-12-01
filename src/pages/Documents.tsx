import { useRef, useState } from "react";
import { FileText, FileUp, Trash2, TriangleAlert } from "lucide-react";
import { Badge, EmptyState, PageHeader, Section } from "@/components/ui/primitives";
import { Button, IconButton } from "@/components/ui/Button";
import { Tip } from "@/components/ui/Tooltip";
import { formatBytes } from "@/lib/format";
import { cn } from "@/lib/cn";
import { registeredEngines } from "@/engines/registry";

const FORMATS = ["txt", "md", "html", "htm", "srt", "vtt", "docx", "pdf"] as const;
const LARGE = 25 * 1024 * 1024;
interface Item { id: number; file: File; ext: string; supported: boolean }
let nextId = 1;

export default function Documents() {
  const input = useRef<HTMLInputElement>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [over, setOver] = useState(false);
  const add = (files: FileList | File[]) => setItems((cur) => [...cur, ...[...files].map((file) => {
    const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
    return { id: nextId++, file, ext, supported: (FORMATS as readonly string[]).includes(ext) };
  })]);
  const engines = registeredEngines().length;

  return (
    <div>
      <PageHeader title="Documents" description="Translate whole files on this device. Files are read locally and never uploaded." />
      <div onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); add(e.dataTransfer.files); }}
        className={cn("rounded-2xl border-2 border-dashed px-6 py-10 text-center transition-colors", over ? "border-accent bg-accent-soft" : "border-line-strong bg-surface")}>
        <FileUp size={26} className="mx-auto text-ink-3" aria-hidden />
        <p className="mt-3 text-[15px] font-medium">Drop files here</p>
        <p className="mt-1 text-[13px] text-ink-3">TXT, Markdown, HTML, SRT, VTT, DOCX and PDF</p>
        <input ref={input} type="file" multiple hidden accept={FORMATS.map((f) => `.${f}`).join(",")} onChange={(e) => { if (e.target.files) add(e.target.files); e.target.value = ""; }} aria-label="Choose documents" />
        <Button className="mt-4" onClick={() => input.current?.click()}>Choose files</Button>
      </div>

      <div className="mt-6">
        {items.length === 0 ? (
          <EmptyState icon={<FileText size={22} />} title="No documents yet">Add a file to see it here. Translation starts once an engine and the right language model are installed.</EmptyState>
        ) : (
          <Section title={`${items.length} file${items.length > 1 ? "s" : ""}`} description={engines ? "Choose languages to translate." : "Waiting for a translation engine – files stay queued on this page only."}>
            <ul className="divide-y divide-line">
              {items.map((it) => (
                <li key={it.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3.5">
                  <FileText size={20} className="shrink-0 text-ink-3" aria-hidden />
                  <div className="min-w-0 flex-1 basis-48"><p className="truncate text-sm font-medium">{it.file.name}</p><p className="tabular text-[13px] text-ink-3">{formatBytes(it.file.size)}{it.file.size > LARGE ? " · large file" : ""}</p></div>
                  {it.supported ? <Badge tone="neutral">{it.ext.toUpperCase()}</Badge> : <Badge tone="danger"><TriangleAlert size={12} aria-hidden />Unsupported format</Badge>}
                  {it.supported ? <Badge tone="warn">Waiting for an engine</Badge> : null}
                  <Tip label="Remove from list"><IconButton label={`Remove ${it.file.name}`} size="sm" onClick={() => setItems((c) => c.filter((x) => x.id !== it.id))}><Trash2 size={16} /></IconButton></Tip>
                </li>
              ))}
            </ul>
            <div className="flex justify-end gap-2 border-t border-line px-5 py-3.5">
              <Button variant="ghost" onClick={() => setItems([])}>Clear list</Button>
              <Tip label="No translation engine is installed yet."><span><Button variant="primary" disabled>Translate documents</Button></span></Tip>
            </div>
          </Section>
        )}
      </div>
    </div>
  );
}
