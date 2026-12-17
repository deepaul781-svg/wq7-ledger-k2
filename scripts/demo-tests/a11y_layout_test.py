"""Keyboard/focus order, reduced motion, audio + calendar recovery, axe-core audit and device layouts
for web/demo/guest.html. Local only (Chromium via Playwright).

Usage: python3 a11y_layout_test.py <web dir> <out dir>   (AXE env: path to axe.min.js)
"""
import asyncio, functools, http.server, json, os, sys, threading
from playwright.async_api import async_playwright

WEB, OUT = sys.argv[1], sys.argv[2]; os.makedirs(OUT, exist_ok=True)
AXE = os.environ.get("AXE", "/tmp/nm/node_modules/axe-core/axe.min.js")
PORT = 8794; BASE = f"http://127.0.0.1:{PORT}/demo/guest.html"
FAILS, LINES = [], []
def check(n, ok, d=""):
    l = f"{'PASS' if ok else 'FAIL'}  {n}{('  ' + str(d)) if d not in ('', None) else ''}"; print(l, flush=True); LINES.append(l)
    if not ok: FAILS.append(l)

def serve():
    h = functools.partial(http.server.SimpleHTTPRequestHandler, directory=WEB); h.log_message = lambda *a: None
    http.server.ThreadingHTTPServer(("127.0.0.1", PORT), h).serve_forever()

FOCUS_INFO = """() => { const e = document.activeElement; if (!e || e === document.body) return {id: 'body'};
  const tgt = (e.matches('.seg input, .chips input')) ? e.nextElementSibling : e, cs = getComputedStyle(tgt);
  const ring = (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) >= 2) || (cs.boxShadow && cs.boxShadow !== 'none');
  const r = tgt.getBoundingClientRect();
  return {id: e.id || '', tag: e.tagName.toLowerCase(), name: (e.getAttribute('aria-label') || e.value && e.type !== 'text' ? (e.getAttribute('aria-label') || e.value) : (e.textContent || '').trim()).slice(0, 30),
          type: e.type || '', ring, visible: r.width > 0 && r.height > 0, inView: r.bottom > 0 && r.top < innerHeight}; }"""

async def axe(pg, label):
    # audit the settled page: wait for one-off fades to finish (colours mid-fade are not what a reader sees)
    await pg.evaluate("Promise.all(document.getAnimations().filter(a => a.effect && a.effect.getComputedTiming().iterations !== Infinity).map(a => a.finished.catch(() => {})))")
    await pg.add_script_tag(path=AXE)
    res = await pg.evaluate("""async () => { const r = await axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa','best-practice'] } });
      return r.violations.map(v => ({ id: v.id, impact: v.impact, n: v.nodes.length, t: v.nodes.slice(0,2).map(x => x.target.join(' ')) })); }""")
    serious = [v for v in res if v["impact"] in ("serious", "critical")]
    check(f"axe ({label}): no serious or critical WCAG issues", not serious, json.dumps(res) if res else "no violations")
    return res

