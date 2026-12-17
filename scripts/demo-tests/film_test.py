"""Cinematic player checks (web/demo/film.html) at five screen sizes. Local only, Chromium via Playwright.

Per size: the opening plays to the invitation with no page errors; greeting, blessing, names, details and the
RSVP/Directions/calendar buttons are not clipped and can be reached; no sideways scrolling; the opening section is
exactly one screen tall when the content fits; reduced motion and keyboard; axe (WCAG 2.2 AA) in three states;
and text contrast measured against the real picture behind each line (text hidden, brightest 10% of pixels).

Usage: python3 film_test.py <web dir> <out dir> [slug]   (AXE env: path to axe.min.js)
"""
import asyncio, functools, http.server, io, json, os, sys, threading
from PIL import Image
from playwright.async_api import async_playwright

WEB, OUT = sys.argv[1], sys.argv[2]; SLUG = sys.argv[3] if len(sys.argv) > 3 else "royal-punjabi"
AXE = os.environ.get("AXE", "/tmp/nm/node_modules/axe-core/axe.min.js"); os.makedirs(OUT, exist_ok=True)
PORT = 8831; BASE = f"http://127.0.0.1:{PORT}/demo/film.html?x={SLUG}"
SIZES = [("phone", 390, 844), ("large-phone", 430, 932), ("small-phone", 320, 568), ("landscape-phone", 844, 390), ("ipad-landscape", 1180, 820)]
HERO_TEXT = [("#dear", "greeting"), ("#intro", "blessing"), ("#names", "names"), ("#title", "invitation line"), ("#when", "date and time"), ("#where", "place"),
             ("#toRsvp", "RSVP button"), ("#dir", "Directions button"), ("#cal", "Add to calendar button")]
LINES, FAILS = [], []
def check(n, ok, d=""):
    l = f"{'PASS' if ok else 'FAIL'}  {n}{('  ' + str(d)) if d not in ('', None) else ''}"; print(l, flush=True); LINES.append(l)
    if not ok: FAILS.append(l)
def serve():
    h = functools.partial(http.server.SimpleHTTPRequestHandler, directory=WEB); h.log_message = lambda *a: None
    http.server.ThreadingHTTPServer(("127.0.0.1", PORT), h).serve_forever()
def lum(rgb):
    c = [x / 255 for x in rgb]; c = [x / 12.92 if x <= .03928 else ((x + .055) / 1.055) ** 2.4 for x in c]; return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]
def ratio(a, b): a, b = max(a, b), min(a, b); return (a + .05) / (b + .05)

async def axe(pg, label, tag):
    await pg.evaluate("Promise.all(document.getAnimations().filter(a => a.effect && a.effect.getComputedTiming().iterations !== Infinity).map(a => a.finished.catch(() => {})))")
    await pg.add_script_tag(path=AXE)
    v = await pg.evaluate("axe.run(document, {runOnly: {type: 'tag', values: ['wcag2a','wcag2aa','wcag21aa','wcag22aa','best-practice']}}).then(r => r.violations.map(v => v.id + ':' + v.impact + ':' + v.nodes.length))")
    check(f"{tag}: axe {label}: no violations", not v, v or "")

