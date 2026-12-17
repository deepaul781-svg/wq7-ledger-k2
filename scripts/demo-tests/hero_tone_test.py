"""Opt-in light courtyard typography (sample heroTone:"light") at seven sizes.

Each courtyard text line is measured against the picture behind it with the text and its glow hidden: contrast of the
line's actual colour against both the darkest and the brightest 10% of those pixels, the worse of the two must be
>= 4.5:1 (>= 3:1 for the large names; for the names' two-colour foil, the lighter-contrast stop counts).
Scenarios, each in its own scratch copy of the site with a labelled synthetic courtyard (never artwork):
  A light picture + light mode           -> must pass at every size
  B dark picture + default (no opt-in)   -> must pass at every size
  C light picture + default              -> must fail (why the opt-in exists)
  D dark picture + light mode            -> must fail (the opt-in is a per-template choice, not automatic)
  G names measurement samples only the picture: with the text and the foil fill hidden, the pixels behind the names equal
    those with the heading made invisible; negative control: hiding only the text colour leaves the foil in the sample
  E default typography unchanged: computed styles of every courtyard element of every sample without the opt-in are
    identical to a reference tree (the previous commit), at every size.
Optionally, F: a supplied courtyard picture with light mode (--candidate <image>) -> reported per size.

Usage: python3 hero_tone_test.py <web dir> <reference web dir> <out dir> [--candidate <image>]
"""
import asyncio, functools, http.server, io, json, os, shutil, sys, threading
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from playwright.async_api import async_playwright

WEB, REF, OUT = sys.argv[1], sys.argv[2], sys.argv[3]; os.makedirs(OUT, exist_ok=True)
CAND = sys.argv[sys.argv.index("--candidate") + 1] if "--candidate" in sys.argv else None
SIZES = [("phone", 390, 844), ("large-phone", 430, 932), ("small-phone", 320, 568), ("landscape-phone", 844, 390),
         ("ipad-landscape", 1180, 820), ("ipad-portrait", 820, 1180), ("narrow-split", 375, 1024)]
SLUG = "european-chateau"; LINES_SEL = ["#dear", "#intro", "#names .foil", "#title", "#when", "#where"]
NAMES = ["greeting", "blessing", "names", "invitation line", "date and time", "place"]
LINES, FAILS = [], []
def check(n, ok, d=""):
    l = f"{'PASS' if ok else 'FAIL'}  {n}{('  ' + str(d)) if d not in ('', None) else ''}"; print(l, flush=True); LINES.append(l)
    if not ok: FAILS.append(l)
def lum(c):
    c = np.asarray(c, float) / 255; c = np.where(c <= .03928, c / 12.92, ((c + .055) / 1.055) ** 2.4); return c @ [.2126, .7152, .0722]
def ratio(a, b): return (max(a, b) + .05) / (min(a, b) + .05)

def synthetic(kind, path):
    """labelled synthetic courtyards shaped like the briefs: framing foliage at the top, a calm middle, a busier band at the bottom"""
    rnd = np.random.default_rng(7); W, H = 1024, 1536
    if kind == "light":
        y = np.linspace(0, 1, H)[:, None, None]; sky = (np.array([252, 244, 228]) * (1 - y) + np.array([238, 214, 186]) * y) * np.ones((H, W, 3))
        im = Image.fromarray(sky.astype(np.uint8)); d = ImageDraw.Draw(im)
        for _ in range(260):   # roses and leaves framing the top corners
            x0 = int(rnd.choice([rnd.integers(0, 330), rnd.integers(690, 1024)])); y0 = int(rnd.integers(0, 520)); r = int(rnd.integers(18, 55))
            d.ellipse([x0 - r, y0 - r, x0 + r, y0 + r], fill=tuple(int(v) for v in rnd.choice([[96, 128, 72], [236, 226, 206], [176, 150, 196], [120, 150, 90]])))
        for _ in range(420):   # garden, chateau and balustrade band at the bottom, mid-tones
            x0 = int(rnd.integers(0, 1024)); y0 = int(rnd.integers(1000, 1536)); r = int(rnd.integers(14, 60))
            d.ellipse([x0 - r, y0 - r, x0 + r, y0 + r], fill=tuple(int(v) for v in rnd.choice([[120, 140, 92], [205, 196, 176], [150, 160, 120], [226, 214, 190], [96, 112, 80]])))
        im = im.filter(ImageFilter.GaussianBlur(3))
    else:
        y = np.linspace(0, 1, H)[:, None, None]; sky = (np.array([40, 30, 26]) * (1 - y) + np.array([22, 18, 16]) * y) * np.ones((H, W, 3))
        im = Image.fromarray(sky.astype(np.uint8)); d = ImageDraw.Draw(im)
        for _ in range(200):
            x0 = int(rnd.integers(0, 1024)); y0 = int(rnd.integers(0, 1536)); r = int(rnd.integers(3, 14))
            d.ellipse([x0 - r, y0 - r, x0 + r, y0 + r], fill=tuple(int(v) for v in rnd.choice([[230, 170, 90], [90, 60, 40], [60, 70, 50]])))
        im = im.filter(ImageFilter.GaussianBlur(2))
    ImageDraw.Draw(im).text((10, 1520), "TEST FIXTURE - NOT ARTWORK", fill=(128, 128, 128)); im.save(path, quality=90)

