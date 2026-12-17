"""Portrait checks for web/demo/film.html at seven sizes, for every sample with a portrait (each with its own head boxes).

Checks: the portrait loads at its built size (720x900) in a 4:5 frame of width min(78%, 300 px) with a fully rounded
top; its alt text is the sample's own; both heads (boxes measured on the 1122x1402 source by inspection and checked by
lockin-art/check_art.py) lie wholly inside the frame's rendered arched clip with a 2% margin, at the start and at the
peak of the slow zoom; with the animation off (reduced motion) the same holds; if the portrait fails to load, the frame
goes too; a sample without a portrait shows no frame; axe clean once settled; no page errors.

Usage: python3 portrait_test.py <web dir> <out dir>   (AXE env: path to axe.min.js)
"""
import asyncio, functools, http.server, json, os, sys, threading
from playwright.async_api import async_playwright

WEB, OUT = sys.argv[1], sys.argv[2]; os.makedirs(OUT, exist_ok=True)
AXE = os.environ.get("AXE", "/tmp/nm/node_modules/axe-core/axe.min.js")
PORT = 8885; BASE = f"http://127.0.0.1:{PORT}/demo/film.html?open=1&x="
SIZES = [("phone", 390, 844), ("large-phone", 430, 932), ("small-phone", 320, 568), ("landscape-phone", 844, 390),
         ("ipad-landscape", 1180, 820), ("ipad-portrait", 820, 1180), ("narrow-split", 375, 1024)]
# head boxes measured by inspection on each 1122x1402 source and checked by lockin-art/check_art.py
SOURCES = {"royal-punjabi": ((1122, 1402), {"groom (pagri and kalgi included)": (252, 325, 520, 642), "bride (hair and maang tikka included)": (593, 475, 800, 640)}),
           "european-chateau": ((1122, 1402), {"bride (hair and floral comb included)": (428, 550, 532, 642), "groom (hair included)": (578, 500, 680, 596)}),
           "cinematic-birthday": ((1122, 1402), {"Ava (hair and earrings included)": (448, 378, 612, 540)}),
           "santorini-destination": ((1122, 1402), {"Isla (hair and bougainvillea crown included)": (337, 445, 550, 600), "Mateo (hair and beard included)": (587, 402, 725, 535)}),
           "cloud-baby-shower": ((1122, 1402), {"Chloe (hair and flower included)": (250, 461, 544, 676), "Sam (hair and beard included)": (528, 402, 775, 630)})}
sj = open(f"{WEB}/demo/films/samples.js").read(); ALL = json.loads(sj[sj.index("=") + 1:].strip().rstrip(";"))
PORTRAITS = [s for s in SOURCES if "portrait" in ALL.get(s, {}).get("art", {})]
NO_PORTRAIT = next((s for s, d in ALL.items() if "portrait" not in d.get("art", {})), None)
STUB_PORTRAIT = NO_PORTRAIT is None   # every sample now has a portrait: serve one without it, for this check only
if STUB_PORTRAIT: NO_PORTRAIT = "cloud-baby-shower"
def no_portrait_samples():
    d = json.loads(json.dumps(ALL)); d[NO_PORTRAIT]["art"].pop("portrait", None)
    return "/* TEST STUB: " + NO_PORTRAIT + " portrait removed for the no-portrait check only */ window.LK_SAMPLES = " + json.dumps(d, ensure_ascii=False) + ";\n"
LINES, FAILS = [], []
def check(n, ok, d=""):
    l = f"{'PASS' if ok else 'FAIL'}  {n}{('  ' + str(d)) if d not in ('', None) else ''}"; print(l, flush=True); LINES.append(l)
    if not ok: FAILS.append(l)
def serve():
    h = functools.partial(http.server.SimpleHTTPRequestHandler, directory=WEB); h.log_message = lambda *a: None
    http.server.ThreadingHTTPServer(("127.0.0.1", PORT), h).serve_forever()

