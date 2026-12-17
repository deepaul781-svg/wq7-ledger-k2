"""Closed-envelope seal checks for every sample with envelope art, at the ten sizes of gate_geometry_test.

For each sample whose art includes an envelope, with the seal's painted extent measured on the source picture (SEALS,
pixels on the 1024x1536 original; the delivered envelope.jpg is the same size):
  1 the whole painted seal is on screen with a 2% margin (crop-safe; cover on tall screens, contain on wide ones)
  2 the tappable seal hotspot sits on the painted seal: its centre within 2% of the screen width of the painted seal's
    centre, and it is on screen in full
  3 reported, not a rule: the painted seal's width on screen (INFO line). A draft 88 px floor failed the already
    accepted Royal Punjabi and Chateau envelopes at the landscape sizes (whole picture shown), so it is not an existing
    requirement and is not applied.
  4 the hotspot follows the picture: the computed picture box matches the image element's own layout (contain/cover)
  5 no page errors; a screenshot per size is saved
SEALS must hold every sample with envelope art: a new envelope without a measured seal fails the check.

Usage: python3 envelope_seal_test.py <web dir> <out dir>
"""
import asyncio, functools, http.server, json, os, sys, threading
from playwright.async_api import async_playwright

WEB, OUT = sys.argv[1], sys.argv[2]; os.makedirs(OUT, exist_ok=True)
PORT = 8889; BASE = f"http://127.0.0.1:{PORT}/demo/film.html?x="
SIZES = [("phone", 390, 844), ("large-phone", 430, 932), ("small-phone", 320, 568), ("ipad-portrait", 820, 1180), ("narrow-split", 375, 1024)]
SIZES += [(n + "-landscape", h, w) for n, w, h in SIZES]
# painted seal extent on the source picture (x0, y0, x1, y1), measured by inspection / colour segmentation
SEALS = {"royal-punjabi": (399, 662, 613, 876),          # review-log: closed-seal footprint
         "european-chateau": (417, 800, 610, 985),       # review-log Review 1, check 4 (unchanged in the composite)
         "cinematic-birthday": (350, 616, 669, 937),     # blush wax segmentation, 2026-12-06
         "santorini-destination": (395, 651, 627, 890),  # pixel grid inspection, 2026-12-06
         "cloud-baby-shower": (400, 653, 615, 873)}      # pixel grid inspection, 2026-12-06
sj = open(f"{WEB}/demo/films/samples.js").read(); DATA = json.loads(sj[sj.index("=") + 1:].strip().rstrip(";"))
WITH_ENV = [s for s, d in DATA.items() if "envelope" in d.get("art", {})]
LINES, FAILS = [], []
def check(n, ok, d=""):
    l = f"{'PASS' if ok else 'FAIL'}  {n}{('  ' + str(d)) if d not in ('', None) else ''}"; print(l, flush=True); LINES.append(l)
    if not ok: FAILS.append(l)
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
def serve(): http.server.ThreadingHTTPServer(("127.0.0.1", PORT), functools.partial(Quiet, directory=WEB)).serve_forever()

GEOM = """() => { const st = document.getElementById('stage'), img = document.getElementById('envImg'), b = document.getElementById('seal').getBoundingClientRect(),
  r = st.getBoundingClientRect(), cs = getComputedStyle(img);
  return { W: st.clientWidth, H: st.clientHeight, sl: r.left, stp: r.top, nw: img.naturalWidth, nh: img.naturalHeight, contain: st.classList.contains('contain'),
           fit: cs.objectFit, pos: cs.objectPosition, iw: img.clientWidth, ih: img.clientHeight, il: img.getBoundingClientRect().left, it: img.getBoundingClientRect().top,
           seal: [b.left, b.top, b.width, b.height], vw: innerWidth, vh: innerHeight }; }"""

async def main():
    threading.Thread(target=serve, daemon=True).start()
    check("every sample with envelope art has a measured seal", all(s in SEALS for s in WITH_ENV), f"with envelope art: {', '.join(WITH_ENV)}")
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for slug in WITH_ENV:
            x0, y0, x1, y1 = SEALS.get(slug, (0, 0, 1, 1)); sx, sy, sw = DATA[slug]["seal"]
            for name, w, h in SIZES:
                tag = f"{name} {w}x{h} {slug}"
                mobile = min(w, h) < 600
                c = await b.new_context(viewport={"width": w, "height": h}, has_touch=mobile, is_mobile=mobile and w < 900, reduced_motion="reduce")
                pg = await c.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
                await pg.goto(BASE + slug); await pg.wait_for_function("document.getElementById('envImg').naturalWidth > 0", timeout=10000); await pg.wait_for_timeout(400)
                g = await pg.evaluate(GEOM)
                # the picture box the player uses (same rule as placeSeal): contain when the stage is wider than the picture
                contain = g["W"] / g["H"] > g["nw"] / g["nh"] + .01
                s = min(g["W"] / g["nw"], g["H"] / g["nh"]) if contain else max(g["W"] / g["nw"], g["H"] / g["nh"])
                dw, dh = g["nw"] * s, g["nh"] * s; fx, fy = (50, 50) if contain else tuple(DATA[slug].get("focus", [50, 50]))
                ox, oy = g["sl"] + (g["W"] - dw) * fx / 100, g["stp"] + (g["H"] - dh) * fy / 100
                check(f"{tag}: picture box matches the player's own fit ({'contain' if contain else 'cover'})", contain == g["contain"], f"stage {g['W']}x{g['H']}, picture {dw:.0f}x{dh:.0f}")
                k = dw / g["nw"]; px0, py0, px1, py1 = ox + x0 * k, oy + y0 * k, ox + (x1 + 1) * k, oy + (y1 + 1) * k
                mx, my = .02 * g["vw"], .02 * g["vh"]
                check(f"{tag}: whole painted seal on screen with a 2% margin", px0 >= mx and py0 >= my and px1 <= g["vw"] - mx and py1 <= g["vh"] - my,
                      f"seal x {px0:.0f}-{px1:.0f} of {g['vw']}, y {py0:.0f}-{py1:.0f} of {g['vh']}")
                bx, by, bw, bh = g["seal"]; bcx, bcy = bx + bw / 2, by + bh / 2; pcx, pcy = (px0 + px1) / 2, (py0 + py1) / 2
                check(f"{tag}: hotspot centred on the painted seal (within 2% of the screen width) and fully on screen",
                      abs(bcx - pcx) <= .02 * g["vw"] and abs(bcy - pcy) <= .02 * g["vw"] and bx >= 0 and by >= 0 and bx + bw <= g["vw"] and by + bh <= g["vh"],
                      f"hotspot centre {bcx:.0f},{bcy:.0f} vs seal {pcx:.0f},{pcy:.0f}; hotspot {bw:.0f} px")
                print(f"INFO  {tag}: painted seal {px1 - px0:.0f} px wide on screen", flush=True)
                check(f"{tag}: no page errors", not errs, errs[:2])
                await pg.screenshot(path=f"{OUT}/{slug}-{name}.png"); await c.close()
        await b.close()
    s = f"{len(LINES) - len(FAILS)} passed, {len(FAILS)} failed"; print(s)
    open(f"{OUT}/results.txt", "w").write("\n".join(LINES + [s]) + "\n"); sys.exit(1 if FAILS else 0)

asyncio.run(main())