async def size_run(p, name, w, h):
    tag = f"{name} {w}x{h}"; mobile = w < 900
    b = await p.chromium.launch(args=["--autoplay-policy=no-user-gesture-required"])
    # 1. full motion, pointer
    c = await b.new_context(viewport={"width": w, "height": h}, device_scale_factor=2 if mobile else 1, has_touch=mobile, is_mobile=mobile)
    pg = await c.new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e))); pg.on("console", lambda m: m.type == "error" and errs.append(m.text))
    await pg.goto(BASE); await pg.wait_for_function("window.__lkReady === true", timeout=15000); await pg.wait_for_timeout(600)
    await pg.screenshot(path=f"{OUT}/{name}-1-envelope.png")
    st = await pg.evaluate("(() => { const s = document.getElementById('seal').getBoundingClientRect(), k = document.getElementById('skip').getBoundingClientRect(); return [s.left >= 0 && s.right <= innerWidth && s.top >= 0 && s.bottom <= innerHeight, k.bottom <= innerHeight + 1]; })()")
    check(f"{tag}: seal and 'Open without the animation' are on screen", all(st), st)
    await (pg.tap("#seal", force=True) if mobile else pg.click("#seal", force=True))
    await pg.wait_for_function("window.__lkOpened === true", timeout=15000); await pg.wait_for_timeout(4200)
    await pg.screenshot(path=f"{OUT}/{name}-2-opening-screen.png")
    info = await pg.evaluate("""(sels) => { const hero = document.getElementById('hero').getBoundingClientRect();
      return { heroH: Math.round(hero.height), vh: innerHeight, over: document.documentElement.scrollWidth - innerWidth,
        items: sels.map(s => { const r = document.querySelector(s).getBoundingClientRect(), cs = getComputedStyle(document.querySelector(s));
          return [s, Math.round(r.top + scrollY), Math.round(r.bottom + scrollY), r.top >= hero.top - 0.5 && r.bottom <= hero.bottom + 0.5 && r.left >= hero.left - 0.5 && r.right <= hero.right + 0.5, cs.visibility !== 'hidden' && +cs.opacity > 0.9]; }) }; }""",
      [s for s, _ in HERO_TEXT])
    clipped = [lbl for (s, lbl), it in zip(HERO_TEXT, info["items"]) if not (it[3] and it[4] and it[1] >= 0)]
    check(f"{tag}: greeting, blessing, names, details and buttons all fit inside the opening section (none cut off)", not clipped, clipped or "")
    g = info["items"][0]
    check(f"{tag}: greeting visible at the top without scrolling", g[1] >= 0 and g[2] <= h, f"greeting {g[1]}-{g[2]}px of {h}")
    fits = info["heroH"] == h if (w, h) in ((390, 844), (430, 932), (1180, 820)) else info["heroH"] >= h
    check(f"{tag}: opening section is {'exactly one screen' if (w, h) in ((390, 844), (430, 932), (1180, 820)) else 'at least one screen and grows to fit'}", fits, f"{info['heroH']}px for a {h}px screen")
    check(f"{tag}: no sideways scrolling", info["over"] <= 0, f"{info['over']}px")
    await pg.locator("#toRsvp").scroll_into_view_if_needed(); vis = await pg.evaluate("(() => { const r = document.getElementById('toRsvp').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; })()")
    await pg.screenshot(path=f"{OUT}/{name}-3-rsvp-button.png")
    check(f"{tag}: RSVP button can be scrolled fully into view", vis)
    await pg.click("#toRsvp"); await pg.wait_for_timeout(800)
    rs = await pg.evaluate("(() => { const r = document.getElementById('h-rsvp').getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0; })()")
    check(f"{tag}: RSVP button takes you to the reply form", rs)
    check(f"{tag}: no page errors; music {await pg.evaluate('window.__lkMusic')}", not errs, errs[:2])
    await c.close()
    # 2. reduced motion, keyboard only, axe
    c = await b.new_context(viewport={"width": w, "height": h}, reduced_motion="reduce"); pg = await c.new_page()
    await pg.goto(BASE); await pg.wait_for_function("window.__lkReady === true")
    await axe(pg, "envelope screen", tag)
    await pg.keyboard.press("Tab"); t1 = await pg.evaluate("document.activeElement.id"); await pg.keyboard.press("Tab"); t2 = await pg.evaluate("document.activeElement.id")
    check(f"{tag}: Tab order on the envelope: seal, then 'Open without the animation'", [t1, t2] == ["seal", "skip"], [t1, t2])
    await pg.keyboard.press("Shift+Tab"); await pg.keyboard.press("Enter")
    await pg.wait_for_function("window.__lkOpened === true", timeout=5000); await pg.wait_for_timeout(300)
    rm = await pg.evaluate("[document.documentElement.dataset.motion, document.getElementById('stage').hidden, document.getAnimations().filter(a => a.playState === 'running').length, document.activeElement.id]")
    check(f"{tag}: reduced motion: instant swap, nothing animating, focus on the invitation", rm == ["reduce", True, 0, "inv"], rm)
    order = []
    for _ in range(3): await pg.keyboard.press("Tab"); order.append(await pg.evaluate("document.activeElement.id"))
    ring = await pg.evaluate("(() => { const cs = getComputedStyle(document.activeElement); return cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) >= 2; })()")
    inview = await pg.evaluate("(() => { const r = document.activeElement.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; })()")
    check(f"{tag}: keyboard reaches RSVP, Directions, Add to calendar in order with a visible focus ring, scrolled into view", order == ["toRsvp", "dir", "cal"] and ring and inview, order)
    await pg.evaluate("document.querySelectorAll('.sec.pre').forEach(s => s.classList.remove('pre'))")
    await axe(pg, "opened invitation", tag)
    # contrast against the real picture: whole opening section, text hidden, brightest 10% behind each line
    await pg.evaluate("scrollTo(0,0)"); await pg.wait_for_timeout(150)
    rects = await pg.evaluate("(sels) => sels.map(s => { const r = document.querySelector(s).getBoundingClientRect(); return [r.left, r.top + scrollY, r.width, r.height]; })", ["#dear", "#intro", "#names .foil", "#title", "#when", "#where"])
    light = None
    if await pg.evaluate("document.documentElement.dataset.hero === 'light'"):
        cs = await pg.evaluate("""() => { const probe = c => { const e = document.createElement('span'); e.style.color = c; document.body.append(e); const v = getComputedStyle(e).color; e.remove(); return v; };
          const g = s => getComputedStyle(document.querySelector(s)).color;
          return { greeting: [g('#dear')], blessing: [g('#intro')], names: [probe('var(--heroinkd)'), probe('var(--foild)')], 'invitation line': [g('#title')], 'date and time': [g('#when')], place: [g('#where')] }; }""")
        import re
        def rgb(c):
            n = [float(x) for x in re.findall(r"[\d.]+", c)]; return tuple(v * 255 for v in n[:3]) if c.startswith("color(") else tuple(n[:3])
        light = {k: [rgb(c) for c in v] for k, v in cs.items()}
    await pg.add_style_tag(content=".hero .dear,.hero .intro,.hero .intro *,.hero h1,.hero h1 *,.hero .title,.hero .when,.hero .where{color:transparent!important;-webkit-text-fill-color:transparent!important;text-shadow:none!important;filter:none!important}.hero h1 .foil{background:none!important}.hero .btns,.hero .status,.hero .cue,.fab{visibility:hidden!important}")
    await pg.wait_for_timeout(150)
    img = Image.open(io.BytesIO(await pg.screenshot(full_page=True))).convert("RGB")
    worst = []
    for (lbl, need, col), (x, y, ww, hh) in zip([("greeting", 4.5, (255, 248, 236)), ("blessing", 4.5, (255, 248, 236)), ("names", 3.0, (243, 212, 143)), ("invitation line", 4.5, (255, 248, 236)), ("date and time", 4.5, (255, 248, 236)), ("place", 4.5, (255, 248, 236))], rects):
        crop = img.crop((max(0, int(x)), max(0, int(y)), min(img.width, int(x + ww)), min(img.height, int(y + hh))))
        L = sorted(lum(px) for px in crop.get_flattened_data())
        if light:   # opt-in light courtyard: the page's own dark ink, against the worse of the darkest and brightest 10%
            r = min(min(ratio(lum(cc), L[int(len(L) * .1)]), ratio(lum(cc), L[int(len(L) * .9) - 1])) for cc in light[lbl])
        else: r = ratio(lum(col), L[int(len(L) * .9) - 1])
        worst.append((lbl, round(r, 2), need))
    bad = [x for x in worst if x[1] < x[2]]
    check(f"{tag}: text contrast over the picture meets WCAG for all 6 lines (worst case)", not bad, "; ".join(f"{l} {r}:1 (needs {n})" for l, r, n in worst))
    await pg.goto(BASE + "&open=1"); await pg.wait_for_function("window.__lkOpened === true")
    await pg.locator("#rsvp").scroll_into_view_if_needed(); await pg.fill("#f-name", ""); await pg.click("#send"); await pg.wait_for_timeout(300)
    await axe(pg, "reply form with errors", tag)
    await c.close(); await b.close()

async def main():
    threading.Thread(target=serve, daemon=True).start(); await asyncio.sleep(.4)
    async with async_playwright() as p:
        for name, w, h in SIZES:
            try: await size_run(p, name, w, h)
            except Exception as e: check(f"{name} {w}x{h}: run crashed", False, repr(e)[:300])
    open(f"{OUT}/film-results.txt", "w").write("\n".join(LINES) + f"\n\n{len(LINES)-len(FAILS)} passed, {len(FAILS)} failed\n")
    print(f"\n{len(LINES)-len(FAILS)} passed, {len(FAILS)} failed"); sys.exit(1 if FAILS else 0)

asyncio.run(main())
