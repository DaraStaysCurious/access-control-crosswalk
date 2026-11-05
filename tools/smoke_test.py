#!/usr/bin/env python3
"""Browser smoke test for the explorer. Needs: pip install playwright (and a Chromium/Chrome).

Usage: python3 tools/smoke_test.py [screenshot_dir]
Checks that the page loads without JS errors, that cables are drawn for every
objective, that selecting a control works, and that the exports produce files.
"""
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
URL = (ROOT / "docs" / "index.html").as_uri()
SHOTS = Path(sys.argv[1]) if len(sys.argv) > 1 else None
failures = []


def check(cond, msg):
    print(("ok   " if cond else "FAIL ") + msg)
    if not cond:
        failures.append(msg)


with sync_playwright() as p:
    try:
        browser = p.chromium.launch()
    except Exception:
        browser = p.chromium.launch(executable_path="/usr/bin/google-chrome")
    page = browser.new_page(viewport={"width": 1366, "height": 900}, accept_downloads=True)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" and "net::ERR" not in m.text else None)
    page.goto(URL)
    page.wait_for_selector(".node")
    page.wait_for_timeout(400)

    objectives = page.eval_on_selector_all("[data-obj]", "els => els.map(e => e.dataset.obj)")
    check(len(objectives) == 7, f"7 objectives listed (got {len(objectives)})")
    for oid in objectives:
        page.click(f'[data-obj="{oid}"]')
        page.wait_for_timeout(150)
        expected = page.evaluate("window.__crosswalk.objEdges().length")
        drawn = page.eval_on_selector_all("#cables .edge", "els => els.length")
        check(expected == drawn and drawn > 0, f"{oid}: {drawn} cables drawn for {expected} links")

    page.click('[data-obj="OBJ-REV"]')
    page.click('[data-node="nist80053:AC-2"]')
    page.wait_for_timeout(150)
    detail = page.inner_text("#detail-body")
    check("Account Management" in detail and "Direct links" in detail, "AC-2 detail shows direct links")
    check("A.5.18" in detail, "AC-2 detail lists ISO A.5.18")
    dim = page.eval_on_selector_all("#cables .edge.dim", "els => els.length")
    hot = page.eval_on_selector_all("#cables .edge.hot", "els => els.length")
    check(hot >= 1 and hot + dim == page.eval_on_selector_all("#cables .edge", "e => e.length"), f"selection highlights {hot} and dims {dim}")

    page.click("#cables .edge >> nth=0", force=True)
    page.wait_for_timeout(100)
    check("Sources:" in page.inner_text("#detail-body"), "clicking a cable opens link detail")

    page.fill("#q", "MFA")
    page.wait_for_timeout(100)
    check(page.locator("#results button").count() >= 1, "search for MFA returns results")
    page.fill("#q", "A.8.5")
    page.click("#results button >> nth=0")
    page.wait_for_timeout(150)
    check("Secure authentication" in page.inner_text("#detail-body"), "picking a search result selects it")

    page.click('[data-obj="OBJ-REV"]')
    with page.expect_download() as d1:
        page.click("#export-md")
    md = Path(d1.value.path()).read_text()
    check("| From | To | Status |" in md and "Prototype" in md, "Markdown export has table and disclaimer")
    with page.expect_download() as d2:
        page.click("#export-csv")
    csv = Path(d2.value.path()).read_text()
    check(csv.startswith('"objective","from_framework"') and csv.count("\n") >= 5, "CSV export has header and rows")

    if SHOTS:
        SHOTS.mkdir(parents=True, exist_ok=True)
        page.click('[data-obj="OBJ-REV"]')
        page.click('[data-node="nist80053:AC-2"]')
        page.wait_for_timeout(300)
        page.screenshot(path=str(SHOTS / "desktop-rev.png"), full_page=False)
        page.screenshot(path=str(SHOTS / "desktop-rev-full.png"), full_page=True)
        m = browser.new_page(viewport={"width": 390, "height": 844})
        m.goto(URL)
        m.wait_for_selector(".node")
        m.wait_for_timeout(300)
        m.screenshot(path=str(SHOTS / "mobile.png"), full_page=False)
        overflow = m.evaluate("document.documentElement.scrollWidth > document.documentElement.clientWidth")
        check(not overflow, "no horizontal page scroll at 390px")

    check(not errors, f"no console or page errors {errors if errors else ''}")
    browser.close()

print("\n" + ("ALL PASSED" if not failures else f"{len(failures)} FAILED"))
sys.exit(1 if failures else 0)
