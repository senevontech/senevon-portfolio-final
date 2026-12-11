"""
Grade rendered EXRs into 8-bit PNGs: bloom, the orange grade, tone curve, sRGB.

  blender -b --factory-startup -P post.py -- --variant desktop --pass story [--out out]

The grade fades in with the material stage (none on the wireframe frames, full on the
real city), exactly as render.py computes it, so the frames and the hover layers match.
"""

import os
import struct
import sys
import zlib

import bpy
import numpy as np

FRAMES = 120
argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
opt = dict(variant="desktop", **{"pass": "story"}, out="out")
for k in range(0, len(argv), 2):
    opt[argv[k].lstrip("-")] = argv[k + 1]
HERE = os.path.dirname(os.path.abspath(__file__))
src = os.path.join(HERE, opt["out"], opt["variant"], opt["pass"])
dst = src + "_png"
os.makedirs(dst, exist_ok=True)


def ease(t):
    return t * t * t * (t * (t * 6 - 15) + 10)


def mat_at(f):
    p = f / (FRAMES - 1)
    return ease(max(0.0, min(1.0, (p - 0.505) / (0.74 - 0.505))))


def load_exr(path):
    img = bpy.data.images.load(path)
    w, h = img.size
    a = np.empty(w * h * 4, np.float32)
    img.pixels.foreach_get(a)
    bpy.data.images.remove(img)
    return a.reshape(h, w, 4)[::-1, :, :3].copy()


def blur(x, sigma):
    """Gaussian blur via FFT, edges padded by reflection."""
    pad = int(3 * sigma) + 1
    xp = np.pad(x, ((pad, pad), (pad, pad), (0, 0)), mode="reflect")
    h, w = xp.shape[:2]
    fy = np.fft.fftfreq(h)[:, None]
    fx = np.fft.rfftfreq(w)[None, :]
    g = np.exp(-2 * (np.pi**2) * (sigma**2) * (fx**2 + fy**2)).astype(np.float32)
    out = np.empty_like(xp)
    for c in range(3):
        out[..., c] = np.fft.irfft2(np.fft.rfft2(xp[..., c]) * g, s=(h, w))
    return out[pad:-pad, pad:-pad]


LUMA = np.array([0.2126, 0.7152, 0.0722], np.float32)
TINT = np.array([1.0, 0.42, 0.12], np.float32)
TINT /= float(TINT @ LUMA)


def grade(x, g):
    h, w = x.shape[:2]
    k = max(w, h) / 1600.0
    # bloom: light spills around the brightest windows, screens and the LED facade
    bright = np.maximum(x - 0.55, 0.0)
    bloom = 0.5 * blur(bright, 3 * k) + 0.3 * blur(bright, 12 * k) + 0.2 * blur(bright, 40 * k)
    x = x + bloom * (0.35 + 0.15 * g)
    # orange grade: towards a single orange hue, keeping a little of the original colour
    L = x @ LUMA
    mono = L[..., None] * TINT
    x = x + (mono * 0.82 + x * 0.18 - x) * g
    x = x * (1.0 + 0.25 * g)  # exposure
    # tone curve (ACES fit), then roll the brightest values towards warm white
    y = (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14)
    y = np.clip(y, 0.0, 1.0)
    ly = y @ LUMA
    hi = np.clip((ly - 0.55) / 0.45, 0.0, 1.0)[..., None] ** 2
    y = y + (ly[..., None] * np.array([1.08, 0.96, 0.84], np.float32) - y) * hi * 0.55
    y = np.clip(y, 0.0, 1.0)
    s = np.where(y <= 0.0031308, 12.92 * y, 1.055 * np.power(y, 1 / 2.4) - 0.055)
    s = s + (np.random.default_rng(0).random(s.shape, np.float32) - 0.5) / 255.0  # dither
    return np.clip(np.round(s * 255.0), 0, 255).astype(np.uint8)


def write_png(path, rgb):
    h, w, _ = rgb.shape
    raw = b"".join(b"\x00" + rgb[y].tobytes() for y in range(h))

    def chunk(t, d):
        return struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xFFFFFFFF)

    with open(path, "wb") as fh:
        fh.write(b"\x89PNG\r\n\x1a\n")
        fh.write(chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)))
        fh.write(chunk(b"IDAT", zlib.compress(raw, 6)))
        fh.write(chunk(b"IEND", b""))


for name in sorted(os.listdir(src)):
    if not name.endswith(".exr"):
        continue
    f = int(name[:3])
    g = 1.0 if opt["pass"] == "lit" else mat_at(f)
    write_png(os.path.join(dst, name[:-4] + ".png"), grade(load_exr(os.path.join(src, name)), g))
    print("[post]", opt["variant"], opt["pass"], name, flush=True)
