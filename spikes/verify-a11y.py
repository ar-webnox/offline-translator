"""Accessibility audit with axe-core (installed outside the project: `npm i axe-core` in any folder; path via AXE env var)
plus keyboard-only checks. Reports WCAG A/AA violations per route and theme."""
import os, sys, json, re
from playwright.sync_api import sync_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:4173"; AXE = os.environ.get("AXE", "/tmp/axe/node_modules/axe-core/axe.min.js")
ROUTES = ["/", "/translate", "/documents", "/camera", "/dictionary", "/history", "/favorites", "/models?tab=installed", "/models?tab=available", "/models?tab=engines", "/models?tab=storage", "/settings"]
bad = {}; R = []
def ok(n, c, x=""): R.append(bool(c)); print(("✅" if c else "❌"), n, str(x)[:150], flush=True)
with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox"])
    for theme in ("light", "dark"):
        ctx = b.new_context(viewport={"width": 1280, "height": 860}, color_scheme=theme); pg = ctx.new_page()
        for r in ROUTES:
            pg.goto(BASE + r); pg.wait_for_load_state("networkidle"); pg.wait_for_timeout(300)
            pg.add_script_tag(path=AXE)
            res = pg.evaluate("axe.run(document, { runOnly: ['wcag2a','wcag2aa','wcag21a','wcag21aa'] }).then(r => r.violations.map(v => ({ id: v.id, impact: v.impact, n: v.nodes.length, sample: v.nodes[0].target.join(' ').slice(0, 80) })))")
            if res: bad[f"{theme}{r}"] = res
        ctx.close()
    print("axe violations:", json.dumps(bad, indent=1) if bad else "none")
    ok("axe: no WCAG 2.x A/AA violations on any route in light or dark", not bad)
    ctx = b.new_context(viewport={"width": 1280, "height": 860}); pg = ctx.new_page(); pg.goto(BASE + "/settings"); pg.wait_for_load_state("networkidle")
    pg.keyboard.press("Tab"); ok("skip link is the first tab stop", pg.evaluate("document.activeElement.textContent").strip().startswith("Skip"))
    pg.goto(BASE + "/translate"); pg.wait_for_load_state("networkidle"); pg.focus("button[data-picker='from'], button[aria-haspopup='listbox']"); pg.keyboard.press("Enter"); pg.keyboard.type("french"); pg.keyboard.press("ArrowDown"); pg.keyboard.press("Enter"); pg.wait_for_timeout(200)
    ok("language picker works with the keyboard alone", "French" in pg.locator("button[data-picker='from']").inner_text())
    pg.focus("#source-text"); ok("focused source pane shows a visible focus indicator", "inset" in pg.evaluate("getComputedStyle(document.querySelector('#source-text').parentElement).boxShadow") or pg.evaluate("getComputedStyle(document.querySelector('#source-text').parentElement).boxShadow") != "none")
    pg.goto(BASE + "/models?tab=storage"); pg.wait_for_load_state("networkidle"); pg.get_by_role("button", name="Remove all models").is_disabled() or None
    pg.goto(BASE + "/settings"); pg.get_by_role("button", name="Erase data").click(); pg.wait_for_timeout(300)
    ok("dialog moves focus inside and closes with Escape", pg.evaluate("!!document.activeElement.closest('[role=dialog]')")); pg.keyboard.press("Escape"); pg.wait_for_timeout(200); ok("Escape closes the dialog", pg.get_by_role("dialog").count() == 0)
    b.close()
print(f"\n{sum(R)}/{len(R)} checks passed"); sys.exit(0 if all(R) else 1)
