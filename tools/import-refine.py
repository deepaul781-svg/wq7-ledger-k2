#!/usr/bin/env python3
"""Save one batch of ChatGPT design-review rows as data/catalog/refine/<name>.csv, then rebuild the catalogue.

Input: a text file holding the CSV (header id,motif,scene,fx,art_priority,note), as copied from ChatGPT's code block.
Rows are validated by tools/build-catalog.py (known id, allowed fx tokens, art priority, no markup). Unknown fx
tokens are dropped with a note rather than failing the whole batch; the text is treated as data only.

  python3 tools/import-refine.py batch-W.txt W
"""
import csv, io, pathlib, re, subprocess, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "tools"))
RCOLS = ["id", "motif", "scene", "fx", "art_priority", "note"]
FX = {"foil-sweep", "light-rays", "parallax", "sway", "twinkle", "water-shimmer", "cloud-drift", "lantern-glow", "candle-flicker", "bokeh",
      "fireworks", "confetti-burst", "petal-fall", "snow", "fireflies", "bubbles", "balloons-rise", "marigold-rain", "leaf-fall"}


def main():
    src, name = pathlib.Path(sys.argv[1]), re.sub(r"[^A-Za-z0-9-]", "", sys.argv[2])
    text = src.read_text(encoding="utf-8")
    start = text.find("id,motif,scene,fx,art_priority,note")
    if start < 0:
        sys.exit("no header id,motif,scene,fx,art_priority,note found")
    rows, notes = [], []
    for r in csv.DictReader(io.StringIO(text[start:].split("```")[0])):
        if not r.get("id") or not re.fullmatch(r"[A-Z]{1,2}\d{3}", r["id"].strip()):
            continue
        r = {k: (r.get(k) or "").strip()[:120] for k in RCOLS}
        for k in ("motif", "scene", "note"):
            r[k] = re.sub(r"[<>\"`]", "", r[k])[:90]
        fx = [t for t in r["fx"].lower().split() if t in FX][:4]
        if len(fx) != len(r["fx"].split()):
            notes.append(f"{r['id']}: kept fx {' '.join(fx)!r} from {r['fx']!r}")
        r["fx"] = " ".join(fx)
        r["art_priority"] = r["art_priority"].lower() if r["art_priority"].lower() in ("hero", "high", "normal") else ""
        rows.append(r)
    out = ROOT / "data" / "catalog" / "refine" / f"{name}.csv"
    out.parent.mkdir(parents=True, exist_ok=True)
    with out.open("w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, RCOLS); w.writeheader(); w.writerows(rows)
    print(f"{len(rows)} rows -> {out.relative_to(ROOT)}")
    for n in notes:
        print("note:", n)
    subprocess.run([sys.executable, str(ROOT / "tools" / "build-catalog.py")], check=True, stdout=subprocess.DEVNULL)
    print("catalogue rebuilt")


if __name__ == "__main__":
    main()
