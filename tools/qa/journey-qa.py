"""Preview journey checks: new Home (home-preview.html) -> catalogue -> invitation / studio, all local.

Every request that is not to this local server is blocked and counted (the journey must not contact live services).

  python3 tools/qa/journey-qa.py [--shots DIR]
"""
import argparse, functools, http.server, json, re, socketserver, sys, threading
from pathlib import Path
from urllib.parse import urlparse, parse_qs, quote
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
VPS = {"phone-320": (320, 640), "phone-375": (375, 812), "ipad-portrait": (768, 1024), "ipad-landscape": (1024, 768), "desktop-1366": (1366, 900)}
results = []


def rec(name, ok, detail=""):
    results.append({"check": name, "pass": bool(ok), "detail": str(detail)[:300]})
    print(("PASS " if ok else "FAIL ") + name + (f"  [{str(detail)[:200]}]" if detail != "" else ""))


def serve():
    class Q(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    s = socketserver.TCPServer(("127.0.0.1", 0), functools.partial(Q, directory=str(ROOT / "web")))
    threading.Thread(target=s.serve_forever, daemon=True).start()
    return s


CAT_STATE = """(() => ({ fam: document.querySelector('button[data-k=fam][aria-pressed=true]')?.dataset.v, cty: document.querySelector('button[data-k=cty][aria-pressed=true]')?.dataset.v,
  q: document.querySelector('#q').value, count: document.querySelector('#count').textContent, shown: document.querySelectorAll('.card:not([hidden])').length,
  empty: !document.querySelector('#empty').hidden }))()"""

NAMES = """(() => { const bad = [];   // every visible control must have an accessible name
  for (const e of document.querySelectorAll('a[href],button,input,select,[role=button]')) {
    if (!e.offsetParent && getComputedStyle(e).position !== 'fixed') continue;
    const n = (e.getAttribute('aria-label') || e.getAttribute('aria-labelledby') && document.getElementById(e.getAttribute('aria-labelledby'))?.textContent || e.labels?.[0]?.textContent || e.textContent || e.title || e.placeholder || '').trim();
    if (!n) bad.push(e.outerHTML.slice(0, 80)); }
  return bad; })()"""


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--shots", default="/tmp/journey"); a = ap.parse_args()
    out = Path(a.shots); out.mkdir(parents=True, exist_ok=True)
    srv = serve(); origin = f"http://127.0.0.1:{srv.server_address[1]}"; base = origin + "/lux/"
    with sync_playwright() as p:
        b = p.chromium.launch()
        for vn, (w, h) in VPS.items():
            touch = w < 900
            ctx = b.new_context(viewport={"width": w, "height": h}, device_scale_factor=1, has_touch=touch, is_mobile=w < 700)
            outside, errs = [], []
            ctx.route("**/*", lambda r: (outside.append(r.request.url), r.abort()) if not r.request.url.startswith(origin) and not r.request.url.startswith("data:") else r.continue_())
            pg = ctx.new_page()
            pg.on("pageerror", lambda e: errs.append(str(e)))
            pg.on("console", lambda m: m.type == "error" and errs.append(m.text))
            T = lambda s: f"{vn}: {s}"

            # --- Home: accessible names, then the signature tile opens an approved invitation; back returns
            pg.goto(base + "home-preview.html"); pg.wait_for_timeout(700)
            rec(T("Home: every control has an accessible name"), not pg.evaluate(NAMES), pg.evaluate(NAMES)[:3])
            tile = pg.locator("#rail .tile").first
            if touch:
                tile.tap(); pg.wait_for_timeout(300)
                rec(T("Home: first tap on a signature design peeks, stays on Home"), "home-preview" in pg.url and "peek" in (tile.get_attribute("class") or ""), pg.url)
                tile.tap()
            else:
                tile.click()
            pg.wait_for_url("**/invite.html?t=royal-punjabi", timeout=8000); pg.wait_for_function("window.__lux", timeout=8000)
            rec(T("Home -> signature invitation opens (approved Royal Punjabi)"), pg.evaluate("document.title").strip() != "" and pg.evaluate("!!document.querySelector('#seal')"), pg.url)
            pg.go_back(); pg.wait_for_load_state(); pg.wait_for_timeout(300)
            rec(T("Back returns to the new Home"), pg.url.endswith("home-preview.html"), pg.url)

            # --- occasion and country links land on a pre-filtered catalogue whose count matches the Home card
            for sel, key in (("#occ a", "fam"), ("#ctys a", "cty")):
                links = pg.eval_on_selector_all(sel, "as => as.map(a => [a.getAttribute('href'), a.querySelector('b,span') ? a.innerText : a.innerText])")
                bad = []
                for href, txt in links:
                    want = parse_qs(urlparse(href).query)[key][0]; n = int(re.findall(r"(\d+)", txt.replace(",", ""))[-1])
                    pg.goto(base + href); pg.wait_for_timeout(250); st = pg.evaluate(CAT_STATE)
                    if st[key] != want or st["shown"] != n: bad.append([want, n, st[key], st["shown"]])
                rec(T(f"Home {key} links ({len(links)}) open the catalogue filtered, counts match"), not bad and links, bad[:3])
                pg.goto(base + "home-preview.html"); pg.wait_for_timeout(300)

            # --- search from the Home navigation (desktop field or phone menu)
            if touch:
                pg.click("#burger"); pg.fill("#sheet input[name=q]", "palace"); pg.press("#sheet input[name=q]", "Enter")
            else:
                pg.fill(".findd input[name=q]", "palace"); pg.press(".findd input[name=q]", "Enter")
            pg.wait_for_url("**/catalog.html?q=palace", timeout=8000); pg.wait_for_timeout(300); st = pg.evaluate(CAT_STATE)
            rec(T("Home search -> catalogue shows matching designs"), st["q"] == "palace" and st["shown"] > 0 and st["count"].startswith(str(st["shown"])), st)

            # --- empty search: message, live count, clear
            pg.fill("#q", "zzqxw"); pg.wait_for_timeout(150); st = pg.evaluate(CAT_STATE)
            live = pg.evaluate("document.querySelector('#count').getAttribute('aria-live')")
            rec(T("Empty search shows the no-results message and a live 0 count"), st["empty"] and st["shown"] == 0 and st["count"].startswith("0") and live == "polite", st)
            has_clear = pg.locator("#empty button, #empty a").count() > 0
            rec(T("Empty results offer a way to clear the filters"), has_clear)
            if has_clear:
                pg.locator("#empty button, #empty a").first.click(); pg.wait_for_timeout(200); st = pg.evaluate(CAT_STATE)
                rec(T("Clear resets search and filters"), st["q"] == "" and st["fam"] == "All" and st["cty"] == "All" and not st["empty"], st)
                f = pg.evaluate("document.activeElement.id")
                rec(T("Focus moves to the search field after clearing"), f == "q", f)

            # --- filters persist in the URL, through Open, Back, Forward and reload
            pg.goto(base + "catalog.html"); pg.wait_for_timeout(300)
            pg.click('button[data-k=fam][data-v="Weddings"]'); pg.click('button[data-k=cty][data-v="India"]'); pg.fill("#q", "rose"); pg.wait_for_timeout(200)
            before = pg.evaluate(CAT_STATE); u = parse_qs(urlparse(pg.url).query)
            rec(T("Filters and search are written to the URL"), u.get("fam") == ["Weddings"] and u.get("cty") == ["India"] and u.get("q") == ["rose"], pg.url)
            hist = pg.evaluate("history.length")
            pg.fill("#q", "roses"); pg.fill("#q", "rose"); pg.wait_for_timeout(100)
            rec(T("Typing does not flood the back history"), pg.evaluate("history.length") == hist, [hist, pg.evaluate("history.length")])
            pg.reload(); pg.wait_for_timeout(300); st = pg.evaluate(CAT_STATE)
            rec(T("Reload keeps the filters"), {k: st[k] for k in ("fam", "cty", "q", "shown")} == {k: before[k] for k in ("fam", "cty", "q", "shown")}, [before, st])
            first = pg.locator(".card:not([hidden]) a.go").first
            name = pg.locator(".card:not([hidden]) b").first.inner_text(); tid = parse_qs(urlparse(first.get_attribute("href")).query)["t"][0]
            first.click(); pg.wait_for_url(f"**/invite.html?t={tid}", timeout=8000); pg.wait_for_function("window.__lux", timeout=8000)
            rec(T("Open from the filtered catalogue loads that design"), pg.evaluate(f"!!LUX.templates['{tid}'] && !!document.querySelector('#seal')"), [tid, name])
            pg.go_back(); pg.wait_for_load_state(); pg.wait_for_timeout(400); st = pg.evaluate(CAT_STATE)
            rec(T("Back restores the filtered catalogue"), {k: st[k] for k in ("fam", "cty", "q", "shown")} == {k: before[k] for k in ("fam", "cty", "q", "shown")}, st)
            pg.go_forward(); pg.wait_for_load_state(); pg.wait_for_timeout(300)
            rec(T("Forward returns to the invitation"), f"invite.html?t={tid}" in pg.url, pg.url)
            pg.go_back(); pg.wait_for_load_state(); pg.wait_for_timeout(300)
            # Customise -> studio in demo mode with that design
            pg.locator(".card:not([hidden]) a:not(.go)").first.click(); pg.wait_for_url(f"**/studio.html?t={tid}", timeout=8000); pg.wait_for_timeout(1200)
            d = pg.evaluate("(LUX.loadDraft() || { template: 'royal-punjabi' }).template")   # the studio starts on Royal Punjabi when no other draft is saved
            rec(T("Customise opens the studio on that design"), d == tid, [tid, d])
            if vn in ("phone-375", "desktop-1366"):
                pg.screenshot(path=str(out / f"{vn}-studio.png"))
            pg.go_back(); pg.wait_for_load_state(); pg.wait_for_timeout(300); st = pg.evaluate(CAT_STATE)
            rec(T("Back from the studio restores the catalogue filters"), st["fam"] == "Weddings" and st["q"] == "rose", st)

            # --- unknown or hostile parameters
            pg.goto(base + "catalog.html?fam=Nope&cty=%3Cimg%20src%3Dx%3E&q=" + quote("<b>x</b>")); pg.wait_for_timeout(300); st = pg.evaluate(CAT_STATE)
            rec(T("Unknown filters fall back to All; text is not injected"), st["fam"] == "All" and st["cty"] == "All" and pg.evaluate("!document.querySelector('#grid b b, img[src=x]')"), st)
            pg.goto(base + "invite.html?t=does-not-exist"); pg.wait_for_timeout(800)
            rec(T("Unknown design id still opens a working invitation"), pg.evaluate("!!window.__lux && !!document.querySelector('#seal')") and not [e for e in errs if "does-not-exist" in e], pg.url)

            # --- catalogue: accessible names, keyboard reach, image fallback
            pg.goto(base + "catalog.html?fam=Weddings"); pg.wait_for_timeout(500)
            rec(T("Catalogue: every control has an accessible name"), not pg.evaluate(NAMES), pg.evaluate(NAMES)[:3])
            gen = pg.evaluate("[...document.querySelectorAll('.card:not([hidden]) .acts a')].slice(0, 6).map(a => a.getAttribute('aria-label') || a.textContent)")
            rec(T("Open / Customise links name their design for screen readers"), all(len(x.split()) > 1 for x in gen), gen)
            chips = pg.evaluate("[...document.querySelectorAll('button[data-k]')].slice(0, 3).map(b => b.getAttribute('aria-label') || b.textContent)")
            rec(T("Filter chips read as 'name, N designs'"), all(re.search(r"\D,? \d+ designs?$", c) for c in chips), chips)
            pg.focus("#q"); pg.keyboard.press("Shift+Tab"); f1 = pg.evaluate("document.activeElement.dataset.k")
            pg.keyboard.press("Tab"); pg.keyboard.press("Tab"); f2 = pg.evaluate("document.activeElement.className")
            rec(T("Keyboard: chips, search and then the design links are reachable in order"), f1 == "cty" and "go" in (f2 or ""), [f1, f2])
            o = pg.evaluate("({sw: document.scrollingElement.scrollWidth, iw: innerWidth})")
            rec(T("Catalogue: no sideways scroll"), o["sw"] <= o["iw"] + 1, o)
            small = pg.evaluate("[...document.querySelectorAll('header a, .row button, #q, .card:not([hidden]) .acts a')].filter(e => e.offsetParent).map(e => e.getBoundingClientRect().height).filter(x => x < 40).length")
            rec(T("Catalogue: controls at least 40px tall"), small == 0, small)
            ov = pg.evaluate("[...document.querySelectorAll('.card:not([hidden]) .acts a')].slice(0, 20).filter(a => a.scrollWidth > a.clientWidth + 1 || a.getBoundingClientRect().right > a.closest('.card').getBoundingClientRect().right + 1).map(a => a.textContent)")
            rec(T("Catalogue: Open / Customise labels fit their buttons"), not ov, ov[:3])
            if vn in ("phone-320", "phone-375", "ipad-portrait", "desktop-1366"):
                pg.screenshot(path=str(out / f"{vn}-catalog.png"))
            # painted pictures unavailable: no broken-image icons, the card keeps its frame and name
            ctx.route("**/demo/films/**", lambda r: r.abort())
            pg.goto(base + "catalog.html?cty=Signature"); pg.wait_for_timeout(1200)
            br = pg.evaluate("[...document.querySelectorAll('.card:not([hidden]) img')].filter(i => i.getAttribute('src') && i.complete && !i.naturalWidth && getComputedStyle(i).visibility !== 'hidden' && getComputedStyle(i).display !== 'none').length")
            fb = pg.evaluate("(() => { const ps = [...document.querySelectorAll('.card:not([hidden]) .pic')].filter(p => p.querySelector('img.e').getAttribute('src')); return ps.length > 0 && ps.every(p => p.classList.contains('noart')); })()")   # cards that tried to load
            rec(T("Painted art fails: no broken images, cards show the fallback"), br == 0 and fb, [br, fb])
            if vn == "phone-375":
                pg.screenshot(path=str(out / f"{vn}-catalog-art-failed.png"))
            ctx.unroute("**/demo/films/**")

            errs_real = [e for e in errs if "ERR_FAILED" not in e and "Failed to load resource" not in e]
            rec(T("No page errors on the journey"), not errs_real, errs_real[:3])
            rec(T("No requests left this computer (no live services)"), not outside, sorted(set(outside))[:5])
            ctx.close()
        b.close()
    srv.shutdown()
    bad = [r for r in results if not r["pass"]]
    print(f"\n{len(results) - len(bad)}/{len(results)} passed")
    (out / "journey-qa.json").write_text(json.dumps(results, indent=1))
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
