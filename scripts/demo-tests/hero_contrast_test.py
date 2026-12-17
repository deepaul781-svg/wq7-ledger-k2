"""A sample's own courtyard picture with its own typography (no light-mode rescue) at seven sizes.

Each courtyard text line is measured against the picture behind it with the text, its glow and the names' foil fill hidden (the foil is a background clipped to the text, so hiding
the colour alone leaves it painted), by the same rule as
hero_tone_test: contrast of the line's actual colour against both the darkest and the brightest 10% of those pixels, the
worse of the two must be >= 4.5:1 (>= 3:1 for the large names; for the names' two-colour foil, the lower stop counts).
  1 the sample's real hero picture is the one on screen, and data-hero matches the sample (no light opt-in unless the sample sets it)
  2 every line passes at every size
  3 negative control: a scratch copy with a labelled synthetic courtyard of the opposite brightness in place of the picture
    (light behind default white text; dark behind opted-in light-courtyard text), same typography, must fail at every size,
    so the measurement can fail
Usage: python3 hero_contrast_test.py <web dir> <out dir> [slug]   (default slug cinematic-birthday)
"""
import asyncio, functools, http.server, io, json, os, re, shutil, sys, threading
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from playwright.async_api import async_playwright

WEB, OUT = sys.argv[1], sys.argv[2]; SLUG = sys.argv[3] if len(sys.argv) > 3 else "cinematic-birthday"; os.makedirs(OUT, exist_ok=True)
SIZES = [("phone", 390, 844), ("large-phone", 430, 932), ("small-phone", 320, 568), ("landscape-phone", 844, 390),
         ("ipad-landscape", 1180, 820), ("ipad-portrait", 820, 1180), ("narrow-split", 375, 1024)]
LINES_SEL = ["#dear", "#intro", "#names .foil", "#title", "#when", "#where"]
NAMES = ["greeting", "blessing", "names", "invitation line", "date and time", "place"]
sj = open(f"{WEB}/demo/films/samples.js").read(); DATA = json.loads(sj[sj.index("=") + 1:].strip().rstrip(";")); S = DATA[SLUG]
TONE = S.get("heroTone")
LINES, FAILS = [], []
def check(n, ok, d=""):
    l = f"{'PASS' if ok else 'FAIL'}  {n}{('  ' + str(d)) if d not in ('', None) else ''}"; print(l, flush=True); LINES.append(l)
    if not ok: FAILS.append(l)
def lum(c):
    c = np.asarray(c, float) / 255; c = np.where(c <= .03928, c / 12.92, ((c + .055) / 1.055) ** 2.4); return c @ [.2126, .7152, .0722]
def ratio(a, b): return (max(a, b) + .05) / (min(a, b) + .05)
def parse(c):
    n = [float(x) for x in re.findall(r"[\d.]+", c)]
    return [v * 255 for v in n[:3]] if c.startswith("color(") else n[:3]

def opposite_fixture(path):
    W, H = 1024, 1536; y = np.linspace(0, 1, H)[:, None, None]
    top, bottom = ([40, 30, 26], [22, 18, 16]) if TONE == "light" else ([252, 244, 228], [238, 214, 186])
    im = Image.fromarray(((np.array(top) * (1 - y) + np.array(bottom) * y) * np.ones((H, W, 3))).astype(np.uint8))
    im = im.filter(ImageFilter.GaussianBlur(2)); ImageDraw.Draw(im).text((10, 1520), "TEST FIXTURE - NOT ARTWORK", fill=(128, 128, 128)); im.save(path, quality=90)

def scratch():
    d = "/tmp/hero-contrast/neg"; shutil.rmtree(d, ignore_errors=True); shutil.copytree(WEB, d)
    opposite_fixture(f"{d}/demo/films/{SLUG}/hero.jpg"); return d

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
PORTS = iter(range(8960, 8990))
def serve(root):
    port = next(PORTS); h = functools.partial(Quiet, directory=root)
    threading.Thread(target=http.server.ThreadingHTTPServer(("127.0.0.1", port), h).serve_forever, daemon=True).start(); return port

