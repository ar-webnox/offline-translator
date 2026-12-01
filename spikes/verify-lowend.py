"""EMULATED low-end Android profile (Pixel 7 viewport/touch + 6x CPU throttling on the page). This is an emulation in desktop
Chromium, NOT a real phone: it shows main-thread responsiveness under a slow CPU, nothing about real-device memory."""
import re, sys, json
from playwright.sync_api import sync_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:4173"; R = []
def ok(n, c, x=""): R.append(bool(c)); print(("✅" if c else "❌"), n, str(x)[:150], flush=True)
with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox"]); ctx = b.new_context(**p.devices["Pixel 7"]); pg = ctx.new_page()
    errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
    cdp = ctx.new_cdp_session(pg); cdp.send("Emulation.setCPUThrottlingRate", {"rate": 6})
    pg.goto(BASE + "/models?tab=available"); pg.wait_for_load_state("networkidle")
    c = pg.locator('article[aria-label="English to Spanish"]'); c.get_by_role("button", name=re.compile("^Download")).click(); c.get_by_text("Installed", exact=True).wait_for(timeout=180000)
    ok("[emulated phone, 6x slower CPU] model downloads and installs", True)
    pg.goto(BASE + "/translate"); pg.wait_for_load_state("networkidle")
    pg.locator("button[data-picker='to']").click(); pg.get_by_placeholder("Search languages").fill("Spanish"); pg.get_by_role("option", name=re.compile("^Spanish")).first.click()
    pg.locator("button[data-picker='from']").click(); pg.get_by_placeholder("Search languages").fill("English"); pg.get_by_role("option", name=re.compile("^English")).first.click()
    pg.locator("#source-text").fill("\n".join(["The weather is beautiful today, so we are going to the park with our friends and family."] * 100)); pg.wait_for_timeout(800)
    pg.evaluate("window.__g = []; (function(){ let l = performance.now(); (function f(){ const n = performance.now(); window.__g.push(n - l); l = n; requestAnimationFrame(f) })() })()")
    pg.get_by_role("button", name="Translate").click(); pg.locator("p[lang='es']").wait_for(timeout=300000)
    g = pg.evaluate("Math.max(...window.__g)"); out = pg.locator("p[lang='es']").inner_text()
    ok("translation of 100 paragraphs completes under CPU throttling", out.count("\n") == 99 and "parque" in out)
    ok("main thread never froze for more than 700 ms during the job", g < 700, f"max frame gap {g:.0f} ms")
    ok("no page errors", not errs, errs[:1]); b.close()
print(f"\n{sum(R)}/{len(R)} checks passed"); sys.exit(0 if all(R) else 1)
