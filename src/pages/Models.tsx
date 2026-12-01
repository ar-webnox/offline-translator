import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { FileUp, HardDrive, PackageOpen, Search, ServerCrash, ShieldAlert, WifiOff } from "lucide-react";
import { Badge, EmptyState, Notice, PageHeader, Section, Skeleton, Tab, TabList, TabPanel, TabsRoot } from "@/components/ui/primitives";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { ModelCard, type ModelView } from "@/components/ModelCard";
import { ENGINE_CATALOG, isEngineIntegrated } from "@/engines/registry";
import { probeCapabilities, type Capability } from "@/engines/capabilities";
import { CatalogError, fetchCatalog, savedCatalog } from "@/models/catalog";
import { entryOf, modelManager, useModelStore } from "@/models/manager";
import { checkCompat } from "@/lib/compat";
import { modelBytesOnDisk } from "@/models/opfs";
import type { Catalog, CatalogEntry } from "@/models/types";
import { LANGUAGES } from "@/lib/langs";
import { formatBytes } from "@/lib/format";
import { useStorage } from "@/lib/hooks";
import { toast } from "@/stores/toasts";
import { cn } from "@/lib/cn";

export default function Models() {
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") ?? "installed";
  const installed = useModelStore((s) => s.installed);
  const setTab = (t: string) => setParams((p) => { p.set("tab", t); return p; }, { replace: true });

  return (
    <div>
      <PageHeader title="Translation Models" description="Models are downloaded once, stored on this device and verified before use. After that, translation needs no connection." />
      <TabsRoot value={tab} onValueChange={setTab}>
        <TabList label="Model sections">
          <Tab value="installed" count={installed.length}>Installed</Tab>
          <Tab value="available">Available</Tab>
          <Tab value="engines">Engines</Tab>
          <Tab value="storage">Storage</Tab>
        </TabList>
        <TabPanel value="installed"><InstalledTab onBrowse={() => setTab("available")} /></TabPanel>
        <TabPanel value="available"><AvailableTab initialFrom={params.get("from") ?? ""} initialTo={params.get("to") ?? ""} /></TabPanel>
        <TabPanel value="engines"><EnginesTab /></TabPanel>
        <TabPanel value="storage"><StorageTab /></TabPanel>
      </TabsRoot>
    </div>
  );
}

function useInstallActions(entries: CatalogEntry[]) {
  const install = async (e: CatalogEntry) => { const r = await modelManager.install(e); if (!r.ok && !r.paused) toast.error("Download didn’t finish", r.message); else if (r.ok) toast.success("Model installed", "It now works without a connection."); };
  const pause = (id: string) => { const e = entries.find((x) => x.id === id); if (e) modelManager.pause(e); };
  const cancel = (id: string) => { const e = entries.find((x) => x.id === id); if (e) void modelManager.cancel(e); };
  return { install, pause, cancel };
}

function CompatNotice() {
  const compat = useMemo(checkCompat, []);
  if (compat.ok) return null;
  return (
    <div className="mb-4"><Notice tone="danger" icon={<ShieldAlert size={17} />} title="This browser can’t install offline models">
      Missing: {compat.missing.map((m) => `${m.label} – ${m.hint}`).join(" ")}
    </Notice></div>
  );
}

