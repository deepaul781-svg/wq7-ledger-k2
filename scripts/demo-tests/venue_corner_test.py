"""Venue painting and corner ornament checks for web/demo/film.html at seven sizes (Royal Punjabi sample).

Checks: the venue painting loads at its built size, fills the venue section's width at its true 3:2 shape, blends
with multiply, and its alt text is the sample's neutral description (never the real venue's name); an "Illustration"
caption sits right under it, centred, in the existing small-print style with contrast >= 4.5, and goes away with the
painting if the painting fails to load; every section
shows the corner ornament top-left and, rotated, bottom-right at 96 px; no painted pixel of any ornament lies under
any visible text in its section, with the FAQ answers closed and all open (the ornament's own alpha mask against every
drawn text line box); axe runs once every fade and finite animation has finished; samples that have only a corner
ornament or ornament and venue painting (European Chateau) get the same ornament and overlap checks with their own
mask, plus the painting, neutral alt and caption checks when they have a painting (otherwise no painting); a
sample without art shows no painting, caption or ornament; axe clean; no page errors.

Usage: python3 venue_corner_test.py <web dir> <out dir>   (AXE env: path to axe.min.js)
"""
import asyncio, functools, http.server, json, os, sys, threading
import numpy as np
from PIL import Image
from playwright.async_api import async_playwright

WEB, OUT = sys.argv[1], sys.argv[2]; os.makedirs(OUT, exist_ok=True)
AXE = os.environ.get("AXE", "/tmp/nm/node_modules/axe-core/axe.min.js")
PORT = 8884; BASE = f"http://127.0.0.1:{PORT}/demo/film.html?open=1&x="
SIZES = [("phone", 390, 844), ("large-phone", 430, 932), ("small-phone", 320, 568), ("landscape-phone", 844, 390),
         ("ipad-landscape", 1180, 820), ("ipad-portrait", 820, 1180), ("narrow-split", 375, 1024)]
sj = open(f"{WEB}/demo/films/samples.js").read(); DATA = json.loads(sj[sj.index("=") + 1:].strip().rstrip(";"))
RP = DATA["royal-punjabi"]; VENUE = next(b for b in RP["invite"]["blocks"] if b["type"] == "venue")
def mask_of(slug): return (np.asarray(Image.open(f"{WEB}/demo/films/{slug}/corner.png").convert("RGBA").resize((96, 96), Image.LANCZOS))[..., 3] > 40).astype(int)
MASK = mask_of("royal-punjabi")
CORNER_ONLY = [s for s, d in DATA.items() if s != "royal-punjabi" and "corner" in d.get("art", {})]      # e.g. european-chateau
NO_ART = next((s for s, d in DATA.items() if not d.get("art")), None)                                    # a sample with no artwork
STUB_ART = NO_ART is None   # every sample now has art: serve one sample with its art list emptied, for this check only
if STUB_ART: NO_ART = "cloud-baby-shower"
def no_art_samples():
    d = json.loads(json.dumps(DATA)); d[NO_ART]["art"] = {}
    return "/* TEST STUB: " + NO_ART + " art removed for the no-art check only */ window.LK_SAMPLES = " + json.dumps(d, ensure_ascii=False) + ";\n"
LINES, FAILS = [], []
def check(n, ok, d=""):
    l = f"{'PASS' if ok else 'FAIL'}  {n}{('  ' + str(d)) if d not in ('', None) else ''}"; print(l, flush=True); LINES.append(l)
    if not ok: FAILS.append(l)
def serve():
    h = functools.partial(http.server.SimpleHTTPRequestHandler, directory=WEB); h.log_message = lambda *a: None
    http.server.ThreadingHTTPServer(("127.0.0.1", PORT), h).serve_forever()