def scratch(name, picture, tone):
    d = f"/tmp/hero-tone/{name}"; shutil.rmtree(d, ignore_errors=True); shutil.copytree(WEB, d)
    if picture: shutil.copy(picture, f"{d}/demo/films/{SLUG}/hero.jpg")
    p = f"{d}/demo/films/samples.js"; t = open(p).read(); head = t[:t.index("=") + 1]; data = json.loads(t[t.index("=") + 1:].strip().rstrip(";"))
    if picture: data[SLUG]["art"]["hero"] = "hero.jpg"
    if tone: data[SLUG]["heroTone"] = tone
    else: data[SLUG].pop("heroTone", None)   # the scenario decides; the sample's own setting must not leak in
    open(p, "w").write("/* SCRATCH COPY FOR TESTS, NOT FOR USE */" + head[head.index("window"):] + " " + json.dumps(data, ensure_ascii=False) + ";\n")
    return d

PORTS = iter(range(8930, 8999))
def serve(root):
    port = next(PORTS); h = functools.partial(http.server.SimpleHTTPRequestHandler, directory=root); h.log_message = lambda *a: None
    threading.Thread(target=http.server.ThreadingHTTPServer(("127.0.0.1", port), h).serve_forever, daemon=True).start(); return port

COLOURS = """(sels) => { const probe = c => { const e = document.createElement('span'); e.style.color = c; document.body.append(e); const v = getComputedStyle(e).color; e.remove(); return v; };
  return sels.map(s => { const e = document.querySelector(s), r = e.getBoundingClientRect();
    const cols = s.includes('foil') ? (document.documentElement.dataset.hero === 'light' ? [probe('var(--heroinkd)'), probe('var(--foild)')] : ['rgb(243, 212, 143)', 'rgb(255, 249, 238)'])
                                    : [getComputedStyle(e).color];
    return { rect: [r.left, r.top + scrollY, r.width, r.height], cols }; }); }"""
def parse(c):
    import re
    n = [float(x) for x in re.findall(r"[\d.]+", c)]
    return [v * 255 for v in n[:3]] if c.startswith("color(") else n[:3]

# Hide every courtyard line before sampling the picture behind it. The names' foil is a gradient background clipped to
# the text, so making the colour transparent leaves it painted: its fill must be removed too, or the "picture" sample
# behind the names is partly the foil itself (scenario G checks this on screen, with a negative control).
HIDE_TEXT_ONLY = ".hero .dear,.hero .intro,.hero .intro *,.hero h1,.hero h1 *,.hero .title,.hero .when,.hero .where{color:transparent!important;-webkit-text-fill-color:transparent!important;text-shadow:none!important;filter:none!important}"
HIDE = HIDE_TEXT_ONLY + ".hero h1 .foil{background:none!important}"

async def behind_names(pg, hide):
    """pixels behind the names line with the given hiding, and with the whole heading made invisible (the true picture)"""
    await pg.evaluate("scrollTo(0, 0)"); await pg.wait_for_timeout(200)
    r = await pg.evaluate("(() => { const r = document.querySelector('#names .foil').getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; })()")
    clip = dict(x=r[0], y=r[1], width=max(1, r[2]), height=max(1, r[3]))
    st = await pg.add_style_tag(content=hide); await pg.wait_for_timeout(200); a = np.asarray(Image.open(io.BytesIO(await pg.screenshot(clip=clip))).convert("RGB")).astype(int)
    await st.evaluate("e => e.remove()"); st = await pg.add_style_tag(content=".hero h1{visibility:hidden!important}"); await pg.wait_for_timeout(200)
    b = np.asarray(Image.open(io.BytesIO(await pg.screenshot(clip=clip))).convert("RGB")).astype(int); await st.evaluate("e => e.remove()")
    return float(np.abs(a - b).max(2).mean()), int(np.abs(a - b).max())

async def contrast(pg):
    await pg.evaluate("scrollTo(0, 0)"); await pg.wait_for_timeout(200)
    info = await pg.evaluate(COLOURS, LINES_SEL)
    await pg.add_style_tag(content=HIDE)
    await pg.wait_for_timeout(200); img = np.asarray(Image.open(io.BytesIO(await pg.screenshot(full_page=True))).convert("RGB"))
    out = []
    for nm, it in zip(NAMES, info):
        x, y, w, h = [int(round(v)) for v in it["rect"]]; crop = img[max(0, y):y + h, max(0, x):x + w].reshape(-1, 3); L = np.sort(lum(crop))
        lo, hi = L[int(len(L) * .1)], L[int(len(L) * .9) - 1]
        r = min(min(ratio(lum(parse(c)), lo), ratio(lum(parse(c)), hi)) for c in it["cols"])
        out.append((nm, round(float(r), 2), 3.0 if nm == "names" else 4.5))
    return out

