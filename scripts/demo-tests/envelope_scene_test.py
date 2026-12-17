"""Envelope-scene checks for web/demo/film.html at seven sizes, with a TEMPORARY TEST FIXTURE standing in for the
open-envelope picture (never real artwork; copied only into a scratch folder).

Checks: closed and open pictures share one zoom timeline on every animation frame (no doubling) and the zoom starts
from the breathing scale at the tap (no jump); the open picture fades in fully before the glow; the seal hotspot maps
to the measured closed-seal centre (49.8% / 50.3%); the crack flash plays centred on that closed seal (tracked
through the zoom) and has fully finished before the open picture starts to appear (no overlap on any frame); screens wider than the picture show it whole (contain, centred, true shape, neutral
sides, no zoom crop) while taller screens keep filling the screen; keyboard opening, focus, RSVP, reduced motion, axe,
and contrast of the envelope-screen text over the picture.

Usage: python3 envelope_scene_test.py <web dir> <open-envelope fixture.jpg> <out dir>   (AXE env: path to axe.min.js)
"""
import asyncio, functools, http.server, io, json, os, shutil, sys, tempfile, threading
from PIL import Image
from playwright.async_api import async_playwright

WEB, FIXTURE, OUT = sys.argv[1], sys.argv[2], sys.argv[3]; os.makedirs(OUT, exist_ok=True)
AXE = os.environ.get("AXE", "/tmp/nm/node_modules/axe-core/axe.min.js")
SCRATCH = tempfile.mkdtemp(prefix="envopen-fixture-web-"); shutil.copytree(WEB, SCRATCH, dirs_exist_ok=True)
shutil.copy(FIXTURE, f"{SCRATCH}/demo/films/royal-punjabi/envelope-open.jpg")
sj = open(f"{SCRATCH}/demo/films/samples.js").read(); data = json.loads(sj[sj.index("=") + 1:].strip().rstrip(";"))
data["royal-punjabi"]["art"]["envelope_open"] = "envelope-open.jpg"
open(f"{SCRATCH}/demo/films/samples.js", "w").write("/* SCRATCH COPY WITH A TEST FIXTURE OPEN ENVELOPE, NOT FOR USE */\nwindow.LK_SAMPLES = " + json.dumps(data) + ";\n")
SEAL = data["royal-punjabi"]["seal"]; assert SEAL[:2] == [49.8, 50.3], SEAL  # measured closed-seal centre
PORT = 8881; BASE = f"http://127.0.0.1:{PORT}/demo/film.html?x=royal-punjabi"
SIZES = [("phone", 390, 844), ("large-phone", 430, 932), ("small-phone", 320, 568), ("landscape-phone", 844, 390),
         ("ipad-landscape", 1180, 820), ("ipad-portrait", 820, 1180), ("narrow-split", 375, 1024)]
LINES, FAILS = [], []
def check(n, ok, d=""):
    l = f"{'PASS' if ok else 'FAIL'}  {n}{('  ' + str(d)) if d not in ('', None) else ''}"; print(l, flush=True); LINES.append(l)
    if not ok: FAILS.append(l)
def serve():
    h = functools.partial(http.server.SimpleHTTPRequestHandler, directory=SCRATCH); h.log_message = lambda *a: None
    http.server.ThreadingHTTPServer(("127.0.0.1", PORT), h).serve_forever()
def lum(rgb):
    c = [x / 255 for x in rgb]; c = [x / 12.92 if x <= .03928 else ((x + .055) / 1.055) ** 2.4 for x in c]; return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]
def ratio(a, b): a, b = max(a, b), min(a, b); return (a + .05) / (b + .05)

