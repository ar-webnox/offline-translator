import { useState, type ReactNode } from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import { PageHeader, Section, Segmented, Switch } from "@/components/ui/primitives";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { useT } from "@/i18n";
import { LOCALES, type UiLocale } from "@/i18n/strings";
import { useSettings, type ThemeChoice } from "@/stores/settings";
import { db } from "@/db/db";
import { modelManager } from "@/models/manager";
import { toast } from "@/stores/toasts";
import { brand } from "@/config/brand";

function Row({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-3 border-b border-line px-5 py-4 last:border-b-0">
      <div className="min-w-0 flex-1 basis-64"><p className="text-sm font-medium">{title}</p>{description ? <p className="mt-0.5 text-[13px] leading-relaxed text-ink-3">{description}</p> : null}</div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

export default function Settings() {
  const t = useT();
  const s = useSettings();
  const [wipe, setWipe] = useState(false);
  return (
    <div className="max-w-3xl">
      <PageHeader title={t("settings.title")} />
      <div className="space-y-6">
        <Section title={t("settings.appearance")}>
          <Row title={t("settings.theme")} description="System follows your device setting.">
            <Segmented<ThemeChoice> label={t("settings.theme")} value={s.theme} onChange={(theme) => s.set({ theme })}
              options={[{ value: "light", label: t("theme.light"), icon: <Sun size={14} /> }, { value: "dark", label: t("theme.dark"), icon: <Moon size={14} /> }, { value: "system", label: t("theme.system"), icon: <Monitor size={14} /> }]} />
          </Row>
          <Row title={t("settings.language")} description="Switches the interface language and reading direction. Arabic and Urdu lay out right-to-left.">
            <Segmented<UiLocale> label={t("settings.language")} value={s.uiLocale} onChange={(uiLocale) => s.set({ uiLocale })} options={LOCALES.map((l) => ({ value: l.code, label: l.label }))} />
          </Row>
        </Section>
        <Section title="Privacy">
          <Row title="Keep translation history" description="Off by default. When on, translations are saved on this device only and can be cleared at any time.">
            <Switch checked={s.keepHistory} onCheckedChange={(v) => s.set({ keepHistory: v })} aria-label="Keep translation history" />
          </Row>
          <Row title="Erase all local data" description="Removes history, favorites, downloaded models and preferences from this device.">
            <Button variant="danger" onClick={() => setWipe(true)}>Erase data</Button>
          </Row>
        </Section>
        <Section title="Downloads">
          <Row title="Wi-Fi only" description="Skip model downloads on cellular connections. Browsers that don’t report the connection type ignore this.">
            <Switch checked={s.wifiOnlyDownloads} onCheckedChange={(v) => s.set({ wifiOnlyDownloads: v })} aria-label="Wi-Fi only downloads" />
          </Row>
        </Section>
        <Section title="About">
          <Row title={brand.name} description={brand.tagline}><span className="tabular text-sm text-ink-3">Version {brand.version}</span></Row>
          <Row title="Open-source licences" description="Translation engine: Bergamot / Marian (MPL-2.0). Translation models: Mozilla Firefox Translations (MPL-2.0), shown on each model card. Language detection: franc (MIT). Interface: React (MIT), Radix UI (MIT), Dexie (Apache-2.0), Lucide (ISC). Model files are downloaded from a free public GitHub mirror, not from this site."><span /></Row>
        </Section>
      </div>
      <Modal open={wipe} onOpenChange={setWipe} title="Erase all local data?" description="This deletes history, favorites, downloaded models and settings. It can’t be undone."
        footer={<><Button onClick={() => setWipe(false)}>Cancel</Button><Button variant="danger" onClick={async () => {
          await modelManager.removeAll(); await db.history.clear(); await db.favorites.clear(); localStorage.removeItem("studio.settings"); setWipe(false); toast.success("Local data erased"); setTimeout(() => location.reload(), 600);
        }}>Erase everything</Button></>} />
    </div>
  );
}
