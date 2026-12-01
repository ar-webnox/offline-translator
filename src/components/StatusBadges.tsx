import { Cloud, CloudOff, Cpu } from "lucide-react";
import { Badge } from "./ui/primitives";
import { useOnline } from "@/lib/hooks";
import { useT } from "@/i18n";
import { registeredEngines } from "@/engines/registry";
import { useModelStore } from "@/models/manager";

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
  const engines = registeredEngines().length;
  const ready = useModelStore((st) => st.installed.filter((m) => m.status === "installed").length);
  return (
    <Badge tone={engines && ready ? "ok" : "warn"} className="max-sm:hidden">
      <Cpu size={13} aria-hidden />{!engines ? "No engine" : ready ? `${ready} model${ready > 1 ? "s" : ""} ready` : "No models installed"}
    </Badge>
  );
}
