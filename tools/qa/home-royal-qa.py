"""Royal Home candidate (web/lux/home-royal.html): live guest book hero, seals, designs, collections, layout and no-network.

Local only: serves web/ on localhost and blocks/counts any other request. The approved Home is not touched.
Run: python3 tools/qa/home-royal-qa.py [--shots DIR]
"""
import argparse, functools, http.server, json, socketserver, sys, threading, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
VPS = {"phone-320": (320, 640), "phone-390": (390, 844), "ipad-portrait": (768, 1024), "ipad-landscape": (1024, 768), "desktop-1366": (1366, 900)}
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


def context(b, origin, w, h, rm=False):
    ctx = b.new_context(viewport={"width": w, "height": h}, has_touch=w < 900, reduced_motion="reduce" if rm else "no-preference")
    outside, errs = [], []
    ctx.route("**/*", lambda r: (outside.append(r.request.url), r.abort()) if not r.request.url.startswith(origin) else r.continue_())
    ctx.on("page", lambda pg: (pg.on("pageerror", lambda e: errs.append(str(e))), pg.on("console", lambda m: m.type == "error" and "GL Driver" not in m.text and errs.append(m.text))))
    return ctx, outside, errs


LAYOUT = """(() => ({ sw: document.scrollingElement.scrollWidth, iw: innerWidth,
  small: [...document.querySelectorAll('header a, header button, main a.btn, .arrows button, footer a, .seal')].filter(e => e.offsetParent && (e.getBoundingClientRect().height < 44 || e.getBoundingClientRect().width < 44)).map(e => e.textContent.trim().slice(0, 20)),
  h1: document.querySelectorAll('h1').length, h2: document.querySelectorAll('main h2').length,
  noalt: [...document.querySelectorAll('img')].filter(i => !i.hasAttribute('alt')).length,
  over: [...document.querySelectorAll('main section > *:not(.pages)')].filter(e => e.getBoundingClientRect().right > innerWidth + 1).map(e => e.className).slice(0, 3) }))()"""


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--shots", default="/tmp/homeroyal"); a = ap.parse_args()
    out = Path(a.shots); out.mkdir(parents=True, exist_ok=True)
    srv = serve(); origin = f"http://127.0.0.1:{srv.server_address[1]}"; base = origin + "/lux/"
    with sync_playwright() as p:
        b = p.chromium.launch(args=GL)
        for vn, (w, h) in VPS.items():
            T = lambda s: f"{vn}: {s}"
            ctx, outside, errs = context(b, origin, w, h)
            pg = ctx.new_page(); pg.goto(base + "home-royal.html"); pg.wait_for_timeout(500)
            L_ = pg.evaluate(LAYOUT)
            rec(T("one h1 and six section headings"), L_["h1"] == 1 and L_["h2"] == 6, L_)
            rec(T("tap targets 44px, no sideways scroll, every image has alt"), not L_["small"] and L_["sw"] <= L_["iw"] and not L_["over"] and L_["noalt"] == 0, L_)
            rec(T("nav: crest wordmark and Create invitation always visible"), pg.is_visible(".brand") and pg.is_visible("header .btn"))
            if w >= 820: rec(T("nav: Explore, My invitations, How it works"), all(pg.is_visible(f"header nav a.lk >> text={t}") for t in ["Explore", "My invitations", "How it works"]))
            pg.wait_for_function("document.querySelector('#poster').classList.contains('gone')", timeout=60000)
            fr = pg.frame_locator("#bookFrame")
            st = pg.evaluate("document.getElementById('bookFrame').contentWindow.__book.state")
            rec(T("the live guest book loads in the hero, tied with its ribbon"), st["webgl"] and st["phase"] == "tied")
            rec(T("embedded book hides its own header"), pg.evaluate("getComputedStyle(document.getElementById('bookFrame').contentDocument.querySelector('.top')).display") == "none")
            if vn == "desktop-1366":
                bx = pg.locator("#bookFrame").bounding_box(); pg.mouse.move(bx["x"] + bx["width"] / 2, bx["y"] + bx["height"] / 2); y0 = pg.evaluate("scrollY")
                pg.mouse.wheel(0, 500); pg.wait_for_timeout(600)
                rec(T("scrolling over the book still scrolls the page"), pg.evaluate("scrollY") > y0 + 100 and pg.evaluate("document.getElementById('bookFrame').contentWindow.__book.state.phase") == "tied")
                pg.evaluate("scrollTo(0,0)")
            pg.screenshot(path=str(out / f"{vn}-top.png"))
            seals = pg.evaluate("[...document.querySelectorAll('#seals a')].map(a => a.getAttribute('href'))")
            rec(T("six wax seals, each opening the book on that occasion"), len(seals) == 6 and all("book.html?occ=" in s for s in seals), seals)
            designs = pg.evaluate("[...document.querySelectorAll('#pages a')].map(a => a.dataset.design)")
            real = pg.evaluate(f"{json.dumps(designs)}.every(id => !!LUX.templates[id])")
            rec(T("featured designs are real templates and open their invitation"), len(designs) >= 8 and real, designs)
            # every link on the page resolves locally
            hrefs = pg.evaluate("[...new Set([...document.querySelectorAll('a[href]')].map(a => a.href))].filter(h => !h.includes('#'))")
            bad = [h for h in hrefs if not h.startswith(origin) or urllib.request.urlopen(h.split("?")[0]).status != 200]
            rec(T("every link stays on this site and resolves"), not bad, bad[:3])
            pg.focus(".skip"); pg.keyboard.press("Enter"); pg.wait_for_timeout(300)
            rec(T("Skip to designs jumps to the designs"), pg.evaluate("location.hash") == "#designs")
            pg.locator("#designs").scroll_into_view_if_needed(); pg.wait_for_timeout(1200); pg.screenshot(path=str(out / f"{vn}-designs.png"))
            rec(T("no page errors"), not errs, errs[:3]); rec(T("no outside requests"), not outside, outside[:3])
            ctx.close()
        # seal -> book with that seal pressed
        ctx, outside, errs = context(b, origin, 1024, 768, rm=True)
        pg = ctx.new_page(); pg.goto(base + "home-royal.html"); pg.click("#seals a[data-occ=party]")
        pg.wait_for_url("**/book.html?occ=party"); pg.wait_for_function("window.__book && __book.state.occ === 'party'", timeout=60000)
        rec("Party seal opens the book, unties it and presses the party seal", pg.evaluate("__book.state.phase") == "open" and len(pg.evaluate("__book.state.designs")) == 8)
        rec("book link back to the royal Home", pg.get_attribute(".logo", "href") == "home-royal.html")
        # collections show results in the catalogue
        pg.goto(base + "home-royal.html"); qs = pg.evaluate("[...document.querySelectorAll('#coll a')].map(a => a.dataset.q)")
        counts = {}
        for q in qs:
            pg.goto(base + f"catalog.html?q={q}"); pg.wait_for_timeout(1500); counts[q] = pg.locator("a[href*='invite.html?t=']").count()
        rec("each signature collection opens a filled catalogue", len(qs) == 3 and all(c >= 2 for c in counts.values()), counts)
        pg.goto(base + "home-royal.html"); pg.wait_for_timeout(300)
        rec("reduced motion: everything is shown without waiting for animation", pg.evaluate("[...document.querySelectorAll('.rv')].every(e => getComputedStyle(e).opacity === '1')"))
        rec("seal/collection run: no page errors", not errs, errs[:3]); rec("seal/collection run: no outside requests", not outside, outside[:3])
        ctx.close(); b.close()
        b2 = p.chromium.launch(args=["--disable-3d-apis", "--disable-gpu", "--disable-software-rasterizer"])
        ctx, outside, errs = context(b2, origin, 390, 844)
        pg = ctx.new_page(); pg.goto(base + "home-royal.html"); pg.wait_for_timeout(1200)
        rec("no 3D: the still picture of the book stays, with a way in", pg.is_visible("#poster") and pg.locator("#bookFrame").count() == 0 and pg.is_visible("main .cta a[href='book.html']"))
        rec("no 3D: no page errors and no outside requests", not errs and not outside, [errs[:2], outside[:2]])
        b2.close()
    srv.shutdown()
    n = sum(r["pass"] for r in results)
    (out / "results.json").write_text(json.dumps(results, indent=1))
    print(f"\n{n}/{len(results)} passed")
    sys.exit(0 if n == len(results) else 1)


if __name__ == "__main__":
    main()
