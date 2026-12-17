"""Host photo-and-music attachments (web/lux/host.html + drafts.js fake store + invite.html?preview=...).

Local only: serves web/ on localhost, blocks and counts every other request, and uses synthetic fixtures made by
make-media-fixtures.py (gradient pictures and an original sine chime). Run: python3 tools/qa/media-flow-qa.py [--shots DIR]
"""
import argparse, functools, http.server, importlib.util, json, socketserver, sys, threading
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
  small: [...document.querySelectorAll('#media button, #media label.ck, #media audio')].filter(e => e.offsetParent && e.getBoundingClientRect().height < 44)
    .map(e => (e.id || e.textContent || '').trim().slice(0, 24)),
  unnamed: [...document.querySelectorAll('#media button, #media audio, #media img, #media input:not(.vh)')].filter(e => !(e.getAttribute('aria-label') || e.getAttribute('alt') || e.textContent.trim() || e.closest('label')))
    .map(e => e.outerHTML.slice(0, 60)),
  overflow: [...document.querySelectorAll('#media *')].filter(e => e.getBoundingClientRect().right > innerWidth + 1).map(e => e.tagName + '.' + e.className).slice(0, 4) }))()"""
MEDIA_KEYS = "Object.keys(localStorage).filter(k => k.startsWith('lux.fake.v1.media.'))"


def load_fixtures():
    spec = importlib.util.spec_from_file_location("mf", Path(__file__).with_name("make-media-fixtures.py"))
    m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
    return m.main("/tmp/lux-media-fixtures")


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--shots", default="/tmp/mediaflow"); a = ap.parse_args()
    out = Path(a.shots); out.mkdir(parents=True, exist_ok=True)
    FX = load_fixtures()
    srv = serve(); origin = f"http://127.0.0.1:{srv.server_address[1]}"; base = origin + "/lux/"
    with sync_playwright() as p:
        b = p.chromium.launch()
        for vn, (w, h) in VPS.items():
            T = lambda s: f"{vn}: {s}"
            ctx = b.new_context(viewport={"width": w, "height": h}, has_touch=w < 900)
            outside, errs = [], []
            ctx.route("**/*", lambda r: (outside.append(r.request.url), r.abort()) if not r.request.url.startswith(origin) else r.continue_())
            ctx.on("page", lambda pg2: pg2.on("pageerror", lambda e: errs.append(str(e))))
            pg = ctx.new_page(); pg.on("console", lambda m: m.type == "error" and errs.append(m.text))
            st = lambda: pg.inner_text("#st")
            mst = lambda: pg.inner_text("#mst")
            err = lambda k: pg.inner_text(f"#err-{k}")
            pick = lambda k, f, wait=True: (pg.set_input_files(f"#in-{k}", FX[f]), wait and pg.wait_for_function("() => !document.querySelector('#media [data-stop]')", timeout=15000), pg.wait_for_timeout(150))
            name = lambda k: pg.inner_text(f"#slot-{k} .fname") if pg.locator(f"#slot-{k} .fname").count() else ""
            save = lambda note="": (pg.fill("#note", note), pg.click("#save"), pg.wait_for_timeout(200))

            pg.goto(base + "host.html"); pg.wait_for_timeout(300)
            pg.select_option("#nT", "AU101"); pg.fill("#nN", "Media test"); pg.click("#newF button[type=submit]"); pg.wait_for_url("**/host.html?d=d_*")
            did = pg.url.split("d=")[1]
            rec(T("Photo & music panel shows empty slots"), pg.locator('[data-empty="photo"]').is_visible() and pg.locator('[data-empty="music"]').is_visible())
            rec(T("music can't be added until rights are confirmed"), pg.is_disabled('[data-pick="music"]') and "permission" in pg.inner_text("#slot-music"))
            rec(T("hidden file inputs restrict types"), "image/png" in pg.get_attribute("#in-photo", "accept") and ".mp3" in pg.get_attribute("#in-music", "accept"))

            # add photo
            pick("photo", "photo.png")
            rec(T("photo added shows a thumbnail with alt text"), pg.locator("#slot-photo img.thumb").is_visible() and "photo.png" in (pg.get_attribute("#slot-photo img.thumb", "alt") or ""))
            rec(T("photo pick marks unsaved and says to save"), st() == "Unsaved changes" and "Photo added" in mst(), [st(), mst()])
            rec(T("focus returns to the Replace button"), pg.evaluate("document.activeElement && document.activeElement.dataset.pick") == "photo")
            if w >= 1024:
                pg.wait_for_timeout(400)
                src = pg.frame_locator("#pv").locator(".cphoto img").first.get_attribute("src", timeout=4000)
                rec(T("live preview shows the picked photo"), (src or "").startswith("data:image/png"), (src or "")[:30])
            save("Added a photo")
            rec(T("save commits the photo as revision 2"), "revision 2" in st(), st())
            pg.reload(); pg.wait_for_timeout(300)
            rec(T("photo is still there after reload (resume)"), "photo.png" in name("photo"))

            # replace
            pick("photo", "photo2.jpg")
            rec(T("replace swaps the photo"), "photo2.jpg" in name("photo") and "replaced" in mst(), mst())
            save("New photo")

            # bad photos
            for f, code, want in [("empty.png", "empty", "empty"), ("notes.txt", "unsupported", "JPG, PNG or WebP"), ("fake.png", "corrupt", "damaged"),
                                  ("corrupt.jpg", "corrupt", "damaged"), ("huge.jpg", "too-large", "too big")]:
                pick("photo", f)
                rec(T(f"{f} refused ({code}) with a clear message"), want in err("photo") and "photo2.jpg" in name("photo") and "revision 3" in st(), [err("photo"), st()])
            rec(T("refusal is announced in the live region"), "too big" in mst())
            rec(T("refused files leave nothing behind"), pg.evaluate(MEDIA_KEYS + ".length") == 2, pg.evaluate(MEDIA_KEYS))

            # music
            pg.click("#rights")
            rec(T("rights tick enables Add a track"), not pg.is_disabled('[data-pick="music"]'))
            pick("music", "tone.wav")
            rec(T("track added with player, name and length"), pg.locator("#slot-music audio").is_visible() and "tone.wav" in name("music") and "0:03" in name("music"), name("music"))
            dur = pg.evaluate("new Promise(r => { const a = document.querySelector('#slot-music audio'); a.readyState >= 1 ? r(a.duration) : a.addEventListener('loadedmetadata', () => r(a.duration)); setTimeout(() => r(-1), 4000); })")
            rec(T("track preview player loads"), dur > 2.5, dur)
            for f, code, want in [("broken.mp3", "corrupt", "damaged"), ("big.wav", "too-large", "too big"), ("song.flac", "unsupported", "MP3, M4A")]:
                pick("music", f)
                rec(T(f"{f} refused ({code})"), want in err("music") and "tone.wav" in name("music"), err("music"))
            pick("music", "tone2.mp3")
            rec(T("track replaced with an MP3"), "tone2.mp3" in name("music"))
            save("Music")
            rec(T("save commits music as revision 4"), "revision 4" in st(), st())

            # remove then cancel
            pg.click('[data-remove="photo"]')
            rec(T("remove shows the empty photo slot and marks unsaved"), pg.locator('[data-empty="photo"]').is_visible() and st() == "Unsaved changes")
            pg.click("#cancel"); pg.click("#cf [data-y]"); pg.wait_for_timeout(200)
            rec(T("cancel brings the removed photo back"), "photo2.jpg" in name("photo") and "tone2.mp3" in name("music"))
            pick("photo", "photo.png"); n_before = pg.evaluate(MEDIA_KEYS + ".length")
            pg.click("#cancel"); pg.click("#cf [data-y]"); pg.wait_for_timeout(200)
            rec(T("cancel discards an unsaved pick and its file"), "photo2.jpg" in name("photo") and pg.evaluate(MEDIA_KEYS + ".length") == n_before - 1, [n_before, pg.evaluate(MEDIA_KEYS + ".length")])

            # stop an in-flight check (slow the decode so Stop can be pressed)
            pg.evaluate("(() => { const d = HTMLImageElement.prototype.decode; HTMLImageElement.prototype.decode = function () { return new Promise(r => setTimeout(r, 2500)).then(() => d.call(this)); }; })()")
            pick("photo", "photo.png", wait=False); pg.wait_for_selector("#media [data-stop]", timeout=3000)
            rec(T("a Stop button shows while checking"), pg.locator("#media [data-stop]").is_visible() and "Checking" in mst())
            pg.click("#media [data-stop]"); pg.wait_for_timeout(3000)
            rec(T("Stop cancels the pick and nothing is added"), "photo2.jpg" in name("photo") and "Nothing was added" in mst() and st() != "Unsaved changes" and pg.is_disabled("#cancel"), [mst(), st()])
            pg.reload(); pg.wait_for_timeout(300)

            # big photo is made smaller (one size is enough; it's slow)
            if vn == "desktop-1366":
                pick("photo", "large-photo.jpg")
                info = pg.evaluate("(() => { const k = " + MEDIA_KEYS + ".map(k => JSON.parse(localStorage.getItem(k))).sort((a, b) => b.created - a.created)[0]; return { name: k.name, type: k.type, size: k.size }; })()")
                rec(T("a 10 MB photo is made smaller to fit"), "made smaller" in mst() and info["type"] == "image/jpeg" and info["size"] <= 1.5 * 1048576, [mst(), info])
                pg.click("#cancel"); pg.click("#cf [data-y]"); pg.wait_for_timeout(200)

            # restore revision 2 (first photo, no music)
            pg.click('[data-rev="2"]'); pg.wait_for_timeout(250)
            rec(T("restoring revision 2 brings back its photo and no music"), "photo.png" in name("photo") and pg.locator('[data-empty="music"]').is_visible() and "Restored revision 2" in st(), st())
            pg.click("#rights") if not pg.is_checked("#rights") else None
            pick("music", "tone.wav"); save("Music back")

            # preview carries photo + own music
            pg.click("#pub"); pg.wait_for_timeout(200)
            link = pg.input_value("#pvs input")
            g = ctx.new_page(); g.on("console", lambda m: m.type == "error" and errs.append(m.text))
            g.goto(link + "&h=walker"); g.wait_for_url("**/invite.html?preview=**", timeout=8000); g.wait_for_timeout(500)
            pm = g.evaluate("window.__luxPreviewMedia")
            rec(T("preview resolves the host's photo and track"), pm and pm["photo"] and pm["music"] and not pm["missing"], pm)
            g.click("#seal"); g.wait_for_timeout(5500)
            own = g.evaluate("window.__luxOwnMusic && window.__luxOwnMusic.playing")
            rec(T("opening the preview plays the host's own track"), own is True and g.get_attribute("#snd", "aria-pressed") == "true", own)
            psrc = g.evaluate("(document.querySelector('.cphoto img') || {}).src || ''")
            rec(T("opened preview shows the host's photo"), psrc.startswith("data:image/png"), psrc[:30])
            g.click("#snd"); g.wait_for_timeout(200)
            rec(T("music toggle stops the host's track"), g.evaluate("window.__luxOwnMusic.playing") is False and g.get_attribute("#snd", "aria-pressed") == "false")
            if vn in ("phone-390", "desktop-1366"): g.screenshot(path=str(out / f"preview-{vn}.png"))
            g.close()

            # missing media: clear the stored photo
            pid = pg.evaluate("JSON.parse(localStorage.getItem('lux.fake.v1.draft.' + new URLSearchParams(location.search).get('d'))).head.media.photo")
            pg.evaluate(f"localStorage.removeItem('lux.fake.v1.media.{pid}')"); pg.reload(); pg.wait_for_timeout(300)
            rec(T("a photo cleared from the browser shows as missing"), pg.locator('[data-missing="photo"]').is_visible() and pg.locator('[data-remove="photo"]').is_visible())
            g = ctx.new_page(); g.goto(link); g.wait_for_url("**/invite.html?preview=**", timeout=8000); g.wait_for_timeout(400)
            pm = g.evaluate("window.__luxPreviewMedia")
            rec(T("preview with a missing photo falls back to the design art"), pm["missing"] == ["photo"] and pm["music"] and g.locator(".cphoto img").count() == 0, pm); g.close()
            pg.click("#pub"); pg.wait_for_timeout(200)
            rec(T("sharing with a missing photo is blocked with a reason"), "isn't in this browser" in st() and pg.locator("#pvs li").count() == 1, st())
            pg.click('[data-remove="photo"]'); save("Removed missing photo"); pg.click("#pub"); pg.wait_for_timeout(200)
            rec(T("after removing it, sharing works again"), pg.locator("#pvs li").count() == 2, pg.inner_text("#st"))

            # quota: fill the media budget with a fake record
            pg.evaluate("localStorage.setItem('lux.fake.v1.media.m_aaaaaaaaaa', JSON.stringify({ id: 'm_aaaaaaaaaa', kind: 'music', created: Date.now(), dataUrl: 'data:audio/wav;base64,' + 'A'.repeat(4 * 1048576 - 200) }))")
            pick("photo", "photo2.jpg")
            rec(T("full media store gives a 'no more room' message"), "no more room" in err("photo"), err("photo"))
            pg.evaluate("localStorage.removeItem('lux.fake.v1.media.m_aaaaaaaaaa')")

            # a11y + layout
            L_ = pg.evaluate(LAYOUT)
            rec(T("no sideways scroll"), L_["sw"] <= L_["iw"] and not L_["overflow"], L_)
            rec(T("media controls are 44px or taller"), not L_["small"], L_["small"])
            rec(T("media controls have names"), not L_["unnamed"], L_["unnamed"])
            rec(T("errors are announced (role=alert) and buttons point at them"), pg.get_attribute("#err-photo", "role") == "alert" and "err-photo" in (pg.get_attribute('[data-pick="photo"]', "aria-describedby") or ""))
            pg.locator("#media").scroll_into_view_if_needed(); pg.wait_for_timeout(150)
            pg.locator("#media").screenshot(path=str(out / f"media-{vn}.png"))

            # delete draft removes its files
            pg.click("#del"); pg.click("#dcf [data-y]"); pg.wait_for_timeout(300)
            rec(T("deleting the draft deletes its photos and music"), pg.evaluate(MEDIA_KEYS + ".length") == 0, pg.evaluate(MEDIA_KEYS))
            rec(T("no page errors"), not errs, errs[:3])
            rec(T("no outside requests"), not outside, outside[:3])
            ctx.close()
        b.close()
    srv.shutdown()
    n = sum(r["pass"] for r in results)
    (out / "results.json").write_text(json.dumps(results, indent=1))
    print(f"\n{n}/{len(results)} passed")
    sys.exit(0 if n == len(results) else 1)


if __name__ == "__main__":
    main()
