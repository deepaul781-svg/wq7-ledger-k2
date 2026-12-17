"""End-to-end checks for web/demo/guest.html on mobile browser profiles.

Usage: python3 guest_demo_test.py <web dir> <out dir>   (env BROWSERS=chromium,webkit,firefox)
Prints one PASS/FAIL line per check plus timings, saves screenshots, exits 1 on any failure.
"""
import asyncio, json, os, subprocess, sys, time, functools, http.server, threading
from playwright.async_api import async_playwright

WEB, OUT = sys.argv[1], sys.argv[2]
os.makedirs(OUT, exist_ok=True)
PORT = 8791
BASE = f"http://127.0.0.1:{PORT}/demo/guest.html"
RESULTS, FAILS = [], []

def serve():
    h = functools.partial(http.server.SimpleHTTPRequestHandler, directory=WEB)
    h.log_message = lambda *a: None
    http.server.ThreadingHTTPServer(("127.0.0.1", PORT), h).serve_forever()

def check(name, ok, detail=""):
    line = f"{'PASS' if ok else 'FAIL'}  {name}{('  ' + str(detail)) if detail else ''}"
    print(line, flush=True); RESULTS.append(line)
    if not ok: FAILS.append(line)

PROFILES = {
    "chromium": ("Pixel 7", {}),
    "webkit": ("iPhone 14", {}),
    "firefox": (None, {"viewport": {"width": 390, "height": 844}, "is_mobile": False, "has_touch": True,
                        "user_agent": "Mozilla/5.0 (Android 14; Mobile; rv:128.0) Gecko/128.0 Firefox/128.0"}),
}

async def new_ctx(p, bname, **extra):
    dev, opts = PROFILES[bname]
    o = dict(p.devices[dev]) if dev else dict(opts)
    if bname == "firefox": o.pop("is_mobile", None)
    o.update(extra)
    return await p[bname].launch(**({"args": ["--autoplay-policy=no-user-gesture-required"]} if bname == "chromium" else {})), o

async def page(browser, o, init=None):
    ctx = await browser.new_context(**o)
    if init: await ctx.add_init_script(init)
    pg = await ctx.new_page()
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.on("console", lambda m: m.type == "error" and "fonts.g" not in m.text and errs.append(m.text))
    return ctx, pg, errs

