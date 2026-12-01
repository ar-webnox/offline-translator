import { ArrowRight, Download, FileDown, Pause, Play, RotateCw, ShieldCheck, ShieldQuestion, Trash2, X } from "lucide-react";
import { Badge, Progress, Spinner } from "./ui/primitives";
import { Button, IconButton } from "./ui/Button";
import { Tip } from "./ui/Tooltip";
import { ENGINE_CATALOG } from "@/engines/registry";
import { getLanguage } from "@/lib/langs";
import { formatBytes } from "@/lib/format";
import type { ModelStatus } from "@/models/types";

export type ModelViewStatus = "available" | ModelStatus;
export interface ModelView {
  id: string; engine: string; from: string; to: string; version: string; bytes: number; license: string;
  quality?: "high" | "good" | "basic"; status: ModelViewStatus; received?: number; error?: string;
  /** Bytes on the wire (compressed) when different from the installed size. */
  downloadBytes?: number; comet?: number; imported?: boolean;
  /** Why downloading is not possible right now (e.g. the engine isn't integrated). */
  blockedReason?: string;
}
interface Props { model: ModelView; onInstall?: () => void; onPause?: () => void; onCancel?: () => void; onRemove?: () => void; onExport?: () => void; onVerify?: () => void; verifying?: boolean }

const quality = { high: ["ok", "High quality"], good: ["accent", "Good quality"], basic: ["neutral", "Basic quality"] } as const;

