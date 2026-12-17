"""LockIn Studio local QA: layouts, reduced motion, missing-art fallback, painted-kit stub pipeline. Local servers only."""
import asyncio, json, sys
from playwright.async_api import async_playwright

REPO = "http://localhost:8911/lux/"      # the working tree as committed (kits all awaiting-download)
SITE = "http://localhost:8922/lux/"      # throwaway copy: W004 imported from synthetic stubs, W011 imported but files missing
VPS = {"phone-320": (320, 568), "phone-390": (390, 844), "ipad-portrait": (768, 1024), "ipad-landscape": (1024, 768), "ipad-pro-landscape": (1366, 1024)}
results, shots = [], []

def rec(name, ok, detail=""):
    results.append({"check": name, "pass": bool(ok), "detail": detail}); print(("PASS " if ok else "FAIL ") + name + (f"  [{detail}]" if detail else ""))

async def errs_page(ctx):
    pg = await ctx.new_page(); pg.errs = []
    pg.on("pageerror", lambda e: pg.errs.append(str(e)))
    pg.on("console", lambda m: m.type == "error" and "Failed to load resource" not in m.text and pg.errs.append(m.text))
    return pg

OVER = "() => ({ sw: document.scrollingElement.scrollWidth, iw: innerWidth })"

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        # 1. layouts across phone and iPad sizes
        for vn, (w, h) in VPS.items():
            ctx = await b.new_context(viewport={"width": w, "height": h}, device_scale_factor=1, has_touch=w < 1100)
            for page, q in [("invite.html", "t=royal-punjabi"), ("invite.html", "t=K004"), ("invite.html", "t=W004"), ("catalog.html", ""), ("studio.html", ""), ("index.html", "")]:
                base = SITE if "W004" in q else REPO
                pg = await errs_page(ctx); await pg.goto(f"{base}{page}?{q}"); await pg.wait_for_timeout(900)
                o = await pg.evaluate(OVER); tag = f"{vn} {page}?{q}"
                rec(f"no sideways scroll: {tag}", o["sw"] <= o["iw"] + 1, f"{o['sw']} vs {o['iw']}")
                if page == "invite.html":
                    s = await pg.evaluate("(() => { const r = document.querySelector('#seal').getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; })()")
                    rec(f"seal tappable and on screen: {tag}", s[2] >= 44 and s[0] >= 0 and s[0] + s[2] <= w and s[1] >= 0 and s[1] + s[3] <= h, f"{[round(v) for v in s]}")
                    if vn in ("phone-320", "ipad-landscape"):
                        f = f"/tmp/kitqa/shot-{vn}-{q.split('=')[1]}-closed.png"; await pg.screenshot(path=f); shots.append(f)
                    await pg.evaluate("window.__lux.skip()"); await pg.wait_for_timeout(500)
                    n = await pg.evaluate("(() => { const r = document.querySelector('#names').getBoundingClientRect(); return [r.left, r.right, r.width]; })()")
                    rec(f"names fit the width after opening: {tag}", n[0] >= -1 and n[1] <= w + 1, f"{[round(v) for v in n]}")
                    rb = await pg.evaluate("(() => { const b = document.querySelector('#rsvpBox'); return b ? [b.getBoundingClientRect().width, b.parentElement.clientWidth] : [1, 1]; })()")
                    rec(f"RSVP box uses the section width: {tag}", rb[0] >= rb[1] * 0.8, f"{[round(v) for v in rb]}")
                    o = await pg.evaluate(OVER); rec(f"no sideways scroll after opening: {tag}", o["sw"] <= o["iw"] + 1, f"{o['sw']} vs {o['iw']}")
                    if vn in ("phone-320", "ipad-landscape"):
                        f = f"/tmp/kitqa/shot-{vn}-{q.split('=')[1]}-open.png"; await pg.screenshot(path=f); shots.append(f)
                elif vn in ("phone-320", "ipad-portrait"):
                    f = f"/tmp/kitqa/shot-{vn}-{page.split('.')[0]}.png"; await pg.screenshot(path=f); shots.append(f)
                rec(f"no page errors: {tag}", not pg.errs, "; ".join(pg.errs)[:200]); await pg.close()
            await ctx.close()

        # 2. reduced motion: one tap opens straight to the invite, nothing animates
        ctx = await b.new_context(viewport={"width": 390, "height": 844}, reduced_motion="reduce")
        for t, base in [("royal-punjabi", REPO), ("W015", REPO), ("W004", SITE)]:
            pg = await errs_page(ctx); await pg.goto(f"{base}invite.html?t={t}"); await pg.wait_for_timeout(600)
            t0 = await pg.evaluate("performance.now()"); await pg.click("#seal")
            await pg.wait_for_function("window.__lux.opened", timeout=3000); t1 = await pg.evaluate("performance.now()")
            run = await pg.evaluate("document.getAnimations().filter(a => a.playState === 'running').length")
            canvas = await pg.evaluate("(() => { const c = document.querySelector('#fx'); return c ? (c.width === 300 ? 0 : c.width) : 0; })()")
            focus = await pg.evaluate("document.activeElement && document.activeElement.id")
            rec(f"reduced motion opens at once: {t}", t1 - t0 < 400, f"{t1 - t0:.0f} ms")
            rec(f"reduced motion runs no animations: {t}", run == 0, f"{run} running")
            rec(f"reduced motion draws no petals: {t}", canvas == 0, f"canvas width {canvas}")
            rec(f"focus moves to the names: {t}", focus == "names", str(focus))
            rec(f"no page errors (reduced): {t}", not pg.errs, "; ".join(pg.errs)[:200]); await pg.close()
        await ctx.close()

        # 3. missing art: blocked painted files fall back to the drawn design
        ctx = await b.new_context(viewport={"width": 390, "height": 844})
        pg = await errs_page(ctx)
        await pg.route("**/demo/films/royal-punjabi/*", lambda r: r.abort())
        await pg.goto(f"{REPO}invite.html?t=royal-punjabi"); await pg.wait_for_timeout(1500)
        fb = await pg.evaluate("document.documentElement.dataset.artFallback || ''")
        env = await pg.evaluate("getComputedStyle(document.querySelector('#env')).backgroundImage.slice(0, 30)")
        rec("blocked envelope + gate swap to drawn art", "envelope" in fb and "data:image/svg" in env, f"fallback='{fb}' env={env}")
        rec("blocked hero swaps to drawn scene", "hero" in fb and "data:image/svg" in await pg.evaluate("document.querySelector('#hbg').style.backgroundImage.slice(0, 40)"), fb)
        f = "/tmp/kitqa/shot-missing-closed.png"; await pg.screenshot(path=f); shots.append(f)
        await pg.click("#seal"); await pg.wait_for_function("window.__lux.opened", timeout=8000)
        rec("opening still completes with drawn fallback", True)
        for sec in ("#s-story img", "#s-venue img"):
            await pg.evaluate(f"document.querySelector('{sec}').scrollIntoView()"); await pg.wait_for_timeout(700)
            src = await pg.evaluate(f"document.querySelector('{sec}').src.slice(0, 30)")
            ok = await pg.evaluate(f"document.querySelector('{sec}').naturalWidth > 0")
            rec(f"broken {sec} swaps to drawn art", src.startswith("data:image/svg") and ok, src)
        f = "/tmp/kitqa/shot-missing-open.png"; await pg.evaluate("scrollTo(0,0)"); await pg.wait_for_timeout(300); await pg.screenshot(path=f); shots.append(f)
        rec("no page errors (missing art)", not pg.errs, "; ".join(pg.errs)[:200]); await pg.close()
        pg = await errs_page(ctx); await pg.goto(f"{SITE}invite.html?t=W011"); await pg.wait_for_timeout(1500)
        fb = await pg.evaluate("document.documentElement.dataset.artFallback || ''")
        rec("kit marked imported but files missing falls back", "envelope" in fb and "hero" in fb, fb)
        await pg.click("#seal"); await pg.wait_for_function("window.__lux.opened", timeout=8000); rec("missing-kit design still opens", True)
        rec("no page errors (missing kit)", not pg.errs, "; ".join(pg.errs)[:200]); await pg.close()

        # 4. painted-kit pipeline with synthetic stubs (W004)
        pg = await errs_page(ctx); await pg.goto(f"{SITE}invite.html?t=W004"); await pg.wait_for_timeout(1200)
        env = await pg.evaluate("getComputedStyle(document.querySelector('#env')).backgroundImage")
        rec("imported kit uses its closed envelope file", "art/kits/w004/closed.jpg" in env, env[-50:])
        s = await pg.evaluate("(() => { const r = document.querySelector('#seal').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()")
        exp = await pg.evaluate("(() => { const W = innerWidth, H = innerHeight, k = Math.max(W / 1024, H / 1536); return [(W - 1024 * k) / 2 + 1024 * k * .5, (H - 1536 * k) / 2 + 1536 * k * .5]; })()")
        rec("seal hotspot sits on the measured seal", abs(s[0] - exp[0]) < 2 and abs(s[1] - exp[1]) < 2, f"{[round(v) for v in s]} vs {[round(v) for v in exp]}")
        await pg.click("#seal"); await pg.wait_for_timeout(1250)
        gf = await pg.evaluate("getComputedStyle(document.querySelector('#gframe')).backgroundImage")
        rec("imported kit uses its entrance file for the doors", "entrance.jpg" in gf, gf[-40:])
        f = "/tmp/kitqa/shot-stubkit-doors.png"; await pg.screenshot(path=f); shots.append(f)
        await pg.wait_for_function("window.__lux.opened", timeout=8000)
        hb = await pg.evaluate("document.querySelector('#hbg').style.backgroundImage")
        rec("imported kit uses its scene file as the hero", "scene.jpg" in hb, hb[-40:])
        fb = await pg.evaluate("document.documentElement.dataset.artFallback || ''"); rec("no fallback needed for a complete kit", fb == "", fb)
        f = "/tmp/kitqa/shot-stubkit-open.png"; await pg.screenshot(path=f); shots.append(f)
        rec("no page errors (stub kit)", not pg.errs, "; ".join(pg.errs)[:200]); await pg.close(); await ctx.close()

        # 5. committed tree: no kit is live yet
        ctx = await b.new_context(); pg = await ctx.new_page(); await pg.goto(f"{REPO}catalog.html"); await pg.wait_for_timeout(600)
        live = await pg.evaluate("Object.values(LUX.templates).filter(t => t.painted).map(t => t.id)")
        rec("committed tree switches no design to painted art", live == [], str(live)); await ctx.close()
        await b.close()
    json.dump({"results": results, "shots": shots}, open("/tmp/kitqa/qa-results.json", "w"), indent=1)
    bad = [r for r in results if not r["pass"]]
    print(f"\n{len(results) - len(bad)}/{len(results)} passed")
    sys.exit(1 if bad else 0)

asyncio.run(main())
