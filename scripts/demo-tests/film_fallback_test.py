"""Keyboard-only, reduced-motion and blocked audio / calendar checks of the cinematic player (web/demo/film.html) for
every sample in samples.js (the five approved templates). Local only (127.0.0.1), Chromium via Playwright; nothing
external is opened or clicked (requests to any other host are refused and must not even be attempted).

Gaps this closes (existing tests cover these only on guest.html, or only for some templates):
  - reduced motion (system setting), keyboard opening: from the key press on, no CSS animation or transition starts
    and no Web Animation is created, the envelope opening scene and the gate (door) scene are never shown, focus lands
    on the invitation;
  - reduced motion while the page is still loading: with samples.js answered 300 ms late (a slow connection, made
    deterministic), nothing on the envelope screen may start moving before the setting is applied. On f0a6a9a this
    FAILS for every template (breathe, sheen and ring run until the player script applies data-motion); it is a
    genuine app finding, not fixed here because this QA task excludes web changes;
  - the music button is reachable by keyboard (Shift+Tab from RSVP), labelled, and toggles with Enter;
  - Add to calendar by keyboard: the .ics file is offered as <slug>.ics with a well-formed event, a Google Calendar
    fallback link appears (never followed) and is the next Tab stop;
  - calendar blocked (?fail=calendar test hook): honest message, no download, focus moves to the fallback link,
    whose dates match the event;
  - audio unsupported (no Web Audio) and audio blocked (context never starts): honest message, invitation still opens
    with focus on it, music button disabled and labelled unavailable, state reported truthfully;
  - music and calendar failing together: both messages stay visible.

Usage: python3 film_fallback_test.py <web dir> <out dir> [slug ...]
"""
import asyncio, functools, http.server, json, os, sys, threading
from playwright.async_api import async_playwright

WEB, OUT = sys.argv[1], sys.argv[2]; os.makedirs(OUT, exist_ok=True)
PORT = 8852; HOST = f"http://127.0.0.1:{PORT}"; BASE = f"{HOST}/demo/film.html?x="
SLUGS = sys.argv[3:] or list(json.loads(open(f"{WEB}/demo/films/samples.js").read().split("=", 1)[1].strip().rstrip(";")))
SIZES = [("phone", 390, 844), ("ipad-landscape", 1180, 820)]
MUSIC_MSG, CAL_BLOCKED, CAL_HINT = "music couldn't start", "blocked the calendar file", "If no calendar file appeared"
LINES, FAILS = [], []
def check(n, ok, d=""):
    l = f"{'PASS' if ok else 'FAIL'}  {n}{('  ' + str(d)) if d not in ('', None) else ''}"; print(l, flush=True); LINES.append(l)
    if not ok: FAILS.append(l)
def serve():
    h = functools.partial(http.server.SimpleHTTPRequestHandler, directory=WEB); h.log_message = lambda *a: None
    http.server.ThreadingHTTPServer(("127.0.0.1", PORT), h).serve_forever()

# records every motion that starts: CSS animations and transitions (events bubble to window) and script animations
MOTION_SPY = """(() => { window.__motion = []; window.__gateSeen = false;
  for (const t of ['animationstart', 'transitionrun', 'transitionstart'])
    window.addEventListener(t, e => window.__motion.push(t + ':' + (e.target.id || e.target.className || e.target.tagName) + ':' + (e.animationName || e.propertyName || '')), true);
  const A = Element.prototype.animate; Element.prototype.animate = function () { window.__motion.push('animate:' + (this.id || this.className)); return A.apply(this, arguments); };
  document.addEventListener('DOMContentLoaded', () => { const g = document.getElementById('gate');
    new MutationObserver(() => { if (!g.hidden) window.__gateSeen = true; }).observe(g, { attributes: true }); }); })();"""
NO_AUDIO = "delete window.AudioContext; delete window.webkitAudioContext;"
BLOCKED_AUDIO = ("const R = window.AudioContext; window.AudioContext = class extends R { get state() { return 'suspended'; } resume() { return new Promise(() => {}); } };"
                 "delete window.webkitAudioContext;")
FOCUS = "(() => { const e = document.activeElement, cs = getComputedStyle(e), r = e.getBoundingClientRect(); return { id: e.id, ring: cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) >= 2, inView: r.top >= 0 && r.bottom <= innerHeight }; })()"

async def ctx(b, w, h, init="", **kw):
    c = await b.new_context(viewport={"width": w, "height": h}, accept_downloads=True, **kw)
    if init: await c.add_init_script(init)
    ext = []
    async def gate(route):   # localhost only: anything else is refused and recorded
        u = route.request.url
        if u.startswith(HOST + "/") or u.startswith("blob:") or u.startswith("data:"): await route.continue_()
        else: ext.append(u); await route.abort()
    await c.route("**/*", gate)
    pg = await c.new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e))); pg.on("console", lambda m: m.type == "error" and errs.append(m.text))
    return c, pg, errs, ext

async def tab_to(pg, want, limit=12):
    for _ in range(limit):
        await pg.keyboard.press("Tab")
        if await pg.evaluate("document.activeElement.id") == want: return True
    return False

