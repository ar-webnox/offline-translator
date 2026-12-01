"""Step 3 offline verification (the 8-step workflow) against the PRODUCTION build.
Real model files are downloaded from the free GitHub mirror referenced by public/catalog.json.
Usage: npm run build && sh spikes/servers.sh && python3 spikes/verify-offline.py [base-url]"""
import json, re, sys, tempfile, shutil, os
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:4173"
HOST = urlparse(BASE).netloc
profile = tempfile.mkdtemp(prefix="studio-profile-")
R = []; reqs = []; phase = ["boot"]; errors = []
def ok(name, cond, extra=""): R.append((name, bool(cond), extra)); print(("✅" if cond else "❌"), name, extra, flush=True)
def hosts(since): return sorted({urlparse(u).netloc for ph, u, _ in reqs if ph in since})

def ensure_real_files():
    """Files for the manual-import test: fetched once from the catalog's own URLs (so it also runs on your machine)."""
    import gzip, urllib.request
    os.makedirs("/tmp/real", exist_ok=True)
    m = next(x for x in json.load(open("public/catalog.json"))["models"] if x["from"] == "en" and x["to"] == "es")
    for f in m["files"]:
        gz, raw = f"/tmp/real/{f['path']}.gz", f"/tmp/real/{f['path']}"
        if not os.path.exists(gz): open(gz, "wb").write(urllib.request.urlopen(f["url"]).read())
        if not os.path.exists(raw): open(raw, "wb").write(gzip.decompress(open(gz, "rb").read()))
ensure_real_files()

def launch(p, offline=False):
    ctx = p.chromium.launch_persistent_context(profile, args=["--no-sandbox"], viewport={"width": 1280, "height": 860}, permissions=["clipboard-read", "clipboard-write"])
    ctx.on("request", lambda r: reqs.append((phase[0], r.url, r.method)))
    pg = ctx.pages[0] if ctx.pages else ctx.new_page()
    pg.on("pageerror", lambda e: errors.append(str(e)[:200]))
    pg.on("console", lambda m: errors.append(m.text[:200]) if m.type == "error" and "ERR_INTERNET_DISCONNECTED" not in m.text else None)
    if offline: ctx.set_offline(True)
    return ctx, pg

def card(pg, a, b): return pg.locator(f'article[aria-label="{a} to {b}"]')
def install(pg, a, b):
    c = card(pg, a, b); c.get_by_role("button", name=re.compile("^Download")).click()
    c.get_by_text("Installed", exact=True).wait_for(timeout=120000)
def pick(pg, label, name):
    pg.locator(f"button[data-picker='{label.lower()}']").click(); pg.get_by_placeholder("Search languages").fill(name)
    opt = pg.get_by_role("option", name=re.compile(f"^{name}")).first
    try: opt.wait_for(timeout=2500)
    except Exception: return False            # the other side already uses this language (pickers hide it)
    opt.click(); return True
def translate(pg, src, tgt, text):
    pg.goto(BASE + "/translate"); pg.wait_for_load_state("networkidle")
    if not pick(pg, "From", src):
        pg.keyboard.press("Escape"); assert pick(pg, "To", "Italian"); assert pick(pg, "From", src)
    if not pick(pg, "To", tgt):
        pg.keyboard.press("Escape"); assert pick(pg, "From", "Italian"); assert pick(pg, "To", tgt); assert pick(pg, "From", src)
    code = {"English": "en", "Spanish": "es", "French": "fr"}[tgt]
    pg.locator("#source-text").fill(text); pg.wait_for_timeout(400)
    pg.get_by_role("button", name="Translate").click()
    pg.locator(f"p[lang='{code}']").wait_for(timeout=60000)
    return pg.locator(f"p[lang='{code}']").inner_text()

