"""Local checks for the review-only Home prototype (web/lux/home-preview.html). Serves web/ on localhost only.

  python3 tools/qa/home-preview-qa.py [--shots DIR]
"""
import argparse, functools, http.server, json, socketserver, sys, threading
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
VPS = {"phone-320": (320, 640), "phone-390": (390, 844), "phone-430": (430, 932), "ipad-portrait": (768, 1024), "ipad-landscape": (1024, 768), "desktop-1366": (1366, 900), "desktop-1920": (1920, 1080)}
results = []


def rec(name, ok, detail=""):
    results.append({"check": name, "pass": bool(ok), "detail": str(detail)})
    print(("PASS " if ok else "FAIL ") + name + (f"  [{detail}]" if detail else ""))


def serve():
    class Q(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    s = socketserver.TCPServer(("127.0.0.1", 0), functools.partial(Q, directory=str(ROOT / "web")))
    threading.Thread(target=s.serve_forever, daemon=True).start()
    return s


GAPS = """(() => {  // largest vertical run with no visible content between consecutive blocks of the page
  const els = [...document.querySelectorAll('main h1,main h2,main p,main a,main li,main button,main .phone,main .tile,main .box,footer .wrap>*')]
    .filter(e => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.height > 0 && r.width > 0 && s.visibility !== 'hidden' && +s.opacity > 0.05; })
    .map(e => { const r = e.getBoundingClientRect(); return [r.top + scrollY, r.bottom + scrollY]; }).sort((a, b) => a[0] - b[0]);
  let end = els[0][1], gap = 0, at = 0;
  for (const [t, b] of els) { if (t - end > gap) { gap = t - end; at = end; } end = Math.max(end, b); }
  return [Math.round(gap), Math.round(at)];
})()"""


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--shots", default="/tmp/home-preview"); a = ap.parse_args()
    out = Path(a.shots); out.mkdir(parents=True, exist_ok=True)
    srv = serve(); base = f"http://127.0.0.1:{srv.server_address[1]}/lux/"
    with sync_playwright() as p:
        b = p.chromium.launch()
        for vn, (w, h) in VPS.items():
            ctx = b.new_context(viewport={"width": w, "height": h}, device_scale_factor=2 if w < 900 else 1, has_touch=w < 900)
            pg = ctx.new_page(); errs = []
            pg.on("pageerror", lambda e: errs.append(str(e)))
            pg.on("console", lambda m: m.type == "error" and errs.append(m.text))
            # first paint, before any picture has loaded: the phone must show the designed poster, never a blank or blurred screen
            pg.route("**/demo/films/european-chateau/*.jpg", lambda r: r.abort())   # pictures unavailable: the poster must stand in
            pg.goto(base + "home-preview.html", wait_until="domcontentloaded"); pg.wait_for_timeout(400)
            ps = pg.evaluate("(() => { const p = document.querySelector('#poster'), s = getComputedStyle(p); return [+s.opacity, document.querySelector('.poster .nm').getBoundingClientRect().height]; })()")
            rec(f"{vn}: poster shown while the film loads", ps[0] == 1 and ps[1] > 10, ps)
            if vn in ("phone-390", "desktop-1366"):
                pg.locator(".phone").screenshot(path=str(out / f"{vn}-poster.png"))
            pg.unroute("**/demo/films/european-chateau/*.jpg")
            fb = pg.evaluate("[getComputedStyle(document.querySelector('#poster')).opacity, document.querySelector('#posterHint').textContent]")
            rec(f"{vn}: poster stays as the fallback if the film pictures fail", fb[0] == "1" and "Watch an opening" in fb[1], fb)
            errs.clear()   # the failed picture requests above were deliberate
            pg.goto(base + "home-preview.html"); pg.wait_for_function("document.querySelector('#screen').classList.contains('ready')", timeout=15000)
            # sample the film: at no point should the screen be without a fully visible frame (the old blur gap)
            low = 1.0; blur = 0
            for _ in range(24):
                v = pg.evaluate("(() => { const fs = [...document.querySelectorAll('#screen .fr, #poster')].map(e => { const s = getComputedStyle(e); return [+s.opacity, s.filter]; }); return fs; })()")
                low = min(low, max(o for o, _ in v)); blur += sum(1 for o, f in v if o > .05 and "blur" in f)
                pg.wait_for_timeout(320)
            rec(f"{vn}: a frame is always fully on screen during the film", low >= 0.85, f"lowest top-frame opacity {low:.2f}")
            rec(f"{vn}: no blurred frames in the film", blur == 0, blur)
            pg.wait_for_timeout(1200)
            o = pg.evaluate("({sw: document.scrollingElement.scrollWidth, iw: innerWidth})")
            rec(f"{vn}: no sideways scroll", o["sw"] <= o["iw"] + 1, o)
            g = pg.evaluate(GAPS)
            limit = 140 if w < 900 else 220
            rec(f"{vn}: no empty vertical gap over {limit}px", g[0] <= limit, f"largest {g[0]}px at y={g[1]}")
            small = pg.evaluate("""[...document.querySelectorAll('a,button,input')].filter(e => { const r = e.getBoundingClientRect(); return r.width && r.height && e.offsetParent && !e.closest('.ctys,.occ,.rail,footer') && r.height < 44 && !e.closest('.find'); }).map(e => (e.textContent||e.name||'').trim().slice(0,20))""")
            rec(f"{vn}: touch targets at least 44px", not small, small[:5])
            nav = pg.evaluate("""(() => { const v = s => { const e = document.querySelector(s); return !!e && getComputedStyle(e).display !== 'none'; }; return {burger: v('#burger'), links: v('.nav'), dock: v('.dock'), search: v('.findd')}; })()""")
            if w < 900:
                rec(f"{vn}: phone navigation (menu button + bottom bar, desktop links hidden)", nav["burger"] and nav["dock"] and not nav["links"], nav)
                pg.click("#burger"); pg.wait_for_timeout(200)
                st = pg.evaluate("[!document.querySelector('#sheet').hidden, document.activeElement.className, document.querySelector('#burger').getAttribute('aria-expanded')]")
                if vn == "phone-390":
                    pg.screenshot(path=str(out / f"{vn}-menu.png"))
                pg.keyboard.press("Escape"); pg.wait_for_timeout(150)
                st2 = pg.evaluate("[document.querySelector('#sheet').hidden, document.activeElement.id]")
                rec(f"{vn}: menu opens with focus inside and closes on Escape back to the button", st[0] and st[1] == "x" and st[2] == "true" and st2 == [True, "burger"], [st, st2])
                last = pg.evaluate("(() => { const d = document.querySelector('.dock').getBoundingClientRect(); return [Math.round(d.top), innerHeight]; })()")
                pg.evaluate("scrollTo(0, document.scrollingElement.scrollHeight)"); pg.wait_for_timeout(300)
                cov = pg.evaluate("(() => { const n = document.querySelector('footer .note').getBoundingClientRect(), d = document.querySelector('.dock').getBoundingClientRect(); return n.bottom <= d.top + 1; })()")
                rec(f"{vn}: bottom bar never covers the last line of the page", cov, last)
            else:
                rec(f"{vn}: desktop navigation (links + search, no menu button or bottom bar)", nav["links"] and nav["search"] and not nav["burger"] and not nav["dock"], nav)
                pg.click("#exploreBtn"); pg.wait_for_timeout(150)
                op = pg.evaluate("[!document.querySelector('#exploreMenu').hidden, document.querySelector('#exploreBtn').getAttribute('aria-expanded')]")
                if vn == "desktop-1366":
                    pg.screenshot(path=str(out / f"{vn}-explore.png"))
                pg.keyboard.press("Escape"); pg.wait_for_timeout(100)
                cl = pg.evaluate("[document.querySelector('#exploreMenu').hidden, document.activeElement.id]")
                rec(f"{vn}: Explore menu opens and closes on Escape", op == [True, "true"] and cl == [True, "exploreBtn"], [op, cl])
            pg.evaluate("document.activeElement && document.activeElement.blur(); scrollTo(0,0)"); pg.mouse.move(1, h - 2); pg.wait_for_timeout(300)
            if vn in ("phone-390", "phone-320", "desktop-1366", "ipad-portrait"):
                pg.screenshot(path=str(out / f"{vn}-top.png"))
                pg.add_style_tag(content=".dock{display:none!important}")   # the fixed bottom bar would be stamped mid-page in a full-page capture
                pg.screenshot(path=str(out / f"{vn}-full.png"), full_page=True)
            n = pg.evaluate("[document.querySelectorAll('#rail .tile').length, document.querySelectorAll('#occ a').length, document.querySelectorAll('#ctys a').length]")
            rec(f"{vn}: signature, occasion and country lists filled", n[0] == 5 and n[1] >= 6 and n[2] >= 6, n)
            rec(f"{vn}: no page errors", not errs, errs[:3])
            ctx.close()
        # links open the catalogue already filtered
        ctx = b.new_context(viewport={"width": 390, "height": 844}); pg = ctx.new_page()
        pg.goto(base + "home-preview.html"); pg.wait_for_timeout(600)
        href = pg.get_attribute("#occ a", "href"); pg.goto(base + href); pg.wait_for_timeout(800)
        st = pg.evaluate("[document.querySelector('button[data-k=fam][aria-pressed=true]')?.dataset.v, document.querySelector('#count').textContent]")
        rec("occasion link opens the catalogue filtered", st[0] and st[0] != "All", st)
        pg.goto(base + "catalog.html?q=palace"); pg.wait_for_timeout(800)
        st = pg.evaluate("[document.querySelector('#q').value, document.querySelector('#count').textContent]")
        rec("search from the menu filters the catalogue", st[0] == "palace" and not st[1].startswith("0"), st)
        # reduced motion: final frame shown still, no film animation
        ctx2 = b.new_context(viewport={"width": 390, "height": 844}, reduced_motion="reduce"); pg = ctx2.new_page()
        pg.goto(base + "home-preview.html"); pg.wait_for_function("document.querySelector('#screen').classList.contains('ready')", timeout=15000); pg.wait_for_timeout(600)
        rm = pg.evaluate("[document.querySelector('#screen').className, +getComputedStyle(document.querySelector('.f3')).opacity]")
        rec("reduced motion shows the finished frame without the film", "done" in rm[0] and "run" not in rm[0] and rm[1] == 1, rm)
        b.close()
    srv.shutdown()
    bad = [r for r in results if not r["pass"]]
    print(f"\n{len(results) - len(bad)}/{len(results)} passed")
    (out / "home-preview-qa.json").write_text(json.dumps(results, indent=1))
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
