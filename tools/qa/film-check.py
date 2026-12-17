"""Offline checks for MP4 films made by tools/render-mp4.py (reads <id>.mp4 and <id>.film.json).

  python3 tools/qa/film-check.py out/films/W004.mp4 out/films/K004.mp4 [--json report.json]

Checks: H.264 720x1280 picture, AAC 44.1 kHz sound (none when rendered --mute), 15-25.5 s length,
sound and picture the same length, no page errors, playback controls hidden while filming, every
expected cue logged, each effect audible where its cue says (onset within 45 ms), and the seal
visibly breaking on screen just after the crack sound (picture/sound sync).
"""
import argparse, json, shutil, subprocess, sys
from pathlib import Path
import numpy as np

FF = shutil.which("ffmpeg") or "/usr/local/bin/ffmpeg"
SR, HOP = 44100, 0.005
results = []


def rec(name, ok, detail=""):
    results.append({"check": name, "pass": bool(ok), "detail": detail})
    print(("PASS " if ok else "FAIL ") + name + (f"  [{detail}]" if detail else ""))


def probe(f):
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries",
                          "stream=codec_type,codec_name,width,height,sample_rate,duration:format=duration",
                          "-of", "json", str(f)], capture_output=True, text=True, check=True).stdout
    return json.loads(out)


def audio(f):
    raw = subprocess.run([FF, "-v", "error", "-i", str(f), "-vn", "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32)


def envelope(x, hf):
    if hf:                                   # second difference: keeps the bright crack, drops the music bed
        x = np.diff(x, 2)
    h = int(SR * HOP); n = len(x) // h
    return np.sqrt((x[: n * h].reshape(n, h) ** 2).mean(1) + 1e-12)


def onset(env, cue, hf):
    i0, i1 = int((cue - 0.25) / HOP), int((cue + 0.30) / HOP)
    seg = env[max(0, i0): i1]
    if hf:   # bright transient over the music bed
        base = np.median(env[max(0, i0 - 60): max(1, i0)]) if i0 > 0 else env[:20].mean()
        thr = max(base * 6, seg.max() * 0.25)
    else:    # effects-only track: where the sound first rises out of the quiet (paper and door fade in by design)
        base = np.percentile(env[max(0, i0 - 60): max(1, i0 + 30)], 10)
        thr = max(base * 4, seg.max() * 0.03)
    hit = np.nonzero(seg > thr)[0]
    return None if not len(hit) else (max(0, i0) + hit[0]) * HOP


def seal_break(f, cues, box):
    """time when the seal area has changed half-way from its pre-crack look to its look after the crack"""
    crack = dict((k, t) for k, t in cues)["crack"]
    x, y, w, h = box
    raw = subprocess.run([FF, "-v", "error", "-ss", f"{max(0, crack - 1.0):.3f}", "-t", "2.2", "-i", str(f),
                          "-vf", f"crop={w}:{h}:{x}:{y},scale=48:48,format=gray", "-f", "rawvideo", "-"],
                         capture_output=True, check=True).stdout
    fr = np.frombuffer(raw, np.uint8).reshape(-1, 48 * 48).astype(np.float32)
    t = max(0, crack - 1.0) + np.arange(len(fr)) / 30.0
    ref = fr[np.searchsorted(t, crack - 0.12)]       # after the press, before the crack
    d = np.abs(fr - ref).mean(1)
    after = d[t > crack + 0.9].mean() if (t > crack + 0.9).any() else d.max()
    idx = np.nonzero((t >= crack - 0.12) & (d > 0.5 * after))[0]
    return None if not len(idx) else float(t[idx[0]]), float(after)


def check(mp4):
    mp4 = Path(mp4); meta = json.loads(mp4.with_suffix(".film.json").read_text()); tag = f"{meta['id']} ({meta['audio']})"
    pr = probe(mp4); st = {s["codec_type"]: s for s in pr["streams"]}; v = st.get("video", {}); a = st.get("audio")
    dur = float(pr["format"]["duration"])
    rec(f"{tag} H.264 720x1280", v.get("codec_name") == "h264" and (v.get("width"), v.get("height")) == (720, 1280), f"{v.get('codec_name')} {v.get('width')}x{v.get('height')}")
    rec(f"{tag} length 15-25.5 s", 15 <= dur <= 25.5, f"{dur:.2f}s")
    if meta["audio"] == "mute":
        rec(f"{tag} mute option: no audio track", a is None)
    else:
        rec(f"{tag} AAC 44.1 kHz audio track", a is not None and a["codec_name"] == "aac" and a["sample_rate"] == "44100")
        rec(f"{tag} sound and picture same length", a is not None and abs(float(a["duration"]) - float(v["duration"])) < 0.1,
            f"a {a and a['duration']} v {v.get('duration')}")
    rec(f"{tag} no page errors while filming", not meta["page_errors"], "; ".join(meta["page_errors"])[:200])
    rec(f"{tag} playback controls hidden in the film", meta["controls_hidden"] is True)
    kinds = [k for k, _ in meta["cues"]]
    rec(f"{tag} cues logged: music, crack, paper, chime" + (", door" if "door" in kinds else ""),
        all(k in kinds for k in ("music", "crack", "paper", "chime")), " ".join(f"{k}@{t:.2f}" for k, t in meta["cues"]))
    if meta["audio"] != "mute":
        x = audio(mp4)
        rms = float(np.sqrt((x ** 2).mean())); peak = float(np.abs(x).max())
        rec(f"{tag} audible and not clipping", rms > 0.002 and peak < 0.99, f"rms {rms:.4f} peak {peak:.3f}")
        if meta["audio"] == "mix":
            bed = x[int(SR * 4.5): int(SR * 7)]  # music keeps playing under the effects
            rec(f"{tag} music bed present", float(np.sqrt((bed ** 2).mean())) > 0.004, f"rms {float(np.sqrt((bed ** 2).mean())):.4f}")
        hf_env, env = envelope(x, True), envelope(x, False)
        todo = [("crack", True)] if meta["audio"] == "mix" else [(k, False) for k in kinds if k != "music"]
        for k, hf in todo:
            c = dict(meta["cues"])[k]; o = onset(hf_env if hf else env, c, hf)
            rec(f"{tag} {k} sound lands on its cue", o is not None and abs(o - c) <= 0.045,
                f"cue {c:.3f}s onset {o if o is None else round(o, 3)}s" + ("" if o is None else f" ({(o - c) * 1000:+.0f} ms)"))
    if "crack" in kinds and meta.get("seal_px"):
        tb, after = seal_break(mp4, meta["cues"], meta["seal_px"])
        c = dict(meta["cues"])["crack"]
        rec(f"{tag} seal visibly breaks with the crack sound", tb is not None and -0.05 <= tb - c <= 0.35 and after > 8,
            f"cue {c:.3f}s half-change {tb if tb is None else round(tb, 3)}s" + ("" if tb is None else f" ({(tb - c) * 1000:+.0f} ms)") + f", change {after:.0f}")


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("films", nargs="+"); ap.add_argument("--json")
    a = ap.parse_args()
    for f in a.films:
        check(f)
    bad = [r for r in results if not r["pass"]]
    print(f"\n{len(results) - len(bad)}/{len(results)} passed")
    if a.json:
        Path(a.json).write_text(json.dumps(results, indent=1))
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
