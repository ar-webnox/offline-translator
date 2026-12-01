import { Suspense, useEffect, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { Ellipsis, PanelLeftClose, PanelLeftOpen, RefreshCw } from "lucide-react";
import { NAV } from "./nav";
import { cn } from "@/lib/cn";
import { useT } from "@/i18n";
import { dirOf } from "@/i18n";
import { useSettings } from "@/stores/settings";
import { usePwa } from "@/stores/pwa";
import { LogoMark, Wordmark } from "@/components/ui/Logo";
import { IconButton, Button } from "@/components/ui/Button";
import { Tip } from "@/components/ui/Tooltip";
import { Modal } from "@/components/ui/Modal";
import { Notice, Skeleton } from "@/components/ui/primitives";
import { ErrorBoundary } from "@/components/ui/ErrorBoundary";
import { ThemeToggle } from "@/components/ThemeToggle";
import { ConnectionBadge, EngineBadge } from "@/components/StatusBadges";
import { brand } from "@/config/brand";

function Sidebar() {
  const t = useT();
  const collapsed = useSettings((s) => s.sidebarCollapsed);
  const locale = useSettings((s) => s.uiLocale);
  const set = useSettings((s) => s.set);
  const side = dirOf(locale) === "rtl" ? "left" : "right";
  const groups = [NAV.filter((n) => n.group === "main"), NAV.filter((n) => n.group === "library"), NAV.filter((n) => n.group === "system")];
  const label = cn("truncate", collapsed ? "hidden" : "hidden lg:inline");
  return (
    <aside className={cn("sticky top-0 hidden h-dvh shrink-0 flex-col border-e border-line bg-bg md:flex", collapsed ? "w-[68px]" : "w-[68px] lg:w-60")}>
      <div className={cn("flex h-14 items-center gap-2.5 px-4", collapsed ? "justify-center px-0" : "justify-center lg:justify-start")}>
        <LogoMark />
        <span className={cn("min-w-0", collapsed ? "hidden" : "hidden lg:block")}><Wordmark /></span>
      </div>
      <nav aria-label={t("nav.primary")} className="flex-1 overflow-y-auto px-2.5 py-2">
        {groups.map((g, gi) => (
          <ul key={gi} className={cn("space-y-0.5", gi > 0 && "mt-3 border-t border-line pt-3")}>
            {g.map(({ path, key, icon: Icon }) => (
              <li key={path}>
                <Tip label={t(key)} side={side}>
                  <NavLink to={path} end={path === "/"} aria-label={t(key)}
                    className={({ isActive }) => cn("group relative flex h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors",
                      collapsed ? "justify-center px-0" : "justify-center lg:justify-start",
                      isActive ? "bg-surface text-ink shadow-[0_0_0_1px_var(--line)]" : "text-ink-2 hover:bg-sunken hover:text-ink")}>
                    {({ isActive }) => (<>
                      {isActive ? <span aria-hidden className="absolute inset-y-2 start-0 w-[3px] rounded-full bg-accent" /> : null}
                      <Icon size={19} className={cn("shrink-0", isActive && "text-accent")} aria-hidden />
                      <span className={label}>{t(key)}</span>
                    </>)}
                  </NavLink>
                </Tip>
              </li>
            ))}
          </ul>
        ))}
      </nav>
      <div className="hidden border-t border-line p-2.5 lg:block">
        <Tip label={collapsed ? t("nav.expand") : t("nav.collapse")} side={side}>
          <IconButton label={collapsed ? t("nav.expand") : t("nav.collapse")} onClick={() => set({ sidebarCollapsed: !collapsed })} className={cn(collapsed && "mx-auto flex")}>
            {collapsed ? <PanelLeftOpen size={18} className="rtl:-scale-x-100" /> : <PanelLeftClose size={18} className="rtl:-scale-x-100" />}
          </IconButton>
        </Tip>
      </div>
    </aside>
  );
}

function MobileNav() {
  const t = useT();
  const [more, setMore] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => setMore(false), [pathname]);
  const primary = NAV.filter((n) => n.mobile);
  const rest = NAV.filter((n) => !n.mobile);
  const moreActive = rest.some((n) => pathname.startsWith(n.path));
  const item = "relative flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 pt-1.5 text-[11px] font-medium transition-colors";
  return (
    <>
      <nav aria-label={t("nav.primary")} className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-line bg-bg md:hidden">
        <ul className="flex h-16 items-stretch">
          {primary.map(({ path, key, icon: Icon }) => (
            <li key={path} className="flex flex-1">
              <NavLink to={path} end={path === "/"} className={({ isActive }) => cn(item, isActive ? "text-accent" : "text-ink-3")}>
                {({ isActive }) => (<>
                  {isActive ? <span aria-hidden className="absolute inset-x-5 top-0 h-[3px] rounded-b-full bg-accent" /> : null}
                  <Icon size={21} aria-hidden /><span className="max-w-full truncate px-1">{t(key)}</span>
                </>)}
              </NavLink>
            </li>
          ))}
          <li className="flex flex-1">
            <button className={cn(item, moreActive ? "text-accent" : "text-ink-3")} onClick={() => setMore(true)} aria-haspopup="dialog">
              {moreActive ? <span aria-hidden className="absolute inset-x-5 top-0 h-[3px] rounded-b-full bg-accent" /> : null}
              <Ellipsis size={21} aria-hidden /><span>{t("nav.more")}</span>
            </button>
          </li>
        </ul>
      </nav>
      <Modal open={more} onOpenChange={setMore} title={t("nav.more")} sheet closeLabel={t("common.close")}>
        <ul className="-mx-2 space-y-0.5">
          {rest.map(({ path, key, icon: Icon }) => (
            <li key={path}>
              <NavLink to={path} className={({ isActive }) => cn("flex h-12 items-center gap-3 rounded-lg px-3 text-[15px] font-medium", isActive ? "bg-accent-soft text-accent" : "text-ink hover:bg-sunken")}>
                <Icon size={20} aria-hidden />{t(key)}
              </NavLink>
            </li>
          ))}
        </ul>
      </Modal>
    </>
  );
}

function PageSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading page">
      <div className="space-y-3"><Skeleton className="h-9 w-64" /><Skeleton className="h-4 w-96 max-w-full" /></div>
      <Skeleton className="h-64 w-full rounded-xl" />
      <div className="grid gap-4 sm:grid-cols-2"><Skeleton className="h-32 rounded-xl" /><Skeleton className="h-32 rounded-xl" /></div>
    </div>
  );
}

export function AppShell() {
  const t = useT();
  const { pathname } = useLocation();
  const { needRefresh, apply } = usePwa();
  return (
    <div className="flex min-h-dvh">
      <a href="#main" className="sr-only z-[100] rounded-lg bg-ink px-3 py-2 text-bg focus:not-sr-only focus:fixed focus:start-3 focus:top-3">{t("app.skip")}</a>
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="safe-top sticky top-0 z-30 border-b border-line bg-bg">
          <div className="flex h-14 items-center gap-3 px-4 sm:px-6 lg:px-10">
            <div className="flex items-center gap-2.5 md:hidden"><LogoMark size={26} /><Wordmark /></div>
            <div className="ms-auto flex items-center gap-2">
              <EngineBadge /><ConnectionBadge /><ThemeToggle />
            </div>
          </div>
        </header>
        <main id="main" tabIndex={-1} className="flex-1 px-4 pb-[calc(5.5rem+env(safe-area-inset-bottom))] pt-6 outline-none sm:px-6 md:pb-12 lg:px-10 lg:pt-9">
          <div className="mx-auto w-full max-w-[1120px]">
            {needRefresh ? (
              <div className="mb-5"><Notice tone="neutral" icon={<RefreshCw size={17} />} title={`A new version of ${brand.name} is ready`}
                action={<Button size="sm" variant="primary" onClick={apply}>Reload to update</Button>}>Your text and downloaded models are kept.</Notice></div>
            ) : null}
            <ErrorBoundary resetKey={pathname}>
              <Suspense fallback={<PageSkeleton />}><Outlet /></Suspense>
            </ErrorBoundary>
          </div>
        </main>
      </div>
      <MobileNav />
    </div>
  );
}
