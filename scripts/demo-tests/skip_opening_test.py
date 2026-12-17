"""Skip-the-opening checks for web/demo/film.html at seven sizes (real Royal Punjabi art: envelope, doors, courtyard).

Regression for: once the seal was opened, the "Open without the animation" link faded to near-invisible but stayed in
the tab order, did nothing when pressed (the opening ran its full ~6 s anyway), there was no skip control during the
doors scene, and keyboard focus fell to the page body.

Checks: before opening, only the original link shows; opening by keyboard puts focus on a visible "Skip to the
invitation" button (44 px target, on screen, on top, readable over the brightest frames, axe clean) and the faded link
leaves the tab order; skipping during the envelope zoom or during the doors reaches the invitation within a second with
focus on it and the scenes gone; without skipping the opening still plays in full and the button goes away; reduced
motion never shows the button; RSVP works after a skip; no page errors.

Usage: python3 skip_opening_test.py <web dir> <out dir>   (AXE env: path to axe.min.js)
"""
import asyncio, functools, http.server, io, os, sys, threading
from PIL import Image
from playwright.async_api import async_playwright

WEB, OUT = sys.argv[1], sys.argv[2]; os.makedirs(OUT, exist_ok=True)
AXE = os.environ.get("AXE", "/tmp/nm/node_modules/axe-core/axe.min.js")
PORT = 8883; BASE = f"http://127.0.0.1:{PORT}/demo/film.html?x=royal-punjabi"
SIZES = [("phone", 390, 844), ("large-phone", 430, 932), ("small-phone", 320, 568), ("landscape-phone", 844, 390),
         ("ipad-landscape", 1180, 820), ("ipad-portrait", 820, 1180), ("narrow-split", 375, 1024)]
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

BTN = """(() => { const b = document.getElementById('skipFx'), o = document.getElementById('skip');
  const oldTab = !o.hidden && !o.disabled && o.closest('[inert]') === null && getComputedStyle(o).display !== 'none';
  if (!b) return { shown: false, focused: false, name: '(no skip button)', w: 0, h: 0, on: false, onTop: false, rect: [0, 0, 1, 1], bg: 'rgb(0,0,0)', fg: 'rgb(0,0,0)', oldSkipTabbable: oldTab };
  const r = b.getBoundingClientRect(), s = getComputedStyle(b);
  const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
  return { shown: !b.hidden && s.display !== 'none' && s.visibility !== 'hidden' && +s.opacity > .99, focused: document.activeElement === b,
    name: b.textContent.trim(), w: r.width, h: r.height, on: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight,
    onTop: top === b || b.contains(top), rect: [r.left, r.top, r.width, r.height], bg: s.backgroundColor, fg: s.color,
    oldSkipTabbable: oldTab }; })()"""

async def page(b, w, h, rm=None):
    mobile = min(w, h) < 600
    c = await b.new_context(viewport={"width": w, "height": h}, has_touch=mobile, is_mobile=mobile and w < 900, reduced_motion=rm or "no-preference")
    pg = await c.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
    await pg.goto(BASE); await pg.wait_for_function("window.__lkReady === true"); await pg.wait_for_timeout(600)
    return c, pg, errs

async def behind_contrast(pg, g):
    """worst-case contrast of the button text: the button's own backing blended over the brightest 10% of what is behind it"""
    await pg.add_style_tag(content="#skipFx{visibility:hidden!important}"); await pg.wait_for_timeout(30)
    img = Image.open(io.BytesIO(await pg.screenshot())).convert("RGB")
    await pg.evaluate("document.querySelectorAll('style').forEach(s => { if (s.textContent.includes('#skipFx{visibility:hidden')) s.remove(); })")
    x, y, ww, hh = g["rect"]; crop = img.crop((int(x), int(y), int(x + ww), int(y + hh))); px = sorted(crop.get_flattened_data(), key=lum)
    bright = px[int(len(px) * .9)]
    a = [float(v) for v in g["bg"].replace("rgba(", "").replace(")", "").split(",")]; al = a[3] if len(a) > 3 else 1
    bg = tuple(al * a[i] + (1 - al) * bright[i] for i in range(3)); fg = tuple(int(v) for v in g["fg"].replace("rgb(", "").replace(")", "").split(",")[:3])
    return round(ratio(lum(fg), lum(bg)), 2)