function InstalledTab({ onBrowse }: { onBrowse: () => void }) {
  const { loaded, installed, progress, error } = useModelStore();
  const [target, setTarget] = useState<string | null>(null);
  const [verifying, setVerifying] = useState<string | null>(null);
  const retry = async (id: string) => { const e = entryOf(installed.find((m) => m.id === id)!); if (!e) return toast.error("Can’t repair this model", "Download it again from Available."); const r = await modelManager.install(e); if (r.ok) toast.success("Model repaired"); else if (!r.paused) toast.error("Repair didn’t finish", r.message); };
  const verify = async (id: string) => { setVerifying(id); const r = await modelManager.verify(id); setVerifying(null); r.ok ? toast.success("Model is intact", r.message) : toast.error("Model is damaged", r.message + " Use Try again to repair it."); };
  if (error) return <Notice tone="danger" icon={<ShieldAlert size={17} />} title="Model records can’t be opened">{error}</Notice>;
  if (!loaded) return <div className="space-y-3"><Skeleton className="h-36 rounded-xl" /><Skeleton className="h-36 rounded-xl" /></div>;
  if (!installed.length) return (
    <EmptyState icon={<PackageOpen size={22} />} title="No models installed" action={<><Button variant="primary" onClick={onBrowse}>Browse available models</Button><ImportButton /></>}>
      Install a language pair to translate without a connection. Models stay on this device.
    </EmptyState>
  );
  const views: ModelView[] = installed.map((m) => ({ ...m, status: m.status, received: progress[m.id]?.received, error: m.error, comet: m.metrics?.comet22, quality: undefined }));
  return (
    <>
      <CompatNotice />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><p className="text-[13px] text-ink-3">{installed.length} model{installed.length === 1 ? "" : "s"} · <span className="tabular font-medium text-ink-2">{formatBytes(installed.reduce((a, m) => a + (m.status === "installed" ? m.bytes : 0), 0))}</span> on this device</p><ImportButton /></div>
      <div className="grid gap-3 lg:grid-cols-2">
        {views.map((m) => <ModelCard key={m.id} model={m} onInstall={() => void retry(m.id)} onPause={() => { const e = entryOf(installed.find((x) => x.id === m.id)!); if (e) modelManager.pause(e); }} onCancel={() => { const e = entryOf(installed.find((x) => x.id === m.id)!); if (e) void modelManager.cancel(e); }} onVerify={() => void verify(m.id)} verifying={verifying === m.id} onRemove={() => setTarget(m.id)} onExport={() => void modelManager.exportFiles(m.id).then((r) => !r.ok && toast.error("Export failed", r.message))} />)}
      </div>
      <Modal open={!!target} onOpenChange={(o) => !o && setTarget(null)} title="Remove this model?" description="The files are deleted from this device. You can download the model again later."
        footer={<><Button onClick={() => setTarget(null)}>Cancel</Button><Button variant="danger" onClick={async () => { const id = target!; setTarget(null); await modelManager.remove(id); toast.success("Model removed"); }}>Remove model</Button></>} />
    </>
  );
}