# every head box point, mapped through the image's current on-screen rectangle (which includes the zoom transform),
# must fall inside the frame's inner clip: the padding box, whose top is a semicircle of radius half its width
INSIDE = """(heads) => { const f = document.querySelector('.portrait'), i = f.querySelector('img'), fr = f.getBoundingClientRect(), cs = getComputedStyle(f);
  const bw = parseFloat(cs.borderLeftWidth), L = fr.left + bw, T = fr.top + bw, Wd = fr.width - 2 * bw, Hd = fr.height - 2 * bw, R = Wd / 2, m = .02 * Wd;
  const ir = i.getBoundingClientRect(), res = {};
  for (const [name, [u0, v0, u1, v1]] of Object.entries(heads)) {
    let ok = true, worst = Infinity;
    for (let k = 0; k <= 8; k++) for (const [u, v] of [[u0 + (u1 - u0) * k / 8, v0], [u0 + (u1 - u0) * k / 8, v1], [u0, v0 + (v1 - v0) * k / 8], [u1, v0 + (v1 - v0) * k / 8]]) {
      const x = ir.left + u * ir.width, y = ir.top + v * ir.height;
      let d = Math.min(x - L, L + Wd - x, y - T, T + Hd - y);
      if (y < T + R) d = Math.min(d, R - Math.hypot(x - (L + R), y - (T + R)));
      worst = Math.min(worst, d); if (d < m) ok = false; }
    res[name] = [ok, Math.round(worst * 10) / 10, Math.round(m * 10) / 10]; }
  return res; }"""

async def run(p, name, w, h):
    for slug in PORTRAITS: await run_one(p, name, w, h, slug)

