import { lazy, useEffect } from "react";
import { createBrowserRouter, RouterProvider, type RouteObject } from "react-router-dom";
import { AppShell } from "./AppShell";
import { TooltipProvider } from "@/components/ui/Tooltip";
import { Toaster } from "@/components/ui/Toaster";
import { dirOf } from "@/i18n";
import { useSettings } from "@/stores/settings";
import { modelManager } from "@/models/manager";

const page = (loader: () => Promise<{ default: React.ComponentType }>) => { const C = lazy(loader); return <C />; };

const routes: RouteObject[] = [
  {
    element: <AppShell />,
    children: [
      { index: true, element: page(() => import("@/pages/Home")) },
      { path: "translate", element: page(() => import("@/pages/Translator")) },
      { path: "documents", element: page(() => import("@/pages/Documents")) },
      { path: "camera", element: page(() => import("@/pages/Camera")) },
      { path: "dictionary", element: page(() => import("@/pages/Dictionary")) },
      { path: "history", element: page(() => import("@/pages/History")) },
      { path: "favorites", element: page(() => import("@/pages/Favorites")) },
      { path: "models", element: page(() => import("@/pages/Models")) },
      { path: "settings", element: page(() => import("@/pages/Settings")) },
      ...(import.meta.env.DEV ? [{ path: "dev", element: page(() => import("@/pages/DevGallery")) }] : []),
      { path: "*", element: page(() => import("@/pages/NotFound")) },
    ],
  },
];
const router = createBrowserRouter(routes);

/** Keeps <html> theme, language and direction in sync with persisted settings. */
function useDocumentSettings() {
  const theme = useSettings((s) => s.theme);
  const locale = useSettings((s) => s.uiLocale);
  useEffect(() => {
    const mq = matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      const dark = theme === "dark" || (theme === "system" && mq.matches);
      document.documentElement.dataset.theme = dark ? "dark" : "light";
      document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? "#12151A" : "#F4F5F3");
    };
    apply(); mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, [theme]);
  useEffect(() => { document.documentElement.lang = locale; document.documentElement.dir = dirOf(locale); }, [locale]);
}

export function App() {
  useDocumentSettings();
  useEffect(() => { void modelManager.recover(); }, []);
  return (<TooltipProvider><RouterProvider router={router} /><Toaster /></TooltipProvider>);
}