async def full_flow(p, b):
    browser, o = await new_ctx(p, b)
    ctx, pg, errs = await page(browser, o)
    t0 = time.time()
    await pg.goto(BASE + "?to=Priya%20Sharma", wait_until="domcontentloaded")
    await pg.wait_for_function("window.__lkReady === true")
    check(f"{b}: envelope ready", True, f"{(time.time()-t0)*1000:.0f} ms after navigation")
    check(f"{b}: guest name on envelope", (await pg.inner_text("#gname2")) == "Priya Sharma")
    await pg.screenshot(path=f"{OUT}/{b}-1-envelope.png")
    await pg.focus("#env"); await pg.keyboard.press("Enter")
    await pg.wait_for_timeout(2200)
    box = await pg.evaluate("(() => { const f = document.querySelector('.flap .in').getBoundingClientRect(), e = document.getElementById('env').getBoundingClientRect(), c = document.querySelector('.card').getBoundingClientRect(); return [f.top < e.top - 10, c.top < e.top - 10]; })()")
    check(f"{b}: keyboard opens the envelope; flap and card rise above it", box == [True, True], box)
    await pg.screenshot(path=f"{OUT}/{b}-2-opening.png")
    await pg.wait_for_function("window.__lkOpened === true", timeout=8000)
    await pg.reload(); await pg.wait_for_function("window.__lkReady === true")
    check(f"{b}: closed envelope hides the flap lining", await pg.evaluate("getComputedStyle(document.querySelector('.flap .in')).opacity") == "0")
    await pg.tap("#seal", force=True) if o.get("has_touch") else await pg.click("#seal", force=True)
    await pg.wait_for_timeout(1300)
    await pg.screenshot(path=f"{OUT}/{b}-2-opening.png")
    await pg.wait_for_function("window.__lkOpened === true", timeout=8000)
    await pg.wait_for_timeout(1000)
    vis = await pg.is_visible("#h-names")
    txt = await pg.inner_text("#inv")
    check(f"{b}: invitation shows names, date and place", vis and "20" in txt and "march" in txt.lower() and "Fitzroy Gardens" in txt and "Four o'clock" in txt)
    music = await pg.evaluate("window.__lkMusic || 'none'")
    check(f"{b}: music state reported truthfully", music in ("playing",) or music.startswith("failed:"), music)
    await pg.screenshot(path=f"{OUT}/{b}-3-invitation.png")
    href = await pg.get_attribute("#dir", "href")
    check(f"{b}: directions link", href.startswith("https://www.google.com/maps/dir/?api=1&destination=Fitzroy"))
    # RSVP: validation
    await pg.locator("#rsvp").scroll_into_view_if_needed()
    await pg.fill("#f-name", "")
    await pg.click("#send")
    check(f"{b}: RSVP flags a missing name on the field", "add your name" in await pg.inner_text("#e-name") and await pg.get_attribute("#f-name", "aria-invalid") == "true" and await pg.evaluate("document.activeElement.id") == "f-name")
    await pg.fill("#f-name", "Priya Sharma")
    await pg.click("#send")
    check(f"{b}: RSVP asks to choose attendance", "choose whether" in await pg.inner_text("#e-att") and await pg.get_attribute("#f-name", "aria-invalid") is None)
    await pg.check("input[name=att][value=yes]")
    await pg.select_option("#f-count", "2")
    await pg.check("input[name=diet][value=Vegetarian]", force=True)
    await pg.fill("#f-song", "September")
    await pg.click("#send")
    check(f"{b}: send button shows it is working", "Sending" in await pg.inner_text("#send") and await pg.is_disabled("#send"))
    await pg.wait_for_selector("#replyCard")
    card = await pg.inner_text("#replyCard")
    check(f"{b}: RSVP sent and confirmed", "coming, 2 guests" in card and "Vegetarian" in card and "Sent" in card)
    await pg.screenshot(path=f"{OUT}/{b}-4-rsvp-sent.png")
    # reload: reply survives and shows on the envelope and hero
    await pg.reload(); await pg.wait_for_function("window.__lkReady === true")
    hint = await pg.inner_text("#replyHint")
    check(f"{b}: reply remembered after reload", "coming, 2 guests" in hint, hint)
    await pg.click("#skip"); await pg.wait_for_function("window.__lkOpened === true")
    check(f"{b}: hero shows saved reply", "coming, 2 guests" in await pg.inner_text("#hstatus"))
    # edit: change to decline
    await pg.locator("#edit").scroll_into_view_if_needed(); await pg.click("#edit")
    check(f"{b}: edit form keeps earlier answers", await pg.is_checked("input[name=diet][value=Vegetarian]") and await pg.input_value("#f-song") == "September")
    await pg.check("input[name=att][value=no]")
    check(f"{b}: guest-count hidden when declining", await pg.is_hidden("#yesOnly"))
    await pg.fill("#f-note", "So sorry, we will be overseas.")
    await pg.click("#send")
    await pg.wait_for_selector("#replyCard")
    card = await pg.inner_text("#replyCard")
    check(f"{b}: edited reply saved", "can't make it" in card and "Updated" in card and "overseas" in card)
    await pg.screenshot(path=f"{OUT}/{b}-5-rsvp-edited.png", full_page=False)
    check(f"{b}: no page errors", not errs, errs[:3])
    await ctx.close(); await browser.close()

async def reduced_motion(p, b):
    browser, o = await new_ctx(p, b, reduced_motion="reduce")
    ctx, pg, errs = await page(browser, o)
    await pg.goto(BASE); await pg.wait_for_function("window.__lkReady === true")
    check(f"{b}: reduced motion detected", await pg.evaluate("document.documentElement.dataset.motion") == "reduce")
    t = time.time(); await pg.click("#seal", force=True); await pg.wait_for_function("window.__lkOpened === true"); dt = (time.time() - t) * 1000
    await pg.wait_for_timeout(400)
    check(f"{b}: reduced motion opens without the envelope animation", dt < 600 and await pg.is_visible("#h-names"), f"{dt:.0f} ms")
    anim = await pg.evaluate("getComputedStyle(document.querySelector('.env')).animationName")
    check(f"{b}: reduced motion: no floating or petals", anim == "none" and await pg.evaluate("document.getElementById('petals').hidden"))
    await pg.screenshot(path=f"{OUT}/{b}-6-reduced-motion.png")
    await ctx.close(); await browser.close()