export function ModelCard({ model: m, onInstall, onPause, onCancel, onRemove, onExport, onVerify, verifying }: Props) {
  const from = getLanguage(m.from), to = getLanguage(m.to);
  const engine = ENGINE_CATALOG.find((e) => e.id === m.engine)?.name ?? m.engine;
  const wire = m.downloadBytes ?? m.bytes;
  const pct = m.received !== undefined && wire ? (m.received / wire) * 100 : null;
  const busy = m.status === "downloading" || m.status === "verifying" || m.status === "queued" || m.status === "removing";

  return (
    <article className="rounded-xl border border-line bg-surface p-4 sm:p-5" aria-label={`${from?.name ?? m.from} to ${to?.name ?? m.to}`}>
      <div className="flex flex-wrap items-start gap-x-4 gap-y-3">
        <div className="min-w-0 flex-1">
          <h3 className="display flex flex-wrap items-center gap-x-2.5 text-[21px] font-medium leading-tight">
            <span>{from?.name ?? m.from}</span><ArrowRight size={17} className="text-ink-3 rtl:-scale-x-100" aria-hidden /><span>{to?.name ?? m.to}</span>
          </h3>
          {(from && from.native !== from.name) || (to && to.native !== to.name) ? (
            <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-[13px] text-ink-3">
              <span lang={m.from} dir={from?.rtl ? "rtl" : "ltr"}>{from?.native}</span><span aria-hidden>→</span><span lang={m.to} dir={to?.rtl ? "rtl" : "ltr"}>{to?.native}</span>
            </p>
          ) : null}
        </div>
        <div className="flex items-center gap-2">
          {m.status === "installed" ? <Badge tone="ok"><ShieldCheck size={13} aria-hidden />Installed</Badge> : null}
          {m.status === "paused" ? <Badge tone="warn">Paused</Badge> : null}
          {m.status === "failed" ? <Badge tone="danger">Failed</Badge> : null}
          {m.status === "available" ? <Badge>Not installed</Badge> : null}
        </div>
      </div>

      <dl className="mt-3.5 flex flex-wrap gap-x-5 gap-y-1.5 text-[13px]">
        <div className="flex gap-1.5"><dt className="text-ink-3">Engine</dt><dd className="font-medium">{engine}</dd></div>
        {m.downloadBytes && m.downloadBytes !== m.bytes
          ? <><div className="flex gap-1.5"><dt className="text-ink-3">Download</dt><dd className="tabular font-medium">{formatBytes(m.downloadBytes)}</dd></div><div className="flex gap-1.5"><dt className="text-ink-3">On device</dt><dd className="tabular font-medium">{formatBytes(m.bytes)}</dd></div></>
          : <div className="flex gap-1.5"><dt className="text-ink-3">Size</dt><dd className="tabular font-medium">{formatBytes(m.bytes)}</dd></div>}
        <div className="flex gap-1.5"><dt className="text-ink-3">Version</dt><dd className="font-medium">{m.version}</dd></div>
        <div className="flex gap-1.5"><dt className="text-ink-3">Licence</dt><dd className="font-medium">{m.license}</dd></div>
        </dl>
      <div className="mt-2.5 flex flex-wrap items-center gap-2 empty:hidden">
        {m.quality ? <span><Badge tone={quality[m.quality][0]}>{quality[m.quality][1]}</Badge></span> : null}
        {m.comet ? <span><Tip label="Mozilla’s COMET22 score on FLORES. Useful for comparing versions of one language pair, not different pairs."><span><Badge>COMET {m.comet.toFixed(2)}</Badge></span></Tip></span> : null}
        {m.imported ? <span><Badge>Imported from files</Badge></span> : null}
      </div>

      {(m.status === "downloading" || m.status === "paused") && pct !== null ? (
        <div className="mt-4">
          <Progress value={pct} label={`Download progress for ${from?.name} to ${to?.name}`} />
          <p className="tabular mt-1.5 text-xs text-ink-3">{Math.round(pct)}% · {formatBytes(m.received ?? 0)} of {formatBytes(wire)}</p>
        </div>
      ) : null}
      {m.status === "verifying" ? <p className="mt-4 flex items-center gap-2 text-[13px] text-ink-2"><Spinner />Checking file integrity…</p> : null}
      {m.status === "queued" ? <p className="mt-4 flex items-center gap-2 text-[13px] text-ink-2"><Spinner />Waiting to start…</p> : null}
      {m.status === "removing" ? <p className="mt-4 flex items-center gap-2 text-[13px] text-ink-2"><Spinner />Removing…</p> : null}
      {m.status === "failed" && m.error ? <p role="alert" className="mt-4 text-[13px] text-danger">{m.error}</p> : null}
      {m.blockedReason && m.status === "available" ? <p className="mt-3 text-[13px] text-ink-3">{m.blockedReason}</p> : null}

      <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-line pt-3.5">
        {m.status === "available" ? (
          <Tip label={m.blockedReason ?? ""}><span>
            <Button variant="primary" size="sm" onClick={onInstall} disabled={!!m.blockedReason}><Download size={15} aria-hidden />Download · {formatBytes(wire)}</Button>
          </span></Tip>
        ) : null}
        {m.status === "downloading" ? <><Button size="sm" onClick={onPause}><Pause size={15} aria-hidden />Pause</Button><Button size="sm" variant="ghost" onClick={onCancel}><X size={15} aria-hidden />Cancel</Button></> : null}
        {m.status === "installed" && onVerify ? <Tip label="Re-check every file against its official checksum"><Button size="sm" variant="ghost" onClick={onVerify} disabled={verifying}>{verifying ? <Spinner size={14} /> : <ShieldQuestion size={15} aria-hidden />}Verify</Button></Tip> : null}
        {m.status === "installed" && onExport ? <Tip label="Save the model files to share or back up"><Button size="sm" variant="ghost" onClick={onExport}><FileDown size={15} aria-hidden />Export</Button></Tip> : null}
        {m.status === "paused" ? <Button size="sm" variant="primary" onClick={onInstall}><Play size={15} aria-hidden />Resume</Button> : null}
        {m.status === "failed" && onInstall ? <Button size="sm" variant="primary" onClick={onInstall}><RotateCw size={15} aria-hidden />Try again</Button> : null}
        {(m.status === "installed" || m.status === "paused" || m.status === "failed") ? (
          <Tip label="Remove from this device"><IconButton label={`Remove ${from?.name ?? m.from} to ${to?.name ?? m.to} model`} size="sm" onClick={onRemove} disabled={busy}><Trash2 size={16} /></IconButton></Tip>
        ) : null}
      </div>
    </article>
  );
}
