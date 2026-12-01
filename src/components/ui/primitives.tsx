import { forwardRef, type HTMLAttributes, type ReactNode } from "react";
import * as Tabs from "@radix-ui/react-tabs";
import * as Sw from "@radix-ui/react-switch";
import { cn } from "@/lib/cn";

export const Skeleton = ({ className, ...p }: HTMLAttributes<HTMLDivElement>) => <div aria-hidden className={cn("skeleton", className)} {...p} />;

export function Spinner({ size = 16 }: { size?: number }) {
  return <svg role="status" aria-label="Loading" width={size} height={size} viewBox="0 0 24 24" className="animate-spin text-accent" fill="none"><circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity=".2" strokeWidth="3" /><path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" /></svg>;
}

type Tone = "neutral" | "accent" | "ok" | "warn" | "danger";
const badgeTones: Record<Tone, string> = {
  neutral: "bg-sunken text-ink-2", accent: "bg-accent-soft text-accent", ok: "bg-ok-soft text-ok", warn: "bg-warn-soft text-warn", danger: "bg-danger-soft text-danger",
};
export function Badge({ tone = "neutral", children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium", badgeTones[tone], className)}>{children}</span>;
}

export function Dot({ tone = "neutral" }: { tone?: Tone }) {
  const c: Record<Tone, string> = { neutral: "bg-faint", accent: "bg-accent", ok: "bg-ok", warn: "bg-warn", danger: "bg-danger" };
  return <span aria-hidden className={cn("inline-block size-1.5 rounded-full", c[tone])} />;
}

export function Progress({ value, label, tone = "accent", className }: { value: number | null; label: string; tone?: "accent" | "ok" | "warn"; className?: string }) {
  const pct = value === null ? null : Math.max(0, Math.min(100, value));
  const fill = { accent: "bg-accent", ok: "bg-ok", warn: "bg-warn" }[tone];
  return (
    <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct === null ? undefined : Math.round(pct)}
      className={cn("h-1.5 w-full overflow-hidden rounded-full bg-sunken", className)}>
      <div className={cn("h-full rounded-full transition-[width] duration-200", fill, pct === null && "w-1/3 animate-pulse")} style={pct === null ? undefined : { width: `${pct}%` }} />
    </div>
  );
}

export function EmptyState({ icon, title, children, action, className }: { icon: ReactNode; title: string; children?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn("mx-auto flex max-w-md flex-col items-center px-6 py-14 text-center", className)}>
      <div className="mb-4 grid size-12 place-items-center rounded-xl border border-line bg-surface text-ink-3">{icon}</div>
      <h3 className="display text-xl font-medium">{title}</h3>
      {children ? <div className="mt-2 text-sm leading-relaxed text-ink-3">{children}</div> : null}
      {action ? <div className="mt-5 flex flex-wrap justify-center gap-2">{action}</div> : null}
    </div>
  );
}

export function Notice({ tone = "neutral", icon, title, children, action }: { tone?: "neutral" | "warn" | "danger" | "ok"; icon?: ReactNode; title: string; children?: ReactNode; action?: ReactNode }) {
  const t = { neutral: "border-line bg-surface", warn: "border-warn/30 bg-warn-soft", danger: "border-danger/30 bg-danger-soft", ok: "border-ok/30 bg-ok-soft" }[tone];
  return (
    <div role={tone === "danger" ? "alert" : "status"} className={cn("flex items-start gap-3 rounded-xl border p-3.5", t)}>
      {icon ? <span className="mt-0.5 shrink-0 text-ink-2">{icon}</span> : null}
      <div className="min-w-0 flex-1"><p className="text-sm font-medium">{title}</p>{children ? <div className="mt-0.5 text-[13px] leading-relaxed text-ink-2">{children}</div> : null}</div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

export const Switch = forwardRef<HTMLButtonElement, Sw.SwitchProps>(function Switch({ className, ...p }, ref) {
  return (
    <Sw.Root ref={ref} {...p} className={cn("relative h-6 w-10 shrink-0 rounded-full border border-line-strong bg-sunken transition-colors data-[state=checked]:border-accent data-[state=checked]:bg-accent disabled:opacity-50", className)}>
      <Sw.Thumb className="block size-4 translate-x-[3px] rounded-full bg-ink-2 shadow-sm transition-transform data-[state=checked]:translate-x-[19px] data-[state=checked]:bg-on-accent rtl:-translate-x-[3px] rtl:data-[state=checked]:-translate-x-[19px]" />
    </Sw.Root>
  );
});

export function Segmented<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: { value: T; label: string; icon?: ReactNode }[]; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-lg border border-line bg-sunken p-0.5">
      {options.map((o) => (
        <button key={o.value} role="radio" aria-checked={value === o.value} onClick={() => onChange(o.value)}
          className={cn("inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-[13px] font-medium transition-colors", value === o.value ? "bg-surface text-ink shadow-[0_0_0_1px_var(--line)]" : "text-ink-3 hover:text-ink")}>
          {o.icon}{o.label}
        </button>
      ))}
    </div>
  );
}

export const TabsRoot = Tabs.Root;
export function TabList({ children, label }: { children: ReactNode; label: string }) {
  return <Tabs.List aria-label={label} className="flex gap-1 overflow-x-auto border-b border-line">{children}</Tabs.List>;
}
export function Tab({ value, children, count }: { value: string; children: ReactNode; count?: number }) {
  return (
    <Tabs.Trigger value={value} className="relative -mb-px inline-flex h-10 shrink-0 items-center gap-2 border-b-2 border-transparent px-3 text-sm font-medium text-ink-3 transition-colors hover:text-ink data-[state=active]:border-accent data-[state=active]:text-ink">
      {children}{count !== undefined ? <span className="tabular rounded-full bg-sunken px-1.5 text-xs text-ink-2">{count}</span> : null}
    </Tabs.Trigger>
  );
}
export const TabPanel = ({ value, children }: { value: string; children: ReactNode }) => <Tabs.Content value={value} className="pt-5 outline-none">{children}</Tabs.Content>;

export function PageHeader({ title, description, actions }: { title: string; description?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div className="min-w-0">
        <h1 className="display text-[28px] font-medium leading-tight sm:text-[32px]">{title}</h1>
        {description ? <p className="mt-1.5 max-w-2xl text-[15px] leading-relaxed text-ink-3">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  );
}

export function Section({ title, description, children, className }: { title: string; description?: string; children: ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-xl border border-line bg-surface", className)}>
      <div className="border-b border-line px-5 py-3.5"><h2 className="text-[15px] font-semibold">{title}</h2>{description ? <p className="mt-0.5 text-[13px] text-ink-3">{description}</p> : null}</div>
      <div>{children}</div>
    </section>
  );
}