async def run(p, name, w, h):
    tag = f"{name} {w}x{h}"; b = await p.chromium.launch(args=["--autoplay-policy=no-user-gesture-required"])
    # 1) keyboard: open, focus moves to the skip button; skip during the envelope zoom
    c, pg, errs = await page(b, w, h)
    g0 = await pg.evaluate(BTN)
    check(f"{tag}: before opening only the original link is offered", not g0["shown"] and g0["oldSkipTabbable"], g0["name"])
    await pg.focus("#seal"); await pg.keyboard.press("Enter"); await pg.wait_for_timeout(150)
    g = await pg.evaluate(BTN)
    check(f"{tag}: keyboard opening puts focus on a visible 'Skip to the invitation' button", g["shown"] and g["focused"] and g["name"] == "Skip to the invitation", g["name"])
    check(f"{tag}: skip button is a 44 px target, fully on screen and on top of the scene", g["w"] >= 44 and g["h"] >= 44 and g["on"] and g["onTop"], f"{g['w']:.0f}x{g['h']:.0f}")
    check(f"{tag}: the faded envelope link leaves the tab order once opening starts", not g["oldSkipTabbable"])
    await pg.add_script_tag(path=AXE)
    v = await pg.evaluate("axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa'] } }).then(r => r.violations.map(x => x.id + ':' + x.nodes.length))")
    check(f"{tag}: axe (WCAG 2.1 AA) during the opening: no violations", not v, v)
    await pg.wait_for_timeout(250)
    t = await pg.evaluate("(async () => { const t0 = performance.now(); const k = document.getElementById('skipFx') || document.getElementById('skip'); k.focus(); return t0; })()")
    await pg.keyboard.press("Enter"); await pg.wait_for_function("window.__lkOpened === true", timeout=3000)
    dt = await pg.evaluate(f"performance.now() - {t}"); await pg.wait_for_timeout(320)
    st = await pg.evaluate("[document.activeElement.id, document.getElementById('stage').hidden, document.getElementById('gate').hidden, document.getElementById('skipFx').hidden]")
    check(f"{tag}: skipping during the envelope zoom reaches the invitation within 1 s, focus on it, scenes gone, doors never shown",
          dt < 1000 and st == ["inv", True, True, True], f"{dt:.0f} ms, {st}")
    await pg.screenshot(path=f"{OUT}/{name}-skipped.png")
    await pg.locator("#rsvp").scroll_into_view_if_needed(); await pg.check("input[name=att][value=yes]"); await pg.click("#send"); await pg.wait_for_selector("#replyCard")
    check(f"{tag}: RSVP works after a skip; no page errors", not errs, errs[:2])
    await c.close()
    # 2) mouse/touch: open, then skip during the doors
    c, pg, errs = await page(b, w, h)
    await pg.click("#seal"); await pg.wait_for_function("!document.getElementById('gate').hidden && document.getElementById('gate').classList.contains('go')", timeout=9000)
    await pg.wait_for_timeout(400); g = await pg.evaluate(BTN)
    check(f"{tag}: skip button is visible and on top during the doors scene", g["shown"] and g["onTop"] and g["on"])
    cr = await behind_contrast(pg, g)
    check(f"{tag}: skip button text contrast over the doors (worst case) >= 4.5", cr >= 4.5, f"{cr}:1")
    t = await pg.evaluate("performance.now()"); await pg.click("#skipFx"); await pg.wait_for_function("window.__lkOpened === true", timeout=3000)
    dt = await pg.evaluate(f"performance.now() - {t}"); await pg.wait_for_timeout(320)
    st = await pg.evaluate("[document.activeElement.id, document.getElementById('stage').hidden, document.getElementById('gate').hidden, document.getElementById('skipFx').hidden]")
    check(f"{tag}: skipping during the doors reaches the invitation within 1 s, focus on it, scenes gone", dt < 1000 and st == ["inv", True, True, True], f"{dt:.0f} ms, {st}")
    check(f"{tag}: no page errors (doors skip)", not errs, errs[:2])
    await c.close()
    # 3) no skip: the opening still plays in full; the button is readable over the brightest (glow) frame and goes away
    c, pg, errs = await page(b, w, h)
    t = await pg.evaluate("performance.now()"); await pg.click("#seal"); await pg.wait_for_function("document.getElementById('stage').classList.contains('blooming')", timeout=6000)
    await pg.wait_for_timeout(450); g = await pg.evaluate(BTN); cr = await behind_contrast(pg, g)
    check(f"{tag}: skip button text contrast over the glow (brightest frame, worst case) >= 4.5", g["shown"] and cr >= 4.5, f"{cr}:1")
    await pg.wait_for_function("window.__lkOpened === true", timeout=12000); dt = await pg.evaluate(f"performance.now() - {t}"); await pg.wait_for_timeout(900)
    st = await pg.evaluate("[document.activeElement.id, document.getElementById('stage').hidden, document.getElementById('gate').hidden, document.getElementById('skipFx').hidden]")
    check(f"{tag}: without skipping, the full opening still plays (>= 5 s) and ends on the invitation; button gone", dt >= 5000 and st == ["inv", True, True, True], f"{dt / 1000:.1f} s, {st}")
    check(f"{tag}: no page errors (full opening)", not errs, errs[:2])
    await c.close()
    # 4) reduced motion: no animation, so no skip button
    c, pg, errs = await page(b, w, h, rm="reduce")
    await pg.focus("#seal"); await pg.keyboard.press("Enter"); await pg.wait_for_function("window.__lkOpened === true", timeout=3000)
    st = await pg.evaluate("[document.getElementById('skipFx').hidden, document.activeElement.id]")
    check(f"{tag}: reduced motion opens instantly, never shows the skip button, focus on the invitation", st == [True, "inv"], st)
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
