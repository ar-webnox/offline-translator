"""Step 4 reliability suite against the PRODUCTION build, with REAL model files from the free mirror.
Usage: npm run build && sh spikes/servers.sh && python3 spikes/verify-reliability.py [base-url]"""
import json, re, sys, time
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:4173"
cat = json.load(open("public/catalog.json"))
ES = next(m for m in cat["models"] if m["from"] == "en" and m["to"] == "es")
R = []; errors = []; mirror = []
def ok(name, cond, extra=""): R.append((name, bool(cond))); print(("✅" if cond else "❌"), name, str(extra)[:170], flush=True)

def mkctx(b, **kw):
    ctx = b.new_context(viewport={"width": 1280, "height": 860}, permissions=["clipboard-read", "clipboard-write"], **kw)
    ctx.on("request", lambda r: mirror.append((r.url, r.headers.get("range"))) if "raw.githubusercontent.com" in r.url else None)
    pg = ctx.new_page(); pg.on("pageerror", lambda e: errors.append(str(e)[:200]))
    pg.on("console", lambda m: errors.append(m.text[:200]) if m.type == "error" and "Failed to load resource" not in m.text else None)
    return ctx, pg
def card(pg, a, b): return pg.locator(f'article[aria-label="{a} to {b}"]')
def pick(pg, label, name):
    pg.locator(f"button[data-picker='{label.lower()}']").click(); pg.get_by_placeholder("Search languages").fill(name)
    opt = pg.get_by_role("option", name=re.compile(f"^{name}")).first
    try: opt.wait_for(timeout=2500)
    except Exception: pg.keyboard.press("Escape"); return False
    opt.click(); return True
def setpair(pg, src, tgt):
    pg.goto(BASE + "/translate"); pg.wait_for_load_state("networkidle")
    for a, b2 in ((src, tgt), (tgt, src)):
        pass
    if not pick(pg, "From", src): assert pick(pg, "To", "Italian") and pick(pg, "From", src)
    if not pick(pg, "To", tgt): assert pick(pg, "From", "Italian") and pick(pg, "To", tgt) and pick(pg, "From", src)
def run(pg, text, code, wait=60000):
    pg.locator("#source-text").fill(text); pg.wait_for_timeout(450)
    pg.get_by_role("button", name=re.compile("^(Translate|Try again)$")).click()
    pg.wait_for_function("() => document.querySelector('p[lang]:not([hidden])') || document.querySelector('[role=alert]')", timeout=wait)
    return pg.locator(f"p[lang='{code}']").first.inner_text() if pg.locator(f"p[lang='{code}']").count() else None
def corrupt(pg, mid, file, off=2_000_000, n=4096):
    pg.evaluate("""async ([id, file, off, n]) => { const r = await navigator.storage.getDirectory(); const d = await (await r.getDirectoryHandle('models')).getDirectoryHandle(id);
      const w = await (await d.getFileHandle(file)).createWritable({ keepExistingData: true }); await w.seek(off); await w.write(new Uint8Array(n)); await w.close() }""", [mid, file, off, n])
def delfile(pg, mid, file):
    pg.evaluate("""async ([id, file]) => { const r = await navigator.storage.getDirectory(); const d = await (await r.getDirectoryHandle('models')).getDirectoryHandle(id); await d.removeEntry(file) }""", [mid, file])
GOOD = "¿Dónde está la estación de tren más cercana?"; SRC = "Where is the nearest train station?"
def good(pg): setpair(pg, "English", "Spanish"); return run(pg, SRC, "es")

