"""Entrance-door geometry checks for web/demo/film.html, using a TEMPORARY TEST FIXTURE image (never real artwork).

The fixture is a 2:3 picture whose left half is blue and right half green (seam at exactly the middle), with true
circles and a border. The script copies the web folder to a scratch directory, puts the fixture in as the Royal
Punjabi gate picture there only, and checks at ten screen sizes (five portrait, five landscape):
  - the door picture keeps its true proportions, covers the scene, is cropped equally on both sides, and its
    seam lands exactly mid-screen (from the computed layout and from the pixels of a screenshot);
  - the doors open, the courtyard is revealed and the invitation follows, with keyboard focus on it;
  - reduced motion skips the doors; RSVP works afterwards; no page errors.
The repository and its art are never modified.

Usage: python3 gate_geometry_test.py <web dir> <fixture.jpg> <out dir>
"""
import asyncio, functools, http.server, io, json, os, re, shutil, sys, tempfile, threading
from PIL import Image
from playwright.async_api import async_playwright

WEB, FIXTURE, OUT = sys.argv[1], sys.argv[2], sys.argv[3]; os.makedirs(OUT, exist_ok=True)
SCRATCH = tempfile.mkdtemp(prefix="gate-fixture-web-"); shutil.copytree(WEB, SCRATCH, dirs_exist_ok=True)
shutil.copy(FIXTURE, f"{SCRATCH}/demo/films/royal-punjabi/gate.jpg")
sj = open(f"{SCRATCH}/demo/films/samples.js").read(); data = json.loads(sj[sj.index("=") + 1:].strip().rstrip(";"))
data["royal-punjabi"]["art"]["gate"] = "gate.jpg"
open(f"{SCRATCH}/demo/films/samples.js", "w").write("/* SCRATCH COPY WITH A TEST FIXTURE GATE, NOT FOR USE */\nwindow.LK_SAMPLES = " + json.dumps(data) + ";\n")
PORT = 8841; BASE = f"http://127.0.0.1:{PORT}/demo/film.html?x=royal-punjabi"
SIZES = [("phone", 390, 844), ("large-phone", 430, 932), ("small-phone", 320, 568), ("ipad-portrait", 820, 1180), ("narrow-split", 375, 1024)]
SIZES += [(n + "-landscape", h, w) for n, w, h in SIZES]
LINES, FAILS = [], []
def check(n, ok, d=""):
    l = f"{'PASS' if ok else 'FAIL'}  {n}{('  ' + str(d)) if d not in ('', None) else ''}"; print(l, flush=True); LINES.append(l)
    if not ok: FAILS.append(l)
def serve():
    h = functools.partial(http.server.SimpleHTTPRequestHandler, directory=SCRATCH); h.log_message = lambda *a: None
    http.server.ThreadingHTTPServer(("127.0.0.1", PORT), h).serve_forever()
px = lambda v: float(re.sub("px$", "", v))