GEOM = """(() => { const st = document.getElementById('stage'), a = document.getElementById('envImg'), W = st.clientWidth, H = st.clientHeight, nw = a.naturalWidth, nh = a.naturalHeight;
  const contain = st.classList.contains('contain'), s = contain ? Math.min(W / nw, H / nh) : Math.max(W / nw, H / nh), dw = nw * s, dh = nh * s;
  const cs = getComputedStyle(a), [px, py] = cs.objectPosition.split(' ').map(v => parseFloat(v) / 100), ox = (W - dw) * px, oy = (H - dh) * py;
  const seal = document.getElementById('seal').getBoundingClientRect(), sr = st.getBoundingClientRect(), o = getComputedStyle(document.getElementById('envOpen'));
  return { W, H, contain, fit: cs.objectFit, sameFit: cs.objectFit === o.objectFit && cs.objectPosition === o.objectPosition,
    visX: [-ox / dw * 100, (W - ox) / dw * 100], visY: [-oy / dh * 100, (H - oy) / dh * 100], shown: [ox, oy, dw, dh], aspect: dw / dh, nat: nw / nh,
    sealAt: [(seal.x + seal.width / 2 - sr.x - ox) / dw * 100, (seal.y + seal.height / 2 - sr.y - oy) / dh * 100],
    sealOn: seal.left >= sr.left && seal.right <= sr.right && seal.top >= sr.top && seal.bottom <= sr.bottom }; })()"""

