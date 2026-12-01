import { Link } from "react-router-dom";
import { History as HistoryIcon } from "lucide-react";
import { SavedList } from "@/components/SavedList";
import { EmptyState, Switch } from "@/components/ui/primitives";
import { useSettings } from "@/stores/settings";

export default function History() {
  const keep = useSettings((s) => s.keepHistory);
  const set = useSettings((s) => s.set);
  return (
    <SavedList kind="history" title="History" description="Translations saved on this device, only if you choose to keep them."
      empty={
        <EmptyState icon={<HistoryIcon size={22} />} title={keep ? "No translations yet" : "History is off"}
          action={!keep ? <label className="flex items-center gap-3 rounded-lg border border-line bg-surface px-4 py-2.5 text-sm font-medium"><Switch checked={keep} onCheckedChange={(v) => set({ keepHistory: v })} aria-label="Keep translation history" />Keep history on this device</label> : <Link className="text-sm font-medium text-accent underline underline-offset-2" to="/translate">Open the translator</Link>}>
          {keep ? "Translations you make will appear here. They never leave this device." : "Your translations aren’t being saved. Turn history on if you want to find them later."}
        </EmptyState>} />
  );
}
