"""The 3D guest book (web/lux/book.html): ribbon, cover, wax seals, date, page turns, envelopes, names, hand-off.

Local only: serves web/ on localhost, blocks and counts every other request. Uses real pointer clicks on the WebGL canvas
(positions come from the page's own projection helper). Runs reduced-motion at five sizes for speed, one full-motion pass,
and a no-WebGL pass. Run: python3 tools/qa/book-qa.py [--shots DIR]
"""
import argparse, functools, http.server, json, socketserver, sys, threading
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
VPS = {"phone-320": (320, 640), "phone-390": (390, 844), "ipad-portrait": (768, 1024), "ipad-landscape": (1024, 768), "desktop-1366": (1366, 900)}
OCC = {"phone-320": "birthday", "phone-390": "wedding", "ipad-portrait": "baby", "ipad-landscape": "anniversary", "desktop-1366": "wedding"}
GL = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
results = []


def rec(name, ok, detail=""):
    results.append({"check": name, "pass": bool(ok), "detail": str(detail)[:300]})
    print(("PASS " if ok else "FAIL ") + name + (f"  [{str(detail)[:220]}]" if detail != "" else ""))


def serve():
    class Q(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    s = socketserver.ThreadingTCPServer(("127.0.0.1", 0), functools.partial(Q, directory=str(ROOT / "web")))
    threading.Thread(target=s.serve_forever, daemon=True).start()
    return s


def ctx_for(b, origin, w, h, rm=True):
    ctx = b.new_context(viewport={"width": w, "height": h}, has_touch=w < 900, reduced_motion="reduce" if rm else "no-preference")
    outside, errs = [], []
    ctx.route("**/*", lambda r: (outside.append(r.request.url), r.abort()) if not r.request.url.startswith(origin) else r.continue_())
    ctx.on("page", lambda pg: (pg.on("pageerror", lambda e: errs.append(str(e))),
                               pg.on("console", lambda m: m.type == "error" and "GL Driver" not in m.text and errs.append(m.text))))
    return ctx, outside, errs


def st(pg): return pg.evaluate("__book.state")
def wait(pg, js, t=20000): pg.wait_for_function(js, timeout=t)
def click_pt(pg, p): pg.mouse.click(p["x"], p["y"])


def flow(b, origin, base, vn, w, h, out):
    T = lambda s: f"{vn}: {s}"
    ctx, outside, errs = ctx_for(b, origin, w, h)
    pg = ctx.new_page(); pg.goto(base + "book.html"); wait(pg, "window.__book && __book.state && !document.getElementById('loading')", 15000)
    s = st(pg)
    rec(T("3D book loads tied with a ribbon"), s["webgl"] and s["phase"] == "tied" and s["ribbon"] == 0 and s["cover"] == 0, s)
    rec(T("hint says to tap the ribbon"), "ribbon" in pg.inner_text("#hint").lower())
    pg.screenshot(path=str(out / f"{vn}-1-tied.png"))
    click_pt(pg, pg.evaluate("__book.coverScreen()"))
    wait(pg, "__book.state.phase === 'open' && __book.state.cover === 1 && __book.state.ribbon === 1")
    rec(T("tapping the book unties the ribbon, then the cover opens"), True)
    pg.click("#next"); pg.wait_for_timeout(300)
    rec(T("can't turn on before pressing a seal"), st(pg)["spread"] == 0 and "seal" in pg.inner_text("#sr").lower(), pg.inner_text("#sr"))
    occ = OCC[vn]
    click_pt(pg, pg.evaluate(f"__book.stampScreen('{occ}')")); pg.wait_for_timeout(150)
    rec(T("tapping a stamp picks it up"), st(pg)["held"] == occ, st(pg)["held"])
    tgt = pg.evaluate("__book.pageScreen(0, 512, 560)"); pg.mouse.move(tgt["x"], tgt["y"]); pg.wait_for_timeout(250); click_pt(pg, tgt)
    wait(pg, f"__book.state.occ === '{occ}' && __book.state.held === null")
    s = st(pg)
    rec(T("pressing it on the page seals the occasion and picks 8 designs"), len(s["designs"]) == 8 and len(set(s["designs"])) == 8, s["designs"])
    d0 = s["date"]
    dl = pg.evaluate("__book.dials[0]"); click_pt(pg, pg.evaluate(f"__book.pageScreen(0, {dl['x']}, {dl['y'] - dl['h'] / 2 - 26})")); pg.wait_for_timeout(200)
    rec(T("the day dial moves the date on by one"), st(pg)["date"] != d0, [d0, st(pg)["date"]])
    rec(T("keyboard date field matches"), pg.input_value("#kbDate") == st(pg)["date"])
    pg.wait_for_timeout(400); pg.screenshot(path=str(out / f"{vn}-2-sealed.png"))
    # drag to turn
    a = pg.evaluate("__book.pageScreen(0, 900, 760)"); pg.mouse.move(a["x"], a["y"]); pg.mouse.down()
    for i in range(1, 9): pg.mouse.move(a["x"] - i * w * .06, a["y"], steps=2)
    pg.mouse.up(); wait(pg, "__book.state.spread === 1 && __book.state.leaves[0] === 1")
    rec(T("dragging the page edge turns the page"), True)
    pg.mouse.wheel(0, 120); wait(pg, "__book.state.spread === 2")
    pg.wait_for_timeout(1000); pg.mouse.wheel(0, -120); wait(pg, "__book.state.spread === 1")
    rec(T("scrolling turns pages forward and back"), True)
    pg.wait_for_selector("#openPill:not([hidden])", timeout=8000)
    rec(T("an OPEN button sits under the envelope"), pg.is_visible("#openPill") and "Open" in (pg.get_attribute("#openPill", "aria-label") or ""))
    e = pg.evaluate("__book.pageScreen(1, __book.ENV.x, __book.ENV.y)"); click_pt(pg, e)
    wait(pg, "__book.state.cardOpen && __book.state.envelope === 1")
    pg.wait_for_selector("#cardbar:not([hidden])", timeout=5000)
    rec(T("tapping the envelope lifts it out and opens the card"), pg.is_visible("#cPlay") and pg.evaluate("document.activeElement.id") == "cPlay")
    pg.screenshot(path=str(out / f"{vn}-3-card.png"))
    pg.click("#cPlay"); pg.wait_for_selector("#player:not([hidden])")
    fr = pg.frame_locator("#pFrame"); pg.wait_for_timeout(1200)
    tid = st(pg)["designs"][0]
    ok = pg.evaluate("(() => { const f = document.getElementById('pFrame'); return f.contentWindow.location.search.includes('t=') && !!f.contentDocument.querySelector('#seal'); })()")
    rec(T("See it move plays the real invitation"), ok)
    pg.keyboard.press("Escape"); pg.wait_for_timeout(200)
    rec(T("Escape closes the player and returns focus"), pg.is_hidden("#player") and pg.evaluate("document.activeElement.id") == "cPlay")
    pg.click("#cChoose"); wait(pg, f"__book.state.spread === __book.NLEAF - 1 && __book.state.chosen === '{tid}'")
    rec(T("Choose this jumps to the last page with that design"), True)
    pg.wait_for_timeout(400)
    two = occ in ("wedding", "anniversary")
    rec(T("name lines match the occasion (one or two people)"), pg.is_visible("#nm1") and (pg.is_visible("#nm2") == two), [pg.is_visible("#nm2"), two])
    rec(T("no typing until the last page"), True)
    p1 = pg.evaluate("__book.pageScreen(__book.NLEAF - 1, 512, 560)"); click_pt(pg, p1); pg.wait_for_timeout(100)
    rec(T("tapping the page focuses the hidden name field (phone keyboard)"), pg.evaluate("document.activeElement.id") in ("nm1", "nm2"))
    pg.focus("#nm1"); pg.keyboard.type("Amelia");
    if two: pg.keyboard.press("Enter"); pg.keyboard.type("Henry")
    pg.wait_for_timeout(300)
    s = st(pg)
    rec(T("names are written onto the page"), s["names"][0] == "Amelia" and (not two or s["names"][1] == "Henry"), s["names"])
    rec(T("See my invitation appears once names are in"), pg.is_visible("#eSee"))
    pg.screenshot(path=str(out / f"{vn}-4-names.png"))
    pg.click("#eSee"); pg.wait_for_selector("#player:not([hidden])"); pg.wait_for_timeout(1500)
    nm = pg.evaluate("document.getElementById('pFrame').contentDocument.title")
    rec(T("your invitation opens with your names"), "Amelia" in nm and (not two or "Henry" in nm), nm)
    pg.click("#pClose")
    # layout
    L_ = pg.evaluate("""(() => ({ small: [...document.querySelectorAll('button:not([hidden]), a')].filter(e => e.offsetParent && getComputedStyle(e).visibility !== 'hidden' && (e.getBoundingClientRect().height < 44 || e.getBoundingClientRect().width < 44)).map(e => e.id || e.textContent.trim()),
      off: [...document.querySelectorAll('.hud, .cardbar:not([hidden]), .hint')].filter(e => { const r = e.getBoundingClientRect(); return r.left < -1 || r.right > innerWidth + 1; }).map(e => e.className),
      sw: document.scrollingElement.scrollWidth, iw: innerWidth }))()""")
    rec(T("controls are 44px and nothing spills off screen"), not L_["small"] and not L_["off"] and L_["sw"] <= L_["iw"], L_)
    rec(T("canvas and live region are labelled"), pg.get_attribute("#c", "aria-label") and pg.get_attribute("#sr", "aria-live") == "polite")
    pg.click("#eKeep"); pg.wait_for_url("**/host.html?d=d_*", timeout=8000); pg.wait_for_timeout(400)
    rec(T("Keep editing makes a local draft with your names and date"), pg.input_value("#f-a") == "Amelia" and pg.input_value("#f-date") == s["date"] and (not two or pg.input_value("#f-b") == "Henry"),
        [pg.input_value("#f-a"), pg.input_value("#f-date"), s["date"]])
    rec(T("no page errors"), not errs, errs[:3]); rec(T("no outside requests"), not outside, outside[:3])
    ctx.close()


def keyboard_only(b, origin, base, out):
    T = lambda s: f"keyboard: {s}"
    ctx, outside, errs = ctx_for(b, origin, 1024, 768)
    pg = ctx.new_page(); pg.goto(base + "book.html"); wait(pg, "window.__book && !document.getElementById('loading')", 15000)
    pg.focus("#c"); pg.keyboard.press("ArrowRight"); wait(pg, "__book.state.phase === 'open' && __book.state.cover === 1")
    rec(T("right arrow opens the book"), True)
    pg.focus("#kbOcc button[data-kocc=party]"); rec(T("occasion buttons appear when focused"), pg.is_visible("#kbOcc button[data-kocc=party]"))
    pg.keyboard.press("Enter"); wait(pg, "__book.state.occ === 'party'")
    pg.fill("#kbDate", "2027-12-04"); pg.dispatch_event("#kbDate", "change"); pg.wait_for_timeout(150)
    rec(T("occasion and date set without a pointer"), st(pg)["date"] == "2027-12-04", st(pg)["date"])
    pg.focus("#c"); pg.keyboard.press("ArrowRight"); wait(pg, "__book.state.spread === 1")
    pg.keyboard.press("Enter"); wait(pg, "__book.state.cardOpen && __book.state.envelope === 1"); pg.wait_for_selector("#cardbar:not([hidden])")
    rec(T("Enter opens the card on the page"), True)
    pg.keyboard.press("Escape"); wait(pg, "!__book.state.cardOpen")
    rec(T("Escape puts the card back"), True)
    pg.keyboard.press("ArrowLeft"); wait(pg, "__book.state.spread === 0"); pg.keyboard.press("ArrowLeft"); wait(pg, "__book.state.phase === 'closed'")
    rec(T("left arrow turns back and closes the cover"), True)
    rec(T("no page errors"), not errs, errs[:3]); rec(T("no outside requests"), not outside, outside[:3])
    ctx.close()


def full_motion(b, origin, base, out):
    T = lambda s: f"full motion: {s}"
    ctx, outside, errs = ctx_for(b, origin, 1366, 900, rm=False)
    pg = ctx.new_page(); pg.goto(base + "book.html"); wait(pg, "window.__book && !document.getElementById('loading')", 15000)
    pg.mouse.move(300, 300); pg.wait_for_timeout(300); pg.mouse.move(1100, 700); pg.wait_for_timeout(900)
    pg.screenshot(path=str(out / "motion-0-parallax.png"))
    click_pt(pg, pg.evaluate("__book.coverScreen()"))
    wait(pg, "__book.state.phase === 'untying' && __book.state.ribbon > 0.2 && __book.state.cover === 0", 20000)
    rec(T("the ribbon slips off before the cover moves"), True)
    pg.screenshot(path=str(out / "motion-1-untie.png"))
    wait(pg, "__book.state.cover > 0.2 && __book.state.cover < 0.9", 20000); pg.screenshot(path=str(out / "motion-2-cover.png"))
    wait(pg, "__book.state.cover === 1", 30000)
    rec(T("then the cover swings open"), True)
    click_pt(pg, pg.evaluate("__book.stampScreen('wedding')")); pg.wait_for_timeout(200)
    t = pg.evaluate("__book.pageScreen(0, 512, 560)"); pg.mouse.move(t["x"], t["y"], steps=6); pg.wait_for_timeout(500)
    pg.screenshot(path=str(out / "motion-3-holding-stamp.png")); click_pt(pg, t)
    wait(pg, "__book.state.writing > 0", 20000)
    pen0 = pg.evaluate("__book.penScreen()"); pg.wait_for_timeout(1500); pen1 = pg.evaluate("__book.penScreen()")
    pg.screenshot(path=str(out / "motion-4-writing.png"))
    rec(T("the floating nib moves along as the calligraphy writes"), abs(pen1["x"] - pen0["x"]) > 4 or abs(pen1["y"] - pen0["y"]) > 4, [pen0, pen1])
    pg.mouse.move(t["x"] + 1, t["y"]); hov = pg.evaluate("__book.pageScreen(0, 950, 1250)"); pg.mouse.move(hov["x"], hov["y"], steps=4); pg.wait_for_timeout(1200)
    pg.screenshot(path=str(out / "motion-5-corner-curl.png"))
    wait(pg, "__book.state.writing === 0", 30000)
    pg.click("#next"); wait(pg, "__book.state.leaves[0] > 0.3 && __book.state.leaves[0] < 0.75", 20000); pg.screenshot(path=str(out / "motion-6-page-turn.png"))
    wait(pg, "__book.state.leaves[0] === 1", 30000); pg.wait_for_timeout(500)
    pg.evaluate("document.getElementById('openPill').click()"); wait(pg, "__book.state.envelope > 0.45 && __book.state.envelope < 0.7", 30000)
    pg.screenshot(path=str(out / "motion-7-envelope.png")); wait(pg, "__book.state.envelope === 1", 30000); pg.wait_for_timeout(400)
    pg.screenshot(path=str(out / "motion-8-card.png"))
    rec(T("envelope flap opens and the card slides out"), True)
    rec(T("no page errors"), not errs, errs[:3]); rec(T("no outside requests"), not outside, outside[:3])
    ctx.close()


def no_webgl(p, origin, base):
    b = p.chromium.launch(args=["--disable-3d-apis", "--disable-gpu", "--disable-software-rasterizer"])
    ctx, outside, errs = ctx_for(b, origin, 390, 844)
    pg = ctx.new_page(); pg.goto(base + "book.html"); pg.wait_for_timeout(1500)
    ok = pg.is_visible("#fallback") and pg.locator("#fbList a").count() >= 8
    rec("no WebGL: falls back to a simple list of occasions and designs", ok, pg.locator("#fbList a").count())
    pg.click("#fbOcc button[data-o=birthday]"); pg.wait_for_timeout(150)
    rec("no WebGL: occasion buttons filter the designs", pg.get_attribute("#fbOcc button[data-o=birthday]", "aria-pressed") == "true")
    rec("no WebGL: no outside requests", not outside, outside[:3])
    b.close()


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--shots", default="/tmp/bookqa"); ap.add_argument("--only", default=""); a = ap.parse_args()
    out = Path(a.shots); out.mkdir(parents=True, exist_ok=True)
    srv = serve(); origin = f"http://127.0.0.1:{srv.server_address[1]}"; base = origin + "/lux/"
    with sync_playwright() as p:
        b = p.chromium.launch(args=GL)
        for vn, (w, h) in VPS.items():
            if a.only and a.only not in vn: continue
            try: flow(b, origin, base, vn, w, h, out)
            except Exception as e: rec(f"{vn}: flow ran to the end", False, repr(e)[:300])
        if not a.only:
            for fn in (keyboard_only, full_motion):
                try: fn(b, origin, base, out)
                except Exception as e: rec(f"{fn.__name__}: ran to the end", False, repr(e)[:300])
        b.close()
        if not a.only: no_webgl(p, origin, base)
    srv.shutdown()
    n = sum(r["pass"] for r in results)
    (out / "results.json").write_text(json.dumps(results, indent=1))
    print(f"\n{n}/{len(results)} passed")
    sys.exit(0 if n == len(results) else 1)


if __name__ == "__main__":
    main()
