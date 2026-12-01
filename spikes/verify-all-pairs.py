"""Real translation for EVERY catalog pair, through the app's own code path (Model Manager -> OPFS -> Bergamot Worker).
For each pair: install the real model from the mirror, translate a real sentence, check the result, remove the model.
Needs the dev server (exposes window.__studio):  npx vite --port 4175   then   python3 spikes/verify-all-pairs.py"""
import json, sys, re, time
from playwright.sync_api import sync_playwright
DEV = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:4175"
cat = json.load(open("public/catalog.json")); samples = json.load(open("src/lib/__fixtures__/samples.json"))
SCRIPT = {"ar": r"[\u0600-\u06FF]", "ru": r"[\u0400-\u04FF]", "uk": r"[\u0400-\u04FF]", "bg": r"[\u0400-\u04FF]", "el": r"[\u0370-\u03FF]"}
rows = []
with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox"]); pg = b.new_context().new_page()
    pg.goto(DEV + "/models"); pg.wait_for_timeout(12000); pg.goto(DEV + "/models"); pg.wait_for_function("window.__studio", timeout=60000); pg.wait_for_load_state("networkidle"); pg.wait_for_timeout(2500)
    det = pg.evaluate_handle("import('/src/lib/detect.ts')")
    for i, m in enumerate(cat["models"], 1):
        src, tgt = m["from"], m["to"]; row = {"pair": f"{src}->{tgt}", "mb": round(m["downloadBytes"] / 1e6, 1)}
        text = samples.get(src)
        if not text: row.update(ok=False, why="no sample sentence for source language"); rows.append(row); print(row, flush=True); continue
        t0 = time.time()
        try:
            r = pg.evaluate("(e) => window.__studio.modelManager.install(e)", m); row["install"] = r.get("ok")
            if not r.get("ok"): raise Exception("install: " + r.get("message", ""))
            t1 = time.time()
            res = pg.evaluate("([t, f, to]) => window.__studio.bergamotEngine.translate({ text: t, from: f, to }).then(r => r).catch(e => ({ error: e.kind + ': ' + e.message }))", [text, src, tgt])
            row["translate_s"] = round(time.time() - t1, 2); row["install_s"] = round(t1 - t0, 1)
            if "error" in res: raise Exception(res["error"])
            out = res["text"]; row["in"] = text; row["out"] = out
            d = pg.evaluate("([mod, t]) => mod.detectLanguage(t)", [det, out]) if False else pg.evaluate("async ([t]) => { const m = await import('/src/lib/detect.ts'); return m.detectLanguage(t) }", [out])
            checks = {"non_empty": bool(out.strip()), "changed": out.strip() != text.strip(), "not_flagged_unchanged": not res.get("unchanged"),
                      "target_language": bool(d) and (d["code"] == tgt or tgt in d.get("alternatives", [])),
                      "target_script": bool(re.search(SCRIPT[tgt], out)) if tgt in SCRIPT else True,
                      "meaning": bool(re.search("coffee", out, re.I)) if tgt == "en" else True}
            row["checks"] = checks; row["ok"] = all(checks.values())
        except Exception as ex:
            row.update(ok=False, why=str(ex)[:200])
        finally:
            try: pg.evaluate("(id) => window.__studio.modelManager.remove(id)", m["id"])
            except Exception: pass
        rows.append(row); print(("OK  " if row["ok"] else "FAIL"), row["pair"], row.get("out", row.get("why", "")), flush=True)
    b.close()
ok = [r for r in rows if r["ok"]]
json.dump(rows, open("/tmp/allpairs.json", "w"), ensure_ascii=False, indent=1)
print(f"\n{len(ok)}/{len(rows)} pairs produced a correct real translation")
for r in rows:
    if not r["ok"]: print("FAILED:", r["pair"], r.get("why") or r.get("checks"), r.get("out"))