function AvailableTab({ initialFrom, initialTo }: { initialFrom: string; initialTo: string }) {
  const [state, setState] = useState<{ phase: "loading" } | { phase: "error"; error: CatalogError } | { phase: "ready"; catalog: Catalog; stale: boolean }>({ phase: "loading" });
  const [q, setQ] = useState(""); const [from, setFrom] = useState(initialFrom); const [to, setTo] = useState(initialTo);
  const { installed, progress } = useModelStore();
  const storage = useStorage();
  const load = useCallback(() => {
    setState({ phase: "loading" });
    fetchCatalog().then(({ catalog, stale }) => setState({ phase: "ready", catalog, stale })).catch((e) => setState({ phase: "error", error: e instanceof CatalogError ? e : new CatalogError("Unexpected error loading the catalog.", "network") }));
  }, []);
  useEffect(load, [load]);
  const entries = state.phase === "ready" ? state.catalog.models : [];
  const { install, pause, cancel } = useInstallActions(entries);

  const views = useMemo<ModelView[]>(() => entries
    .filter((e) => (!from || e.from === from) && (!to || e.to === to))
    .filter((e) => { const s = q.trim().toLowerCase(); if (!s) return true; return [e.from, e.to, ...[e.from, e.to].map((c) => LANGUAGES.find((l) => l.code === c)?.name ?? "")].some((x) => x.toLowerCase().includes(s)); })
    .map((e) => {
      const rec = installed.find((m) => m.id === e.id);
      return { ...e, comet: e.metrics?.comet22, imported: rec?.imported, status: rec?.status ?? "available", received: progress[e.id]?.received, error: rec?.error,
        blockedReason: !checkCompat().ok ? "This browser can’t install models (see the notice above)." : isEngineIntegrated(e.engine) ? undefined : `The ${ENGINE_CATALOG.find((x) => x.id === e.engine)?.name ?? e.engine} engine isn’t integrated yet, so this model can’t be used.` };
    }), [entries, q, from, to, installed, progress]);

  if (state.phase === "loading") return <div className="space-y-3" aria-busy="true"><Skeleton className="h-10 w-full max-w-md" /><Skeleton className="h-40 rounded-xl" /><Skeleton className="h-40 rounded-xl" /></div>;
  if (state.phase === "error") {
    const { kind, message } = state.error;
    if (kind === "not-configured") return <EmptyState icon={<PackageOpen size={22} />} title="No model catalog connected">The catalog lists downloadable models with their sizes, licences and checksums. It is connected together with the first translation engine. Nothing is shown here until then, so no model is ever advertised that can’t be installed.</EmptyState>;
    return <EmptyState icon={kind === "network" ? <WifiOff size={22} /> : <ServerCrash size={22} />} title={kind === "network" ? "Couldn’t load the catalog" : "The catalog isn’t valid"} action={<Button variant="primary" onClick={load}>Try again</Button>}>{message}</EmptyState>;
  }
  const langs = LANGUAGES.filter((l) => entries.some((e) => e.from === l.code || e.to === l.code));
  return (
    <div className="space-y-4">
      <CompatNotice />
      {state.stale ? <Notice tone="warn" icon={<WifiOff size={17} />} title="Showing the saved catalog">The catalog couldn’t be refreshed, so this is the copy saved on this device. Downloads need a connection; manual import works offline.</Notice> : null}
      {storage.supported && !storage.loading ? <p className="text-[13px] text-ink-3">Free on this device: <span className="tabular font-medium text-ink-2">{formatBytes(Math.max(0, storage.quota - storage.usage))}</span>. A model needs about twice its download size while it installs.</p> : null}
      <div className="flex flex-wrap items-center gap-2">
        <label className="relative min-w-0 flex-1 basis-56">
          <Search size={16} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-ink-3" aria-hidden /><span className="sr-only">Search models</span>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search languages" className="h-10 w-full rounded-lg border border-line-strong bg-surface ps-9 pe-3 text-sm outline-none placeholder:text-faint focus:border-accent" />
        </label>
        {[["From", from, setFrom], ["To", to, setTo]].map(([label, val, set]) => (
          <label key={label as string} className="flex items-center gap-2 text-sm text-ink-2">{label as string}
            <select value={val as string} onChange={(e) => (set as (v: string) => void)(e.target.value)} className="h-10 rounded-lg border border-line-strong bg-surface px-2.5 text-sm text-ink">
              <option value="">Any</option>{langs.map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}
            </select>
          </label>
        ))}
      </div>
      {views.length === 0 ? <EmptyState icon={<Search size={22} />} title="No models match" action={<Button onClick={() => { setQ(""); setFrom(""); setTo(""); }}>Clear filters</Button>}>Try a different language or clear the filters.</EmptyState>
        : <div className="grid gap-3 lg:grid-cols-2">{views.map((m) => <ModelCard key={m.id} model={m} onInstall={() => install(entries.find((e) => e.id === m.id)!)} onPause={() => pause(m.id)} onCancel={() => cancel(m.id)} onRemove={() => void modelManager.remove(m.id)} />)}</div>}
      <div className="flex justify-end"><ImportButton /></div>
    </div>
  );
}

