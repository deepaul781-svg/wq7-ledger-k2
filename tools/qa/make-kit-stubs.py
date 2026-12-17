"""Synthetic stub kits for testing the intake checker and the import pipeline. Not art; never shipped."""
import sys, pathlib, numpy as np
from PIL import Image, ImageDraw, ImageFilter
W, H = 1024, 1536
rng = np.random.default_rng(7)
def linen(c):
    n = (rng.normal(0, 6, (H, W, 1))).astype(np.int16)
    a = np.clip(np.array(c, np.int16)[None, None, :] + n, 0, 255).astype(np.uint8)
    return Image.fromarray(a).filter(ImageFilter.GaussianBlur(.6))
def closed(seal_dy=0):
    im = linen((214, 196, 172)); d = ImageDraw.Draw(im)
    d.rectangle([112, 448, 912, 1088], fill=(236, 226, 205)); d.line([112, 1088, 512, 800, 912, 1088], fill=(200, 188, 165), width=4)
    d.polygon([(112, 448), (912, 448), (512, 768)], fill=(244, 236, 220), outline=(190, 160, 100))
    d.ellipse([512 - 104, 768 - 104 + seal_dy, 512 + 104, 768 + 104 + seal_dy], fill=(196, 160, 90)); d.ellipse([440, 696 + seal_dy, 584, 840 + seal_dy], outline=(150, 115, 60), width=5)
    return im
def opened(shift=(0, 0)):
    im = linen((214, 196, 172)); d = ImageDraw.Draw(im)
    d.rectangle([112, 448, 912, 1088], fill=(236, 226, 205)); d.line([112, 1088, 512, 800, 912, 1088], fill=(200, 188, 165), width=4)
    d.polygon([(112, 448), (912, 448), (512, 140)], fill=(244, 236, 220), outline=(190, 160, 100))       # flap folded back above the hinge
    d.rectangle([190, 300, 834, 780], fill=(250, 246, 236), outline=(200, 170, 90), width=4)               # card halfway out
    d.pieslice([512 - 104, 768 - 104, 512 + 104, 768 + 104], 10, 170, fill=(196, 160, 90))                  # lower half of the seal stays
    d.chord([512 - 104, 768 - 104, 512 + 104, 768 + 104], 10, 170, outline=(150, 115, 60), width=5)
    d.rectangle([112, 448, 912, 452], fill=(236, 226, 205))
    if shift != (0, 0):
        im = im.transform(im.size, Image.AFFINE, (1, 0, -shift[0], 0, 1, -shift[1]), fillcolor=(214, 196, 172))
    return im
def entrance(seam=50):
    im = linen((232, 224, 210)); d = ImageDraw.Draw(im)
    x0, y0, x1, y1 = int(.16 * W), int(.18 * H), int(.84 * W), int(.90 * H); sx = int(seam / 100 * W)
    d.rectangle([x0, y0, x1, y1], fill=(140, 96, 60))
    for lx, rx in ((x0, sx), (sx, x1)):
        d.rectangle([lx + 40, y0 + 60, rx - 40, y0 + (y1 - y0) // 2 - 20], outline=(200, 160, 90), width=6)
        d.rectangle([lx + 40, y0 + (y1 - y0) // 2 + 20, rx - 40, y1 - 60], outline=(200, 160, 90), width=6)
    d.line([sx, y0, sx, y1], fill=(40, 26, 16), width=8)
    return im
def scene(busy_bottom=False):
    y = np.linspace(0, 1, H)[:, None, None]; a = (np.array([170, 200, 225]) * (1 - y) + np.array([240, 225, 205]) * y)
    a = np.repeat(a, W, axis=1); im = Image.fromarray(a.astype(np.uint8)); d = ImageDraw.Draw(im)
    for i in range(140):                                     # busy middle band (pavilion, palms)
        x = rng.integers(0, W); yy = rng.integers(int(H * .46), int(H * .6)); d.rectangle([x, yy, x + 18, yy + 60], fill=tuple(int(v) for v in rng.integers(40, 200, 3)))
    if busy_bottom:
        for i in range(500):
            x = rng.integers(0, W); yy = rng.integers(int(H * .62), H); d.rectangle([x, yy, x + 14, yy + 14], fill=tuple(int(v) for v in rng.integers(0, 255, 3)))
    return im
out = pathlib.Path(sys.argv[1])
for name, parts in {"good": (closed(), opened(), entrance(), scene()),
                    "bad": (closed(), opened(shift=(0, 46)), entrance(seam=57), scene(busy_bottom=True))}.items():
    k = out / name; k.mkdir(parents=True, exist_ok=True)
    for role, im in zip(("closed", "open", "entrance", "scene"), parts):
        im.save(k / f"{role}.jpg", quality=90)
print("ok")