async def failures(p, b):
    browser, o = await new_ctx(p, b)
    # film that doesn't exist
    ctx, pg, errs = await page(browser, o)
    await pg.goto(BASE + "?film=films/missing.mp4"); await pg.wait_for_function("window.__lkReady === true")
    await pg.click("#seal", force=True); await pg.wait_for_function("window.__lkOpened === true", timeout=12000)
    toast = await pg.inner_text("#toast")
    check(f"{b}: missing film falls back with an honest message", "film didn't load" in toast and await pg.is_visible("#h-names"), toast)
    await pg.screenshot(path=f"{OUT}/{b}-7-film-failed.png"); await ctx.close()
    # no Web Audio
    ctx, pg, errs = await page(browser, o, "delete window.AudioContext; delete window.webkitAudioContext;")
    await pg.goto(BASE); await pg.wait_for_function("window.__lkReady === true")
    await pg.click("#seal", force=True); await pg.wait_for_function("window.__lkOpened === true")
    await pg.wait_for_timeout(300)
    toast = await pg.inner_text("#toast")
    check(f"{b}: no audio falls back with an honest message", "music couldn't start" in toast and await pg.evaluate("window.__lkMusic") == "failed:unsupported", toast)
    check(f"{b}: sound button says unavailable", "unavailable" in (await pg.get_attribute("#snd", "aria-label")))
    await ctx.close()
    # film and music both fail: both messages must stay visible
    ctx, pg, errs = await page(browser, o, "delete window.AudioContext; delete window.webkitAudioContext;")
    await pg.goto(BASE + "?film=films/missing.mp4"); await pg.wait_for_function("window.__lkReady === true")
    await pg.click("#seal", force=True); await pg.wait_for_function("window.__lkOpened === true", timeout=12000)
    toast = await pg.inner_text("#toast")
    check(f"{b}: film and music failing together both reported", "film didn't load" in toast and "music couldn't start" in toast)
    await pg.screenshot(path=f"{OUT}/{b}-9-both-failed.png"); await ctx.close()
    # storage blocked
    ctx, pg, errs = await page(browser, o, "Object.defineProperty(window,'localStorage',{get(){throw new Error('blocked')}});")
    await pg.goto(BASE + "?open=1"); await pg.wait_for_function("window.__lkOpened === true")
    await pg.check("input[name=att][value=yes]"); await pg.click("#send"); await pg.wait_for_selector("#replyCard")
    check(f"{b}: blocked storage is admitted, not hidden", "lost if you close" in await pg.inner_text("#rsvpBox"))
    await ctx.close()
    # sending fails once: answers kept, honest message, retry works
    ctx, pg, errs = await page(browser, o)
    await pg.goto(BASE + "?open=1&fail=rsvp-once"); await pg.wait_for_function("window.__lkOpened === true")
    await pg.check("input[name=att][value=yes]"); await pg.fill("#f-song", "Dancing Queen"); await pg.click("#send")
    await pg.wait_for_selector("#sendErr:not([hidden])")
    ok = "wasn't sent" in await pg.inner_text("#sendErr") and await pg.input_value("#f-song") == "Dancing Queen" and not await pg.is_disabled("#send") and await pg.evaluate("document.activeElement.id") == "sendErr"
    check(f"{b}: failed send keeps answers and says so", ok)
    await pg.screenshot(path=f"{OUT}/{b}-10-send-failed.png")
    await pg.click("#send"); await pg.wait_for_selector("#replyCard")
    check(f"{b}: retry after a failed send works", "Dancing Queen" in await pg.inner_text("#replyCard"))
    await ctx.close()
    # a link with no guest name: general invitation, empty name field
    ctx, pg, errs = await page(browser, o)
    await pg.goto(BASE + "?to="); await pg.wait_for_function("window.__lkReady === true")
    env_name = await pg.inner_text("#gname2"); await pg.click("#skip"); await pg.wait_for_function("window.__lkOpened === true")
    check(f"{b}: no-name link reads as a general invitation", env_name == "You're invited" and await pg.inner_text("#dear") == "DEAR FRIEND".title().upper() or (await pg.inner_text("#dear")).lower() == "dear friend")
    check(f"{b}: no-name link leaves the name field empty", await pg.input_value("#f-name") == "")
    await ctx.close()
    # past the RSVP deadline
    ctx, pg, errs = await page(browser, o)
    await pg.goto(BASE + "?open=1&now=2027-03-01T00:00:00Z"); await pg.wait_for_function("window.__lkOpened === true")
    check(f"{b}: replies close after the deadline", "Replies closed" in await pg.inner_text("#rsvpBox") and await pg.locator("#rf").count() == 0)
    await ctx.close(); await browser.close()