function EnginesTab() {
  const [caps, setCaps] = useState<Capability[] | null>(null);
  useEffect(() => { void probeCapabilities().then(setCaps); }, []);
  const builtin = caps?.find((c) => c.id === "builtin");
  return (
    <div className="space-y-6">
      <div className="grid gap-3 lg:grid-cols-3">
        {ENGINE_CATALOG.map((e) => (
          <article key={e.id} className="flex flex-col rounded-xl border border-line bg-surface p-5">
            <div className="flex items-start justify-between gap-2"><h3 className="display text-xl font-medium">{e.name}</h3>
              <Badge tone={isEngineIntegrated(e.id) ? "ok" : "neutral"}>{isEngineIntegrated(e.id) ? "Integrated" : "Not integrated"}</Badge></div>
            <p className="mt-2 flex-1 text-[13px] leading-relaxed text-ink-3">{e.summary}</p>
            <dl className="mt-4 space-y-1 text-[13px]"><div className="flex justify-between gap-3"><dt className="text-ink-3">Runtime</dt><dd className="text-end font-medium">{e.runtime}</dd></div><div className="flex justify-between gap-3"><dt className="text-ink-3">Licence</dt><dd className="text-end font-medium">{e.licence}</dd></div></dl>
            {e.id === "chrome-builtin" ? <p className="mt-3 border-t border-line pt-3 text-[13px] text-ink-2">{builtin ? `In this browser: ${builtin.state === "yes" ? "present" : "not present"}.` : "Checking this browser…"}</p> : null}
          </article>
        ))}
      </div>
      <Section title="This device" description="Detected live in this browser. These decide which engines will run well here.">
        {!caps ? <div className="space-y-3 p-5"><Skeleton className="h-5 w-full" /><Skeleton className="h-5 w-5/6" /><Skeleton className="h-5 w-4/6" /></div> : (
          <ul className="divide-y divide-line">
            {caps.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3">
                <div className="min-w-0 flex-1 basis-48"><p className="text-sm font-medium">{c.label}</p><p className="text-[13px] text-ink-3">{c.why}</p></div>
                <p className="flex items-center gap-2 text-[13px] text-ink-2"><span className={cn("size-2 rounded-full", c.state === "yes" ? "bg-ok" : c.state === "no" ? "bg-warn" : "bg-faint")} aria-hidden /><span className="sr-only">{c.state === "yes" ? "Supported:" : c.state === "no" ? "Not supported:" : "Unknown:"}</span>{c.detail}</p>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}

function StorageTab() {
  const s = useStorage();
  const installed = useModelStore((st) => st.installed);
  const [models, setModels] = useState<number | null>(null);
  const [confirm, setConfirm] = useState(false);
  useEffect(() => { void modelBytesOnDisk().then(setModels); }, [installed]);
  if (s.loading) return <Skeleton className="h-52 rounded-xl" />;
  if (!s.supported) return <Notice tone="warn" icon={<ShieldAlert size={17} />} title="Storage details aren’t available in this browser">Models can still be stored, but usage and limits can’t be shown.</Notice>;
  const m = models ?? 0, other = Math.max(0, s.usage - m), free = Math.max(0, s.quota - s.usage);
  const pct = (v: number) => (s.quota ? `${(v / s.quota) * 100}%` : "0%");
  return (
    <div className="space-y-4">
      <Section title="Device storage" description="Your browser sets how much this app may keep on this device.">
        <div className="space-y-4 p-5">
          <div><p className="tabular text-2xl font-medium"><span className="display">{formatBytes(s.usage)}</span> <span className="text-sm font-normal text-ink-3">used of {formatBytes(s.quota)} available to this app</span></p></div>
          <div role="img" aria-label={`Models ${formatBytes(m)}, other data ${formatBytes(other)}, free ${formatBytes(free)}`} className="flex h-2.5 overflow-hidden rounded-full bg-sunken">
            <div className="bg-accent" style={{ width: pct(m), minWidth: m ? 3 : 0 }} /><div className="bg-line-strong" style={{ width: pct(other), minWidth: other ? 3 : 0 }} />
          </div>
          <ul className="flex flex-wrap gap-x-6 gap-y-1.5 text-[13px] text-ink-2">
            <li className="flex items-center gap-2"><span className="size-2 rounded-full bg-accent" aria-hidden />Models <span className="tabular font-medium">{formatBytes(m)}</span></li>
            <li className="flex items-center gap-2"><span className="size-2 rounded-full bg-line-strong" aria-hidden />App and other data <span className="tabular font-medium">{formatBytes(other)}</span></li>
            <li className="flex items-center gap-2"><span className="size-2 rounded-full border border-line-strong" aria-hidden />Free <span className="tabular font-medium">{formatBytes(free)}</span></li>
          </ul>
        </div>
      </Section>
      <Section title="Keep models safe" description="Without persistent storage the browser may delete models when the device runs low on space.">
        <div className="flex flex-wrap items-center gap-4 p-5">
          <p className="flex-1 basis-60 text-sm text-ink-2">{s.persisted ? "Persistent storage is on. The browser won’t clear your models automatically." : "Persistent storage is off. Models could be removed by the browser under storage pressure."}</p>
          {s.persisted ? <Badge tone="ok">Protected</Badge> : <Button variant="primary" onClick={async () => { (await s.requestPersist()) ? toast.success("Storage is now persistent") : toast.warning("The browser declined", "Some browsers only allow this after you install the app or use it regularly."); }}><HardDrive size={16} aria-hidden />Request persistent storage</Button>}
        </div>
      </Section>
      <Section title="Remove models" description="Deletes every downloaded model from this device.">
        <div className="flex flex-wrap items-center gap-4 p-5">
          <p className="flex-1 basis-60 text-sm text-ink-2">{installed.length ? `${installed.length} model${installed.length > 1 ? "s" : ""} · ${formatBytes(m)}` : "No models are installed."}</p>
          <Button variant="danger" disabled={!installed.length} onClick={() => setConfirm(true)}>Remove all models</Button>
        </div>
      </Section>
      <Modal open={confirm} onOpenChange={setConfirm} title="Remove all models?" description="Translation will stop working offline until you download models again."
        footer={<><Button onClick={() => setConfirm(false)}>Cancel</Button><Button variant="danger" onClick={async () => { setConfirm(false); await modelManager.removeAll(); toast.success("All models removed"); void s.refresh(); }}>Remove all</Button></>} />
    </div>
  );
}



/** Manual import: choose the files of a model (raw or .gz). They must match the catalog's checksums. */
function ImportButton() {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const run = async (files: File[]) => {
    setError(null);
    const m = files.map((f) => /\.([a-z]{2})([a-z]{2})\.(?:intgemm|s2t|spm)/.exec(f.name)).find(Boolean);
    if (!m) return setError("Couldn’t tell which language pair these files belong to. Choose the three files of one model (model, lex and vocab).");
    const [from, to] = [m[1], m[2]];
    let catalog: Catalog | null = null;
    try { catalog = (await fetchCatalog()).catalog; } catch { catalog = savedCatalog(); }
    const entry = catalog?.models.find((e) => e.from === from && e.to === to);
    if (!entry) return setError(`No catalog entry for ${from} → ${to}, so the files can’t be verified. Open the Available tab once while online to save the catalog.`);
    setBusy(true);
    const r = await modelManager.importFiles(entry, files);
    setBusy(false);
    if (r.ok) { toast.success("Model imported", "Verified against the official checksums."); setOpen(false); } else setError(r.message);
  };
  return (
    <>
      <Button onClick={() => { setError(null); setOpen(true); }}><FileUp size={16} aria-hidden />Import from files</Button>
      <Modal open={open} onOpenChange={(o) => !busy && setOpen(o)} title="Import a model from files" description="Use files you exported from another device or downloaded yourself. Each file is checked against the official checksum before it is installed."
        footer={<Button onClick={() => setOpen(false)} disabled={busy}>Close</Button>}>
        <input ref={input} type="file" multiple hidden aria-label="Choose model files" onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ""; if (f.length) void run(f); }} />
        <Button variant="primary" onClick={() => input.current?.click()} disabled={busy}>{busy ? "Verifying…" : "Choose model files"}</Button>
        <p className="mt-3 text-[13px] text-ink-3">Select all three files together: <span className="font-mono">model.*.bin</span>, <span className="font-mono">lex.*.bin</span> and <span className="font-mono">vocab.*.spm</span> (a <span className="font-mono">.gz</span> suffix is fine).</p>
        {error ? <div className="mt-3"><Notice tone="danger" title="Import failed">{error}</Notice></div> : null}
      </Modal>
    </>
  );
}
