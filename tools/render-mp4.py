"""Render a LockIn invite film to a shareable 720x1280 H.264 MP4 (WhatsApp / Instagram Stories / Reels).

Local only: serves web/ on localhost, records the opening film plus a slow scroll through the invite
with Playwright, then encodes with ffmpeg. The soundtrack is the invite's own generative music and its
seal-crack / paper / chime / door effects, rendered offline (OfflineAudioContext) at the exact times the
page fired them, so picture and sound share one clock. No audio files, nothing downloaded.

  python3 tools/render-mp4.py W004 K004 --out out/films [--mute | --sfx-only] [--draft draft.json] [--hold 9]

--mute      silent MP4 with no audio track (same picture)
--sfx-only  effects without the music bed
Writes <id>.mp4 and <id>.film.json (cue times in video seconds, controls-hidden check) for tools/qa/film-check.py.
"""
import argparse, base64, functools, http.server, json, os, shutil, socketserver, subprocess, sys, tempfile, threading
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
W, H = 360, 640            # CSS viewport; recorded at 2x -> 720x1280


def serve():
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    h = functools.partial(Quiet, directory=str(ROOT / "web"))
    s = socketserver.TCPServer(("127.0.0.1", 0), h)
    threading.Thread(target=s.serve_forever, daemon=True).start()
    return s, s.server_address[1]


def render(pw, port, tid, out, draft, hold, audio="mix"):
    tmp = Path(tempfile.mkdtemp(prefix="lux-film-"))
    b = pw.chromium.launch(args=["--autoplay-policy=no-user-gesture-required"])
    ctx = b.new_context(viewport={"width": W, "height": H}, device_scale_factor=2)
    if draft:
        ctx.add_init_script(f"try{{localStorage.setItem('lux:draft', {json.dumps(json.dumps(draft))})}}catch(e){{}}")
    ctx.add_init_script("window.__luxCues = []")
    pg = ctx.new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    q = f"t={tid}" + ("&draft=1" if draft else "")
    pg.goto(f"http://127.0.0.1:{port}/lux/invite.html?{q}")
    pg.wait_for_function("() => window.__lux", timeout=15000)
    pg.add_style_tag(content="#skip,#hint,#ctl,#snd{display:none!important}")   # no buttons in the film
    pg.wait_for_timeout(600)
    # full-resolution capture (2x device pixels) through the DevTools screencast
    frames, cdp = [], ctx.new_cdp_session(pg)
    def got(e):
        f = tmp / f"{len(frames):05d}.jpg"; f.write_bytes(base64.b64decode(e["data"]))
        frames.append((f, e["metadata"]["timestamp"]))
        cdp.send("Page.screencastFrameAck", {"sessionId": e["sessionId"]})
    cdp.on("Page.screencastFrame", got)
    cdp.send("Page.startScreencast", {"format": "jpeg", "quality": 92, "maxWidth": W * 2, "maxHeight": H * 2})
    pg.wait_for_timeout(1800)                                   # closed envelope, seal glinting
    seal = pg.evaluate("(() => { const r = document.querySelector('#seal').getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(v => Math.round(v * 2)); })()")
    pg.evaluate("window.__lux.play()")
    pg.wait_for_function("() => window.__lux.opened", timeout=30000)
    pg.wait_for_timeout(1600)                                   # hero with names and caption
    total = pg.evaluate("document.scrollingElement.scrollHeight - innerHeight")
    steps = max(1, int(hold * 30))
    for i in range(1, steps + 1):                               # slow, even scroll through the details
        y = total * (1 - (1 - i / steps) ** 2) * 0.85
        pg.evaluate(f"scrollTo(0, {y:.0f})"); pg.wait_for_timeout(33)
    pg.wait_for_timeout(900)
    pg.evaluate("scrollTo({top: 0, behavior: 'smooth'})"); pg.wait_for_timeout(1600)
    end = pg.evaluate("performance.timeOrigin/1000 + performance.now()/1000")
    cdp.send("Page.stopScreencast")
    hidden = pg.evaluate("['#skip','#hint','#ctl','#snd'].every(s => { const e = document.querySelector(s); return !e || getComputedStyle(e).display === 'none'; })")
    t0, total = frames[0][1], end - frames[0][1]
    cues = [[k, round(ms / 1000 - t0, 4)] for k, ms in pg.evaluate("window.__luxCues")]
    wav = None
    if audio != "mute":
        wav = tmp / "sound.wav"
        wav.write_bytes(base64.b64decode(pg.evaluate("([c, t, o]) => window.__lux.filmAudio(c, t, o)",
                                                     [cues, total, {"sfxOnly": audio == "sfx"}])))
    ctx.close(); b.close()
    # the screencast only sends a frame when the screen changes: hold each one until the next
    lst = tmp / "list.txt"
    with lst.open("w") as fh:
        for i, (f, t) in enumerate(frames):
            nxt = frames[i + 1][1] if i + 1 < len(frames) else max(t + 0.04, min(end, t + 2))
            fh.write(f"file '{f}'\nduration {max(0.001, nxt - t):.4f}\n")
        fh.write(f"file '{frames[-1][0]}'\n")
    out.parent.mkdir(parents=True, exist_ok=True)
    ff = shutil.which("ffmpeg") or "/usr/local/bin/ffmpeg"
    cmd = [ff, "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", str(lst)]
    cmd += ["-i", str(wav)] if wav else []
    cmd += ["-vf", "fps=30,scale=720:1280:flags=lanczos,format=yuv420p",
            "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-t", f"{total:.3f}"]
    cmd += ["-c:a", "aac", "-b:a", "160k", "-ar", "44100"] if wav else ["-an"]
    subprocess.run(cmd + ["-movflags", "+faststart", str(out)], check=True)
    out.with_suffix(".film.json").write_text(json.dumps(
        {"id": tid, "audio": audio, "duration": round(total, 3), "cues": cues, "controls_hidden": hidden, "seal_px": seal, "page_errors": errs}, indent=1))
    shutil.rmtree(tmp, ignore_errors=True)
    return errs


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("ids", nargs="+")
    ap.add_argument("--out", default="out/films")
    ap.add_argument("--draft", help="JSON draft (names, date, caption, photos) to film instead of the sample")
    ap.add_argument("--hold", type=float, default=8.0, help="seconds spent scrolling the details")
    m = ap.add_mutually_exclusive_group()
    m.add_argument("--mute", action="store_true", help="no audio track")
    m.add_argument("--sfx-only", action="store_true", help="effects without the music bed")
    a = ap.parse_args()
    draft = json.loads(Path(a.draft).read_text()) if a.draft else None
    srv, port = serve(); bad = 0
    try:
        with sync_playwright() as pw:
            for tid in a.ids:
                out = Path(a.out) / f"{tid}.mp4"
                errs = render(pw, port, tid, out, draft, a.hold, "mute" if a.mute else "sfx" if a.sfx_only else "mix")
                print(("OK  " if not errs else "ERR ") + f"{tid} -> {out}" + (f"  {errs[:2]}" if errs else ""))
                bad += bool(errs)
    finally:
        srv.shutdown()
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
