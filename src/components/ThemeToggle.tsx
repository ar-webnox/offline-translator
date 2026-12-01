import { Moon, Sun, SunMoon } from "lucide-react";
import { IconButton } from "./ui/Button";
import { Tip } from "./ui/Tooltip";
import { useSettings, type ThemeChoice } from "@/stores/settings";
import { useT } from "@/i18n";

const order: ThemeChoice[] = ["light", "dark", "system"];
export function ThemeToggle() {
  const t = useT();
  const theme = useSettings((s) => s.theme);
  const set = useSettings((s) => s.set);
  const next = order[(order.indexOf(theme) + 1) % order.length];
  const Icon = theme === "light" ? Sun : theme === "dark" ? Moon : SunMoon;
  const label = `${t("settings.theme")}: ${t(`theme.${theme}` as const)}`;
  return (
    <Tip label={`${label} – click for ${t(`theme.${next}` as const)}`}>
      <IconButton label={label} onClick={() => set({ theme: next })}><Icon size={18} /></IconButton>
    </Tip>
  );
}