async def open_page(b, port, w, h, slug=SLUG):
    mobile = min(w, h) < 600
    c = await b.new_context(viewport={"width": w, "height": h}, has_touch=mobile, is_mobile=mobile and w < 900, reduced_motion="reduce")
    pg = await c.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
    await pg.goto(f"http://127.0.0.1:{port}/demo/film.html?open=1&x={slug}"); await pg.wait_for_function("window.__lkOpened === true"); await pg.wait_for_timeout(300)
    return c, pg, errs

STYLE = """() => [...document.querySelectorAll('#hero, #hero *')].map(e => { const s = getComputedStyle(e);
  return [e.id || e.className, s.color, s.textShadow, s.filter, s.backgroundImage.split(location.origin).join(''), s.font, s.webkitTextFillColor]; })"""

async def main():
    os.makedirs("/tmp/hero-tone", exist_ok=True); synthetic("light", "/tmp/hero-tone/light.jpg"); synthetic("dark", "/tmp/hero-tone/dark.jpg")
    runs = {"A light picture + light mode": (scratch("A", "/tmp/hero-tone/light.jpg", "light"), True),
            "B dark picture + default": (scratch("B", "/tmp/hero-tone/dark.jpg", None), True),
            "C light picture + default": (scratch("C", "/tmp/hero-tone/light.jpg", None), False),
            "D dark picture + light mode": (scratch("D", "/tmp/hero-tone/dark.jpg", "light"), False)}
    if CAND: runs["F supplied courtyard + light mode"] = (scratch("F", CAND, "light"), None)
    foil_slugs = [x for x in ("cinematic-birthday", "royal-punjabi") if x in json.loads(open(f"{WEB}/demo/films/samples.js").read().split("=", 1)[1].strip().rstrip(";"))]
    ports = {k: serve(v[0]) for k, v in runs.items()}; pw, pr = serve(WEB), serve(REF)
    sj = open(f"{WEB}/demo/films/samples.js").read(); DATA = json.loads(sj[sj.index("=") + 1:].strip().rstrip(";"))
    defaults = [s for s, d in DATA.items() if d.get("heroTone") != "light"]
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for name, w, h in SIZES:
            tag = f"{name} {w}x{h}"
            for label, (root, expect) in runs.items():
                c, pg, errs = await open_page(b, ports[label], w, h); res = await contrast(pg); await c.close()
                ok = all(r >= need for _, r, need in res); detail = "; ".join(f"{n} {r}:1" for n, r, _ in res)
                if expect is None: check(f"{tag}: {label}: every line meets 4.5:1 (names 3:1), worst of darkest/brightest 10%", ok, detail)
                elif expect: check(f"{tag}: {label}: every line meets 4.5:1 (names 3:1), worst of darkest/brightest 10%", ok and not errs, detail)
                else: check(f"{tag}: {label}: correctly fails (negative control)", not ok, detail)
            for fs in foil_slugs:   # G: the names measurement samples only the picture (heavy Yeseva One and script Great Vibes names)
                c, pg, _ = await open_page(b, pw, w, h, fs); good = await behind_names(pg, HIDE); bad = await behind_names(pg, HIDE_TEXT_ONLY); await c.close()
                check(f"{tag}: G {fs}: with text and foil hidden, the pixels behind the names equal the picture with the heading invisible (mean <= 2 levels)", good[0] <= 2, f"mean {good[0]:.2f}, max {good[1]}")
                check(f"{tag}: G {fs}: negative control: hiding only the text colour leaves the foil in the sample (mean > 2 levels)", bad[0] > 2, f"mean {bad[0]:.2f}, max {bad[1]}")
            same = []
            for slug in defaults:
                c1, p1, _ = await open_page(b, pw, w, h, slug); s1 = await p1.evaluate(STYLE); await c1.close()
                c2, p2, _ = await open_page(b, pr, w, h, slug); s2 = await p2.evaluate(STYLE); await c2.close()
                same.append((slug, s1 == s2, len(s1)))
            check(f"{tag}: E default typography unchanged: every courtyard element's computed style identical to the reference, all {len(defaults)} default samples",
                  all(x[1] for x in same), ", ".join(f"{s} {'same' if ok else 'DIFFERS'} ({n} elements)" for s, ok, n in same))
        await b.close()
    s = f"{len(LINES) - len(FAILS)} passed, {len(FAILS)} failed"; print(s)
    open(f"{OUT}/results.txt", "w").write("\n".join(LINES + [s]) + "\n"); sys.exit(1 if FAILS else 0)

asyncio.run(main())