COLOURS = """(sels) => { const probe = c => { const e = document.createElement('span'); e.style.color = c; document.body.append(e); const v = getComputedStyle(e).color; e.remove(); return v; };
  return sels.map(s => { const e = document.querySelector(s), r = e.getBoundingClientRect();
    const cols = s.includes('foil') ? (document.documentElement.dataset.hero === 'light' ? [probe('var(--heroinkd)'), probe('var(--foild)')] : [probe('#fff9ee'), probe('var(--g1)')])
                                    : [getComputedStyle(e).color];
    return { rect: [r.left, r.top + scrollY, r.width, r.height], cols }; }); }"""

async def contrast(pg):
    await pg.evaluate("scrollTo(0, 0)"); await pg.wait_for_timeout(200)
    info = await pg.evaluate(COLOURS, LINES_SEL)
    await pg.add_style_tag(content=".hero .dear,.hero .intro,.hero .intro *,.hero h1,.hero h1 *,.hero .title,.hero .when,.hero .where{color:transparent!important;-webkit-text-fill-color:transparent!important;text-shadow:none!important;filter:none!important}.hero h1 .foil{background:none!important}")
    await pg.wait_for_timeout(200); img = np.asarray(Image.open(io.BytesIO(await pg.screenshot(full_page=True))).convert("RGB"))
    out = []
    for nm, it in zip(NAMES, info):
        x, y, w, h = [int(round(v)) for v in it["rect"]]; crop = img[max(0, y):y + h, max(0, x):x + w].reshape(-1, 3); L = np.sort(lum(crop))
        lo, hi = L[int(len(L) * .1)], L[int(len(L) * .9) - 1]
        r = min(min(ratio(lum(parse(c)), lo), ratio(lum(parse(c)), hi)) for c in it["cols"])
        out.append((nm, round(float(r), 2), 3.0 if nm == "names" else 4.5))
    return out

async def open_page(b, port, w, h):
    mobile = min(w, h) < 600
    c = await b.new_context(viewport={"width": w, "height": h}, has_touch=mobile, is_mobile=mobile and w < 900, reduced_motion="reduce")
    pg = await c.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
    await pg.goto(f"http://127.0.0.1:{port}/demo/film.html?open=1&x={SLUG}"); await pg.wait_for_function("window.__lkOpened === true"); await pg.wait_for_timeout(300)
    return c, pg, errs

async def main():
    check(f"{SLUG} has its own courtyard picture", "hero" in S.get("art", {}), S.get("art"))
    real, neg = serve(WEB), serve(scratch())
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for name, w, h in SIZES:
            tag = f"{name} {w}x{h}"
            c, pg, errs = await open_page(b, real, w, h)
            st = await pg.evaluate("""() => ({ hero: document.documentElement.dataset.hero || null,
                bg: [...document.querySelectorAll('#hero, #hero *')].map(e => getComputedStyle(e).backgroundImage).find(v => v.includes('hero.jpg')) || '' })""")
            check(f"{tag}: the sample's real hero picture is on screen and typography is the sample's own (data-hero {TONE or 'unset'})",
                  f"/films/{SLUG}/hero.jpg" in st["bg"] and st["hero"] == TONE and not errs, f"data-hero {st['hero']}; errors {len(errs)}")
            res = await contrast(pg); await c.close()
            check(f"{tag}: every line meets 4.5:1 (names 3:1), worst of darkest/brightest 10%", all(r >= n for _, r, n in res), "; ".join(f"{a} {r}:1" for a, r, _ in res))
            c, pg, _ = await open_page(b, neg, w, h); res = await contrast(pg); await c.close()
            check(f"{tag}: negative control (synthetic {'dark' if TONE == 'light' else 'light'} courtyard, same typography) correctly fails", not all(r >= n for _, r, n in res), "; ".join(f"{a} {r}:1" for a, r, _ in res))
        await b.close()
    s = f"{len(LINES) - len(FAILS)} passed, {len(FAILS)} failed"; print(s)
    open(f"{OUT}/results.txt", "w").write("\n".join(LINES + [s]) + "\n"); sys.exit(1 if FAILS else 0)

asyncio.run(main())
