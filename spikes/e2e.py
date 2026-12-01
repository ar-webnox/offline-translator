import json, sys
from playwright.sync_api import sync_playwright
BASE = "http://localhost:4173"
ROUTES = ["/", "/translate", "/documents", "/camera", "/dictionary", "/history", "/favorites", "/models", "/models?tab=engines", "/models?tab=storage", "/models?tab=available", "/settings", "/nope"]
VIEWPORTS = {"desktop": (1440, 900), "tablet": (820, 1180), "mobile": (390, 844)}
report = {"errors": [], "overflow": [], "shots": 0}
with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox", "--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"])
    for vp, (w, h) in VIEWPORTS.items():
        for theme in ("light", "dark"):
            ctx = b.new_context(viewport={"width": w, "height": h}, color_scheme=theme, has_touch=(vp == "mobile"), permissions=["camera", "clipboard-read", "clipboard-write"])
            pg = ctx.new_page()
            pg.on("console", lambda m, vp=vp: report["errors"].append(f"[{vp}] {m.text[:180]}") if m.type == "error" else None)
            pg.on("pageerror", lambda e, vp=vp: report["errors"].append(f"[{vp}] pageerror {str(e)[:180]}"))
            for r in ROUTES:
                pg.goto(BASE + r); pg.wait_for_load_state("networkidle"); pg.wait_for_timeout(250)
                sw = pg.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
                if sw > 0: report["overflow"].append(f"{vp}/{theme}{r}: +{sw}px")
                if theme == "light" or r in ("/", "/translate", "/models"):
                    name = r.strip("/").replace("/", "_").replace("?tab=", "-") or "home"
                    pg.screenshot(path=f"shots/{vp}-{theme}-{name}.png"); report["shots"] += 1
            ctx.close()
    b.close()
print(json.dumps(report, indent=1))
