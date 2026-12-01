import { AlertTriangle, CheckCircle2, Info, X, XCircle } from "lucide-react";
import { useToasts, type ToastTone } from "@/stores/toasts";
import { cn } from "@/lib/cn";

const icons: Record<ToastTone, typeof Info> = { neutral: Info, success: CheckCircle2, error: XCircle, warning: AlertTriangle };
const tones: Record<ToastTone, string> = { neutral: "text-accent", success: "text-ok", error: "text-danger", warning: "text-warn" };

/** Notifications. Polite live region so screen readers announce them without stealing focus. */
export function Toaster() {
  const { toasts, dismiss } = useToasts();
  return (
    <div aria-live="polite" aria-atomic="false"
      className="pointer-events-none fixed inset-x-0 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] z-[90] flex flex-col items-center gap-2 px-4 md:bottom-6 md:items-end md:px-6">
      {toasts.map((t) => {
        const Icon = icons[t.tone];
        return (
          <div key={t.id} role={t.tone === "error" ? "alert" : "status"}
            className="anim-toast pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-xl border border-line bg-surface p-3.5 shadow-pop">
            <Icon size={18} className={cn("mt-0.5 shrink-0", tones[t.tone])} aria-hidden />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">{t.title}</p>
              {t.body ? <p className="mt-0.5 text-[13px] text-ink-3">{t.body}</p> : null}
            </div>
            <button aria-label="Dismiss" onClick={() => dismiss(t.id)} className="-m-1 rounded p-1 text-ink-3 hover:text-ink"><X size={15} /></button>
          </div>
        );
      })}
    </div>
  );
}
