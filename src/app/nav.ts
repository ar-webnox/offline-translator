import { BookA, Camera, FileText, History, House, Languages, PackageOpen, Settings, Star, type LucideIcon } from "lucide-react";
import type { StringKey } from "@/i18n/strings";

export interface NavItem { path: string; key: StringKey; icon: LucideIcon; group: "main" | "library" | "system"; mobile?: boolean }
export const NAV: readonly NavItem[] = [
  { path: "/", key: "nav.home", icon: House, group: "main", mobile: true },
  { path: "/translate", key: "nav.translate", icon: Languages, group: "main", mobile: true },
  { path: "/documents", key: "nav.documents", icon: FileText, group: "main", mobile: true },
  { path: "/camera", key: "nav.camera", icon: Camera, group: "main", mobile: true },
  { path: "/dictionary", key: "nav.dictionary", icon: BookA, group: "main" },
  { path: "/history", key: "nav.history", icon: History, group: "library" },
  { path: "/favorites", key: "nav.favorites", icon: Star, group: "library" },
  { path: "/models", key: "nav.models", icon: PackageOpen, group: "system" },
  { path: "/settings", key: "nav.settings", icon: Settings, group: "system" },
];