async def run(p, name, w, h):
    tag = f"{name} {w}x{h}"; mobile = min(w, h) < 600
    b = await p.chromium.launch(); c = await b.new_context(viewport={"width": w, "height": h}, device_scale_factor=1, has_touch=mobile, is_mobile=mobile and w < 900)
    pg = await c.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
    await pg.goto(BASE); await pg.wait_for_function("window.__lkReady === true"); await pg.wait_for_timeout(500)
    await pg.focus("#seal"); await pg.keyboard.press("Enter")            # keyboard opening path
    await pg.wait_for_function("!document.getElementById('gate').hidden && document.getElementById('gate').classList.contains('shown') && !document.getElementById('gate').classList.contains('go')", timeout=12000, polling=20)
    g = await pg.evaluate("""(() => { const g = document.getElementById('gate'), l = g.querySelector('.l'), r = g.querySelector('.r'), cl = getComputedStyle(l), cr = getComputedStyle(r);
      return { D: window.__lkDoors, W: g.clientWidth, H: g.clientHeight, lw: l.offsetWidth, rl: r.offsetLeft, rw: r.offsetWidth,
               ls: cl.backgroundSize, rs: cr.backgroundSize, lp: cl.backgroundPosition, rp: cr.backgroundPosition }; })()""")
    lw_, lh_ = map(px, g["ls"].split()); rw_, rh_ = map(px, g["rs"].split())
    lx, ly = map(px, g["lp"].split()); rx, ry = map(px, g["rp"].split())
    W, H = g["W"], g["H"]; aspect = lw_ / lh_; true = g["D"]["nw"] / g["D"]["nh"]
    check(f"{tag}: door picture keeps its true 2:3 shape (not stretched)", abs(aspect / true - 1) < .002 and (lw_, lh_) == (rw_, rh_), f"{lw_:.1f}x{lh_:.1f} = {aspect:.4f} vs {true:.4f}")
    check(f"{tag}: picture covers the whole scene", lw_ >= W - .5 and lh_ >= H - .5, f"picture {lw_:.0f}x{lh_:.0f} over scene {W}x{H}")
    cropL, cropR, cropT, cropB = -lx, lw_ - W + lx, -ly, lh_ - H + ly
    check(f"{tag}: cropped equally from both sides and from top and bottom", abs(cropL - cropR) <= .5 and abs(cropT - cropB) <= .5, f"left {cropL:.1f} right {cropR:.1f} top {cropT:.1f} bottom {cropB:.1f}")
    seam = lx + lw_ / 2; same = abs((rx + g["rl"]) - lx) <= .5 and abs(ry - ly) <= .5
    check(f"{tag}: seam of the picture sits exactly mid-scene; both doors show one continuous picture", abs(seam - W / 2) <= .5 and same and g["rl"] == g["lw"], f"seam at {seam:.1f} of {W} (mid {W/2}); right door offset {rx:.1f}+{g['rl']}")
    await pg.wait_for_timeout(250)   # let the scene fade in a little; the doors start moving at 500 ms
    closed_go = await pg.evaluate("document.getElementById('gate').classList.contains('go')")
    await pg.screenshot(path=f"{OUT}/{name}-1-doors-closed.png"); shot = Image.open(f"{OUT}/{name}-1-doors-closed.png").convert("RGB")
    sx = (await pg.evaluate("document.getElementById('gate').getBoundingClientRect().left"))
    row = int(h * .12); cols = [(x, shot.getpixel((x, row))) for x in range(int(sx), int(sx + W))]
    # compare hue, not brightness (the scene is still fading in): blue side has blue >= green, green side green clearly above blue;
    # skip the dark circle outlines
    green = [x for x, (r_, g_, b_) in cols if g_ - b_ >= 4 and g_ > 30]; blue = [x for x, (r_, g_, b_) in cols if b_ >= g_ and b_ > 30 and (not green or x < min(green))]
    edge = (max(blue) + 1 + min(green)) / 2 if blue and green else None
    check(f"{tag}: on screen (doors still closed), the blue/green seam of the test picture is at the centre", not closed_go and edge is not None and abs(edge - (sx + W / 2)) <= 1.5, f"seam pixel {edge} vs centre {sx + W/2}")
    await pg.wait_for_function("document.getElementById('gate').classList.contains('go')", timeout=5000)
    await pg.wait_for_timeout(1300); await pg.screenshot(path=f"{OUT}/{name}-2-doors-opening.png")
    ang = await pg.evaluate("getComputedStyle(document.querySelector('#gate .l')).transform")
    check(f"{tag}: doors are swinging open", ang not in ("none", "matrix(1, 0, 0, 1, 0, 0)"), ang[:40])
    await pg.wait_for_function("window.__lkOpened === true", timeout=8000); await pg.wait_for_timeout(1200)
    st = await pg.evaluate("[document.getElementById('gate').hidden, document.activeElement.id, document.getElementById('gate').inert]")
    check(f"{tag}: after the doors, the invitation is shown with focus on it and the door scene out of the way", st == [True, "inv", True], st)
    await pg.screenshot(path=f"{OUT}/{name}-3-invitation.png")
    await pg.locator("#rsvp").scroll_into_view_if_needed(); await pg.check("input[name=att][value=yes]"); await pg.click("#send"); await pg.wait_for_selector("#replyCard")
    check(f"{tag}: RSVP works after the door scene; no page errors", not errs, errs[:2])
    await c.close()
    # reduced motion: no door scene at all
    c = await b.new_context(viewport={"width": w, "height": h}, reduced_motion="reduce"); pg = await c.new_page()
    await pg.goto(BASE); await pg.wait_for_function("window.__lkReady === true")
    await pg.evaluate("window.__gateSeen = false; new MutationObserver(() => { if (!document.getElementById('gate').hidden) window.__gateSeen = true; }).observe(document.getElementById('gate'), {attributes: true})")
    await pg.focus("#seal"); await pg.keyboard.press("Enter"); await pg.wait_for_function("window.__lkOpened === true", timeout=4000); await pg.wait_for_timeout(300)
    check(f"{tag}: reduced motion skips the doors entirely", await pg.evaluate("window.__gateSeen === false && document.getElementById('gate').hidden"))
    await c.close(); await b.close()

async def main():
    threading.Thread(target=serve, daemon=True).start(); await asyncio.sleep(.4)
    async with async_playwright() as p:
        for n, w, h in SIZES:
            try: await run(p, n, w, h)
            except Exception as e: check(f"{n} {w}x{h}: run crashed", False, repr(e)[:300])
    open(f"{OUT}/gate-results.txt", "w").write("TEMPORARY TEST FIXTURE (not artwork): " + os.path.basename(FIXTURE) + "\n" + "\n".join(LINES) + f"\n\n{len(LINES)-len(FAILS)} passed, {len(FAILS)} failed\n")
    shutil.rmtree(SCRATCH, ignore_errors=True)
    print(f"\n{len(LINES)-len(FAILS)} passed, {len(FAILS)} failed"); sys.exit(1 if FAILS else 0)

asyncio.run(main())
