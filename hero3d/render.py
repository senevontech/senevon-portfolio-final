"""
Render the hero film from city.blend.

  blender -b city.blend -P render.py -- --variant desktop --pass story [--frames 0,59,119]
                                        [--scale 100] [--samples 32] [--out out]

Passes
  story  the 120 scroll frames (EXR, linear), power = 0
  lit    the final frame with every window, screen and street light on (EXR)
  id     the final frame's building-id map (PNG, Raw: R = bid % 256, G = bid // 256)

The film runs on scroll progress p = frame / 119. Stage boundaries match STAGE_AT in
web/components/hero/ScrollHero.tsx: 0, .247, .498, .749, 1.
"""

import math
import os
import sys

import bpy
from mathutils import Vector

FRAMES = 120
argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
opt = dict(variant="desktop", **{"pass": "story"}, frames="", scale="100", samples="32", out="out")
for k in range(0, len(argv), 2):
    opt[argv[k].lstrip("-")] = argv[k + 1]

VARIANT = opt["variant"]
PASS = opt["pass"]
SIZE = {"desktop": (1600, 900), "mobile": (720, 1280)}[VARIANT]
scale = int(opt["scale"])
frames = [int(f) for f in opt["frames"].split(",")] if opt["frames"] else list(range(FRAMES))
if PASS != "story":
    frames = [FRAMES - 1]
HERE = os.path.dirname(os.path.abspath(__file__))
out_dir = os.path.join(HERE, opt["out"], VARIANT, PASS)
os.makedirs(out_dir, exist_ok=True)

scene = bpy.context.scene
cam = scene.camera
r = scene.render
r.resolution_x, r.resolution_y = SIZE
r.resolution_percentage = scale
scene.eevee.taa_render_samples = int(opt["samples"])

# Camera path: quadratic Bezier from a high, wide establishing view to the final framing
PATH = {
    "desktop": dict(
        pos=[(-650, -3000, 520), (-200, -2200, 320), (0, -1300, 210)],
        aim=[(120, 1200, 120), (40, 500, 140), (0, 0, 170)],
        lens=[34.0, 45.0, 65.0],
    ),
    "mobile": dict(
        pos=[(-500, -3400, 600), (-150, -2300, 340), (0, -1300, 210)],
        aim=[(100, 1400, 120), (30, 500, 150), (0, 0, 172)],
        lens=[40.0, 62.0, 108.0],
    ),
}[VARIANT]
if VARIANT == "mobile":
    cam.data.sensor_fit = "VERTICAL"
    cam.data.sensor_height = 36.0
else:
    cam.data.sensor_fit = "HORIZONTAL"
    cam.data.sensor_width = 36.0


def clamp01(x):
    return max(0.0, min(1.0, x))


def seg(p, a, b):
    return clamp01((p - a) / (b - a))


def ease(t):  # smootherstep
    return t * t * t * (t * (t * 6 - 15) + 10)


def bez(pts, t):
    a, b_, c = (Vector(p) for p in pts)
    return a * (1 - t) ** 2 + b_ * (2 * (1 - t) * t) + c * t * t


def set_frame(f, power):
    p = f / (FRAMES - 1)
    spark = ease(seg(p, 0.03, 0.235))
    neon = ease(seg(p, 0.255, 0.49))
    mat = ease(seg(p, 0.505, 0.74))
    led = ease(seg(p, 0.76, 0.93))
    t = ease(seg(p, 0.0, 0.9))
    pos = bez(PATH["pos"], t)
    aim = bez(PATH["aim"], t)
    l0, l1, l2 = PATH["lens"]
    lens = math.exp(math.log(l0) * (1 - t) ** 2 + math.log(l1) * 2 * (1 - t) * t + math.log(l2) * t * t)
    cam.location = pos
    cam.rotation_euler = (aim - pos).to_track_quat("-Z", "Y").to_euler()
    cam.data.lens = lens
    # metres per pixel per metre of distance, for the shaders' constant-width lines
    px = SIZE[1] if VARIANT == "mobile" else SIZE[0]
    pxk = 2 * math.tan(math.atan(18.0 / lens)) / (px * scale / 100)
    for k, v in dict(spark=spark, neon=neon, mat=mat, led=led, power=power,
                     fog=0.95 - 0.05 * mat, fogs=0.03 * mat, fogd=1700 + 900 * mat, pxk=pxk).items():
        scene[k] = float(v)
    scene.world.node_tree.nodes["Sky"].inputs["Strength"].default_value = 0.0 if PASS == "id" else mat
    return dict(p=p, mat=mat)


if PASS == "id":
    scene.view_layers[0].material_override = bpy.data.materials["ID"]
    scene.view_settings.view_transform = "Raw"
    scene.view_settings.look = "None"
    scene.view_settings.exposure = 0.0
    scene.view_settings.gamma = 1.0
    r.dither_intensity = 0.0
    r.filter_size = 0.0
    scene.eevee.taa_render_samples = 1
    r.image_settings.file_format = "PNG"
    r.image_settings.color_mode = "RGB"
    r.image_settings.color_depth = "8"
    ext = "png"
else:
    r.image_settings.file_format = "OPEN_EXR"
    r.image_settings.color_mode = "RGB"
    r.image_settings.color_depth = "16"
    r.image_settings.exr_codec = "ZIP"
    ext = "exr"

for f in frames:
    info = set_frame(f, 1.0 if PASS == "lit" else 0.0)
    r.filepath = os.path.join(out_dir, f"{f:03d}.{ext}")
    bpy.ops.render.render(write_still=True)
    print(f"[hero] {VARIANT} {PASS} frame {f} p={info['p']:.3f}", flush=True)
