"""Phase 0 spike runner. Usage: python3 spikes/run.py [--s4 <dist-url>]
Starts the spike servers, runs each spike in real headless Chromium, writes spikes/results.json."""
import json, subprocess, sys, time, os
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def serve(port, isolated):
    env = dict(os.environ, PORT=str(port), ISOLATED="1" if isolated else "0")
    return subprocess.Popen(["node", "spikes/server.mjs"], cwd=ROOT, env=env, stdout=subprocess.DEVNULL)

procs = [serve(8081, False), serve(8082, True)]
time.sleep(1.5)
results = {}
try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--no-sandbox"])
        results["browser"] = b.version
        for label, port in (("plain", 8081), ("isolated", 8082)):
            for page_name, query in (("s1-bergamot", ""), ("s2-ort", ""), ("s3-opfs", "?mb=96")):
                ctx = b.new_context()
                pg = ctx.new_page()
                logs = []
                pg.on("console", lambda m: logs.append(m.text[:200]) if m.type in ("error", "warning") else None)
                pg.on("pageerror", lambda e: logs.append("pageerror: " + str(e)[:200]))
                pg.goto(f"http://localhost:{port}/{page_name}.html{query}")
                try:
                    pg.wait_for_function("window.__spike && window.__spike.done", timeout=280000)
                    r = pg.evaluate("window.__spike.out")
                except Exception as e:
                    r = {"error": "runner timeout: " + str(e)[:120]}
                r["console"] = logs[:5]
                results[f"{page_name}@{label}"] = r
                ctx.close()
        b.close()
finally:
    for pr in procs: pr.terminate()
json.dump(results, open(os.path.join(ROOT, "spikes/results.json"), "w"), indent=2)
print(json.dumps(results, indent=2))