async def slow_network(p):
    # Chromium only: DevTools network throttling ~ "Slow 3G" (400 ms RTT, 400 kbit/s down)
    browser, o = await new_ctx(p, "chromium")
    ctx, pg, errs = await page(browser, o)
    cdp = await ctx.new_cdp_session(pg)
    await cdp.send("Network.enable")
    await cdp.send("Network.emulateNetworkConditions", {"offline": False, "latency": 400, "downloadThroughput": 400 * 1024 / 8, "uploadThroughput": 400 * 1024 / 8})
    t = time.time(); await pg.goto(BASE, wait_until="commit")
    await pg.wait_for_function("window.__lkReady === true", timeout=30000); ready = (time.time() - t) * 1000
    check("chromium slow 3G: envelope ready in under 3 s", ready < 3000, f"{ready:.0f} ms")
    size = os.path.getsize(os.path.join(WEB, "demo/guest.html"))
    check("page weight (one file, no images or audio to download)", size < 60000, f"{size/1024:.1f} KB")
    await pg.click("#seal", force=True); await pg.wait_for_function("window.__lkOpened === true", timeout=10000)
    check("chromium slow 3G: invitation opens", await pg.is_visible("#h-names"))
    await pg.screenshot(path=f"{OUT}/chromium-8-slow3g.png")
    await ctx.close()
    # offline after load: RSVP still works locally
    ctx, pg, errs = await page(browser, o)
    await pg.goto(BASE + "?open=1"); await pg.wait_for_function("window.__lkOpened === true")
    await ctx.set_offline(True)
    await pg.check("input[name=att][value=yes]"); await pg.click("#send"); await pg.wait_for_selector("#replyCard", timeout=5000)
    check("chromium offline: reply still saved on device", await pg.locator("#replyCard").count() == 1)
    await ctx.close()
    # data-saver mode: fast effects, no petals
    ctx, pg, errs = await page(browser, o)
    await pg.goto(BASE + "?fast=1"); await pg.wait_for_function("window.__lkReady === true")
    t = time.time(); await pg.click("#seal", force=True); await pg.wait_for_function("window.__lkOpened === true"); dt = (time.time() - t) * 1000
    check("chromium fast mode: shorter opening, no petals", dt < 1700 and await pg.evaluate("document.getElementById('petals').hidden"), f"{dt:.0f} ms")
    await ctx.close(); await browser.close()

async def main():
    threading.Thread(target=serve, daemon=True).start(); await asyncio.sleep(.5)
    want = os.environ.get("BROWSERS", "chromium").split(",")
    async with async_playwright() as p:
        for b in want:
            for fn in (full_flow, reduced_motion, failures):
                try: await fn(p, b)
                except Exception as e: check(f"{b}: {fn.__name__} crashed", False, repr(e)[:300])
        if "chromium" in want:
            try: await slow_network(p)
            except Exception as e: check(f"slow_network crashed", False, repr(e)[:300])
    open(f"{OUT}/results.txt", "w").write("\n".join(RESULTS) + f"\n\n{len(RESULTS)-len(FAILS)} passed, {len(FAILS)} failed\n")
    print(f"\n{len(RESULTS)-len(FAILS)} passed, {len(FAILS)} failed")
    sys.exit(1 if FAILS else 0)

asyncio.run(main())