async def keyboard(p):
    b = await p.chromium.launch(args=["--autoplay-policy=no-user-gesture-required"])
    c = await b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2); pg = await c.new_page()
    errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
    await pg.goto(BASE + "?to=Priya%20Sharma"); await pg.wait_for_function("window.__lkReady === true")
    order = []
    for _ in range(2): await pg.keyboard.press("Tab"); order.append(await pg.evaluate(FOCUS_INFO))
    check("envelope screen: Tab reaches the envelope, then 'Open without the animation'", [o["id"] for o in order] == ["env", "skip"], [o["id"] for o in order])
    check("envelope screen: both have a visible focus ring", all(o["ring"] and o["visible"] for o in order))
    await pg.keyboard.press("Shift+Tab"); await pg.screenshot(path=f"{OUT}/kb-1-envelope-focus.png")
    check("envelope has an accessible name that includes the visible guest name", await pg.get_attribute("#env", "aria-label") == "Open your invitation from Mia and Theo, addressed to Priya Sharma")
    await axe(pg, "envelope")
    await pg.keyboard.press("Enter"); await pg.wait_for_function("window.__lkOpened === true", timeout=8000)
    check("the envelope screen leaves the Tab order as soon as it opens", await pg.evaluate("document.getElementById('stage').inert"))
    check("after opening, focus moves to the invitation", await pg.evaluate("document.activeElement.id") == "inv")
    seq = []
    for _ in range(22):
        await pg.keyboard.press("Tab"); i = await pg.evaluate(FOCUS_INFO); seq.append(i)
        if i["id"] == "send": break
    ids = [s["id"] or (s["type"] + ":" + s["name"]) for s in seq]
    want = ["toRsvp", "dir", "cal", "dir2", "f-name", "radio:yes", "f-count", "checkbox:Vegetarian", "checkbox:Vegan", "checkbox:Gluten free", "checkbox:Dairy free",
            "checkbox:Nut allergy", "checkbox:Halal", "f-diet", "f-song", "f-note", "send"]
    check("invitation Tab order follows the page: actions, map, then the form top to bottom", ids == want, ids)
    check("every stop shows a focus ring and scrolls into view", all(s["ring"] and s["inView"] for s in seq), [x["id"] or x["name"] for x in seq if not (x["ring"] and x["inView"])])
    # Shift+Tab from the first action reaches the sound button
    await pg.focus("#toRsvp"); await pg.keyboard.press("Shift+Tab")
    snd = await pg.evaluate(FOCUS_INFO)
    check("sound button is reachable by keyboard and labelled", snd["id"] == "snd" and "Music" in (await pg.get_attribute("#snd", "aria-label")), snd)
    # answer the form with the keyboard only
    await pg.focus("#f-name"); await pg.keyboard.press("Control+A"); await pg.keyboard.press("Backspace"); await pg.keyboard.press("Enter")
    check("Enter on an empty form: name error announced and focused", await pg.evaluate("document.activeElement.id") == "f-name" and await pg.get_attribute("#f-name", "aria-invalid") == "true")
    await pg.keyboard.type("Priya Sharma"); await pg.keyboard.press("Enter")
    check("then the attendance question is focused with its error", await pg.evaluate("document.activeElement.name") == "att" and "choose whether" in await pg.inner_text("#e-att"))
    await pg.screenshot(path=f"{OUT}/kb-2-form-errors.png")
    await axe(pg, "form with errors")
    await pg.keyboard.press("Space")   # selects "Joyfully accepts"
    await pg.keyboard.press("ArrowRight"); await pg.keyboard.press("ArrowLeft")
    check("arrow keys move within the yes/no choice", await pg.evaluate("document.querySelector('input[name=att]:checked').value") == "yes")
    await pg.keyboard.press("Tab"); await pg.keyboard.press("Tab"); await pg.keyboard.press("Space")   # count -> Vegetarian
    check("Space ticks a dietary chip", await pg.is_checked("input[value=Vegetarian]"))
    await pg.focus("#f-song"); await pg.keyboard.type("September"); await pg.keyboard.press("Enter")
    await pg.wait_for_selector("#replyCard")
    check("after sending, focus lands on the confirmation", await pg.evaluate("document.activeElement.id") == "replyCard")
    await axe(pg, "reply sent")
    await pg.keyboard.press("Tab"); check("Tab from the confirmation reaches 'Edit my reply'", await pg.evaluate("document.activeElement.id") == "edit")
    await pg.keyboard.press("Enter")
    check("editing focuses the current answer", await pg.evaluate("document.activeElement.name === 'att' && document.activeElement.checked"))
    await pg.focus("#cancel"); await pg.keyboard.press("Enter")
    check("'Keep my reply' returns focus to the confirmation", await pg.evaluate("document.activeElement.id") == "replyCard")
    await pg.screenshot(path=f"{OUT}/kb-3-reply-focus.png")
    check("no page errors during keyboard run", not errs, errs[:2])
    await b.close()

