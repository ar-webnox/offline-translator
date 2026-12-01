import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { UiLocale } from "@/i18n/strings";

export type ThemeChoice = "light" | "dark" | "system";

interface SettingsState {
  theme: ThemeChoice;
  uiLocale: UiLocale;
  sidebarCollapsed: boolean;
  /** Privacy default: translations are NOT saved unless the person turns this on. */
  keepHistory: boolean;
  wifiOnlyDownloads: boolean;
  lastSource: string; // language code or "auto"
  lastTarget: string;
  set: (patch: Partial<Omit<SettingsState, "set">>) => void;
}

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      theme: "system",
      uiLocale: "en",
      sidebarCollapsed: false,
      keepHistory: false,
      wifiOnlyDownloads: false,
      lastSource: "auto",
      lastTarget: "en",
      set: (patch) => set(patch),
    }),
    { name: "studio.settings", version: 1 },
  ),
);
