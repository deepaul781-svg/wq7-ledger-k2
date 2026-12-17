"""Host draft + local preview flow (web/lux/host.html, preview.html, invite.html?preview=...).

Local only: serves web/ on localhost, blocks and counts every other request. Run: python3 tools/qa/host-flow-qa.py [--shots DIR]
"""
import argparse, functools, http.server, json, socketserver, sys, threading
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
VPS = {"phone-320": (320, 640), "phone-390": (390, 844), "ipad-portrait": (768, 1024), "ipad-landscape": (1024, 768), "desktop-1366": (1366, 900)}
results = []


def rec(name, ok, detail=""):
    results.append({"check": name, "pass": bool(ok), "detail": str(detail)[:300]})
    print(("PASS " if ok else "FAIL ") + name + (f"  [{str(detail)[:200]}]" if detail != "" else ""))


def serve():
    class Q(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    s = socketserver.ThreadingTCPServer(("127.0.0.1", 0), functools.partial(Q, directory=str(ROOT / "web")))
    threading.Thread(target=s.serve_forever, daemon=True).start()
    return s


LAYOUT = """(() => ({ sw: document.scrollingElement.scrollWidth, iw: innerWidth,
  small: [...document.querySelectorAll('main button, main a.btn, main input, main select, header a')].filter(e => e.offsetParent && e.getBoundingClientRect().height < 44 && !e.closest('summary') && !(e.closest('label') && e.closest('label').getBoundingClientRect().height >= 44))
    .map(e => (e.id || e.textContent || e.name || '').trim().slice(0, 24)) }))()"""


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--shots", default="/tmp/hostflow"); a = ap.parse_args()
    out = Path(a.shots); out.mkdir(parents=True, exist_ok=True)
    srv = serve(); origin = f"http://127.0.0.1:{srv.server_address[1]}"; base = origin + "/lux/"
    with sync_playwright() as p:
        b = p.chromium.launch()
        for vn, (w, h) in VPS.items():
            T = lambda s: f"{vn}: {s}"
            ctx = b.new_context(viewport={"width": w, "height": h}, has_touch=w < 900)
            outside, errs = [], []
            ctx.route("**/*", lambda r: (outside.append(r.request.url), r.abort()) if not r.request.url.startswith(origin) and not r.request.url.startswith("data:") else r.continue_())
            ctx.on("page", lambda pg2: (pg2.on("pageerror", lambda e: errs.append(str(e)))))
            pg = ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)))
            pg.on("console", lambda m: m.type == "error" and errs.append(m.text))

            pg.goto(base + "host.html"); pg.wait_for_timeout(400)
            rec(T("empty list shows a start form and no drafts"), pg.locator("#newF").is_visible() and "No drafts yet" in pg.inner_text("main"))
            pg.select_option("#nT", "AU101"); pg.fill("#nN", "Our wedding"); pg.click("#newF button[type=submit]"); pg.wait_for_url("**/host.html?d=d_*")
            did = pg.url.split("d=")[1]
            rec(T("create opens the editor at revision 1"), "revision 1" in pg.inner_text("#st") and pg.input_value("#f-a") != "", pg.inner_text("#st"))
            rec(T("Cancel is disabled with nothing to cancel"), pg.is_disabled("#cancel"))

            # edit, cancel, edit, save
            pg.fill("#f-a", "Matilda"); pg.fill("#f-venueName", "Harbour Terrace")
            rec(T("editing marks unsaved changes"), pg.inner_text("#st") == "Unsaved changes" and not pg.is_disabled("#cancel"))
            pg.click("#cancel"); pg.wait_for_selector("#cf [data-y]"); pg.click("#cf [data-y]"); pg.wait_for_timeout(200)
            rec(T("Cancel discards back to the saved version"), pg.input_value("#f-a") != "Matilda" and "discarded" in pg.inner_text("#st"))
            first = pg.input_value("#f-a")
            pg.fill("#f-a", "Matilda"); pg.fill("#f-venueName", "Harbour Terrace"); pg.fill("#note", "Names and venue"); pg.click("#save"); pg.wait_for_timeout(200)
            rec(T("Save makes revision 2 with the note in history"), "revision 2" in pg.inner_text("#st") and "Names and venue" in pg.inner_text("#revs"), pg.inner_text("#st"))
            pg.click("#save"); pg.wait_for_timeout(150)
            rec(T("saving with no changes adds no revision"), "No changes to save" in pg.inner_text("#st") and pg.locator("#revs li").count() == 2)

            # validation
            pg.fill("#f-a", ""); pg.click("#save"); pg.wait_for_timeout(150)
            rec(T("an empty name is refused with a message on the field"), pg.get_attribute("#f-a", "aria-invalid") == "true" and pg.inner_text("#e-a") != "" and pg.evaluate("document.activeElement.id") == "f-a")
            pg.fill("#f-a", "Matilda"); pg.click("#save"); pg.wait_for_timeout(150)

            # persistence across reload (resume)
            pg.reload(); pg.wait_for_timeout(400)
            rec(T("reload resumes the saved draft"), pg.input_value("#f-a") == "Matilda" and pg.input_value("#f-venueName") == "Harbour Terrace")
            pg.goto(base + "host.html"); pg.wait_for_timeout(300)
            rec(T("the draft is listed with its names and revision"), "Our wedding" in pg.inner_text("main") and "revision 2" in pg.inner_text("main"))
            if vn in ("phone-390", "desktop-1366"):
                pg.screenshot(path=str(out / f"{vn}-list.png"), full_page=True)
            pg.click(f"[data-open='{did}']"); pg.wait_for_timeout(300)

            # restore
            pg.click("[data-rev='1']"); pg.wait_for_timeout(200)
            rec(T("restore revision 1 becomes revision 3 with the old name"), pg.input_value("#f-a") == first and "revision 3" in pg.inner_text("#st"), pg.inner_text("#st"))
            pg.fill("#f-a", "Matilda"); pg.fill("#f-venueName", "Harbour Terrace"); pg.click("#save"); pg.wait_for_timeout(150)

            # unsaved guard
            pg.fill("#f-caption", "Barefoot by the water")
            pg.click("#toList"); pg.wait_for_timeout(150)
            rec(T("leaving with unsaved changes asks first"), pg.locator("#cf [data-y]").is_visible() and "d=" in pg.url)
            pg.click("#cf [data-n]"); pg.click("#pub"); pg.wait_for_timeout(150)
            rec(T("sharing a preview with unsaved changes asks to save first"), "Save your changes first" in pg.inner_text("#st") and pg.locator("#pvs input").count() == 0)
            pg.click("#save"); pg.wait_for_timeout(150)

            # publish
            pg.click("#pub"); pg.wait_for_timeout(200)
            link = pg.input_value("#pvs input"); tok = link.split("p=")[1]
            rec(T("Share gives a local preview link that is open"), "/lux/preview.html?p=" in link and "Open" in pg.inner_text("#pvs"))
            if vn in ("phone-390", "desktop-1366"):
                pg.screenshot(path=str(out / f"{vn}-editor.png"), full_page=True)
            g = ctx.new_page(); g.goto(link); g.wait_for_url("**/invite.html?preview=**", timeout=8000); g.wait_for_timeout(500)
            g.evaluate("window.__lux && window.__lux.skip()"); g.wait_for_timeout(300)
            rec(T("preview link opens the saved invitation"), "Matilda" in g.inner_text("#names") and "Harbour Terrace" in g.inner_text("body"))
            g.evaluate("document.querySelector('#rsvpBox').scrollIntoView()"); g.wait_for_timeout(200)
            rec(T("open preview without a household asks for a personal link"), "personal link" in g.inner_text("#rsvpBox"))

            # stale after edit
            pg.fill("#f-a", "Isabella"); pg.click("#save"); pg.wait_for_timeout(150)
            rec(T("preview marked older than the latest save"), "Older than your latest save" in pg.inner_text("#pvs"))
            g.reload(); g.wait_for_timeout(400); g.evaluate("window.__lux && window.__lux.skip()"); g.wait_for_timeout(200)
            rec(T("published preview keeps its snapshot after edits"), "Matilda" in g.inner_text("#names") and "Isabella" not in g.inner_text("#names"))

            # guest reply round trip
            glink = pg.get_attribute("[data-guest=walker]", "href")
            g.goto(glink); g.wait_for_url("**/invite.html?preview=**&h=walker"); g.wait_for_timeout(400); g.evaluate("window.__lux && window.__lux.skip()")
            g.evaluate("document.querySelector('#rsvpBox').scrollIntoView()"); g.wait_for_timeout(200)
            rec(T("guest link shows the made-up household"), "The Walker family" in g.inner_text("#rsvpBox"))
            g.locator("#rForm input[name=g0]").first.check(); g.select_option("#rForm select[name=d0]", "Vegetarian"); g.click("#rForm button[type=submit]"); g.wait_for_timeout(250)
            rec(T("guest reply saved and confirmed"), "Thank you" in g.inner_text("#rsvpBox") or "Tom Walker" in g.inner_text("#rsvpBox"))
            g.reload(); g.wait_for_timeout(400); g.evaluate("window.__lux && window.__lux.skip()")
            rec(T("guest sees their reply again after reload"), "Vegetarian" in g.inner_text("#rsvpBox"))
            pg.bring_to_front(); pg.click("#refresh"); pg.wait_for_timeout(150)
            rec(T("host sees the reply: coming and dietary need"), "1 of 3 coming" in pg.inner_text("[data-hid=walker]") and "Vegetarian" in pg.inner_text("[data-hid=walker]"), pg.inner_text("[data-hid=walker]"))

            # revoke, expired, missing, invalid
            pg.click(f"[data-revoke='{tok}']"); pg.wait_for_timeout(150)
            g.goto(link); g.wait_for_timeout(400)
            rec(T("closed preview shows 'has been closed'"), "has been closed" in g.inner_text("h1") and "preview.html" in g.url)
            g.goto(base + f"invite.html?preview={tok}&h=walker"); g.wait_for_timeout(400)
            rec(T("going straight to a closed preview's invitation is turned back"), "preview.html" in g.url and "closed" in g.inner_text("h1"))
            pg.click("#pub"); pg.wait_for_timeout(150); tok2 = pg.input_value("#pvs input").split("p=")[1]
            pg.evaluate(f"(() => {{ const k = '{'lux.fake.v1.'}preview.{tok2}', v = JSON.parse(localStorage.getItem(k)); v.expires = Date.now() - 1000; localStorage.setItem(k, JSON.stringify(v)); }})()")
            g.goto(base + f"preview.html?p={tok2}"); g.wait_for_timeout(300)
            rec(T("expired preview shows 'has expired' with the date"), "has expired" in g.inner_text("h1") and ("2026" in g.inner_text("#m") or "2027" in g.inner_text("#m")), g.inner_text("main"))
            g.goto(base + "preview.html?p=abcdefabcdef"); g.wait_for_timeout(250)
            rec(T("unknown preview shows 'couldn't find'"), "couldn't find" in g.inner_text("h1"))
            g.goto(base + "preview.html?p=%3Cscript%3E"); g.wait_for_timeout(250)
            rec(T("malformed preview link shows 'looks incomplete'"), "incomplete" in g.inner_text("h1") and g.evaluate("!document.querySelector('main script')"))
            g.close()

            # missing draft ids
            pg.goto(base + "host.html?d=d_zzzzzzzz"); pg.wait_for_timeout(250)
            rec(T("unknown draft id shows 'couldn't find' with a way back"), "couldn't find" in pg.inner_text("h1") and pg.locator("#back").is_visible())
            pg.goto(base + "host.html?d=%3Cimg%20src%3Dx%3E"); pg.wait_for_timeout(250)
            rec(T("malformed draft id is handled safely"), "doesn't look like" in pg.inner_text("main") and pg.evaluate("!document.querySelector('img[src=x]')"))

            # layout + a11y basics on the editor
            pg.goto(base + f"host.html?d={did}"); pg.wait_for_timeout(400)
            lay = pg.evaluate(LAYOUT)
            rec(T("editor: no sideways scroll"), lay["sw"] <= lay["iw"] + 1, lay)
            rec(T("editor: controls at least 44px"), not lay["small"], lay["small"][:5])
            unl = pg.evaluate("[...document.querySelectorAll('main input, main select')].filter(i => i.offsetParent && !(i.labels && i.labels.length)).map(i => i.id)")
            rec(T("every field has a label"), not unl, unl)

            # delete
            pg.click("#del"); pg.click("#dcf [data-y]"); pg.wait_for_timeout(300)
            rec(T("delete removes the draft and returns to the list"), "Invitation deleted" in pg.inner_text("main") and "Our wedding" not in pg.inner_text("main"))
            g2 = ctx.new_page(); g2.goto(base + f"preview.html?p={tok2}"); g2.wait_for_timeout(250)
            rec(T("deleting closes its preview links"), "closed" in g2.inner_text("h1")); g2.close()
            lay = pg.evaluate(LAYOUT)
            rec(T("list: no sideways scroll and 44px controls"), lay["sw"] <= lay["iw"] + 1 and not lay["small"], lay)

            rec(T("no page errors"), not errs, errs[:3])
            rec(T("no requests left this computer"), not outside, sorted(set(outside))[:5])
            ctx.close()
        b.close()
    srv.shutdown()
    bad = [r for r in results if not r["pass"]]
    print(f"\n{len(results) - len(bad)}/{len(results)} passed")
    (out / "host-flow-qa.json").write_text(json.dumps(results, indent=1))
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