async def reduced(p):
    b = await p.chromium.launch(); c = await b.new_context(viewport={"width": 390, "height": 844}, reduced_motion="reduce"); pg = await c.new_page()
    await pg.goto(BASE); await pg.wait_for_function("window.__lkReady === true")
    anims = await pg.evaluate("document.getAnimations().length")
    check("reduced motion: nothing animates on the envelope screen", anims == 0, f"{anims} running")
    await pg.focus("#env"); await pg.keyboard.press("Enter"); await pg.wait_for_function("window.__lkOpened === true")
    await pg.wait_for_timeout(350)
    a2 = await pg.evaluate("document.getAnimations().filter(a => a.playState === 'running').map(a => a.animationName || a.transitionProperty || 'x')")
    check("reduced motion: invitation appears without movement (only a short fade)", all(x in ("opacity",) for x in a2) and await pg.evaluate("document.getElementById('petals').hidden"), a2)
    check("reduced motion: envelope screen removed at once (no overlap)", await pg.evaluate("document.getElementById('stage').hidden"))
    check("reduced motion: flap and card transitions are off", await pg.evaluate("getComputedStyle(document.querySelector('.flap')).transitionDuration") in ("0s", "1e-05s"))
    await axe(pg, "reduced motion invitation")
    await pg.screenshot(path=f"{OUT}/rm-1-invitation.png")
    # the in-page Reduced switch works without the system setting
    c2 = await b.new_context(viewport={"width": 390, "height": 844}); pg2 = await c2.new_page()
    await pg2.goto(BASE + "?open=1"); await pg2.wait_for_function("window.__lkOpened === true")
    await pg2.click("#demo summary"); await pg2.click("button[data-motion=reduce]")
    check("in-page 'Reduced' switch turns motion off and stops petals", await pg2.evaluate("document.documentElement.dataset.motion") == "reduce" and await pg2.evaluate("document.getElementById('petals').hidden"))
    await b.close()

async def recovery(p):
    b = await p.chromium.launch()
    # audio exists but the browser won't let it start
    c = await b.new_context(viewport={"width": 390, "height": 844})
    await c.add_init_script("const R = window.AudioContext; window.AudioContext = class extends R { get state() { return 'suspended'; } resume() { return new Promise(() => {}); } };")
    pg = await c.new_page(); await pg.goto(BASE); await pg.wait_for_function("window.__lkReady === true")
    await pg.click("#seal", force=True); await pg.wait_for_function("window.__lkOpened === true", timeout=8000); await pg.wait_for_timeout(1800)
    t = await pg.inner_text("#toast")
    check("audio blocked by the browser: honest message, invitation still opens", "music couldn't start" in t and await pg.evaluate("window.__lkMusic") == "failed:blocked" and await pg.is_visible("#h-names"), t)
    check("audio blocked: sound button disabled and says unavailable", await pg.is_disabled("#snd") and "unavailable" in await pg.get_attribute("#snd", "aria-label"))
    await pg.screenshot(path=f"{OUT}/rec-1-audio-blocked.png"); await c.close()
    # audio works: button reflects it and toggles
    c = await b.new_context(viewport={"width": 390, "height": 844}); pg = await c.new_page()
    b2 = await p.chromium.launch(args=["--autoplay-policy=no-user-gesture-required"]); c = await b2.new_context(viewport={"width": 390, "height": 844}); pg = await c.new_page()
    await pg.goto(BASE); await pg.wait_for_function("window.__lkReady === true"); await pg.click("#seal", force=True)
    await pg.wait_for_function("window.__lkMusic === 'playing'", timeout=5000)
    on = await pg.get_attribute("#snd", "aria-pressed"); await pg.click("#snd"); off = await pg.get_attribute("#snd", "aria-pressed")
    check("audio works: sound button shows on, then off when pressed", on == "true" and off == "false" and await pg.evaluate("window.__lkMusic") == "stopped")
    await b2.close()
    # calendar: file downloads with correct, escaped content
    c = await b.new_context(viewport={"width": 390, "height": 844}, accept_downloads=True); pg = await c.new_page()
    await pg.goto(BASE + "?open=1"); await pg.wait_for_function("window.__lkOpened === true")
    async with pg.expect_download() as dl: await pg.click("#cal")
    d = await dl.value; path = await d.path(); ics = open(path, "rb").read().decode()
    good = d.suggested_filename == "mia-and-theo.ics" and "\r\nDTSTART:20270320T050000Z\r\n" in ics and "DTEND:20270320T120000Z" in ics and \
        "LOCATION:Fitzroy Gardens\\, Wellington Parade\\, East Melbourne VIC 3002" in ics and "SUMMARY:Mia & Theo's wedding" in ics and ics.endswith("END:VCALENDAR\r\n")
    check("calendar: .ics downloads with 4 pm AEDT start and escaped location", good, d.suggested_filename)
    check("calendar: Google Calendar fallback link appears", "dates=20270320T050000Z/20270320T120000Z" in (await pg.get_attribute("#gcal", "href")))
    await c.close()
    # calendar blocked: honest message, focus moves to the fallback
    c = await b.new_context(viewport={"width": 390, "height": 844}); pg = await c.new_page()
    await pg.goto(BASE + "?open=1&fail=calendar"); await pg.wait_for_function("window.__lkOpened === true")
    await pg.click("#cal"); t = await pg.inner_text("#toast")
    check("calendar blocked: says so and focuses the Google Calendar button", "blocked the calendar file" in t and await pg.evaluate("document.activeElement.id") == "gcal", t)
    await pg.screenshot(path=f"{OUT}/rec-2-calendar-blocked.png"); await c.close()
    # RSVP send fails twice, then succeeds; nothing typed is lost
    c = await b.new_context(viewport={"width": 390, "height": 844}); pg = await c.new_page()
    await pg.goto(BASE + "?open=1&fail=rsvp"); await pg.wait_for_function("window.__lkOpened === true")
    await pg.check("input[name=att][value=yes]"); await pg.fill("#f-note", "See you there"); await pg.click("#send"); await pg.wait_for_selector("#sendErr:not([hidden])")
    await pg.click("#send"); await pg.wait_for_timeout(700)
    kept = await pg.input_value("#f-note") == "See you there" and await pg.is_visible("#sendErr") and await pg.locator("#replyCard").count() == 0
    check("RSVP keeps failing: answers kept, nothing claimed as sent", kept and await pg.evaluate("localStorage.getItem('lk.rsvp.mia-theo-2027.priya-sharma')") is None)
    await pg.screenshot(path=f"{OUT}/rec-3-rsvp-failing.png")
    await axe(pg, "RSVP send error")
    await b.close()