async def run_one(p, name, w, h, slug):
    (SW, SH), HEADS = SOURCES[slug]; RP = ALL[slug]
    tag = f"{name} {w}x{h} {slug}"; mobile = min(w, h) < 600; b = await p.chromium.launch()
    c = await b.new_context(viewport={"width": w, "height": h}, has_touch=mobile, is_mobile=mobile and w < 900); pg = await c.new_page()
    errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
    await pg.goto(BASE + slug); await pg.wait_for_function("window.__lkOpened === true")
    await pg.evaluate("document.querySelector('.portrait').scrollIntoView({ block: 'center' })")
    await pg.wait_for_function("document.querySelector('.portrait img').complete && document.querySelector('.portrait img').naturalWidth > 0"); await pg.wait_for_timeout(1200)
    g = await pg.evaluate("""(() => { const f = document.querySelector('.portrait'), i = f.querySelector('img'), r = f.getBoundingClientRect(), s = f.parentElement, cs = getComputedStyle(s);
      const inner = s.getBoundingClientRect().width - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - parseFloat(cs.borderLeftWidth) - parseFloat(cs.borderRightWidth), fcs = getComputedStyle(f);
      return { nat: [i.naturalWidth, i.naturalHeight], w: r.width, h: r.height, inner, fit: getComputedStyle(i).objectFit, alt: i.alt,
        tl: fcs.borderTopLeftRadius, bl: fcs.borderBottomLeftRadius, anims: i.getAnimations().length }; })()""")
    check(f"{tag}: portrait loads at its built size (720x900)", g["nat"] == [720, 900], g["nat"])
    want = min(.78 * g["inner"], 300)
    check(f"{tag}: frame is 4:5 at min(78%, 300 px) with a fully rounded top", abs(g["w"] - want) <= 1 and abs(g["h"] / g["w"] - 1.25) < .01 and g["tl"] == "999px" and g["fit"] == "cover", f"{g['w']:.0f}x{g['h']:.0f} (want {want:.0f} wide), top radius {g['tl']}")
    check(f"{tag}: alt text is the sample's own description", g["alt"] == RP["portraitAlt"], g["alt"])
    heads = {k: [x0 / SW, y0 / SH, x1 / SW, y1 / SH] for k, (x0, y0, x1, y1) in HEADS.items()}
    if g["anims"]:
        for state, t in (("start of the zoom", 0), ("peak of the zoom", 14000)):
            await pg.evaluate(f"document.querySelector('.portrait img').getAnimations().forEach(a => {{ a.pause(); a.currentTime = {t}; }})"); await pg.wait_for_timeout(60)
            r = await pg.evaluate(INSIDE, heads)
            check(f"{tag}: both heads wholly inside the arched frame (2% margin) at the {state}", all(v[0] for v in r.values()), "; ".join(f"{k.split(' ')[0]} clearance {v[1]} px (min {v[2]})" for k, v in r.items()))
    else:
        check(f"{tag}: portrait zoom animation present", False, "no animation found")
    await pg.screenshot(path=f"{OUT}/{name}-{slug}-portrait.png")
    for i in range(await pg.locator("#inv .sec").count()): await pg.locator("#inv .sec").nth(i).scroll_into_view_if_needed(); await pg.wait_for_timeout(60)
    await pg.wait_for_function("document.querySelectorAll('#inv .sec.pre').length === 0", timeout=8000)
    left = await pg.evaluate("Promise.race([Promise.all(document.getAnimations().filter(a => a.effect && a.effect.getComputedTiming().endTime !== Infinity).map(a => a.finished.catch(() => null))).then(() => 0), new Promise(r => setTimeout(() => r(-1), 8000))])")
    await pg.add_script_tag(path=AXE)
    vio = await pg.evaluate("axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa'] } }).then(r => r.violations.map(x => x.id + ':' + x.nodes.length + ' ' + x.nodes.map(n => n.target.join(' ')).join(' / ')))")
    check(f"{tag}: axe (WCAG 2.1 AA) once settled: no violations", left == 0 and not vio, vio or ("not settled" if left else ""))
    check(f"{tag}: no page errors", not errs, errs[:2])
    await c.close()
    # reduced motion: no zoom, heads still inside
    c = await b.new_context(viewport={"width": w, "height": h}, reduced_motion="reduce"); pg = await c.new_page()
    await pg.goto(BASE + slug); await pg.wait_for_function("window.__lkOpened === true")
    await pg.evaluate("document.querySelector('.portrait').scrollIntoView({ block: 'center' })"); await pg.wait_for_function("document.querySelector('.portrait img').complete")
    r = await pg.evaluate(INSIDE, heads); n = await pg.evaluate("document.querySelector('.portrait img').getAnimations().length")
    check(f"{tag}: reduced motion: no zoom, both heads inside the arched frame", n == 0 and all(v[0] for v in r.values()), f"animations {n}")
    # failed load removes the frame; a sample without a portrait shows none
    pg2 = await c.new_page(); e2 = []; pg2.on("pageerror", lambda e: e2.append(str(e)))
    await pg2.route(f"**/{slug}/portrait.jpg", lambda r: r.fulfill(status=404, body="")); await pg2.goto(BASE + slug); await pg2.wait_for_function("window.__lkOpened === true")
    await pg2.evaluate("document.querySelector('.portrait') && document.querySelector('.portrait').scrollIntoView()"); await pg2.wait_for_timeout(800)
    pg3 = await c.new_page()
    if STUB_PORTRAIT: await pg3.route("**/films/samples.js", lambda r: r.fulfill(status=200, content_type="text/javascript", body=no_portrait_samples()))
    await pg3.goto(BASE + NO_PORTRAIT); await pg3.wait_for_function("window.__lkOpened === true")
    o = [await pg2.evaluate("document.querySelectorAll('.portrait').length"), await pg3.evaluate("document.querySelectorAll('.portrait').length")]
    check(f"{tag}: failed load removes the frame; a sample without a portrait shows none; no errors", o == [0, 0] and not e2, o)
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
