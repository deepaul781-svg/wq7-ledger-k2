"""Real-art door scene -> courtyard transition for one sample, at the ten sizes of gate_geometry_test.

For a sample whose art has both a gate and a courtyard (default european-chateau): after a keyboard opening the door
scene appears; the real door picture keeps its true 2:3 shape, covers the scene, is cropped equally on both sides and
top/bottom, and its seam sits exactly mid-scene with both doors showing one continuous picture (computed layout); on
screen, with the doors still closed, the picture's meeting line (dark, or glowing for the Birthday brass doors) is within
3 px of the scene centre (pixels); the
doors swing open; the courtyard follows with the invitation focused and the door scene out of the way, the courtyard
picture in place (and light courtyard typography if the sample opts in); RSVP works. Also: the skip button during
the doors reaches the invitation within 1 s; reduced motion shows no door scene; if the door picture fails to load
(404) there is no door scene, the invitation still opens, and no failure message is shown; no page errors.

Usage: python3 gate_transition_test.py <web dir> <out dir> [slug]
"""
import asyncio, functools, http.server, json, os, re, sys, threading
import numpy as np
from PIL import Image
from playwright.async_api import async_playwright

WEB, OUT = sys.argv[1], sys.argv[2]; SLUG = sys.argv[3] if len(sys.argv) > 3 else "european-chateau"; os.makedirs(OUT, exist_ok=True)
sj = open(f"{WEB}/demo/films/samples.js").read(); D = json.loads(sj[sj.index("=") + 1:].strip().rstrip(";"))[SLUG]
assert "gate" in D["art"] and "hero" in D["art"], "sample needs both a gate and a courtyard picture"
# the meeting line the frozen art check uses for this sample's doors: dark iron gates meet on a dark line; the Birthday
# brass doors (check_gate.py --theme birthday) meet on a glowing seam. Same 3 px tolerance. GATE_SEAM overrides it (controls only).
SEAM = os.environ.get("GATE_SEAM") or ("bright" if SLUG in ("cinematic-birthday",) else "dark")
PORT = 8887; BASE = f"http://127.0.0.1:{PORT}/demo/film.html?x={SLUG}"
SIZES = [("phone", 390, 844), ("large-phone", 430, 932), ("small-phone", 320, 568), ("ipad-portrait", 820, 1180), ("narrow-split", 375, 1024)]
SIZES += [(n + "-landscape", h, w) for n, w, h in SIZES]
LINES, FAILS = [], []
def check(n, ok, d=""):
    l = f"{'PASS' if ok else 'FAIL'}  {n}{('  ' + str(d)) if d not in ('', None) else ''}"; print(l, flush=True); LINES.append(l)
    if not ok: FAILS.append(l)
def serve():
    h = functools.partial(http.server.SimpleHTTPRequestHandler, directory=WEB); h.log_message = lambda *a: None
    http.server.ThreadingHTTPServer(("127.0.0.1", PORT), h).serve_forever()
px = lambda v: float(re.sub("px$", "", v))

async def ctx(b, w, h, **kw):
    mobile = min(w, h) < 600
    c = await b.new_context(viewport={"width": w, "height": h}, device_scale_factor=1, has_touch=mobile, is_mobile=mobile and w < 900, **kw)
    pg = await c.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e))); return c, pg, errs

