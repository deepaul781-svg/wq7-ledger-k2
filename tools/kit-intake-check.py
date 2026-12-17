#!/usr/bin/env python3
"""LockIn painted-kit intake checker (local only).

Checks one kit folder holding closed / open / entrance / scene images against the intake criteria in
docs/lux-kit-intake.md, and writes overlay PNGs so a person can confirm the measurements by eye.

  python3 tools/kit-intake-check.py KIT_DIR --seal X,Y,D --door X0,Y0,X1,Y1 [--out OUT_DIR] [--json]

  --seal  seal centre x%, y% and diameter as % of width, measured on the closed envelope
  --door  door opening x0,y0,x1,y1 in % measured on the entrance image
Exit code 0 = every gate passed, 1 = a gate failed, 2 = bad input. Warnings never fail the kit.
"""
import argparse, json, pathlib, sys
import numpy as np
from PIL import Image, ImageDraw

NAMES = {"closed": ("closed",), "open": ("open",), "entrance": ("entrance", "gate", "doors"), "scene": ("scene", "hero")}
EXTS = (".jpg", ".jpeg", ".png", ".webp")


def find(kit, role):
    for p in sorted(kit.iterdir()):
        if p.suffix.lower() in EXTS and any(k in p.stem.lower() for k in NAMES[role]):
            return p
    return None


def gray(im, size=None):
    g = im.convert("L")
    if size:
        g = g.resize(size, Image.BILINEAR)
    return np.asarray(g, dtype=np.float32) / 255.0


def phase_shift(a, b):
    """Translation (dx, dy) in pixels that best maps a onto b (phase correlation)."""
    win = np.outer(np.hanning(a.shape[0]), np.hanning(a.shape[1]))
    A, B = np.fft.fft2(a * win), np.fft.fft2(b * win)
    r = A * np.conj(B)
    r /= np.abs(r) + 1e-9
    c = np.abs(np.fft.ifft2(r))
    dy, dx = np.unravel_index(np.argmax(c), c.shape)
    if dy > a.shape[0] // 2: dy -= a.shape[0]
    if dx > a.shape[1] // 2: dx -= a.shape[1]
    return -dx, -dy


def grad(g):
    gx = np.abs(np.diff(g, axis=1))[:-1, :]
    gy = np.abs(np.diff(g, axis=0))[:, :-1]
    return gx, gy


class Report:
    def __init__(self):
        self.items = []

    def gate(self, name, ok, detail):
        self.items.append({"check": name, "level": "gate", "pass": bool(ok), "detail": detail})

    def warn(self, name, ok, detail):
        self.items.append({"check": name, "level": "warn", "pass": bool(ok), "detail": detail})

    @property
    def failed(self):
        return [i for i in self.items if i["level"] == "gate" and not i["pass"]]


