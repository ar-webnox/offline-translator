import { Cloud, CloudOff, Cpu } from "lucide-react";
import { Badge } from "./ui/primitives";
import { useOnline } from "@/lib/hooks";
import { useT } from "@/i18n";
import { registeredEngines } from "@/engines/registry";

export function ConnectionBadge() {
  const online = useOnline();
  const t = useT();
  return (
    <Badge tone={online ? "neutral" : "accent"}>
      {online ? <Cloud size={13} aria-hidden /> : <CloudOff size={13} aria-hidden />}
      <span className="max-sm:sr-only">{online ? t("common.online") : t("common.offline")}</span>
    </Badge>
  );
}

export function EngineBadge() {
  const n = registeredEngines().length;
  return (
    <Badge tone={n ? "ok" : "warn"} className="max-sm:hidden">
      <Cpu size={13} aria-hidden />{n ? `${n} engine${n > 1 ? "s" : ""} ready` : "No engine installed"}
    </Badge>
  );
}