async def run(p, name, w, h):
    tag = f"{name} {w}x{h} {SLUG}"; b = await p.chromium.launch()
    c, pg, errs = await ctx(b, w, h)
    await pg.goto(BASE); await pg.wait_for_function("window.__lkReady === true"); await pg.wait_for_timeout(500)
    await pg.focus("#seal"); await pg.keyboard.press("Enter")
    await pg.wait_for_function("!document.getElementById('gate').hidden && document.getElementById('gate').classList.contains('shown') && !document.getElementById('gate').classList.contains('go')", timeout=12000, polling=20)
    g = await pg.evaluate("""(() => { const g = document.getElementById('gate'), l = g.querySelector('.l'), r = g.querySelector('.r'), cl = getComputedStyle(l), cr = getComputedStyle(r);
      return { D: window.__lkDoors, W: g.clientWidth, H: g.clientHeight, lw: l.offsetWidth, rl: r.offsetLeft, ls: cl.backgroundSize, rs: cr.backgroundSize,
               lp: cl.backgroundPosition, rp: cr.backgroundPosition, img: cl.backgroundImage, left: g.getBoundingClientRect().left }; })()""")
    lw_, lh_ = map(px, g["ls"].split()); rw_, rh_ = map(px, g["rs"].split()); lx, ly = map(px, g["lp"].split()); rx, ry = map(px, g["rp"].split())
    W, H = g["W"], g["H"]; aspect = lw_ / lh_; true = g["D"]["nw"] / g["D"]["nh"]
    check(f"{tag}: door scene uses this sample's own gate picture", f"{SLUG}/{D['art']['gate']}" in g["img"], g["img"][-60:])
    check(f"{tag}: door picture keeps its true 2:3 shape (not stretched)", abs(aspect / true - 1) < .002 and (lw_, lh_) == (rw_, rh_), f"{lw_:.1f}x{lh_:.1f} = {aspect:.4f} vs {true:.4f}")
    check(f"{tag}: picture covers the whole scene", lw_ >= W - .5 and lh_ >= H - .5, f"picture {lw_:.0f}x{lh_:.0f} over scene {W}x{H}")
    cropL, cropR, cropT, cropB = -lx, lw_ - W + lx, -ly, lh_ - H + ly
    check(f"{tag}: cropped equally from both sides and from top and bottom", abs(cropL - cropR) <= .5 and abs(cropT - cropB) <= .5, f"left {cropL:.1f} right {cropR:.1f} top {cropT:.1f} bottom {cropB:.1f}")
    seam = lx + lw_ / 2; same = abs((rx + g["rl"]) - lx) <= .5 and abs(ry - ly) <= .5
    check(f"{tag}: seam of the picture sits exactly mid-scene; both doors show one continuous picture", abs(seam - W / 2) <= .5 and same and g["rl"] == g["lw"], f"seam at {seam:.1f} of {W}")
    await pg.wait_for_timeout(250); closed = not await pg.evaluate("document.getElementById('gate').classList.contains('go')")
    await pg.screenshot(path=f"{OUT}/{name}-1-doors-closed.png"); a = np.asarray(Image.open(f"{OUT}/{name}-1-doors-closed.png").convert("L")).astype(float)
    x0 = int(g["left"]); band = a[int(h * .3):int(h * .7), x0:x0 + W].mean(0); c0, r0 = W // 2, max(4, int(W * .03))
    if SEAM == "dark":
        dark = c0 - r0 + int(np.argmin(band[c0 - r0:c0 + r0 + 1]))
        check(f"{tag}: on screen (doors still closed), the dark meeting line is within 3 px of the scene centre", closed and abs(dark - W / 2) <= 3, f"darkest column {dark} vs centre {W / 2:.1f}")
    else:
        lit = c0 - r0 + int(np.argmax(band[c0 - r0:c0 + r0 + 1]))
        check(f"{tag}: on screen (doors still closed), the glowing meeting line is within 3 px of the scene centre", closed and abs(lit - W / 2) <= 3, f"brightest column {lit} vs centre {W / 2:.1f}")
    await pg.wait_for_function("document.getElementById('gate').classList.contains('go')", timeout=5000)
    await pg.wait_for_timeout(1300); ang = await pg.evaluate("getComputedStyle(document.querySelector('#gate .l')).transform")
    check(f"{tag}: doors are swinging open", ang not in ("none", "matrix(1, 0, 0, 1, 0, 0)"), ang[:40])
    await pg.wait_for_function("window.__lkOpened === true", timeout=8000); await pg.wait_for_timeout(1200)
    st = await pg.evaluate("""[document.getElementById('gate').hidden, document.activeElement.id, document.getElementById('gate').inert,
      getComputedStyle(document.querySelector('.hero .bg')).backgroundImage, document.documentElement.dataset.hero || 'default']""")
    want_tone = D.get("heroTone", "default")
    check(f"{tag}: courtyard follows: invitation focused, door scene out of the way, courtyard picture in place, typography '{want_tone}'",
          st[:3] == [True, "inv", True] and f"{SLUG}/{D['art']['hero']}" in st[3] and st[4] == want_tone, st[:3] + [st[3][-40:], st[4]])
    await pg.screenshot(path=f"{OUT}/{name}-2-courtyard.png")
    await pg.locator("#rsvp").scroll_into_view_if_needed(); await pg.check("input[name=att][value=yes]"); await pg.click("#send"); await pg.wait_for_selector("#replyCard")
    check(f"{tag}: RSVP works after the door scene; no page errors", not errs, errs[:2]); await c.close()
    # skip during the doors
    c, pg, errs = await ctx(b, w, h)
    await pg.goto(BASE); await pg.wait_for_function("window.__lkReady === true"); await pg.wait_for_timeout(400)
    await pg.click("#seal"); await pg.wait_for_function("document.getElementById('gate').classList.contains('go')", timeout=12000); await pg.wait_for_timeout(300)
    t = await pg.evaluate("performance.now()"); await pg.click("#skipFx"); await pg.wait_for_function("window.__lkOpened === true", timeout=3000)
    dt = await pg.evaluate(f"performance.now() - {t}"); await pg.wait_for_timeout(350); st = await pg.evaluate("[document.activeElement.id, document.getElementById('gate').hidden]")
    check(f"{tag}: skipping during the doors reaches the invitation within 1 s with focus on it", dt < 1000 and st == ["inv", True] and not errs, f"{dt:.0f} ms, {st}"); await c.close()
    # reduced motion: no door scene
    c, pg, errs = await ctx(b, w, h, reduced_motion="reduce")
    await pg.goto(BASE); await pg.wait_for_function("window.__lkReady === true")
    await pg.evaluate("window.__gateSeen = false; new MutationObserver(() => { if (!document.getElementById('gate').hidden) window.__gateSeen = true; }).observe(document.getElementById('gate'), { attributes: true })")
    await pg.focus("#seal"); await pg.keyboard.press("Enter"); await pg.wait_for_function("window.__lkOpened === true", timeout=4000); await pg.wait_for_timeout(300)
    st = await pg.evaluate("[window.__gateSeen, document.activeElement.id]")
    check(f"{tag}: reduced motion: no door scene, straight to the invitation", st == [False, "inv"] and not errs, st); await c.close()
    # door picture fails to load: no door scene, the invitation still opens, no failure message
    c, pg, errs = await ctx(b, w, h)
    await pg.route(f"**/{SLUG}/{D['art']['gate']}", lambda r: r.fulfill(status=404, body=""))
    await pg.goto(BASE); await pg.wait_for_function("window.__lkReady === true")
    await pg.evaluate("window.__gateSeen = false; new MutationObserver(() => { if (!document.getElementById('gate').hidden) window.__gateSeen = true; }).observe(document.getElementById('gate'), { attributes: true })")
    await pg.focus("#seal"); await pg.keyboard.press("Enter"); await pg.wait_for_function("window.__lkOpened === true", timeout=12000); await pg.wait_for_timeout(300)
    st = await pg.evaluate("[window.__gateSeen, document.activeElement.id, document.getElementById('toast').textContent]")
    check(f"{tag}: broken door picture (404): no door scene, invitation opens, no failure message; no page errors", st[0] is False and st[1] == "inv" and "didn't load" not in st[2] and not errs, st)
    await c.close(); await b.close()

async def main():
    threading.Thread(target=serve, daemon=True).start()
    async with async_playwright() as p:
        for n, w, h in SIZES:
            try: await run(p, n, w, h)
            except Exception as e: check(f"{n} {w}x{h}: scenario completed", False, f"{type(e).__name__}: {str(e).splitlines()[0][:140]}")
    s = f"{len(LINES) - len(FAILS)} passed, {len(FAILS)} failed"; print(s)
    open(f"{OUT}/results.txt", "w").write("\n".join(LINES + [s]) + "\n"); sys.exit(1 if FAILS else 0)

asyncio.run(main())