with sync_playwright() as p:
    # ───── Steps 1-3: open the app, download real models, verify + install
    phase[0] = "session1-online"
    ctx, pg = launch(p)
    pg.goto(BASE + "/models?tab=available"); pg.wait_for_load_state("networkidle")
    ok("1 app opens; catalog lists real models", pg.locator("article").count() >= 30, f"{pg.locator('article').count()} cards")
    ok("1 SW registers", (pg.wait_for_function("navigator.serviceWorker.getRegistration().then(r => !!(r && r.active))", timeout=20000) is not None))
    for a, b in (("English", "Spanish"), ("Spanish", "English"), ("English", "French")):
        phase[0] = f"download-{a}-{b}"; install(pg, a, b)
    phase[0] = "session1-online"
    cat = json.load(open("public/catalog.json"))
    want = {m["id"].split("-2")[0]: m for m in cat["models"]}
    st = pg.evaluate("""async () => { const r = await navigator.storage.getDirectory(); const out = {}; const models = await r.getDirectoryHandle('models');
        for await (const [name, h] of models.entries()) { out[name] = {}; for await (const [fn, fh] of h.entries()) out[name][fn] = (await fh.getFile()).size } return out }""")
    exact = all(set(files.values()) and all(files.get(f["path"]) == f["bytes"] for f in next(m for m in cat["models"] if m["id"] == mid)["files"]) and not any(k.endswith(".gz") for k in files) for mid, files in st.items())
    ok("3 OPFS holds exactly the verified, unpacked files (no leftover .gz)", exact and len(st) == 3, json.dumps({k.split('-2')[0]: sum(v.values()) for k, v in st.items()}))
    db = pg.evaluate("indexedDB.databases().then(d => d.map(x => x.name))"); ok("3 IndexedDB metadata present", "studio-db" in db)
    pg.screenshot(path="shots/s3-models-installed.png")
    pg.goto(BASE + "/models?tab=storage"); pg.wait_for_load_state("networkidle"); pg.wait_for_timeout(500); pg.screenshot(path="shots/s3-storage.png")
    dl_hosts = hosts({"download-English-Spanish", "download-Spanish-English", "download-English-French"})
    ok("downloads came only from the app host and the free GitHub mirror", set(dl_hosts) <= {HOST, "raw.githubusercontent.com"}, ",".join(dl_hosts))
    ctx.close()                                           # ───── Step 4: close the browser completely

    # ───── Steps 4-6: reopen (same profile), disconnect, translate real text
    phase[0] = "session2-reopen"
    ctx, pg = launch(p, offline=False)
    pg.goto(BASE + "/models"); pg.wait_for_load_state("networkidle")
    ok("4 models survive browser restart", pg.locator("article").count() == 3, f"{pg.locator('article').count()} installed")
    ctx.set_offline(True); phase[0] = "session2-offline"            # Step 5: disconnect
    pg.goto(BASE + "/"); pg.wait_for_load_state("domcontentloaded"); pg.wait_for_timeout(800)
    ok("5 offline: app shell loads", pg.locator("main h1").first.is_visible() and pg.locator("text=Offline").count() > 0)
    out1 = translate(pg, "English", "Spanish", "Where is the nearest train station?")
    ok("6 offline en→es translates real text", out1 == "¿Dónde está la estación de tren más cercana?", out1); pg.screenshot(path="shots/s3-translate-offline.png")
    out2 = translate(pg, "Spanish", "English", "¿Dónde está la estación de tren más cercana?")
    ok("6 offline es→en translates real text", "train station" in out2.lower(), out2)
    out3 = translate(pg, "Spanish", "French", "Me gustaría tomar un café, por favor.")
    ok("6 offline es→fr works by pivoting through English", "café" in out3.lower() and "plaît" in out3.lower(), out3)
    ok("6 pivot is labelled", pg.get_by_text("via English").count() > 0)
    out4 = translate(pg, "English", "Spanish", "The weather is beautiful today, so we are going to the park.\nI would like a cup of coffee, please.")
    ok("6 multi-paragraph text keeps its line structure", out4.count("\n") == 1, repr(out4))
    # Step 7: no online translation API / no network at all during translation
    off = [(ph, u) for ph, u, _ in reqs if ph == "session2-offline"]
    external = [u for _, u in off if urlparse(u).netloc != HOST]
    ok("7 no external request while offline/translating", not external, ",".join(external[:3]))
    ok("7 only same-origin engine/app files were requested offline", all(urlparse(u).netloc == HOST for _, u in off), f"{len(off)} local requests")
    # Step 8: model reuse, no repeat downloads
    mirror = [u for ph, u, _ in reqs if ph.startswith("session2") and "raw.githubusercontent.com" in u]
    ok("8 installed models reused: zero model downloads after restart", not mirror, f"{len(mirror)} mirror requests")
    # Import (manual) offline, verified against the catalog hashes
    phase[0] = "import"
    pg.goto(BASE + "/models"); pg.wait_for_load_state("networkidle")
    pg.locator('article[aria-label="English to Spanish"]').get_by_role("button", name=re.compile("Remove")).click()
    pg.get_by_role("button", name="Remove model").click(); pg.wait_for_timeout(600)
    ok("remove: model deleted from OPFS and list", pg.locator("article").count() == 2)
    shutil.copy("/tmp/real/model.enes.intgemm.alphas.bin.gz", "/tmp/real/imp-model.gz")
    pg.get_by_role("button", name="Import from files").first.click()
    bad = ["/tmp/real/lex.50.50.enes.s2t.bin", "/tmp/real/vocab.enes.spm", "/tmp/real/lex.50.50.enes.s2t.bin"]
    pg.set_input_files("input[aria-label='Choose model files']", ["/tmp/real/lex.50.50.enes.s2t.bin", "/tmp/real/vocab.enes.spm", "/tmp/real/model.enes.intgemm.alphas.bin.gz"][:2] + ["/tmp/real/vocab.enes.spm"])
    pg.get_by_text("Import failed").wait_for(timeout=15000)
    ok("import rejects a missing/incorrect file set", True, pg.locator("[role=alert]").first.inner_text().replace("\n", " ")[:120])
    pg.set_input_files("input[aria-label='Choose model files']", ["/tmp/real/model.enes.intgemm.alphas.bin.gz", "/tmp/real/lex.50.50.enes.s2t.bin", "/tmp/real/vocab.enes.spm"])
    pg.get_by_text("Model imported").wait_for(timeout=60000); pg.keyboard.press("Escape")
    out5 = translate(pg, "English", "Spanish", "Where is the nearest train station?")
    ok("import: imported model translates offline", out5 == "¿Dónde está la estación de tren más cercana?", out5)
    ctx.close()

    # ───── Integrity: a corrupted file must be rejected (tamper the catalog hash for one model)
    phase[0] = "tamper"
    ctx, pg = launch(p)
    bad_cat = json.loads(json.dumps(cat)); tgt = next(m for m in bad_cat["models"] if m["from"] == "en" and m["to"] == "sv"); tgt["files"][2]["sha256"] = "0" * 64
    ctx.route("**/catalog.json", lambda r: r.fulfill(status=200, content_type="application/json", body=json.dumps(bad_cat)))
    pg.goto(BASE + "/models?tab=available"); pg.wait_for_load_state("networkidle")
    c = card(pg, "English", "Swedish"); c.get_by_role("button", name=re.compile("^Download")).click()
    c.get_by_text("Failed", exact=True).wait_for(timeout=60000)
    ok("integrity: wrong checksum → install fails and is never usable", c.get_by_text("integrity check").count() > 0)
    left = pg.evaluate("""async () => { const r = await navigator.storage.getDirectory(); const m = await r.getDirectoryHandle('models'); const d = await m.getDirectoryHandle(Array.from({length:0}).length ? '' : (await (async()=>{ for await (const k of m.keys()) if (k.includes('-en-sv-')) return k })())); let n = []; for await (const [k, h] of d.entries()) n.push(k + ':' + (await h.getFile()).size); return n }""")
    ok("integrity: bad file removed from disk", not any(x.startswith("vocab.ensv.spm:") for x in left), ",".join(left))
    ctx.close()
shutil.rmtree(profile, ignore_errors=True)
print("\nconsole/page errors:", errors or "none")
fails = [r for r in R if not r[1]]
print(f"\n{len(R)-len(fails)}/{len(R)} checks passed"); sys.exit(1 if fails else 0)
