"""
Export the graded renders to the site (system Python with Pillow + numpy).

  python export.py [--out out] [--web ../web/public/hero/scroll]

Per variant (desktop, mobile) it writes to web/public/hero/scroll/<variant>/:
  001.webp ... 120.webp   the scroll film
  glow.webp               final frame lit minus final frame at rest (what hovering adds)
  zones.png               which building each pixel belongs to (R + G * 256; 0 = none),
                          grown a few pixels into the street around it, so a building's
                          street lights come on with it
  zones.json              {w, h, zones: [[x, y, w, h], ...]}: zone n's box is zones[n - 1]
and poster-<variant>.jpg (the final frame, for no-JS and reduced motion).
"""

import json
import os
import sys

import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
args = dict(out="out", web=os.path.join(HERE, "..", "web", "public", "hero", "scroll"))
argv = sys.argv[1:]
for k in range(0, len(argv), 2):
    args[argv[k].lstrip("-")] = argv[k + 1]
OUT = os.path.join(HERE, args["out"])
WEB = os.path.abspath(args["web"])
FRAMES = 120
MIN_PX = 120  # buildings smaller than this on screen are not interactive
GROW = {"desktop": 12, "mobile": 10}  # px a zone grows into the street around it
TOWER_BID = 1  # its LED facade is already on: nothing to light


def load(path):
    return np.array(Image.open(path).convert("RGB"))


for variant in ("desktop", "mobile"):
    src = os.path.join(OUT, variant)
    dst = os.path.join(WEB, variant)
    os.makedirs(dst, exist_ok=True)

    # the film
    for f in range(FRAMES):
        im = Image.open(os.path.join(src, "story_png", f"{f:03d}.png")).convert("RGB")
        im.save(os.path.join(dst, f"{f + 1:03d}.webp"), quality=72, method=6)
    Image.open(os.path.join(src, "story_png", f"{FRAMES - 1:03d}.png")).convert("RGB").save(
        os.path.join(WEB, f"poster-{variant}.jpg"), quality=84, optimize=True, progressive=True
    )

    # hover layer: what lighting a building adds, per pixel
    base = load(os.path.join(src, "story_png", f"{FRAMES - 1:03d}.png")).astype(np.int16)
    lit = load(os.path.join(src, "lit_png", f"{FRAMES - 1:03d}.png")).astype(np.int16)
    glow = np.clip(lit - base, 0, 255)
    glow[glow < 3] = 0  # dither noise
    Image.fromarray(glow.astype(np.uint8)).save(os.path.join(dst, "glow.webp"), quality=90, method=6)

    # zones from the building-id render
    idm = load(os.path.join(src, "id", f"{FRAMES - 1:03d}.png")).astype(np.int32)
    bid = idm[..., 0] + idm[..., 1] * 256
    ids, counts = np.unique(bid, return_counts=True)
    keep = [int(i) for i, c in zip(ids, counts) if i > 1 and i != TOWER_BID and c >= MIN_PX]
    lut = np.zeros(int(bid.max()) + 1, np.int32)
    lut[keep] = np.arange(1, len(keep) + 1)
    zone = lut[bid]
    # grow zones into the open ground and sky around them (never into other buildings)
    open_ = bid == 0
    for _ in range(GROW[variant]):
        grown = zone.copy()
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            sh = np.roll(np.roll(zone, dy, 0), dx, 1)
            take = (grown == 0) & open_ & (sh > 0)
            grown[take] = sh[take]
        zone = grown
    h, w = zone.shape
    zimg = np.zeros((h, w, 3), np.uint8)
    zimg[..., 0] = zone % 256
    zimg[..., 1] = zone // 256
    Image.fromarray(zimg).save(os.path.join(dst, "zones.png"), optimize=True)

    boxes = []
    ys, xs = np.nonzero(zone)
    zs = zone[ys, xs]
    for z in range(1, len(keep) + 1):
        m = zs == z
        x0, x1 = int(xs[m].min()), int(xs[m].max())
        y0, y1 = int(ys[m].min()), int(ys[m].max())
        boxes.append([x0, y0, x1 - x0 + 1, y1 - y0 + 1])
    with open(os.path.join(dst, "zones.json"), "w") as fh:
        json.dump({"w": w, "h": h, "zones": boxes}, fh, separators=(",", ":"))
    print(variant, "zones", len(keep))
