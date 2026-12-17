"""WebKit (WebKitGTK, Safari's engine family) check that the cinematic player's opening can be skipped by keyboard:
after Enter on the seal, focus is on a visible "Skip to the invitation" button, and pressing it reaches the invitation
within a second with focus on it. Also: a full opening without skipping still works. Local only; run under xvfb-run.

Usage: xvfb-run -a python3 webkit_skip_opening.py <web dir>
"""
import functools, http.server, sys, threading, time
from selenium import webdriver
from selenium.webdriver.common.by import By
from selenium.webdriver.common.keys import Keys
from selenium.webdriver.support.ui import WebDriverWait

WEB = sys.argv[1]; PORT = 8797; BASE = f"http://127.0.0.1:{PORT}/demo/film.html?x=royal-punjabi"
FAILS, N = [], [0]
def check(n, ok, d=""):
    N[0] += 1; l = f"{'PASS' if ok else 'FAIL'}  webkitgtk film: {n}{('  ' + str(d)) if d not in ('', None) else ''}"; print(l, flush=True)
    if not ok: FAILS.append(l)
def serve():
    h = functools.partial(http.server.SimpleHTTPRequestHandler, directory=WEB); h.log_message = lambda *a: None
    http.server.ThreadingHTTPServer(("127.0.0.1", PORT), h).serve_forever()
threading.Thread(target=serve, daemon=True).start(); time.sleep(.4)
o = webdriver.WebKitGTKOptions(); o.binary_location = "/usr/lib/x86_64-linux-gnu/webkit2gtk-4.1/MiniBrowser"
o.add_argument("--automation"); o.add_argument("--geometry=390x844")
d = webdriver.WebKitGTK(options=o); d.set_window_size(390, 844); js = d.execute_script
W = lambda e, t=10: WebDriverWait(d, t).until(lambda _: js("return " + e))
try:
    check("engine", True, d.capabilities.get("browserName", "") + " " + d.capabilities.get("browserVersion", ""))
    d.get(BASE); W("window.__lkReady === true"); time.sleep(.6)
    js("document.getElementById('seal').focus()"); d.switch_to.active_element.send_keys(Keys.ENTER); time.sleep(.3)
    st = js("const b = document.getElementById('skipFx'); return b ? [!b.hidden, document.activeElement === b, b.textContent.trim()] : [false, false, '(no skip button)']")
    check("keyboard opening focuses a visible 'Skip to the invitation' button", st == [True, True, "Skip to the invitation"], st)
    t0 = time.time(); d.switch_to.active_element.send_keys(Keys.ENTER)
    try: W("window.__lkOpened === true", 3); dt = (time.time() - t0) * 1000
    except Exception: dt = None
    time.sleep(.35); st = js("return [document.activeElement.id, document.getElementById('stage').hidden, document.getElementById('gate').hidden]")
    check("pressing it reaches the invitation within 1 s, focus on it, scenes gone", dt is not None and dt < 1000 and st == ["inv", True, True], f"{dt:.0f} ms, {st}" if dt else f"not within 3 s, {st}")
    d.get(BASE + "&r=2"); W("window.__lkReady === true"); time.sleep(.6); t0 = time.time()
    d.find_element(By.ID, "seal").click(); W("window.__lkOpened === true", 15); dt = time.time() - t0; time.sleep(1)
    st = js("const b = document.getElementById('skipFx'); return [document.activeElement.id, b ? b.hidden : true]")
    check("without skipping, the full opening still plays and ends on the invitation; button gone", dt >= 4 and st == ["inv", True], f"{dt:.1f} s, {st}")
finally:
    d.quit()
print(f"{N[0] - len(FAILS)} passed, {len(FAILS)} failed"); sys.exit(1 if FAILS else 0)