async def run(p, slug, name, w, h):
    tag = f"{slug} {name} {w}x{h}"; url = BASE + slug
    b = await p.chromium.launch(args=["--autoplay-policy=no-user-gesture-required"])

    # 1. reduced motion, keyboard only: no motion of any kind, no envelope opening scene, no gate
    c, pg, errs, ext = await ctx(b, w, h, MOTION_SPY, reduced_motion="reduce")
    await pg.goto(url); await pg.wait_for_function("window.__lkReady === true", timeout=15000); await pg.wait_for_timeout(300)
    pre = await pg.evaluate("window.__motion.length")   # what started while loading is checked deterministically in step 1b
    await pg.keyboard.press("Tab"); ok = await pg.evaluate("document.activeElement.id") == "seal"
    await pg.keyboard.press("Enter"); await pg.wait_for_function("window.__lkOpened === true", timeout=5000); await pg.wait_for_timeout(1200)
    st = await pg.evaluate("({ motion: window.__motion.slice(" + str(pre) + "), gate: window.__gateSeen, gateHidden: document.getElementById('gate').hidden, stage: document.getElementById('stage').hidden, opening: document.getElementById('stage').classList.contains('opening'), skipFx: document.getElementById('skipFx').hidden, focus: document.activeElement.id, mode: document.documentElement.dataset.motion })")
    check(f"{tag}: reduced motion: Tab reaches the seal and Enter opens it", ok and st["focus"] == "inv", st["focus"])
    check(f"{tag}: reduced motion: from the key press on, no animation, transition or script animation starts", not st["motion"], st["motion"][:6])
    check(f"{tag}: reduced motion: envelope opening scene and gate never shown, no skip control", st["mode"] == "reduce" and not st["gate"] and st["gateHidden"] and st["stage"] and not st["opening"] and st["skipFx"], st)
    # Add to calendar by keyboard: the .ics file, the fallback link (not followed), and the next Tab stop
    reach = await tab_to(pg, "cal")
    async with pg.expect_download(timeout=5000) as dl: await pg.keyboard.press("Enter")
    d = await dl.value; ics = open(await d.path(), newline="").read()
    want = ["BEGIN:VCALENDAR", "VERSION:2.0", "BEGIN:VEVENT", f"UID:{slug}@lockin.au", "END:VEVENT", "END:VCALENDAR"]
    lines = ics.split("\r\n")
    good = d.suggested_filename == f"{slug}.ics" and all(x in lines for x in want) and ics.endswith("END:VCALENDAR\r\n") and \
        any(x.startswith("DTSTART:") and x.endswith("Z") for x in lines) and any(x.startswith("DTEND:") for x in lines) and any(x.startswith("SUMMARY:") and len(x) > 9 for x in lines)
    check(f"{tag}: keyboard Add to calendar offers {slug}.ics with a well-formed event", reach and good, d.suggested_filename)
    g = await pg.evaluate("(() => { const a = document.getElementById('gcal'); return a && [a.href, a.target, a.rel, document.activeElement.id]; })()")
    toast = await pg.inner_text("#toast")
    check(f"{tag}: calendar: honest hint shown, Google Calendar fallback link added (opens separately, not followed), focus stays on the button",
          bool(g) and g[0].startswith("https://calendar.google.com/calendar/render?action=TEMPLATE&") and g[1] == "_blank" and "noopener" in g[2] and g[3] == "cal" and CAL_HINT in toast, g)
    await pg.keyboard.press("Tab"); f = await pg.evaluate(FOCUS)
    check(f"{tag}: the Google Calendar link is the next Tab stop, with a visible focus ring", f["id"] == "gcal" and f["ring"] and f["inView"], f)
    check(f"{tag}: reduced motion run: no page errors, nothing outside localhost requested", not errs and not ext, (errs + ext)[:2])
    await c.close()

    # 1b. reduced motion while still loading: samples.js answered 300 ms late, so the envelope screen is painted before the
    # player script runs; nothing may move before the setting is applied (deterministic version of an observed race)
    c, pg, errs, ext = await ctx(b, w, h, MOTION_SPY, reduced_motion="reduce")
    async def late(route): await asyncio.sleep(.3); await route.continue_()
    await pg.route("**/films/samples.js", late)
    await pg.goto(url); await pg.wait_for_function("window.__lkReady === true", timeout=15000); await pg.wait_for_timeout(300)
    m = await pg.evaluate("[window.__motion, document.documentElement.dataset.motion]")
    check(f"{tag}: reduced motion on a slow connection: nothing on the envelope screen moves before the setting is applied",
          not m[0] and m[1] == "reduce", sorted(set(x.split(":")[2] for x in m[0])))
    check(f"{tag}: slow-load run: no page errors, nothing outside localhost requested", not errs and not ext, (errs + ext)[:2])
    await c.close()

    # 2. music button by keyboard (audio available)
    c, pg, errs, ext = await ctx(b, w, h)
    await pg.goto(url); await pg.wait_for_function("window.__lkReady === true", timeout=15000)
    await pg.keyboard.press("Tab"); await pg.keyboard.press("Tab")                  # seal, then 'Open without the animation'
    sk = await pg.evaluate("document.activeElement.id"); await pg.keyboard.press("Enter")
    await pg.wait_for_function("window.__lkOpened === true", timeout=5000); await pg.wait_for_function("window.__lkMusic === 'playing'", timeout=5000)
    await pg.focus("#toRsvp"); await pg.keyboard.press("Shift+Tab"); f = await pg.evaluate(FOCUS); lab = await pg.get_attribute("#snd", "aria-label")
    await pg.keyboard.press("Enter"); await pg.wait_for_timeout(200); after = [await pg.get_attribute("#snd", "aria-pressed"), await pg.evaluate("window.__lkMusic")]
    check(f"{tag}: keyboard: 'Open without the animation' works; Shift+Tab from RSVP reaches the labelled music button; Enter turns music off",
          sk == "skip" and f["id"] == "snd" and f["ring"] and lab.startswith("Music on") and after == ["false", "stopped"], [sk, f, lab, after])
    check(f"{tag}: audio run: no page errors, nothing outside localhost requested", not errs and not ext, (errs + ext)[:2])
    await c.close()

    # 3. audio unsupported, 4. audio blocked by the browser: honest message, invitation still works
    for kind, init, want in (("no Web Audio", NO_AUDIO, "failed:unsupported"), ("audio blocked", BLOCKED_AUDIO, "failed:blocked")):
        c, pg, errs, ext = await ctx(b, w, h, init)
        await pg.goto(url); await pg.wait_for_function("window.__lkReady === true", timeout=15000)
        await pg.focus("#skip"); await pg.keyboard.press("Enter"); await pg.wait_for_function("window.__lkOpened === true", timeout=5000)
        await pg.wait_for_function("(window.__lkMusic || '').startsWith('failed:')", timeout=5000)
        r = await pg.evaluate("[window.__lkMusic, document.activeElement.id, !document.getElementById('inv').hidden, document.getElementById('snd').hidden, document.getElementById('snd').disabled, document.getElementById('snd').getAttribute('aria-label')]")
        t = await pg.inner_text("#toast")
        check(f"{tag}: {kind}: honest message, state '{want}', invitation open with focus on it", MUSIC_MSG in t and r[:3] == [want, "inv", True], [r[:3], t[:60]])
        check(f"{tag}: {kind}: music button shown but disabled and labelled unavailable", r[3:] == [False, True, "Music unavailable on this device"], r[3:])
        if kind == "audio blocked":
            # 5. calendar blocked as well, by keyboard: both messages visible, no download, focus on the fallback link
            await pg.goto(url + "&open=1&fail=calendar"); await pg.wait_for_function("window.__lkOpened === true", timeout=5000)
            await pg.wait_for_function("(window.__lkMusic || '').startsWith('failed:')", timeout=5000)
            reach = await tab_to(pg, "cal"); got = []
            pg.on("download", lambda d: got.append(d.suggested_filename))
            await pg.keyboard.press("Enter"); await pg.wait_for_timeout(400)
            t = await pg.inner_text("#toast"); f = await pg.evaluate(FOCUS)
            dates = await pg.evaluate("(() => { const l = window.__lkIcs.split('\\r\\n'), v = k => l.find(x => x.startsWith(k + ':')).slice(k.length + 1); return [v('DTSTART') + '/' + v('DTEND'), document.getElementById('gcal').href]; })()")
            check(f"{tag}: calendar blocked (by keyboard): says so, no download, focus on the Google Calendar link with a ring",
                  reach and CAL_BLOCKED in t and not got and f["id"] == "gcal" and f["ring"], [reach, t[:80], got, f])
            check(f"{tag}: calendar blocked: the fallback link carries the same event dates", ("dates=" + dates[0]) in dates[1], dates[0])
            check(f"{tag}: music and calendar failing together: both messages stay visible", MUSIC_MSG in t and CAL_BLOCKED in t, t[:120])
        check(f"{tag}: {kind} run: no page errors, nothing outside localhost requested", not errs and not ext, (errs + ext)[:2])
        await c.close()
    await b.close()

async def main():
    threading.Thread(target=serve, daemon=True).start(); await asyncio.sleep(.4)
    async with async_playwright() as p:
        for slug in SLUGS:
            for name, w, h in SIZES:
                try: await run(p, slug, name, w, h)
                except Exception as e: check(f"{slug} {name} {w}x{h}: run crashed", False, repr(e)[:300])
    check("all five approved templates covered", len(SLUGS) == 5 or len(sys.argv) > 3, SLUGS)
    open(f"{OUT}/film-fallback-results.txt", "w").write("\n".join(LINES) + f"\n\n{len(LINES)-len(FAILS)} passed, {len(FAILS)} failed\n")
    print(f"\n{len(LINES)-len(FAILS)} passed, {len(FAILS)} failed"); sys.exit(1 if FAILS else 0)

asyncio.run(main())
