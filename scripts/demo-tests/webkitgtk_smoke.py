"""WebKit smoke test for web/demo/guest.html using the local WebKitGTK engine (Safari's engine family)
through WebKitWebDriver + Selenium. Local only; run under xvfb-run.

Usage: xvfb-run -a python3 webkitgtk_smoke.py <web dir> <out dir>
"""
import functools, http.server, json, os, sys, threading, time
from selenium import webdriver
from selenium.webdriver.common.by import By
from selenium.webdriver.common.keys import Keys
from selenium.webdriver.support.ui import WebDriverWait, Select

WEB, OUT = sys.argv[1], sys.argv[2]; os.makedirs(OUT, exist_ok=True)
AXE = os.environ.get("AXE", "/tmp/nm/node_modules/axe-core/axe.min.js")
PORT = 8796; BASE = f"http://127.0.0.1:{PORT}/demo/guest.html"
FAILS, LINES = [], []
def check(n, ok, d=""):
    l = f"{'PASS' if ok else 'FAIL'}  webkitgtk: {n}{('  ' + str(d)) if d not in ('', None) else ''}"; print(l, flush=True); LINES.append(l)
    if not ok: FAILS.append(l)

def serve():
    h = functools.partial(http.server.SimpleHTTPRequestHandler, directory=WEB); h.log_message = lambda *a: None
    http.server.ThreadingHTTPServer(("127.0.0.1", PORT), h).serve_forever()
threading.Thread(target=serve, daemon=True).start(); time.sleep(.4)

def new_driver():
    o = webdriver.WebKitGTKOptions()
    o.binary_location = "/usr/lib/x86_64-linux-gnu/webkit2gtk-4.1/MiniBrowser"
    o.add_argument("--automation"); o.add_argument("--geometry=390x844")
    d = webdriver.WebKitGTK(options=o); d.set_window_size(390, 844); return d