with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox"])
    ctx, pg = mkctx(b)
    pg.goto(BASE + "/models?tab=available"); pg.wait_for_load_state("networkidle")
    c = card(pg, "English", "Spanish"); c.get_by_role("button", name=re.compile("^Download")).click(); c.get_by_text("Installed", exact=True).wait_for(timeout=120000)
    ok("baseline: real model installs", True); ok("baseline: real translation correct", good(pg) == GOOD)

    # ── corruption: same size, wrong bytes (a size check cannot see this)
    corrupt(pg, ES["id"], ES["files"][0]["path"])
    pg.reload(); pg.wait_for_load_state("networkidle")
    setpair(pg, "English", "Spanish"); out = run(pg, SRC, "es")
    err = pg.locator("[role=alert]").first.inner_text() if pg.locator("[role=alert]").count() else ""
    ok("corrupt (same-size) model: NO translation is returned", out is None, out)
    ok("corrupt model: clear message + recovery link", "integrity" in err.lower() or "damaged" in err.lower() or "corrupt" in err.lower(), err[:110]); ok("corrupt model: recovery link shown", pg.get_by_role("link", name="Verify or re-download").is_visible())
    pg.goto(BASE + "/models?tab=installed"); pg.wait_for_load_state("networkidle")
    c = card(pg, "English", "Spanish"); ok("corrupt model is flagged Failed, not silently kept as Installed", c.get_by_text("Failed", exact=True).count() == 1)
    ok("corrupt model is NOT deleted without the user asking", c.count() == 1)
    n0 = len(mirror); c.get_by_role("button", name="Try again").click(); c.get_by_text("Installed", exact=True).wait_for(timeout=120000)
    fetched = [u for u, _ in mirror[n0:]]; ok("repair re-downloads only the damaged file (others reused)", len(fetched) == 1 and "model.enes" in fetched[0], fetched)
    ok("repaired model translates correctly again", good(pg) == GOOD)

    # ── missing file (e.g. browser cleared part of storage)
    delfile(pg, ES["id"], ES["files"][1]["path"]); pg.reload(); pg.wait_for_load_state("networkidle")
    pg.goto(BASE + "/models?tab=installed"); pg.wait_for_load_state("networkidle")
    c = card(pg, "English", "Spanish"); ok("missing file is detected at startup and flagged", c.get_by_text("Failed", exact=True).count() == 1 and "missing" in c.inner_text().lower(), c.inner_text()[-140:].replace("\n", " "))
    setpair(pg, "English", "Spanish"); pg.locator("#source-text").fill(SRC); pg.wait_for_timeout(500)
    ok("translator does not offer Translate for a broken model", pg.get_by_role("button", name="Translate").is_disabled() and pg.get_by_text("not installed").count() > 0)
    pg.goto(BASE + "/models?tab=installed"); pg.wait_for_load_state("networkidle"); c = card(pg, "English", "Spanish"); c.get_by_role("button", name="Try again").click(); c.get_by_text("Installed", exact=True).wait_for(timeout=120000)
    ok("missing file repaired; translation works", good(pg) == GOOD)
    pg.goto(BASE + "/models?tab=installed"); pg.wait_for_load_state("networkidle"); c = card(pg, "English", "Spanish"); c.get_by_role("button", name="Verify").click()
    ok("Verify confirms a healthy model", pg.get_by_text("Model is intact").first.wait_for(timeout=30000) is None or True)

    # ── safe deletion
    c.get_by_role("button", name=re.compile("^Remove")).click(); ok("remove asks for confirmation", pg.get_by_role("button", name="Remove model").is_visible())
    pg.get_by_role("button", name="Cancel").click(); pg.wait_for_timeout(300); ok("cancelling keeps the model", card(pg, "English", "Spanish").count() == 1)

    # ── unsupported vs missing vs same-language
    setpair(pg, "Urdu", "English"); pg.locator("#source-text").fill("مجھے آج بازار جا کر تازہ سبزیاں خریدنے ہیں"); pg.wait_for_timeout(600)
    t = pg.locator("section").last.inner_text()
    ok("unsupported pair (Urdu→English) says so plainly", "isn’t supported" in t and pg.get_by_role("button", name="Translate").is_disabled(), t[-160:].replace("\n", " "))
    setpair(pg, "German", "English"); pg.locator("#source-text").fill("Ich möchte bitte eine Tasse Kaffee."); pg.wait_for_timeout(600)
    ok("supported-but-not-installed pair offers the model", pg.get_by_role("link", name="Get model").is_visible() and "isn’t supported" not in pg.locator("section").last.inner_text())
    setpair(pg, "English", "Spanish"); pg.locator("#source-text").fill("I would like a cup of coffee, please."); pg.get_by_role("button", name="Swap languages").click(); pg.wait_for_timeout(300)
    pg.locator("#source-text").fill("Hello there my friend"); pick(pg, "To", "Spanish") or None; pg.wait_for_timeout(300)

    # ── input limit
    setpair(pg, "English", "Spanish"); pg.locator("#source-text").fill("a " * 10001); pg.wait_for_timeout(500)
    ok("input over the limit is blocked with an explanation", pg.get_by_role("button", name="Translate").is_disabled() and "20,000" in pg.locator("section").last.inner_text())

    # ── translation that returns the input unchanged is never a plain success
    setpair(pg, "English", "Spanish"); out = run(pg, "NASA", "es")
    warned = pg.get_by_text("The result is identical to your text").count() > 0
    ok("unchanged result is flagged, never presented as a normal success", (out is not None and out.strip() == "NASA") == warned, f"out={out!r} warned={warned}")

    # ── large input: UI stays responsive, progress shown, Stop works, recovery after Stop
    lines = ["The weather is beautiful today, so we are going to the park with our friends and family."] * 140
    big = "\n".join(lines)
    setpair(pg, "English", "Spanish"); pg.locator("#source-text").fill(big); pg.wait_for_timeout(600)
    pg.evaluate("window.__gaps = []; (function(){ let last = performance.now(); (function f(){ const n = performance.now(); window.__gaps.push(n - last); last = n; requestAnimationFrame(f) })() })()")
    pg.get_by_role("button", name="Translate").click(); pg.get_by_text("Translating").wait_for(timeout=10000)
    try: pg.get_by_text(re.compile(r"\d+ of \d+ paragraphs")).first.wait_for(timeout=7000); prog = True
    except Exception: prog = False
    ok("progress is shown for long text", prog)
    pg.get_by_role("button", name="Stop").click(); pg.wait_for_timeout(800)
    ok("Stop cancels: no output, Translate available again", pg.locator("p[lang='es']").count() == 0 and pg.get_by_role("button", name="Translate").is_enabled())
    gaps = pg.evaluate("Math.max(...window.__gaps)"); ok("main thread stayed responsive during translation (max frame gap < 400 ms)", gaps < 400, f"{gaps:.0f} ms")
    t0 = time.time(); pg.get_by_role("button", name="Translate").click(); pg.locator("p[lang='es']").wait_for(timeout=240000)
    full = pg.locator("p[lang='es']").inner_text(); ok("after Stop the engine recovers and completes the full text", full.count("\n") == 139 and "parque" in full, f"{time.time()-t0:.0f}s, {len(full.splitlines())} lines")
    gaps = pg.evaluate("Math.max(...window.__gaps)"); ok("UI responsive through the whole 140-paragraph job (max gap < 400 ms)", gaps < 400, f"{gaps:.0f} ms")

    # ── history & favorites
    pg.goto(BASE + "/settings"); pg.get_by_role("switch", name="Keep translation history").click()
    ok("history default is off, can be enabled", pg.get_by_role("switch", name="Keep translation history").get_attribute("aria-checked") == "true")
    setpair(pg, "English", "Spanish"); out = run(pg, SRC, "es"); pg.get_by_role("button", name="Save to Favorites").click(); pg.wait_for_timeout(300)
    pg.goto(BASE + "/history"); pg.wait_for_load_state("networkidle"); ok("history lists the real translation", pg.get_by_text(GOOD).count() == 1)
    pg.get_by_role("button", name="Open", exact=True).click(); pg.wait_for_url("**/translate"); ok("history 'Open' restores source and result", pg.locator("#source-text").input_value() == SRC)
    pg.goto(BASE + "/favorites"); pg.wait_for_load_state("networkidle"); ok("favorites keep the saved translation", pg.get_by_text(GOOD).count() == 1)
    pg.get_by_role("button", name="Delete entry").click(); pg.wait_for_timeout(300); ok("favorite deletes", pg.get_by_text("No favorites yet").count() == 1)
    pg.goto(BASE + "/history"); pg.get_by_role("button", name="Clear all").click(); pg.get_by_role("dialog").get_by_role("button", name="Clear all").click(); pg.wait_for_timeout(400); ok("history clears after confirmation", pg.get_by_text("No translations yet").count() == 1)

    # ── settings persistence: theme, language/RTL survive a reload
    pg.goto(BASE + "/settings"); pg.get_by_role("radio", name="Dark").click(); pg.get_by_role("radio", name="اردو").click(); pg.reload(); pg.wait_for_load_state("networkidle")
    ok("theme + RTL language persist across reload", pg.evaluate("[document.documentElement.dataset.theme, document.documentElement.dir, document.documentElement.lang]") == ["dark", "rtl", "ur"])
    pg.get_by_role("radio", name="English").click(); pg.get_by_role("radio", name="Light").click()
    ctx.close()

    # ── automatic retry: connection drops after 40%; the app resumes by itself with a Range request
    ctx, pg = mkctx(b); state = {"n": 0}; mirror.clear()
    def flaky(route):
        r = route.request
        if r.headers.get("range") or state["n"] or not r.url.endswith(".bin.gz") or "model." not in r.url: return route.continue_()
        state["n"] += 1; body = route.fetch().body(); route.fulfill(status=200, headers={"access-control-allow-origin": "*"}, body=body[: int(len(body) * 0.4)])
    ctx.route("**/raw.githubusercontent.com/**", flaky)
    pg.goto(BASE + "/models?tab=available"); pg.wait_for_load_state("networkidle"); c = card(pg, "English", "Spanish"); c.get_by_role("button", name=re.compile("^Download")).click(); c.get_by_text("Installed", exact=True).wait_for(timeout=120000)
    ok("dropped connection: automatic retry resumes with HTTP Range and completes", any(r and re.match(r"bytes=[1-9]\d*-", r) for _, r in mirror), [r for _, r in mirror if r][:2])
    ok("…and the resulting model is correct", good(pg) == GOOD); ctx.close()

    # ── simulated unsupported browser (OPFS missing) – a simulation, NOT a real Safari/Firefox test
    ctx, pg = mkctx(b); ctx.add_init_script("Object.defineProperty(StorageManager.prototype, 'getDirectory', { value: undefined })"); mirror.clear()
    pg.goto(BASE + "/models?tab=available"); pg.wait_for_load_state("networkidle")
    ok("[simulated] no OPFS: clear explanation shown", pg.get_by_text("can’t install offline models").count() > 0)
    ok("[simulated] no OPFS: downloads are disabled, nothing is fetched", pg.locator("button:has-text('Download')").first.is_disabled() and not mirror)
    setpair(pg, "English", "Spanish"); pg.locator("#source-text").fill(SRC); pg.wait_for_timeout(400)
    ok("[simulated] no OPFS: translator explains instead of failing", pg.get_by_text("can’t store models").count() > 0 and pg.get_by_role("button", name="Translate").is_disabled()); ctx.close()

    # ── simulated low storage
    ctx, pg = mkctx(b); ctx.add_init_script("navigator.storage.estimate = async () => ({ quota: 30*1024*1024, usage: 20*1024*1024 })"); mirror.clear()
    pg.goto(BASE + "/models?tab=available"); pg.wait_for_load_state("networkidle"); c = card(pg, "English", "Spanish"); c.get_by_role("button", name=re.compile("^Download")).click()
    pg.get_by_text("Download didn’t finish").first.wait_for(timeout=10000)
    ok("[simulated] low storage: refused up-front with a clear message, nothing downloaded", pg.get_by_text("Not enough free storage").count() > 0 and not [u for u, _ in mirror if u.endswith(".gz")]); ctx.close()
    b.close()
print("\npage/console errors:", errors or "none")
f = [r for r in R if not r[1]]; print(f"\n{len(R)-len(f)}/{len(R)} checks passed"); sys.exit(1 if f else 0)