SECS_STILL = "[...document.querySelectorAll('#inv .sec')].every(s => s.getAnimations().every(a => a.playState !== 'running'))"
GEO = """(mask) => { const out = []; const M = mask, N = 96;
  document.querySelectorAll('#inv .sec').forEach((sec, si) => {
    const tl = sec.querySelector('.crn.tl'), br = sec.querySelector('.crn.br'); if (!tl || !br) { out.push({ si, missing: true }); return; }
    const cs = getComputedStyle(tl), bs = getComputedStyle(br), a = tl.getBoundingClientRect(), b = br.getBoundingClientRect();
    const texts = []; const w = document.createTreeWalker(sec, NodeFilter.SHOW_TEXT, { acceptNode: n => n.textContent.trim() && !n.parentElement.closest('.crn,[hidden]') && n.parentElement.checkVisibility({ contentVisibilityAuto: true, visibilityProperty: true }) ? 1 : 2 });
    for (let n; (n = w.nextNode());) { const r = document.createRange(); r.selectNodeContents(n); for (const q of r.getClientRects()) if (q.width > 0 && q.height > 0) texts.push([q.left, q.top, q.right, q.bottom]); }
    let hits = 0;
    const hit = (box, rot) => { for (const [l, t, r, bt] of texts) {
      const x0 = Math.max(0, Math.floor(l - box.left)), x1 = Math.min(N, Math.ceil(r - box.left)), y0 = Math.max(0, Math.floor(t - box.top)), y1 = Math.min(N, Math.ceil(bt - box.top));
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const mx = rot ? N - 1 - x : x, my = rot ? N - 1 - y : y; if (M[my * N + mx]) hits++; } } };
    hit(a, false); hit(b, true);
    out.push({ si, bgTl: cs.backgroundImage, bgBr: bs.backgroundImage, sizeTl: [a.width, a.height], sizeBr: [b.width, b.height], rotBr: bs.transform, hits, texts: texts.length });
  }); return out; }"""

