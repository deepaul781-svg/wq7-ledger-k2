"""Envelope-art fallback checks for web/demo/film.html at the two smallest sizes (320x568, 844x390).

Regression for: samples with no envelope artwork at all showed "The envelope artwork didn't load..." for 8 s, though
nothing had failed, and the message covered the opening text (contrast 1.04:1).

Checks: for every sample without envelope art (found from samples.js), the simpler envelope is shown ("Tap to open"),
no failure message ever appears (every toast recorded from page start), opening works and ends on the invitation with
nothing covering it. A genuinely broken envelope picture (Royal Punjabi, request answered 404) and the ?fail=art test
hook still show the honest message, which stays about 8 s, and opening still works. With its art loading normally,
Royal Punjabi shows no failure message. No page errors.

Usage: python3 envelope_fallback_test.py <web dir> <out dir>
"""
import asyncio, functools, http.server, json, os, sys, threading
from playwright.async_api import async_playwright

WEB, OUT = sys.argv[1], sys.argv[2]; os.makedirs(OUT, exist_ok=True)
PORT = 8886; BASE = f"http://127.0.0.1:{PORT}/demo/film.html?x="
SIZES = [("small-phone", 320, 568), ("landscape-phone", 844, 390)]
sj = open(f"{WEB}/demo/films/samples.js").read(); DATA = json.loads(sj[sj.index("=") + 1:].strip().rstrip(";"))
NO_ENV = [s for s, d in DATA.items() if "envelope" not in d.get("art", {})]
STUB_ENV = not NO_ENV   # every sample now has envelope art: serve one without it, for the no-envelope checks only
if STUB_ENV: NO_ENV = ["cloud-baby-shower"]
def no_env_samples():
    d = json.loads(json.dumps(DATA)); d[NO_ENV[0]]["art"].pop("envelope", None); d[NO_ENV[0]]["art"].pop("envelope_open", None)
    return "/* TEST STUB: " + NO_ENV[0] + " envelope art removed for the no-envelope checks only */ window.LK_SAMPLES = " + json.dumps(d, ensure_ascii=False) + ";\n"
MSG = "envelope artwork didn't load"
LINES, FAILS = [], []
def check(n, ok, d=""):
    l = f"{'PASS' if ok else 'FAIL'}  {n}{('  ' + str(d)) if d not in ('', None) else ''}"; print(l, flush=True); LINES.append(l)
    if not ok: FAILS.append(l)
def serve():
    h = functools.partial(http.server.SimpleHTTPRequestHandler, directory=WEB); h.log_message = lambda *a: None
    http.server.ThreadingHTTPServer(("127.0.0.1", PORT), h).serve_forever()

# record every toast text with its time, from before the page's own script runs
REC = """(() => { window.__toasts = []; const t0 = performance.now(); let last = null;
  const note = () => { const t = document.getElementById('toast'); if (!t) return; const v = t.textContent; if (v !== last) { last = v; window.__toasts.push([Math.round(performance.now() - t0), v]); } };
  new MutationObserver(note).observe(document, { childList: true, characterData: true, subtree: true }); })()"""

async def page(b, w, h, url, broken=False, stub=False):
    mobile = min(w, h) < 600
    c = await b.new_context(viewport={"width": w, "height": h}, has_touch=mobile, is_mobile=mobile and w < 900); pg = await c.new_page()
    errs = []; pg.on("pageerror", lambda e: errs.append(str(e))); await pg.add_init_script(REC)
    if broken: await pg.route("**/royal-punjabi/envelope.jpg", lambda r: r.fulfill(status=404, body=""))
    if stub: await pg.route("**/films/samples.js", lambda r: r.fulfill(status=200, content_type="text/javascript", body=no_env_samples()))
    await pg.goto(url); await pg.wait_for_function("window.__lkReady === true")
    return c, pg, errs

async def opens(pg):
    await pg.focus("#seal"); await pg.keyboard.press("Enter"); await pg.wait_for_function("window.__lkOpened === true", timeout=15000); await pg.wait_for_timeout(300)
    return await pg.evaluate("[document.activeElement.id, document.getElementById('inv').hidden, document.getElementById('toast').textContent]")

