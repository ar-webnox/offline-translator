import { useState } from "react";
import { PackageOpen } from "lucide-react";
import { Badge, EmptyState, Notice, PageHeader, Progress, Section, Skeleton } from "@/components/ui/primitives";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { ModelCard, type ModelView } from "@/components/ModelCard";
import { toast } from "@/stores/toasts";

/** DEVELOPMENT ONLY. Design fixtures for visual review of states that can't occur yet in production.
 *  This route is not included in production builds and none of its data is ever shown to a user. */
const base = { engine: "bergamot", from: "en", to: "ur", version: "fixture", bytes: 30 * 1024 * 1024, license: "MPL-2.0", quality: "good" as const };
const states: ModelView[] = [
  { ...base, id: "a", status: "available" },
  { ...base, id: "b", to: "ar", status: "downloading", received: 11 * 1024 * 1024 },
  { ...base, id: "c", to: "fr", status: "verifying" },
  { ...base, id: "d", to: "de", status: "installed", quality: "high" },
  { ...base, id: "e", to: "es", status: "paused", received: 19 * 1024 * 1024 },
  { ...base, id: "f", to: "hi", status: "failed", error: "The downloaded file failed its integrity check.", quality: "basic" },
  { ...base, id: "g", from: "ar", to: "en", status: "available", blockedReason: "The Bergamot engine isn’t integrated yet, so this model can’t be used." },
];
export default function DevGallery() {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <PageHeader title="Component gallery" description="Development-only fixtures for visual review." />
      <div className="space-y-8">
        <Section title="Model card states"><div className="grid gap-3 p-4 lg:grid-cols-2">{states.map((m) => <ModelCard key={m.id} model={m} />)}</div></Section>
        <Section title="Feedback"><div className="flex flex-wrap items-center gap-3 p-5">
          <Button variant="primary">Primary</Button><Button>Secondary</Button><Button variant="ghost">Ghost</Button><Button variant="danger">Danger</Button><Button disabled>Disabled</Button>
          <Badge tone="ok">ok</Badge><Badge tone="warn">warn</Badge><Badge tone="danger">danger</Badge><Badge tone="accent">accent</Badge>
          <Button onClick={() => toast.success("Saved", "Details appear here.")}>Toast</Button><Button onClick={() => toast.error("Something failed", "Explain how to fix it.")}>Error toast</Button><Button onClick={() => setOpen(true)}>Dialog</Button>
          <div className="w-48"><Progress value={42} label="demo" /></div></div></Section>
        <Section title="Notices & empty"><div className="space-y-3 p-5"><Notice tone="warn" title="Heads up">Warning notice body.</Notice><Notice tone="danger" title="Error">Error notice body.</Notice><EmptyState icon={<PackageOpen size={22} />} title="Empty state">Helpful explanation.</EmptyState><Skeleton className="h-16 rounded-xl" /></div></Section>
      </div>
      <Modal open={open} onOpenChange={setOpen} title="Dialog title" description="Dialog description." footer={<Button onClick={() => setOpen(false)}>Close</Button>}>Body</Modal>
    </div>
  );
}