async def run(p, name, w, h):
    tag = f"{name} {w}x{h}"; mobile = min(w, h) < 600
    b = await p.chromium.launch()
    c = await b.new_context(viewport={"width": w, "height": h}, has_touch=mobile, is_mobile=mobile and w < 900); pg = await c.new_page()
    errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
    await pg.goto(BASE + "royal-punjabi"); await pg.wait_for_function("window.__lkOpened === true"); await pg.wait_for_timeout(400)
    img = pg.locator("img.painting"); await img.scroll_into_view_if_needed(); await pg.wait_for_function("document.querySelector('img.painting') && document.querySelector('img.painting').complete")
    v = await pg.evaluate("""(() => { const i = document.querySelector('img.painting'), r = i.getBoundingClientRect(), s = i.closest('.sec'), sr = s.getBoundingClientRect(), cs = getComputedStyle(s);
      const inner = sr.width - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      return { nat: [i.naturalWidth, i.naturalHeight], w: r.width, h: r.height, inner, blend: getComputedStyle(i).mixBlendMode, alt: i.alt, inView: r.left >= 0 && r.right <= innerWidth }; })()""")
    check(f"{tag}: venue painting loads at its built size (1200x800)", v["nat"] == [1200, 800], v["nat"])
    check(f"{tag}: painting fills the section width at its true 3:2 shape, inside the screen", abs(v["w"] - v["inner"]) <= 2 and abs(v["w"] / v["h"] - 1.5) < .01 and v["inView"], f"{v['w']:.0f}x{v['h']:.0f} in {v['inner']:.0f}")
    check(f"{tag}: painting blends into the card (multiply)", v["blend"] == "multiply", v["blend"])
    check(f"{tag}: alt text is the neutral description and never names the real venue", v["alt"] == RP["venueAlt"] and VENUE["name"].lower() not in v["alt"].lower(), v["alt"])
    cap = await pg.evaluate("""(() => { const f = document.querySelector('figure.paintfig'), c = f && f.querySelector('figcaption'), i = document.querySelector('img.painting'); if (!c) return null;
      const r = c.getBoundingClientRect(), ir = i.getBoundingClientRect(), s = f.closest('.sec'), sr = s.getBoundingClientRect(), cs = getComputedStyle(c), range = document.createRange(); range.selectNodeContents(c); const t = range.getBoundingClientRect();
      return { text: c.textContent, gap: r.top - ir.bottom, centre: (t.left + t.right) / 2 - (sr.left + sr.right) / 2, inView: t.left >= 0 && t.right <= innerWidth,
        size: cs.fontSize, fg: cs.color, bg: getComputedStyle(s).backgroundColor, figMargin: getComputedStyle(f).marginLeft }; })()""")
    check(f"{tag}: caption 'Illustration' sits directly under the painting (0-16 px), centred, on screen", cap is not None and cap["text"] == "Illustration" and 0 <= cap["gap"] <= 16 and abs(cap["centre"]) <= 2 and cap["inView"] and cap["figMargin"] == "0px", cap and f"gap {cap['gap']:.0f} px, off-centre {cap['centre']:.1f} px")
    if cap:
        rgb = lambda c: tuple(int(float(x)) for x in c[c.index("(") + 1:c.index(")")].split(",")[:3])
        def lum(c): c = [x / 255 for x in c]; c = [x / 12.92 if x <= .03928 else ((x + .055) / 1.055) ** 2.4 for x in c]; return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]
        L1, L2 = lum(rgb(cap["fg"])), lum(rgb(cap["bg"])); cr = (max(L1, L2) + .05) / (min(L1, L2) + .05)
        check(f"{tag}: caption uses the existing small-print style (13 px, the sample's soft text colour) with contrast >= 4.5", cap["size"] == "13px" and cr >= 4.5, f"{cap['size']}, {cap['fg']} on {cap['bg']}: {cr:.2f}:1")
    # a section that is still fading in (translateY transition) reports its corners as 95.99997 / 96.00003 px wide
    # (float rounding of the moving box), so measure once no section is mid-transition (offscreen sections not yet
    # revealed sit still at their start position and are measured as they are)
    await pg.wait_for_function(SECS_STILL, timeout=8000)
    g = await pg.evaluate(GEO, MASK.flatten().tolist())
    okbg = all(not s.get("missing") and "royal-punjabi/corner.png" in s["bgTl"] and s["bgTl"] == s["bgBr"] for s in g)
    check(f"{tag}: every section ({len(g)}) shows the corner ornament top-left and bottom-right", okbg and len(g) >= 8, f"{len(g)} sections")
    okrot = all(s["sizeTl"] == [96, 96] and s["sizeBr"] == [96, 96] and s["rotBr"].startswith("matrix(-1") for s in g)
    check(f"{tag}: ornaments are 96 px and the bottom-right one is turned 180 deg", okrot)
    worst = max(g, key=lambda s: s["hits"])
    check(f"{tag}: no ornament pixel lies under any visible text, FAQ closed ({sum(s['texts'] for s in g)} line boxes)", all(s["hits"] == 0 for s in g), f"worst section {worst['si']}: {worst['hits']} px")
    nd = await pg.evaluate("(() => { const d = document.querySelectorAll('#inv details'); d.forEach(x => x.open = true); return d.length; })()"); await pg.wait_for_timeout(150)
    g = await pg.evaluate(GEO, MASK.flatten().tolist()); worst = max(g, key=lambda s: s["hits"])
    check(f"{tag}: no ornament pixel lies under any visible text with all {nd} FAQ answers open ({sum(s['texts'] for s in g)} line boxes)", nd > 0 and all(s["hits"] == 0 for s in g), f"worst section {worst['si']}: {worst['hits']} px")
    await pg.evaluate("document.querySelectorAll('#inv details').forEach(x => x.open = false)")
    # scan once every section has faded in and no transition is running (a mid-fade frame is not a settled state)
    for i in range(await pg.locator("#inv .sec").count()): await pg.locator("#inv .sec").nth(i).scroll_into_view_if_needed(); await pg.wait_for_timeout(60)
    await pg.wait_for_function("document.querySelectorAll('#inv .sec.pre').length === 0", timeout=8000)
    left = await pg.evaluate("Promise.race([Promise.all(document.getAnimations().filter(a => a.effect && a.effect.getComputedTiming().endTime !== Infinity).map(a => a.finished.catch(() => null))).then(() => 0), new Promise(r => setTimeout(() => r(document.getAnimations().filter(a => a.playState === 'running' && a.effect.getComputedTiming().endTime !== Infinity).length), 8000))])")
    check(f"{tag}: page settles before the scan (every finite animation and fade finished)", left == 0, f"{left} still running after 8 s" if left else "")
    await pg.add_script_tag(path=AXE)
    vio = await pg.evaluate("axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa'] } }).then(r => r.violations.map(x => x.id + ':' + x.nodes.length + ' ' + x.nodes.map(n => n.target.join(' ') + ' ' + ((n.any[0] && n.any[0].message) || '').slice(0, 90)).join(' / ')))")
    check(f"{tag}: axe (WCAG 2.1 AA) on the invitation: no violations", not vio, vio)
    await pg.locator(".sec").nth(0).scroll_into_view_if_needed(); await pg.screenshot(path=f"{OUT}/{name}-section.png")
    await img.scroll_into_view_if_needed(); await pg.screenshot(path=f"{OUT}/{name}-venue.png")
    check(f"{tag}: no page errors", not errs, errs[:2])
    # the painting fails to load: no empty figure and no orphan caption
    pg3 = await c.new_page(); e3 = []; pg3.on("pageerror", lambda e: e3.append(str(e)))
    await pg3.route("**/royal-punjabi/venue.jpg", lambda r: r.fulfill(status=404, body="")); await pg3.goto(BASE + "royal-punjabi"); await pg3.wait_for_function("window.__lkOpened === true")
    await pg3.evaluate("document.querySelector('img.painting') && document.querySelector('img.painting').scrollIntoView()"); await pg3.wait_for_timeout(800)
    o3 = await pg3.evaluate("[document.querySelectorAll('figure.paintfig').length, document.querySelectorAll('figcaption').length]")
    check(f"{tag}: if the painting fails to load, neither it nor its caption remains", o3 == [0, 0] and not e3, o3)
    await pg3.close()
    # samples with only a corner ornament (no venue painting): ornament everywhere, never under text, no painting
    for slug in CORNER_ONLY:
        pgc = await c.new_page(); ec = []; pgc.on("pageerror", lambda e: ec.append(str(e)))
        await pgc.goto(BASE + slug); await pgc.wait_for_function("window.__lkOpened === true"); await pgc.wait_for_timeout(400)
        await pgc.wait_for_function(SECS_STILL, timeout=8000)   # same settled-state rule as above
        mk = mask_of(slug).flatten().tolist(); gc = await pgc.evaluate(GEO, mk)
        ok = all(not x.get("missing") and f"{slug}/corner.png" in x["bgTl"] and x["bgTl"] == x["bgBr"] and x["sizeTl"] == [96, 96] and x["rotBr"].startswith("matrix(-1") for x in gc)
        check(f"{tag}: {slug}: every section ({len(gc)}) shows its own corner ornament, 96 px, bottom-right turned 180 deg", ok and len(gc) >= 8, f"{len(gc)} sections")
        w1 = max(x["hits"] for x in gc)
        await pgc.evaluate("document.querySelectorAll('#inv details').forEach(x => x.open = true)"); await pgc.wait_for_timeout(150)
        gc2 = await pgc.evaluate(GEO, mk); w2 = max(x["hits"] for x in gc2)
        check(f"{tag}: {slug}: no ornament pixel under any visible text, FAQ closed and open ({sum(x['texts'] for x in gc2)} line boxes)", w1 == 0 and w2 == 0, f"worst {w1} / {w2} px")
        if "venue" in DATA[slug]["art"]:
            vname = next(bk for bk in DATA[slug]["invite"]["blocks"] if bk["type"] == "venue")["name"]
            await pgc.evaluate("document.querySelectorAll('#inv details').forEach(x => x.open = false)")
            await pgc.evaluate("document.querySelector('img.painting').scrollIntoView({ block: 'center' })")
            await pgc.wait_for_function("document.querySelector('img.painting').complete && document.querySelector('img.painting').naturalWidth > 0")
            vv = await pgc.evaluate("""(() => { const i = document.querySelector('img.painting'), r = i.getBoundingClientRect(), s = i.closest('.sec'), cs = getComputedStyle(s);
              const inner = s.getBoundingClientRect().width - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - parseFloat(cs.borderLeftWidth) - parseFloat(cs.borderRightWidth);
              const f = i.closest('figure.paintfig'), c = f && f.querySelector('figcaption'), cr = c && c.getBoundingClientRect(), rg = document.createRange(); if (c) rg.selectNodeContents(c); const t = c ? rg.getBoundingClientRect() : null;
              return { nat: [i.naturalWidth, i.naturalHeight], w: r.width, h: r.height, inner, blend: getComputedStyle(i).mixBlendMode, alt: i.alt,
                cap: c ? c.textContent : null, gap: c ? cr.top - r.bottom : null, centre: t ? (t.left + t.right) / 2 - (s.getBoundingClientRect().left + s.getBoundingClientRect().right) / 2 : null,
                size: c ? getComputedStyle(c).fontSize : null, fg: c ? getComputedStyle(c).color : null, bg: cs.backgroundColor }; })()""")
            check(f"{tag}: {slug}: venue painting at 1200x800 fills the section at 3:2 and blends (multiply)", vv["nat"] == [1200, 800] and abs(vv["w"] - vv["inner"]) <= 2 and abs(vv["w"] / vv["h"] - 1.5) < .01 and vv["blend"] == "multiply", f"{vv['w']:.0f}x{vv['h']:.0f} in {vv['inner']:.0f}")
            check(f"{tag}: {slug}: alt text is the sample's neutral description and never names the real venue", vv["alt"] == DATA[slug].get("venueAlt") and vname.lower() not in vv["alt"].lower(), vv["alt"])
            rgb = lambda c: tuple(int(float(x)) for x in c[c.index("(") + 1:c.index(")")].split(",")[:3])
            def lm(c): c = [x / 255 for x in c]; c = [x / 12.92 if x <= .03928 else ((x + .055) / 1.055) ** 2.4 for x in c]; return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]
            ok = vv["cap"] == "Illustration" and 0 <= vv["gap"] <= 16 and abs(vv["centre"]) <= 2 and vv["size"] == "13px"
            L1, L2 = lm(rgb(vv["fg"])), lm(rgb(vv["bg"])) if ok else (0, 0); cr_ = (max(L1, L2) + .05) / (min(L1, L2) + .05) if ok else 0
            check(f"{tag}: {slug}: 'Illustration' caption under the painting, centred, existing style, contrast >= 4.5; no page errors", ok and cr_ >= 4.5 and not ec, f"gap {vv['gap']}, {cr_:.2f}:1" if ok else vv)
        else:
            np_ = await pgc.evaluate("document.querySelectorAll('img.painting, figure.paintfig').length")
            check(f"{tag}: {slug}: no venue painting or caption without venue art; no page errors", np_ == 0 and not ec, np_)
        await pgc.close()
    # a sample without any art: no painting, no ornament, nothing broken
    pg2 = await c.new_page(); e2 = []; pg2.on("pageerror", lambda e: e2.append(str(e)))
    if STUB_ART: await pg2.route("**/films/samples.js", lambda r: r.fulfill(status=200, content_type="text/javascript", body=no_art_samples()))
    await pg2.goto(BASE + NO_ART); await pg2.wait_for_function("window.__lkOpened === true"); await pg2.wait_for_timeout(300)
    o = await pg2.evaluate("[document.querySelectorAll('img.painting').length + document.querySelectorAll('figure.paintfig').length, getComputedStyle(document.querySelector('.crn.tl')).backgroundImage]")
    check(f"{tag}: a sample without art ({NO_ART}{' with its art list removed for this check' if STUB_ART else ''}) shows no painting, caption or ornament; no errors", o == [0, "none"] and not e2, o)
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