async def run(p, name, w, h):
    tag = f"{name} {w}x{h}"; b = await p.chromium.launch()
    for slug in NO_ENV:
        c, pg, errs = await page(b, w, h, BASE + slug, stub=STUB_ENV); await pg.wait_for_timeout(1500)
        st = await pg.evaluate("[document.getElementById('stage').classList.contains('noart'), document.getElementById('tapHint').firstChild.textContent.trim()]")
        check(f"{tag}: {slug}{' (envelope art removed for this check)' if STUB_ENV else ''}: no envelope art, so the simpler envelope is shown ('Tap to open')", st == [True, "Tap to open"], st)
        o = await opens(pg); await pg.wait_for_timeout(1500)
        ts = await pg.evaluate("window.__toasts"); bad = [x for x in ts if MSG in x[1]]
        check(f"{tag}: {slug}: no failure message at any point; opening ends on the invitation with focus", not bad and o[0] == "inv" and o[1] is False, f"{len(ts)} toast changes, {len(bad)} failure messages")
        await pg.screenshot(path=f"{OUT}/{name}-{slug}-opened.png")
        check(f"{tag}: {slug}: no page errors", not errs, errs[:2])
        await c.close()
    # a genuinely broken envelope picture: honest message for about 8 s, simpler envelope, opening works
    c, pg, errs = await page(b, w, h, BASE + "royal-punjabi", broken=True); await pg.wait_for_timeout(1000)
    st = await pg.evaluate("[document.getElementById('stage').classList.contains('noart'), document.getElementById('toast').textContent]")
    check(f"{tag}: broken envelope picture (404): simpler envelope and the honest message shown", st[0] and MSG in st[1], st[1][:70])
    await pg.wait_for_timeout(6000); mid = await pg.evaluate("document.getElementById('toast').textContent")
    await pg.wait_for_timeout(2500); ts = await pg.evaluate("window.__toasts")
    on = next((t for t, x in ts if MSG in x), None); off = next((t for t, x in ts if on is not None and t > on and MSG not in x), None)
    check(f"{tag}: broken picture: message still shown at 7 s and gone after about 8 s (7.5-8.6 s)", MSG in mid and on is not None and off is not None and 7500 <= off - on <= 8600, f"shown for {(off - on) / 1000:.2f} s" if on is not None and off is not None else ts[-3:])
    o = await opens(pg); check(f"{tag}: broken picture: opening still works and ends on the invitation; no page errors", o[0] == "inv" and o[1] is False and not errs, o[:2])
    await c.close()
    # the ?fail=art test hook (simulated failure of existing art) still reports it
    c, pg, errs = await page(b, w, h, BASE + "royal-punjabi&fail=art"); await pg.wait_for_timeout(800)
    t = await pg.evaluate("document.getElementById('toast').textContent")
    check(f"{tag}: simulated art failure (?fail=art): honest message shown", MSG in t, t[:70]); await c.close()
    # art present and loading: no failure message
    c, pg, errs = await page(b, w, h, BASE + "royal-punjabi"); await pg.wait_for_timeout(1500)
    ts = await pg.evaluate("window.__toasts"); st = await pg.evaluate("document.getElementById('stage').classList.contains('noart')")
    check(f"{tag}: Royal Punjabi with its art: real envelope shown, no failure message; no page errors", not st and not [x for x in ts if MSG in x[1]] and not errs, f"noart {st}")
    await c.close(); await b.close()

async def main():
    threading.Thread(target=serve, daemon=True).start()
    print("samples without envelope art:", ", ".join(NO_ENV))
    async with async_playwright() as p:
        for n, w, h in SIZES:
            try: await run(p, n, w, h)
            except Exception as e: check(f"{n} {w}x{h}: scenario completed", False, f"{type(e).__name__}: {str(e).splitlines()[0][:140]}")
    s = f"{len(LINES) - len(FAILS)} passed, {len(FAILS)} failed"; print(s)
    open(f"{OUT}/results.txt", "w").write("\n".join(LINES + [s]) + "\n"); sys.exit(1 if FAILS else 0)

asyncio.run(main())
