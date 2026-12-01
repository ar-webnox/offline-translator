import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Check, Circle } from "lucide-react";
import { Badge, PageHeader, Section } from "@/components/ui/primitives";
import { Button } from "@/components/ui/Button";
import { registeredEngines } from "@/engines/registry";
import { useModelStore } from "@/models/manager";
import { useStorage } from "@/lib/hooks";
import { usePwa } from "@/stores/pwa";
import { toast } from "@/stores/toasts";
import { cn } from "@/lib/cn";
import { brand } from "@/config/brand";

interface Step { done: boolean; title: string; detail: string; action?: ReactNode }

export default function Home() {
  const storage = useStorage();
  const offlineReady = usePwa((s) => s.offlineReady);
  const allModels = useModelStore((s) => s.installed);
  const installed = useMemo(() => allModels.filter((m) => m.status === "installed"), [allModels]);
  const [shellCached, setShellCached] = useState<boolean | null>(null);
  useEffect(() => {
    if (!("serviceWorker" in navigator)) { setShellCached(false); return; }
    void navigator.serviceWorker.getRegistration().then((r) => setShellCached(!!r?.active));
  }, [offlineReady]);
  const engines = registeredEngines().length;

  const steps: Step[] = [
    { done: shellCached === true, title: "App available offline", detail: shellCached === null ? "Checking…" : shellCached ? "The app itself loads without a connection." : "Not yet cached. Open the installed or production build once while online." },
    { done: storage.persisted === true, title: "Models protected from cleanup", detail: storage.persisted ? "Persistent storage is on." : "Ask the browser not to clear downloaded models.",
      action: storage.persisted ? null : <Button size="sm" onClick={async () => { (await storage.requestPersist()) ? toast.success("Storage is now persistent") : toast.warning("The browser declined", "Some browsers allow this only for installed or frequently used apps."); }}>Request</Button> },
    { done: engines > 0, title: "Translation engine", detail: engines ? `${engines} engine${engines > 1 ? "s" : ""} integrated.` : "No engine is integrated yet. Engines arrive as separate modules.", action: <Link to="/models?tab=engines"><Button size="sm">View engines</Button></Link> },
    { done: installed.length > 0, title: "Language models", detail: installed.length ? `${installed.length} installed.` : "Download the language pairs you need.", action: <Link to="/models"><Button size="sm">Open models</Button></Link> },
  ];
  const ready = steps.every((s) => s.done);

  return (
    <div>
      <PageHeader title={`Translate privately with ${brand.name}`} description="Text, documents and images are processed on this device. Once models are installed, nothing leaves it." />
      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <Section title="Setup" description={ready ? "Everything is in place." : "What’s needed before you can translate offline."}>
          <ol className="divide-y divide-line">
            {steps.map((s) => (
              <li key={s.title} className="flex items-center gap-4 px-5 py-4">
                <span className={cn("grid size-7 shrink-0 place-items-center rounded-full border", s.done ? "border-ok bg-ok-soft text-ok" : "border-line-strong text-faint")}>
                  {s.done ? <Check size={15} aria-label="Done" /> : <Circle size={9} aria-label="Not done" />}
                </span>
                <div className="min-w-0 flex-1"><p className="text-sm font-medium">{s.title}</p><p className="text-[13px] text-ink-3">{s.detail}</p></div>
                {s.action}
              </li>
            ))}
          </ol>
        </Section>
        <div className="space-y-6">
          <Section title="Start">
            <ul className="divide-y divide-line">
              {[["/translate", "Translate text", "Type or paste, any language pair"], ["/documents", "Translate a document", "TXT, Markdown, HTML, subtitles, DOCX, PDF"], ["/camera", "Read text from an image", "Camera or photo"]].map(([to, t, d]) => (
                <li key={to}><Link to={to} className="group flex items-center gap-3 px-5 py-3.5 hover:bg-sunken">
                  <div className="min-w-0 flex-1"><p className="text-sm font-medium">{t}</p><p className="text-[13px] text-ink-3">{d}</p></div>
                  <ArrowRight size={16} className="text-ink-3 transition-transform group-hover:translate-x-0.5 rtl:-scale-x-100 rtl:group-hover:-translate-x-0.5" aria-hidden />
                </Link></li>
              ))}
            </ul>
          </Section>
        </div>
      </div>

      <Section title="What works offline" description="Availability reflects what is installed and integrated on this device right now." className="mt-6">
        <ul className="divide-y divide-line">
          {([
            ["Text translation", engines && installed.length ? ["ok", "Ready"] : engines ? ["warn", "Needs a model"] : ["neutral", "Needs an engine"], "Local engines, models stored on this device."],
            ["Documents", engines && installed.length ? ["ok", "Ready"] : ["neutral", "Needs an engine"], "Parsing happens on this device."],
            ["Camera & OCR", ["warn", "Capture only"], "You can capture images now. Text recognition needs an OCR pack."],
            ["Dictionary", ["neutral", "Not available yet"], "Dictionary packs will be downloadable."],
            ["Speech input and playback", ["neutral", "Not available yet"], "Depends on device voices and optional speech packs."],
          ] as const).map(([name, [tone, label], note]) => (
            <li key={name} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3.5">
              <div className="min-w-0 flex-1 basis-56"><p className="text-sm font-medium">{name}</p><p className="text-[13px] text-ink-3">{note}</p></div>
              <Badge tone={tone as "ok" | "warn" | "neutral"}>{label}</Badge>
            </li>
          ))}
        </ul>
      </Section>
    </div>
  );
}
