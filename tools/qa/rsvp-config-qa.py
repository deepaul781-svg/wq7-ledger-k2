"""Host RSVP settings end to end (host.html -> preview link -> invite.html?preview=...).

Covers: plus-one switches per household, meal choices, host-written text and choose-one questions, reply-by cutoff,
hotel booking codes and airport/transit notes, built-in and uploaded schedule icons with text fallbacks, save/reload,
guest validation, host seeing replies, keyboard use, phone/tablet/desktop layouts, and that nothing leaves the machine
(no outside requests, no registry/bank/map embeds). Synthetic data only. Run: python3 tools/qa/rsvp-config-qa.py [--shots DIR]
"""
import argparse, base64, functools, http.server, io, json, socketserver, sys, threading
from pathlib import Path
from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
VPS_ALL = {"phone-320": (320, 640), "phone-390": (390, 844), "ipad-portrait": (768, 1024), "ipad-landscape": (1024, 768), "desktop-1366": (1366, 900)}
results = []
VPS = VPS_ALL


def rec(name, ok, detail=""):
    results.append({"check": name, "pass": bool(ok), "detail": str(detail)[:300]})
    print(("PASS " if ok else "FAIL ") + name + (f"  [{str(detail)[:220]}]" if detail != "" else ""))


def serve():
    class Q(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    s = socketserver.ThreadingTCPServer(("127.0.0.1", 0), functools.partial(Q, directory=str(ROOT / "web")))
    threading.Thread(target=s.serve_forever, daemon=True).start()
    return s


def fixtures(d):
    d.mkdir(parents=True, exist_ok=True)
    im = Image.new("RGBA", (96, 96), (0, 0, 0, 0)); g = ImageDraw.Draw(im)
    g.ellipse([14, 30, 54, 70], outline=(95, 138, 120, 255), width=6); g.ellipse([42, 30, 82, 70], outline=(95, 138, 120, 255), width=6)
    b = io.BytesIO(); im.save(b, "PNG"); (d / "icon.png").write_bytes(b.getvalue())
    b = io.BytesIO(); Image.new("RGB", (40, 40), "white").save(b, "JPEG"); (d / "icon.jpg").write_bytes(b.getvalue())
    (d / "icon.svg").write_text('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"></svg>')
    (d / "big.png").write_bytes(b"\x89PNG\r\n\x1a\n" + b"\0" * (210 * 1024))
    (d / "broken.png").write_bytes(b"\x89PNG\r\n\x1a\n" + b"nope" * 50)
    return {k: str(d / k) for k in ["icon.png", "icon.jpg", "icon.svg", "big.png", "broken.png"]}


SMALL = """(() => ({ sw: document.scrollingElement.scrollWidth, iw: innerWidth,
  small: [...document.querySelectorAll('.cfg button, .cfg input:not([type=checkbox]), .cfg select, .cfg textarea, .cfg label.ck')].filter(e => e.offsetParent && e.getBoundingClientRect().height < 44).map(e => e.outerHTML.slice(0, 50)),
  unl: [...document.querySelectorAll('.cfg input, .cfg select, .cfg textarea')].filter(i => i.offsetParent && !(i.labels && i.labels.length)).map(i => i.outerHTML.slice(0, 60)),
  over: [...document.querySelectorAll('.cfg *')].filter(e => e.getBoundingClientRect().right > innerWidth + 1).map(e => e.tagName).slice(0, 4) }))()"""
GUEST_SMALL = """(() => ({ sw: document.scrollingElement.scrollWidth, iw: innerWidth,
  small: [...document.querySelectorAll('#rsvpBox select, #rsvpBox input:not([type=checkbox]):not([type=radio]), #rsvpBox button, #rsvpBox label.toggle, #rsvpBox .chip span, [data-copy-code]')].filter(e => e.offsetParent && e.getBoundingClientRect().height < 42).map(e => e.outerHTML.slice(0, 50)),
  unl: [...document.querySelectorAll('#rsvpBox input, #rsvpBox select')].filter(i => i.offsetParent !== null && i.type !== 'radio' && i.type !== 'checkbox' && !(i.labels && i.labels.length)).map(i => i.name) }))()"""


def main():
    global VPS
    ap = argparse.ArgumentParser(); ap.add_argument("--shots", default="/tmp/rsvpcfg"); ap.add_argument("--only", default=""); a = ap.parse_args()
    if a.only: VPS = {k: v for k, v in VPS_ALL.items() if a.only in k}
    out = Path(a.shots); out.mkdir(parents=True, exist_ok=True); FX = fixtures(out / "fx")
    srv = serve(); origin = f"http://127.0.0.1:{srv.server_address[1]}"; base = origin + "/lux/"
    with sync_playwright() as p:
        b = p.chromium.launch()
        for vn, (w, h) in VPS.items():
            T = lambda s: f"{vn}: {s}"
            ctx = b.new_context(viewport={"width": w, "height": h}, has_touch=w < 900)
            outside, errs = [], []
            ctx.route("**/*", lambda r: (outside.append(r.request.url), r.abort()) if not r.request.url.startswith(origin) else r.continue_())
            ctx.on("page", lambda pg2: (pg2.on("pageerror", lambda e: errs.append(str(e))), pg2.on("console", lambda m: m.type == "error" and errs.append(m.text))))
            pg = ctx.new_page(); st = lambda: pg.inner_text("#st")
            pg.goto(base + "host.html"); pg.select_option("#nT", "european-chateau"); pg.fill("#nN", "Config test"); pg.click("#newF button[type=submit]"); pg.wait_for_url("**/host.html?d=d_*")
            rec(T("new panels: schedule, reply questions, plus-ones, travel"), all(pg.is_visible(s) for s in ["#sched", "#rq", "#pl", "#tr"]))
            rec(T("deferred items are named, not built"), "gift registries" in pg.inner_text("#later") and pg.locator("iframe[src*='google'], [data-registry], [data-bank]").count() == 0)
            rec(T("untouched draft is not marked unsaved"), st().startswith("All changes saved"), st())

            # schedule icons
            pg.select_option('[data-ev-icon="0"]', "rings"); pg.wait_for_timeout(100)
            rec(T("built-in icon shows a preview"), pg.locator('[data-ev="0"] .evicon svg').count() == 1 and st() == "Unsaved changes")
            for f, want in [("icon.jpg", "PNG or WebP"), ("icon.svg", "PNG or WebP"), ("big.png", "under 200 KB"), ("broken.png", "damaged")]:
                pg.evaluate("document.querySelector('[data-ev-up=\"1\"]').onclick()")
                pg.set_input_files("#in-icon", FX[f]); pg.wait_for_timeout(250)
                rec(T(f"{f} refused as an icon"), want in pg.inner_text("#e-icon-1"), pg.inner_text("#e-icon-1"))
            pg.evaluate("document.querySelector('[data-ev-up=\"1\"]').onclick()"); pg.set_input_files("#in-icon", FX["icon.png"]); pg.wait_for_timeout(300)
            rec(T("own PNG icon added and focus moves to its description"), pg.locator('[data-ev="1"] .evicon img').count() == 1 and pg.evaluate("document.activeElement.dataset.evAlt") == "1")

            # meals + questions + travel (with mistakes first)
            pg.click("#addMeal"); pg.fill('[data-meal="0"]', "Roast lamb"); pg.click("#addMeal"); pg.fill('[data-meal="1"]', "Market fish"); pg.click("#addMeal"); pg.fill('[data-meal="2"]', "market fish")
            pg.click("#addQ"); pg.fill('[data-q-label="0"]', "Will you take the shuttle bus?"); pg.select_option('[data-q-type="0"]', "choice"); pg.fill('[data-q-opts="0"]', "Yes please"); pg.check('[data-q-req="0"]')
            pg.click("#addQ"); pg.fill('[data-q-label="1"]', "A wish for the couple")
            pg.click("#addHotel"); pg.fill('[data-h-name="0"]', "Harbour View Hotel"); pg.fill('[data-h-code="0"]', "LOCK IN!"); pg.fill('[data-h-note="0"]', "Mention the wedding for the group rate")
            pg.fill("#t-airport", "Sydney Airport is 25 minutes by taxi."); pg.fill("#t-transit", "Ferry to Circular Quay, then a five minute walk.")
            pg.click("#save"); pg.wait_for_timeout(250)
            errs_shown = {k: pg.inner_text(s) for k, s in [("meals", "#e-meals"), ("q", "#e-q-0"), ("hotel", "#e-h-0"), ("icon", "#e-icon-1")]}
            rec(T("save refuses mistakes with a message on each"), "different" in errs_shown["meals"] and "2 to 6" in errs_shown["q"] and "letters, numbers" in errs_shown["hotel"] and "Describe" in errs_shown["icon"], errs_shown)
            rec(T("focus goes to the first setting that needs a look"), pg.evaluate("document.activeElement.getAttribute('aria-invalid')") == "true" and "settings" in st().lower(), st())
            pg.click('[data-meal-rm="2"]'); pg.fill('[data-q-opts="0"]', "Yes please\nNo thanks"); pg.fill('[data-h-code="0"]', "LOCKIN-27"); pg.fill('[data-ev-alt="1"]', "Interlinked rings")
            pg.fill("#f-rsvpBy", "2027-05-01")
            pg.fill("#note", "Reply settings"); pg.click("#save"); pg.wait_for_timeout(250)
            rec(T("fixed settings save as a new revision"), "revision 2" in st(), st())
            pg.reload(); pg.wait_for_timeout(300)
            rec(T("settings come back after reload"), pg.input_value('[data-meal="1"]') == "Market fish" and pg.input_value('[data-h-code="0"]') == "LOCKIN-27" and pg.input_value('[data-ev-alt="1"]') == "Interlinked rings"
                and pg.input_value('[data-q-opts="0"]') == "Yes please\nNo thanks" and pg.is_checked('[data-q-req="0"]') and pg.input_value("#t-transit").startswith("Ferry"))

            # plus-ones (keyboard)
            pg.focus('[data-plus="walker"]'); pg.keyboard.press("Space"); pg.wait_for_timeout(150)
            rec(T("plus-one switched on for one household with the keyboard"), pg.is_checked('[data-plus="walker"]') and "Plus-one allowed" in pg.inner_text("#plst") and not pg.is_checked('[data-plus="bennett"]'))
            pg.reload(); pg.wait_for_timeout(250)
            rec(T("plus-one choice is kept"), pg.is_checked('[data-plus="walker"]'))
            # layout
            L_ = pg.evaluate(SMALL)
            rec(T("settings: 44px controls, every field labelled, nothing off screen"), not L_["small"] and not L_["unl"] and not L_["over"] and L_["sw"] <= L_["iw"], L_)
            pg.locator("#rq").scroll_into_view_if_needed(); pg.locator("#rq").screenshot(path=str(out / f"{vn}-host-questions.png"))

            # share, guest replies
            pg.click("#pub"); pg.wait_for_timeout(200)
            link = pg.input_value("#pvs input")
            g = ctx.new_page(); g.goto(link + "&h=walker"); g.wait_for_url("**/invite.html?preview=**", timeout=8000); g.wait_for_timeout(400); g.evaluate("window.__lux && window.__lux.skip()"); g.wait_for_timeout(500)
            rec(T("guest sees built-in icon with a spoken label"), g.locator("#s-events .ico svg[role=img][aria-label='Rings']").count() == 1)
            rec(T("guest sees the host's own icon with its description"), g.locator("#s-events .ico img[alt='Interlinked rings']").count() == 1)
            rec(T("guest sees hotel, booking code, airport and transit notes"), g.locator("[data-hotel] code").inner_text() == "LOCKIN-27" and "25 minutes" in g.inner_text("[data-airport]") and "Ferry" in g.inner_text("[data-transit]"))
            rec(T("guest form has meals, plus-one and both questions"), g.locator("select[name=m0]").count() == 1 and g.locator("[data-plus-block]").count() == 1 and g.locator("[data-q]").count() == 2)
            g.locator("#rForm input[name=g0]").first.check(); g.click("#rForm button[type=submit]"); g.wait_for_timeout(200)
            rec(T("guest: missing meal and required question are flagged"), "Choose a meal" in g.inner_text("#me0") and "answer" in g.inner_text("#rForm [id^=qe_]") and "Please check" in g.inner_text("#rErr"),
                [g.inner_text("#me0"), g.inner_text("#rErr")])
            rec(T("guest: focus moves to the first problem"), g.evaluate("document.activeElement.name") == "m0")
            g.select_option("select[name=m0]", "Roast lamb"); g.check("input[name=po]"); g.wait_for_timeout(100)
            rec(T("guest: plus-one fields appear when ticked"), g.is_visible("input[name=pn]") and g.evaluate("document.activeElement.name") == "pn")
            g.click("#rForm button[type=submit]"); g.wait_for_timeout(200)
            rec(T("guest: plus-one needs a name and meal"), "name" in g.inner_text("#pne") and "meal" in g.inner_text("#pme"))
            g.fill("input[name=pn]", "Sam Lee"); g.select_option("select[name=pm]", "Market fish")
            g.locator("#rForm [data-q] input[type=radio]").first.focus(); g.keyboard.press("Space")
            g.fill("#rForm input[name^=qa_]:not([type=radio])", "Wishing you every happiness")
            GL = g.evaluate(GUEST_SMALL)
            rec(T("guest form: 42px+ controls, labelled fields, no sideways scroll"), not GL["small"] and not GL["unl"] and GL["sw"] <= GL["iw"], GL)
            g.locator("#rsvpBox").screenshot(path=str(out / f"{vn}-guest-form.png"))
            g.click("#rForm button[type=submit]"); g.wait_for_timeout(250)
            done = g.inner_text("#rsvpBox")
            rec(T("guest: reply saved and shown back"), "Roast lamb" in done and "Sam Lee" in done and "Yes please" in done and "every happiness" in done, done[:160])
            g.close()
            gb = ctx.new_page(); gb.goto(link + "&h=bennett"); gb.wait_for_url("**/invite.html?preview=**"); gb.wait_for_timeout(300); gb.evaluate("window.__lux && window.__lux.skip()"); gb.wait_for_timeout(300)
            rec(T("household without permission gets no plus-one option"), gb.locator("[data-plus-block]").count() == 0 and gb.locator("select[name=m0]").count() == 1); gb.close()
            pg.click("#refresh"); pg.wait_for_timeout(150)
            rv = pg.inner_text('[data-hid="walker"]')
            rec(T("host sees meals, guest and answers"), "Meals: Roast lamb" in rv and "Guest: Sam Lee (Market fish)" in rv and "2 answers" in rv, rv)

            # missing icon falls back to text
            mid = pg.evaluate("JSON.parse(localStorage.getItem('lux.fake.v1.draft.' + new URLSearchParams(location.search).get('d'))).head.events[1].icon")
            pg.evaluate(f"localStorage.removeItem('lux.fake.v1.media.{mid}')")
            g = ctx.new_page(); g.goto(link + "&h=walker"); g.wait_for_url("**/invite.html?preview=**"); g.wait_for_timeout(300); g.evaluate("window.__lux && window.__lux.skip()"); g.wait_for_timeout(300)
            rec(T("an icon whose file is gone shows its description as text"), g.locator("#s-events [data-icon-text]").first.inner_text().strip() == "Interlinked rings"); g.close()
            pg.reload(); pg.wait_for_timeout(250)
            rec(T("editor flags the missing icon file"), pg.locator('[data-icon-missing="1"]').count() == 1)

            # reply-by cutoff
            pg.fill("#f-rsvpBy", "2026-01-01"); pg.click("#save"); pg.wait_for_timeout(200); pg.click("#pub"); pg.wait_for_timeout(200)
            link2 = pg.input_value("#pvs li:first-child input")
            g = ctx.new_page(); g.goto(link2 + "&h=romano"); g.wait_for_url("**/invite.html?preview=**"); g.wait_for_timeout(300); g.evaluate("window.__lux && window.__lux.skip()"); g.wait_for_timeout(300)
            rec(T("after the reply-by date the form is closed"), g.locator("#rsvpBox [data-closed]").count() == 1 and g.locator("#rForm").count() == 0); g.close()
            rec(T("no page errors"), not errs, errs[:3]); rec(T("no outside requests"), not outside, outside[:3])
            ctx.close()
        b.close()
    srv.shutdown()
    n = sum(r["pass"] for r in results)
    (out / "results.json").write_text(json.dumps(results, indent=1))
    print(f"\n{n}/{len(results)} passed")
    sys.exit(0 if n == len(results) else 1)


if __name__ == "__main__":
    main()