async def run(p, name, w, h):
    tag = f"{name} {w}x{h}"; mobile = min(w, h) < 600
    b = await p.chromium.launch(args=["--autoplay-policy=no-user-gesture-required"])
    c = await b.new_context(viewport={"width": w, "height": h}, has_touch=mobile, is_mobile=mobile and w < 900); pg = await c.new_page()
    errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
    await pg.goto(BASE); await pg.wait_for_function("window.__lkReady === true && document.getElementById('envOpen').complete"); await pg.wait_for_timeout(700)
    g = await pg.evaluate(GEOM); wide = g["W"] / g["H"] > g["nat"] + .01
    check(f"{tag}: {'wider than the picture: whole picture shown (contain)' if wide else 'taller than the picture: fills the screen (cover), unchanged'}",
          g["contain"] == wide and g["fit"] == ("contain" if wide else "cover") and g["sameFit"], f"scene {g['W']}x{g['H']}, fit {g['fit']}")
    check(f"{tag}: picture keeps its true shape", abs(g["aspect"] / g["nat"] - 1) < .002, f"{g['aspect']:.4f} vs {g['nat']:.4f}")
    if wide:
        full = g["visX"][0] <= .01 and g["visX"][1] >= 99.99 and g["visY"][0] <= .01 and g["visY"][1] >= 99.99
        cen = abs(g["shown"][0] - (g["W"] - g["shown"][2]) / 2) < .5
        check(f"{tag}: entire picture visible and centred (card can rise anywhere in the frame)", full and cen, f"visible x {g['visX'][0]:.1f}-{g['visX'][1]:.1f}%, y {g['visY'][0]:.1f}-{g['visY'][1]:.1f}%, left gap {g['shown'][0]:.1f}px")
        shot = Image.open(io.BytesIO(await pg.screenshot())).convert("RGB"); sx = int((w - g["W"]) / 2)
        side = shot.getpixel((sx + max(2, int(g["shown"][0] / 2)), int(h * .5)))
        check(f"{tag}: sides are a soft neutral (not stretched picture)", g["shown"][0] > 4 and abs(side[0] - side[2]) < 40 and min(side) > 170, f"side pixel {side}")
    check(f"{tag}: seal hotspot sits on the measured closed-seal centre (49.8% / 50.3% of the picture) and is fully on screen",
          abs(g["sealAt"][0] - SEAL[0]) < .2 and abs(g["sealAt"][1] - SEAL[1]) < .2 and g["sealOn"], f"{g['sealAt'][0]:.2f}% / {g['sealAt'][1]:.2f}%")
    await pg.screenshot(path=f"{OUT}/{name}-1-envelope.png")
    # envelope-screen text contrast over the picture (text hidden, brightest 10% behind each line)
    sel = ["#whoSmall", "#whoName", "#tapHint", "#skip"]
    rects = await pg.evaluate("(s) => s.map(q => { const r = document.querySelector(q).getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; })", sel)
    await pg.add_style_tag(content="#stage .who,#stage .who *,#stage .tapline,#stage .tapline *{color:transparent!important;text-shadow:none!important}#stage .seal{visibility:hidden}")
    await pg.wait_for_timeout(120); img = Image.open(io.BytesIO(await pg.screenshot())).convert("RGB")
    res = []
    for q, (x, y, ww, hh), need in zip(sel, rects, [4.5, 3.0, 4.5, 4.5]):
        crop = img.crop((max(0, int(x)), max(0, int(y)), min(img.width, int(x + ww)), min(img.height, int(y + hh)))); L = sorted(lum(px) for px in crop.get_flattened_data())
        res.append((q, round(ratio(lum((255, 248, 236)), L[int(len(L) * .9) - 1]), 2), need))
    check(f"{tag}: envelope-screen text contrast over the picture meets WCAG (worst case)", all(r >= n for _, r, n in res), "; ".join(f"{q} {r}:1 (needs {n})" for q, r, n in res))
    await pg.reload(); await pg.wait_for_function("window.__lkReady === true && document.getElementById('envOpen').complete"); await pg.wait_for_timeout(1500)
    await axe_check(pg, tag)
    # record both pictures' zoom and the open picture's opacity on every frame from the tap
    await pg.evaluate("""(() => { const a = document.getElementById('envImg'), o = document.getElementById('envOpen'), st = document.getElementById('stage');
      const sc = e => { const m = getComputedStyle(e).transform; return m === 'none' ? 1 : +m.split('(')[1].split(',')[0]; };
      const fl = st.querySelector('.flash');
      window.__pre = sc(a); window.__f = []; const t0 = performance.now();
      const loop = () => { const r = fl.getBoundingClientRect(), sr = st.getBoundingClientRect();
        window.__f.push([performance.now() - t0, sc(a), sc(o), +getComputedStyle(o).opacity, st.classList.contains('blooming'),
          +getComputedStyle(fl).opacity, sc(fl), r.x + r.width / 2 - sr.x, r.y + r.height / 2 - sr.y]); if (performance.now() - t0 < 2600) requestAnimationFrame(loop); };
      document.getElementById('seal').addEventListener('click', () => { window.__f = []; requestAnimationFrame(loop); }, { capture: true, once: true }); })()""")
    await pg.focus("#seal"); await pg.keyboard.press("Enter"); await pg.wait_for_timeout(2700)
    f = await pg.evaluate("window.__f"); pre = await pg.evaluate("window.__pre")
    gap = max(abs(x[1] - x[2]) for x in f); first = f[0][1]
    check(f"{tag}: closed and open pictures zoom identically on every frame (no doubling)", gap < 1e-4, f"{len(f)} frames, largest difference {gap:.6f}")
    check(f"{tag}: zoom continues from the breathing scale at the tap (no jump)", abs(first - pre) < .003, f"before tap {pre:.4f}, first frame {first:.4f}")
    if wide: check(f"{tag}: whole picture stays in view during the opening (no zoom crop)", max(max(x[1], x[2]) for x in f) <= 1.0001, f"max scale {max(x[1] for x in f):.4f}")
    # crack flash: visible = opacity and size both above zero
    vis = [x for x in f if x[5] > .005 and x[6] > .01]
    def pic_pct(x):  # flash centre in picture % after undoing the zoom (about the scene centre) the closed picture has on that frame
        ox, oy, dw, dh = g["shown"]; cx, cy = g["W"] / 2, g["H"] / 2
        return [((x[7] - cx) / x[1] + cx - ox) / dw * 100, ((x[8] - cy) / x[1] + cy - oy) / dh * 100]
    dev = max((max(abs(a_ - b_) for a_, b_ in zip(pic_pct(x), SEAL[:2])) for x in vis), default=99)
    check(f"{tag}: crack flash plays centred on the closed seal ({SEAL[0]}% / {SEAL[1]}%) on every visible frame", len(vis) >= 5 and dev < .3,
          f"{len(vis)} visible frames, largest offset {dev:.3f}% of the picture")
    over = [x for x in f if x[5] > .005 and x[6] > .01 and x[3] > .001]
    lastf = max((x[0] for x in vis), default=None); firsto = next((x[0] for x in f if x[3] > .001), None)
    check(f"{tag}: crack flash has fully finished before the open picture starts to appear (no overlapping frame)",
          not over and lastf is not None and firsto is not None and lastf < firsto,
          f"flash last visible {lastf:.0f} ms, open picture first visible {firsto:.0f} ms, overlapping frames {len(over)}" if lastf is not None and firsto is not None else f"flash {lastf}, open {firsto}")
    bl = next((x for x in f if x[4]), None); full = next((x for x in f if x[3] >= .99), None)
    check(f"{tag}: open picture is fully shown before the glow", full is not None and (bl is None or full[0] <= bl[0]), f"fully shown at {full[0]:.0f} ms, glow at {bl[0] if bl else 'later'} ms" if full else "never fully shown")
    await pg.screenshot(path=f"{OUT}/{name}-2-opened-envelope.png")
    await pg.wait_for_function("window.__lkOpened === true", timeout=12000); await pg.wait_for_timeout(1000)
    st = await pg.evaluate("[document.activeElement.id, document.getElementById('stage').hidden]")
    check(f"{tag}: keyboard opening leads to the invitation with focus on it", st == ["inv", True], st)
    await pg.locator("#rsvp").scroll_into_view_if_needed(); await pg.check("input[name=att][value=yes]"); await pg.click("#send"); await pg.wait_for_selector("#replyCard")
    check(f"{tag}: RSVP works afterwards; no page errors", not errs, errs[:2])
    await c.close()
    # reduced motion
    c = await b.new_context(viewport={"width": w, "height": h}, reduced_motion="reduce"); pg = await c.new_page()
    await pg.goto(BASE); await pg.wait_for_function("window.__lkReady === true")
    g2 = await pg.evaluate(GEOM); anims = await pg.evaluate("document.getAnimations().length")
    await pg.focus("#seal"); await pg.keyboard.press("Enter"); await pg.wait_for_function("window.__lkOpened === true", timeout=4000)
    rm = await pg.evaluate("[document.getElementById('stage').hidden, document.getElementById('envOpen').getAnimations().length, document.activeElement.id]")
    check(f"{tag}: reduced motion: same layout, nothing animating, instant open, focus on the invitation", g2["contain"] == wide and anims == 0 and rm == [True, 0, "inv"], rm)
    await c.close(); await b.close()

async def axe_check(pg, tag):
    await pg.add_script_tag(path=AXE)
    v = await pg.evaluate("axe.run(document, {runOnly: {type: 'tag', values: ['wcag2a','wcag2aa','wcag21aa','wcag22aa','best-practice']}}).then(r => r.violations.map(v => v.id + ':' + v.impact))")
    check(f"{tag}: axe on the envelope screen: no violations", not v, v or "")

async def main():
    threading.Thread(target=serve, daemon=True).start(); await asyncio.sleep(.4)
    async with async_playwright() as p:
        for n, w, h in SIZES:
            try: await run(p, n, w, h)
            except Exception as e: check(f"{n} {w}x{h}: run crashed", False, repr(e)[:300])
    open(f"{OUT}/envelope-results.txt", "w").write("TEMPORARY TEST FIXTURE (not artwork): " + os.path.basename(FIXTURE) + "\n" + "\n".join(LINES) + f"\n\n{len(LINES)-len(FAILS)} passed, {len(FAILS)} failed\n")
    shutil.rmtree(SCRATCH, ignore_errors=True)
    print(f"\n{len(LINES)-len(FAILS)} passed, {len(FAILS)} failed"); sys.exit(1 if FAILS else 0)

asyncio.run(main())