d = new_driver()
W = lambda js, t=10: WebDriverWait(d, t).until(lambda _: d.execute_script("return " + js))
js = d.execute_script
# the invitation enters with a 0.26 s delay and a 0.9 s move (translateY 24 px, scale .97 -> 1); a WebDriver click works
# out the button's centre and then dispatches, so clicking while it still moves can miss (a button near the bottom moves
# about 59 px at 390x844). Wait for the entry animation to finish before clicking inside the invitation. In this sandbox
# WebKitGTK has no audio, so about 1 s after opening the honest "music couldn't start" status message appears at the
# bottom of the screen (fixed, 86 px tall at 390x844); WebDriver scrolls a target only to the bottom edge, under that
# message. Bring targets to the middle of the screen first, as a person would (and as the edit step already does).
CENTRE = "arguments[0].scrollIntoView({block: 'center'})"
INV_SETTLED = "document.getElementById('inv').getAnimations().every(a => a.playState === 'finished')"
try:
    check("engine", True, d.capabilities.get("browserName", "") + " " + d.capabilities.get("browserVersion", ""))
    d.get(BASE); W("window.__lkReady === true"); js("localStorage.clear()")   # storage is only reachable once on the page's origin
    t0 = time.time(); d.get(BASE + "?to=Priya%20Sharma"); W("window.__lkReady === true")
    check("envelope ready", True, f"{(time.time()-t0)*1000:.0f} ms including navigation")
    check("guest name on envelope; card and flap lining hidden while closed",
          d.find_element(By.ID, "gname2").text == "Priya Sharma" and js("return getComputedStyle(document.querySelector('.flap .in')).opacity") == "0" and js("return getComputedStyle(document.querySelector('.card')).visibility") == "hidden")
    d.save_screenshot(f"{OUT}/wk-1-envelope.png")
    js("document.getElementById('env').focus()")
    check("envelope takes keyboard focus", js("return document.activeElement.id") == "env")
    js("window.__tk = performance.now(); window.__crack = null; new MutationObserver(() => { if (window.__crack === null && document.getElementById('env').classList.contains('crack')) window.__crack = performance.now() - window.__tk; }).observe(document.getElementById('env'), {attributes: true})")
    d.switch_to.active_element.send_keys(Keys.ENTER)
    time.sleep(2.2)
    crack = js("return window.__crack")
    check("seal reacts quickly to Enter straight after load (no cold-audio stall)", crack is not None and crack < 300, f"{crack:.0f} ms" if crack is not None else "never")
    pos = js("const f=document.querySelector('.flap .in').getBoundingClientRect(), e=document.getElementById('env').getBoundingClientRect(), c=document.querySelector('.card').getBoundingClientRect(); return [f.top < e.top - 10, c.top < e.top - 10, Math.round(f.top), Math.round(c.top), Math.round(e.top)]")
    check("Enter opens it: flap and card rise above the envelope (Safari clipping fix)", pos[0] and pos[1], pos[2:])
    d.save_screenshot(f"{OUT}/wk-2-opening.png")
    W("window.__lkOpened === true", 8)
    time.sleep(.8)
    inv = d.find_element(By.ID, "inv").text
    check("invitation shows names, date, time and place", "Mia" in inv and "Theo" in inv and "20" in inv and "MARCH" in inv.upper() and "Four o'clock" in inv and "Fitzroy Gardens" in inv)
    check("focus moved to the invitation; envelope screen inert", js("return document.activeElement.id") == "inv" and js("return document.getElementById('stage').inert === true"))
    music = js("return window.__lkMusic || 'none'"); toast = d.find_element(By.ID, "toast").text
    check("music state is honest (playing, or failure explained)", music == "playing" or (music.startswith("failed:") and "music couldn't start" in toast), music)
    d.save_screenshot(f"{OUT}/wk-3-invitation.png")
    # RSVP with validation
    js("document.getElementById('rsvp').scrollIntoView()")
    name = d.find_element(By.ID, "f-name"); name.clear(); d.find_element(By.ID, "send").click(); time.sleep(.2)
    check("empty name: error on the field and focus moved there", "add your name" in d.find_element(By.ID, "e-name").text and js("return document.activeElement.id") == "f-name" and name.get_attribute("aria-invalid") == "true")
    name.send_keys("Priya Sharma"); d.find_element(By.ID, "send").click(); time.sleep(.2)
    check("no answer: attendance error shown", "choose whether" in d.find_element(By.ID, "e-att").text)
    d.find_element(By.CSS_SELECTOR, "input[name=att][value=yes] + span").click()
    Select(d.find_element(By.ID, "f-count")).select_by_value("2")
    d.find_element(By.CSS_SELECTOR, "input[value=Vegetarian] + span").click()
    d.find_element(By.ID, "f-song").send_keys("September")
    d.find_element(By.ID, "send").click(); time.sleep(.1)
    check("send shows a working state", "Sending" in d.find_element(By.ID, "send").text)
    W("document.getElementById('replyCard') !== null")
    card = d.find_element(By.ID, "replyCard").text
    check("reply confirmed with guests and dietary choice", "coming, 2 guests" in card and "Vegetarian" in card and "Sent" in card and js("return document.activeElement.id") == "replyCard")
    d.save_screenshot(f"{OUT}/wk-4-rsvp-sent.png")
    d.refresh(); W("window.__lkReady === true")
    check("reply remembered after reload", "coming, 2 guests" in d.find_element(By.ID, "replyHint").text)
    d.find_element(By.ID, "skip").click(); W("window.__lkOpened === true"); W(INV_SETTLED)
    js("document.getElementById('edit').scrollIntoView({block:'center'})"); d.find_element(By.ID, "edit").click()
    check("edit keeps earlier answers", d.find_element(By.CSS_SELECTOR, "input[value=Vegetarian]").is_selected() and d.find_element(By.ID, "f-song").get_attribute("value") == "September")
    d.find_element(By.CSS_SELECTOR, "input[name=att][value=no] + span").click()
    check("declining hides the guest questions", not d.find_element(By.ID, "yesOnly").is_displayed())
    d.find_element(By.ID, "f-note").send_keys("Sorry, overseas."); d.find_element(By.ID, "send").click()
    W("document.getElementById('replyCard') !== null")
    card = d.find_element(By.ID, "replyCard").text
    check("edited reply saved as declined, marked Updated", "can't make it" in card and "Updated" in card and "overseas" in card)
    d.save_screenshot(f"{OUT}/wk-5-rsvp-edited.png")
    sent = js("return window.__lkLastCall && window.__lkLastCall.args.p")
    check("edit sent the contract payload (declined, party_size 0)", sent == {"name": "Priya Sharma", "attending": False, "party_size": 0, "diet": [], "diet_other": "", "song": "", "note": "Sorry, overseas."}, json.dumps(sent))
    # axe in WebKit
    js(open(AXE).read())
    res = d.execute_async_script("const done = arguments[arguments.length-1]; axe.run(document, {runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa','wcag22aa','best-practice']}}).then(r => done(r.violations.map(v => v.id + ':' + v.impact)))")
    check("axe in WebKit: no serious or critical issues", not [v for v in res if v.endswith(("serious", "critical"))], res or "no violations")
    # failed send, then retry
    js("localStorage.clear()"); d.get(BASE + "?open=1&fail=rsvp-once"); W("window.__lkOpened === true"); W(INV_SETTLED)
    el = d.find_element(By.CSS_SELECTOR, "input[name=att][value=yes] + span"); js(CENTRE, el); el.click(); d.find_element(By.ID, "f-song").send_keys("Dancing Queen")
    d.find_element(By.ID, "send").click(); W("!document.getElementById('sendErr').hidden")
    check("failed send: message shown, answers kept, focus on the message",
          "wasn't sent" in d.find_element(By.ID, "sendErr").text and d.find_element(By.ID, "f-song").get_attribute("value") == "Dancing Queen" and js("return document.activeElement.id") == "sendErr")
    d.save_screenshot(f"{OUT}/wk-6-send-failed.png")
    d.find_element(By.ID, "send").click(); W("document.getElementById('replyCard') !== null")
    check("retry succeeds", "Dancing Queen" in d.find_element(By.ID, "replyCard").text)
    # calendar blocked
    d.get(BASE + "?open=1&fail=calendar"); W("window.__lkOpened === true"); W(INV_SETTLED)
    el = d.find_element(By.ID, "cal"); js(CENTRE, el); el.click(); time.sleep(.2)
    check("calendar blocked: says so and focuses Google Calendar", "blocked the calendar file" in d.find_element(By.ID, "toast").text and js("return document.activeElement.id") == "gcal")
    # missing film
    d.get(BASE + "?film=films/missing.mp4"); W("window.__lkReady === true")
    d.find_element(By.ID, "seal").click(); W("window.__lkOpened === true", 12)
    check("missing film: opens without it and says so", "film didn't load" in d.find_element(By.ID, "toast").text)
    # reduced motion through the page setting (WebDriver can't set the system preference)
    d.get(BASE + "?motion=reduce"); W("window.__lkReady === true")
    check("reduced motion: nothing animating on the envelope", js("return document.getAnimations().length") == 0)
    t = time.time(); d.find_element(By.ID, "seal").click(); W("window.__lkOpened === true"); dt = (time.time() - t) * 1000
    check("reduced motion: opens straight away, no petals", dt < 800 and js("return document.getElementById('petals').hidden"), f"{dt:.0f} ms")
    check("reduced motion: envelope screen gone at once, nothing overlapping", js("return document.getElementById('stage').hidden"))
    d.save_screenshot(f"{OUT}/wk-7-reduced.png")
    # small and landscape phones
    for w, h in ((320, 568), (844, 390)):
        d.set_window_size(w, h); d.get(BASE); W("window.__lkReady === true"); time.sleep(.3)
        vw, vh = js("return [innerWidth, innerHeight]")
        r = js("const e=document.getElementById('env').getBoundingClientRect(), s=document.getElementById('skip').getBoundingClientRect(); return [e.left >= 0 && e.right <= innerWidth && e.top >= 0, s.bottom <= innerHeight, document.documentElement.scrollWidth - innerWidth]")
        check(f"window {w}x{h} (viewport {vw}x{vh}): envelope and controls fit, no sideways scroll", r[0] and r[1] and r[2] <= 0, r)
        d.save_screenshot(f"{OUT}/wk-8-{w}x{h}.png")
except Exception as e:
    check("run crashed", False, repr(e)[:400])
finally:
    d.quit()
open(f"{OUT}/webkitgtk-results.txt", "w").write("\n".join(LINES) + f"\n\n{len(LINES)-len(FAILS)} passed, {len(FAILS)} failed\n")
print(f"\n{len(LINES)-len(FAILS)} passed, {len(FAILS)} failed"); sys.exit(1 if FAILS else 0)
