"""Pause/resume/cancel against the REAL mirror (dev server exposes window.__studio). Usage: python3 spikes/verify-resume.py [dev-url]"""
import json, sys, re
from playwright.sync_api import sync_playwright
DEV = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:4175"
cat = json.load(open("public/catalog.json")); entry = next(m for m in cat["models"] if m["from"] == "ru" and m["to"] == "en")
with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox"]); ctx = b.new_context(); pg = ctx.new_page(); seen = []
    ctx.on("request", lambda r: seen.append((r.url, r.headers.get("range"))) if "raw.githubusercontent.com" in r.url else None)
    pg.goto(DEV + "/models"); pg.wait_for_timeout(12000); pg.goto(DEV + "/models"); pg.wait_for_function("window.__studio", timeout=30000); pg.wait_for_load_state("networkidle"); pg.wait_for_timeout(3000)
    # A) the connection drops after ~40% (simulated with a truncated response from the REAL host) -> partial file kept -> retry resumes with Range
    state = {"n": 0}
    def flaky(route):
        req = route.request
        if req.headers.get("range") or state["n"] >= 1 or not req.url.endswith(".bin.gz") or "model." not in req.url: return route.continue_()
        state["n"] += 1
        full = route.fetch().body()
        route.fulfill(status=200, headers={"access-control-allow-origin": "*", "content-type": "application/octet-stream"}, body=full[: int(len(full) * 0.4)])
    ctx.route("**/raw.githubusercontent.com/**", flaky)
    r1 = pg.evaluate("(e) => window.__studio.modelManager.install(e)", entry)
    st = pg.evaluate("(id) => window.__studio.db.models.get(id).then(m => m && m.status)", entry["id"])
    part = pg.evaluate("""async (id) => { const r = await navigator.storage.getDirectory(); const d = await (await r.getDirectoryHandle('models')).getDirectoryHandle(id); const o = {}; for await (const [k, h] of d.entries()) o[k] = (await h.getFile()).size; return o }""", entry["id"])
    print("after drop:", json.dumps(r1)[:90], "| status:", st, "| partial files:", part)
    r2 = pg.evaluate("(e) => window.__studio.modelManager.install(e)", entry)
    st2 = pg.evaluate("(id) => window.__studio.db.models.get(id).then(m => m.status)", entry["id"])
    ranges = [r for _, r in seen if r]
    print("retry:", r2, "| status:", st2, "| Range headers:", ranges[:3])
    a_ok = st == "failed" and any(k.endswith(".gz") for k in part) and r2 == {"ok": True} and st2 == "installed" and any(re.match(r"bytes=[1-9]\d*-", r) for r in ranges)
    # B) pause while the request is pending, then resume
    pg.evaluate("(id) => window.__studio.modelManager.remove(id)", entry["id"])
    gate = {"hit": False}
    def slow(route):
        if "model." in route.request.url and not gate["hit"]: gate["hit"] = True; pg.wait_for_timeout(1500)
        route.continue_()
    ctx.unroute("**/raw.githubusercontent.com/**"); ctx.route("**/raw.githubusercontent.com/**", slow)
    pg.evaluate("(e) => { window.__p1 = window.__studio.modelManager.install(e) }", entry); pg.wait_for_timeout(700)
    pg.evaluate("(e) => window.__studio.modelManager.pause(e)", entry)
    r3 = pg.evaluate("() => window.__p1"); st3 = pg.evaluate("(id) => window.__studio.db.models.get(id).then(m => m && m.status)", entry["id"])
    print("pause:", json.dumps(r3), "| status:", st3)
    r4 = pg.evaluate("(e) => window.__studio.modelManager.install(e)", entry); st4 = pg.evaluate("(id) => window.__studio.db.models.get(id).then(m => m.status)", entry["id"])
    print("resume after pause:", r4, "| status:", st4)
    res_ok = a_ok and r3.get("paused") and st3 == "paused" and r4 == {"ok": True} and st4 == "installed"
    # cancel path
    e2 = next(m for m in cat["models"] if m["from"] == "tr" and m["to"] == "en")
    pg.evaluate("(e) => { window.__p2 = window.__studio.modelManager.install(e) }", e2); pg.wait_for_timeout(300)
    pg.evaluate("(e) => window.__studio.modelManager.cancel(e)", e2); pg.wait_for_timeout(800)
    gone = pg.evaluate("(id) => window.__studio.db.models.get(id).then(m => !m)", e2["id"])
    left = pg.evaluate("""async (id) => { const r = await navigator.storage.getDirectory(); const m = await r.getDirectoryHandle('models'); try { await m.getDirectoryHandle(id); return true } catch { return false } }""", e2["id"])
    print("cancel: record removed =", gone, "| files left on disk =", left)
    print("RESULT resume:", "PASS" if res_ok else "FAIL", "| cancel:", "PASS" if gone and not left else "FAIL")
    b.close()
