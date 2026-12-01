"""PWA: service worker registration, update prompt, update application, offline after update, data preserved.
Rebuilds dist twice (the second with a different tagline) and restores the original build at the end."""
import subprocess, os, re, sys
from playwright.sync_api import sync_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:4173"; R = []
def ok(n, c, x=""): R.append(bool(c)); print(("✅" if c else "❌"), n, str(x)[:150], flush=True)
def build(tag=None):
    env = dict(os.environ); env.pop("VITE_APP_TAGLINE", None)
    if tag: env["VITE_APP_TAGLINE"] = tag
    subprocess.run(["npm", "run", "build"], env=env, capture_output=True, check=True)
with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox"]); ctx = b.new_context(viewport={"width": 1280, "height": 800}); pg = ctx.new_page()
    build(); pg.goto(BASE + "/"); pg.wait_for_load_state("networkidle")
    pg.wait_for_function("navigator.serviceWorker.getRegistration().then(r => !!(r && r.active))", timeout=20000)
    ok("service worker registers and activates", True); pg.reload(); pg.wait_for_load_state("networkidle")
    ok("page is controlled by the service worker after first reload", pg.evaluate("!!navigator.serviceWorker.controller"))
    desc0 = pg.evaluate("document.querySelector('meta[name=description]').content"); ok("no update banner on a current build", pg.get_by_text("is ready").count() == 0)
    # real data that must survive an update: a model installed through the UI
    pg.goto(BASE + "/models?tab=available"); pg.wait_for_load_state("networkidle")
    c = pg.locator('article[aria-label="Russian to English"]'); c.get_by_role("button", name=re.compile("^Download")).click(); c.get_by_text("Installed", exact=True).wait_for(timeout=120000)
    build("Updated build for the PWA update test")
    pg.evaluate("navigator.serviceWorker.getRegistration().then(r => r.update())")
    try: pg.get_by_text("is ready").first.wait_for(timeout=25000); banner = True
    except Exception: banner = False
    ok("a new build shows the update prompt (never auto-reloads mid-session)", banner)
    ok("the running page was NOT changed before the person accepted", pg.evaluate("document.querySelector('meta[name=description]').content") == desc0)
    pg.get_by_role("button", name="Reload to update").click(); pg.wait_for_load_state("networkidle"); pg.wait_for_timeout(1500)
    desc1 = pg.evaluate("document.querySelector('meta[name=description]').content")
    ok("accepting the prompt applies the new version", desc1 != desc0 and "Updated build" in desc1, desc1)
    pg.goto(BASE + "/models?tab=installed"); pg.wait_for_load_state("networkidle")
    ok("installed models survive the update", pg.locator('article[aria-label="Russian to English"]').get_by_text("Installed", exact=True).count() == 1)
    ctx.set_offline(True); pg.goto(BASE + "/translate"); pg.wait_for_load_state("domcontentloaded"); pg.wait_for_timeout(700)
    ok("the updated app loads offline", pg.locator("#source-text").count() == 1 and "Offline" in pg.locator("header").inner_text())
    b.close()
build()  # restore the normal build
print(f"\n{sum(R)}/{len(R)} checks passed"); sys.exit(0 if all(R) else 1)
