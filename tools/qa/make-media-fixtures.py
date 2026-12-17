"""Synthetic photo and music fixtures for the host media flow (no real people, no catalogue music).

Everything here is drawn or synthesised on the spot: gradient "photos" made with Pillow and a short original sine chime made
with numpy and ffmpeg. Run: python3 tools/qa/make-media-fixtures.py OUT_DIR  (prints a JSON map of name -> path).
"""
import io, json, math, os, random, struct, subprocess, sys, wave
from pathlib import Path
from PIL import Image, ImageDraw


def gradient(w, h, a, b, seed, noise=0):
    rnd = random.Random(seed)
    im = Image.new("RGB", (w, h), a); d = ImageDraw.Draw(im)
    for y in range(h):
        t = y / max(1, h - 1)
        d.line([(0, y), (w, y)], fill=tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3)))
    for _ in range(14):  # soft original shapes, not a picture of anyone
        x, y, r = rnd.randrange(w), rnd.randrange(h), rnd.randrange(w // 12, w // 4)
        d.ellipse([x - r, y - r, x + r, y + r], outline=(255, 255, 255), width=max(2, w // 300))
    if noise:
        px = im.load(); r2 = random.Random(seed + 1)
        for _ in range(noise):
            x, y = r2.randrange(w), r2.randrange(h); px[x, y] = (r2.randrange(256), r2.randrange(256), r2.randrange(256))
    return im


def chime(path, secs, rate=22050, notes=(523.25, 659.25, 783.99, 1046.5)):
    n = int(secs * rate); frames = bytearray()
    for i in range(n):
        t = i / rate; k = int(t / (secs / len(notes))) % len(notes); tt = t % (secs / len(notes))
        v = math.sin(2 * math.pi * notes[k] * t) * math.exp(-3 * tt) * 0.5
        frames += struct.pack("<h", int(v * 32767))
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(rate); w.writeframes(bytes(frames))


def main(out):
    out = Path(out); out.mkdir(parents=True, exist_ok=True); F = {}
    def put(name, data): p = out / name; p.write_bytes(data); F[name] = str(p)

    b = io.BytesIO(); gradient(900, 1200, (228, 240, 248), (228, 239, 232), 1).save(b, "PNG"); put("photo.png", b.getvalue())
    b = io.BytesIO(); gradient(1200, 900, (249, 247, 242), (200, 220, 230), 2).save(b, "JPEG", quality=88); put("photo2.jpg", b.getvalue())
    b = io.BytesIO(); gradient(4000, 3000, (240, 236, 228), (190, 214, 200), 3, noise=900000).save(b, "JPEG", quality=95); put("large-photo.jpg", b.getvalue())
    put("huge.jpg", (out / "photo2.jpg").read_bytes() + os.urandom(13 * 1048576))
    j = (out / "photo2.jpg").read_bytes(); put("corrupt.jpg", j[:20] + bytes(random.Random(9).randrange(256) for _ in range(4000)))
    put("fake.png", b"This is a plain text note pretending to be a picture.\n" * 20)
    put("notes.txt", b"Shopping list: candles, ribbon, place cards.\n")
    put("empty.png", b"")
    chime(out / "tone.wav", 3.0); F["tone.wav"] = str(out / "tone.wav")
    chime(out / "big.wav", 40.0, rate=22050); F["big.wav"] = str(out / "big.wav")  # ~1.7 MB, over the 1.5 MB limit
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(out / "tone.wav"), "-c:a", "libmp3lame", "-b:a", "96k", str(out / "tone2.mp3")], check=True)
    F["tone2.mp3"] = str(out / "tone2.mp3")
    put("broken.mp3", b"ID3\x04\x00\x00\x00\x00\x00\x00" + bytes(random.Random(5).randrange(256) for _ in range(6000)))
    put("song.flac", b"fLaC\x00\x00\x00\x22" + bytes(200))
    for k, v in F.items(): assert Path(v).exists(), k
    return F


if __name__ == "__main__":
    print(json.dumps(main(sys.argv[1] if len(sys.argv) > 1 else "/tmp/lux-media-fixtures"), indent=1))