def check(kit, seal, door, out):
    R = Report()
    files = {r: find(kit, r) for r in NAMES}
    for r, p in files.items():
        R.gate(f"file:{r}", p is not None, str(p.name) if p else "missing")
    ims = {r: Image.open(p).convert("RGB") for r, p in files.items() if p}

    # 1. format: portrait 2:3, at least 1024 x 1536
    for r, im in ims.items():
        w, h = im.size
        R.gate(f"format:{r}", abs(h / w - 1.5) <= .0075 and w >= 1024, f"{w}x{h}")

    # 2-5. closed/open continuity: B must be an in-place edit of A
    if "closed" in ims and "open" in ims and seal:
        A, B = ims["closed"], ims["open"].resize(ims["closed"].size)
        W, H = A.size
        ga, gb = gray(A, (256, 384)), gray(B, (256, 384))
        dx, dy = phase_shift(ga, gb)
        R.gate("hinge/registration: whole picture shift", abs(dx) <= 1.5 and abs(dy) <= 2.3,
               f"dx={dx * 100 / 256:.2f}% dy={dy * 100 / 384:.2f}% (limit 0.6%)")
        fa, fb = gray(A), gray(B)
        m = int(min(W, H) * .08)
        frame = np.ones_like(fa, bool); frame[m:-m, m:-m] = False
        bd = float(np.mean(np.abs(fa - fb)[frame]) * 255)
        R.gate("background unchanged (outer 8% frame)", bd <= 8, f"mean diff {bd:.1f}/255 (limit 8)")
        sx, sy, sr = seal[0] / 100 * W, seal[1] / 100 * H, seal[2] / 100 * W / 2
        x0, x1 = int(max(0, sx - 1.6 * sr)), int(min(W, sx + 1.6 * sr))
        y0, y1 = int(min(H - 1, sy + .65 * sr)), int(min(H, sy + 2.6 * sr))
        body = float(np.mean(np.abs(fa[y0:y1, x0:x1] - fb[y0:y1, x0:x1])) * 255) if y1 > y0 else 999
        R.gate("envelope body below the seal unchanged", body <= 10, f"mean diff {body:.1f}/255 (limit 10)")
        ys, xs = np.mgrid[0:H, 0:W]
        lower = ((xs - sx) ** 2 + (ys - sy) ** 2 <= (sr * .92) ** 2) & (ys >= sy + sr * .12)
        lo = float(np.mean(np.abs(fa - fb)[lower]) * 255)
        R.gate("lower half of the seal stays in place", lo <= 16, f"mean diff {lo:.1f}/255 (limit 16)")
        upper = ((xs - sx) ** 2 + (ys - sy) ** 2 <= (sr * .92) ** 2) & (ys <= sy - sr * .25)
        up = float(np.mean(np.abs(fa - fb)[upper]) * 255)
        R.warn("upper half of the seal visibly broken/moved", up >= 12, f"mean diff {up:.1f}/255 (expect >= 12)")
        R.gate("seal hotspot inside renderer tolerance", 45 <= seal[0] <= 55 and 40 <= seal[1] <= 60 and 12 <= seal[2] <= 34,
               f"seal at {seal[0]}%, {seal[1]}%, d {seal[2]}% (x 45-55, y 40-60, d 12-34)")
        if out:
            for nm, im in (("closed", A), ("open", B)):
                o = im.copy(); d = ImageDraw.Draw(o)
                d.ellipse([sx - sr, sy - sr, sx + sr, sy + sr], outline=(255, 0, 160), width=4)
                d.rectangle([x0, y0, x1, y1], outline=(0, 200, 255), width=3)
                o.save(out / f"overlay-{nm}.png")

    # 6. entrance: opening inside the band, a vertical seam at the centre
    if "entrance" in ims and door:
        E = ims["entrance"]; W, H = E.size
        x0, y0, x1, y1 = door
        R.gate("door opening inside the 16-84% x 18-90% band (+-4)", 12 <= x0 <= 20 and 14 <= y0 <= 22 and 80 <= x1 <= 88 and 86 <= y1 <= 94,
               f"door {door}")
        g = gray(E)
        X0, X1, Y0, Y1 = int(x0 / 100 * W), int(x1 / 100 * W), int(y0 / 100 * H), int(y1 / 100 * H)
        gx, _ = grad(g[Y0:Y1, X0:X1 + 1])
        prof = gx.mean(axis=0)
        mid, half = prof.size // 2, max(3, int(prof.size * .15))
        seam = int(np.argmax(prof[mid - half: mid + half])) + mid - half
        seam_pct = (X0 + seam) / W * 100
        R.gate("door seam at the centre of the opening", abs(seam_pct - (x0 + x1) / 2) <= 1.5,
               f"seam at {seam_pct:.2f}% vs centre {(x0 + x1) / 2:.2f}% (limit 1.5)")
        L = g[Y0:Y1, X0:(X0 + X1) // 2]; Rr = g[Y0:Y1, (X0 + X1) // 2:X1][:, ::-1]
        n = min(L.shape[1], Rr.shape[1]); sym = float(np.mean(np.abs(L[:, :n] - Rr[:, :n])) * 255)
        R.warn("leaves roughly mirror each other", sym <= 40, f"mirror diff {sym:.1f}/255 (expect <= 40)")
        if out:
            o = E.copy(); d = ImageDraw.Draw(o)
            d.rectangle([X0, Y0, X1, Y1], outline=(255, 0, 160), width=4); d.line([X0 + seam, Y0, X0 + seam, Y1], fill=(0, 200, 255), width=3)
            o.save(out / "overlay-entrance.png")

    # 7. scene: calm upper 45% and calm lower 40% for the names
    if "scene" in ims:
        g = gray(ims["scene"], (512, 768)); gx, gy = grad(g); e = (gx + gy)
        h = e.shape[0]; top, midb, bot = e[: int(h * .45)].mean(), e[int(h * .45): int(h * .60)].mean(), e[int(h * .60):].mean()
        R.gate("lower 40% calm enough for names", bot <= .02 or bot <= midb * .5, f"edge {bot:.3f} (limit 0.020, or <= half the middle band {midb:.3f})")
        R.warn("upper 45% calm", top <= .05, f"edge {top:.3f} (expect <= 0.05)")
    return R


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("kit"); ap.add_argument("--seal"); ap.add_argument("--door"); ap.add_argument("--out"); ap.add_argument("--json", action="store_true")
    a = ap.parse_args()
    kit = pathlib.Path(a.kit)
    if not kit.is_dir():
        print("kit folder not found", file=sys.stderr); sys.exit(2)
    try:
        seal = [float(v) for v in a.seal.split(",")] if a.seal else None
        door = [float(v) for v in a.door.split(",")] if a.door else None
        assert seal is None or len(seal) == 3; assert door is None or len(door) == 4
    except Exception:
        print("--seal X,Y,D and --door X0,Y0,X1,Y1 must be numbers", file=sys.stderr); sys.exit(2)
    out = pathlib.Path(a.out) if a.out else None
    if out: out.mkdir(parents=True, exist_ok=True)
    R = check(kit, seal, door, out)
    if not seal: R.gate("seal measured", False, "pass --seal X,Y,D measured on the closed envelope")
    if not door: R.gate("door measured", False, "pass --door X0,Y0,X1,Y1 measured on the entrance")
    if a.json:
        print(json.dumps({"kit": kit.name, "pass": not R.failed, "checks": R.items}, indent=1))
    else:
        for i in R.items:
            print(f"{'PASS' if i['pass'] else ('FAIL' if i['level'] == 'gate' else 'WARN')}  {i['check']}: {i['detail']}")
        print("RESULT:", "PASS" if not R.failed else f"FAIL ({len(R.failed)} gate(s))")
    sys.exit(0 if not R.failed else 1)


if __name__ == "__main__":
    main()