LAYOUTS = [("iPhone SE", 320, 568, True), ("iPhone 13 mini", 375, 812, True), ("iPhone 15 Pro Max", 430, 932, True), ("Phone landscape", 844, 390, True),
           ("iPad portrait", 820, 1180, True), ("iPad landscape", 1180, 820, True), ("iPad Split View narrow", 375, 1024, True), ("Desktop", 1440, 900, False)]

async def layouts(p):
    b = await p.chromium.launch()
    for name, w, h, touch in LAYOUTS:
        c = await b.new_context(viewport={"width": w, "height": h}, device_scale_factor=2 if w < 1000 else 1, has_touch=touch, is_mobile=touch and w < 900)
        pg = await c.new_page(); await pg.goto(BASE); await pg.wait_for_function("window.__lkReady === true"); await pg.wait_for_timeout(300)
        env = await pg.evaluate("(() => { const r = document.getElementById('env').getBoundingClientRect(), s = document.getElementById('skip').getBoundingClientRect(); return {t: r.top, b: r.bottom, l: r.left, r: r.right, sb: s.bottom}; })()")
        fits = env["t"] >= 0 and env["l"] >= 0 and env["r"] <= w and env["sb"] <= h
        slug = name.lower().replace(" ", "-")
        await pg.screenshot(path=f"{OUT}/lay-{slug}-envelope.png")
        await pg.click("#skip"); await pg.wait_for_function("window.__lkOpened === true"); await pg.wait_for_timeout(700)
        over = await pg.evaluate("document.documentElement.scrollWidth - innerWidth")
        small = await pg.evaluate("[...document.querySelectorAll('#inv button, #inv a.b, #inv input[type=text], #inv select, .seg span, .chips span')].filter(e => { const r = e.getBoundingClientRect(); return r.width && r.height < 43.5; }).length")
        await pg.screenshot(path=f"{OUT}/lay-{slug}-invitation.png")
        check(f"layout {name} {w}x{h}: envelope and its controls fit the screen, no sideways scroll, touch targets >= 44 px",
              fits and over <= 0 and small == 0, f"env {env['t']:.0f}-{env['b']:.0f}px, skip ends {env['sb']:.0f}/{h}, overflow {over}px, small targets {small}")
        await c.close()
    await b.close()

async def main():
    threading.Thread(target=serve, daemon=True).start(); await asyncio.sleep(.4)
    async with async_playwright() as p:
        for fn in (keyboard, reduced, recovery, layouts):
            try: await fn(p)
            except Exception as e: check(f"{fn.__name__} crashed", False, repr(e)[:400])
    open(f"{OUT}/a11y-results.txt", "w").write("\n".join(LINES) + f"\n\n{len(LINES)-len(FAILS)} passed, {len(FAILS)} failed\n")
    print(f"\n{len(LINES)-len(FAILS)} passed, {len(FAILS)} failed"); sys.exit(1 if FAILS else 0)

asyncio.run(main())
