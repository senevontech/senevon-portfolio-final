"""
Senevon hero city: procedural night skyline for the scroll-story hero.

Run:  blender -b --factory-startup -P build_city.py
Writes city.blend next to this file. render.py renders it, post.py grades it.

Everything is one big mesh of boxes plus a few extra meshes, driven by a handful of
scene properties that the shaders read (Attribute node, View Layer type), so render.py
can change the story stage per frame without recompiling shaders:

  spark  0..1  orange spark spreads over the street grid from the tower base
  neon   0..1  orange neon climbs every building
  mat    0..1  materials and lights arrive (wireframe fades out, sweeping outward)
  led    0..1  the Senevon tower's LED facade powers on (wipe from the bottom)
  power  0..1  0 = the city at rest; 1 = every window, screen and street light on
               (rendered once for the final frame: the hover layer)
  fog, fogs, fogd  distance haze amount, brightness and distance (m)
  pxk          metres per pixel per metre of distance (keeps lines ~constant in pixels)

Per-vertex attributes on the buildings:
  bl   position inside its box (m, from the box's min corner)
  bd   box dimensions (m)
  bid  building id (tiers, clutter and screens share their building's id; tower = 1)
  rnd  random 0..1 per building
  kind 0 facade with windows, 1 plain (mechanical, penthouse), 2 spire, 3 beacon
"""

import math
import os

import bpy
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
rng = np.random.default_rng(20261211)

CELL = 110.0  # block + street
HALF = 46.0  # half block (street is 18 m)
TOWER = dict(x0=-40.0, x1=40.0, y0=-23.0, y1=23.0, h=300.0)
ORANGE = (1.0, 0.36, 0.07)

# ----------------------------------------------------------------------------------
# Scene reset
# ----------------------------------------------------------------------------------
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
for k, v in dict(spark=0.0, neon=0.0, mat=1.0, led=1.0, power=0.0, fog=0.9, fogs=0.03, fogd=2600.0, pxk=0.0004).items():
    scene[k] = v

# ----------------------------------------------------------------------------------
# City layout
# ----------------------------------------------------------------------------------
CORES = [  # (centre, radius, extra height)
    ((0.0, 620.0), 620.0, 250.0),
    ((-1450.0, 1650.0), 520.0, 175.0),
    ((1650.0, 2250.0), 560.0, 195.0),
    ((250.0, 3500.0), 750.0, 150.0),
    ((-2600.0, 3300.0), 600.0, 110.0),
]


def tall_weight(x, y):
    return sum(amp * math.exp(-(((x - c[0]) ** 2 + (y - c[1]) ** 2) / rad**2)) for c, rad, amp in CORES)


def mid_weight(x, y):
    return 55.0 * math.exp(-((x**2 + (y - 900.0) ** 2) / 2400.0**2))


boxes = []  # x0 y0 z0 x1 y1 z1 bid rnd kind
screens = []  # x0 y0 z0 x1 y1 z1 nx ny bid rnd sid
next_bid = [2]


def box(x0, y0, z0, x1, y1, z1, bid, r, kind=0):
    if x1 - x0 > 0.2 and y1 - y0 > 0.2 and z1 - z0 > 0.2:
        boxes.append((x0, y0, z0, x1, y1, z1, bid, r, kind))


def add_screen(x0, y0, x1, y1, h, bid, r):
    """One LED billboard on a random wall of the box (x0..x1, y0..y1, 0..h)."""
    side = rng.choice(["-y", "-y", "-y", "+x", "-x"])
    fw = (x1 - x0) if side == "-y" else (y1 - y0)
    sw = min(fw * 0.85, rng.uniform(10, 30))
    sh = min(sw * rng.uniform(0.5, 1.6), h - 10)
    if sw < 6 or sh < 5:
        return
    z0 = rng.uniform(6, h - sh - 3)
    off = 0.35
    c = rng.uniform(-(fw - sw) / 2, (fw - sw) / 2)
    sid = rng.random()
    if side == "-y":
        mx = (x0 + x1) / 2 + c
        screens.append((mx - sw / 2, y0 - off, z0, mx + sw / 2, y0 - off, z0 + sh, 0, -1, bid, r, sid))
    elif side == "+x":
        my = (y0 + y1) / 2 + c
        screens.append((x1 + off, my - sw / 2, z0, x1 + off, my + sw / 2, z0 + sh, 1, 0, bid, r, sid))
    else:
        my = (y0 + y1) / 2 + c
        screens.append((x0 - off, my - sw / 2, z0, x0 - off, my + sw / 2, z0 + sh, -1, 0, bid, r, sid))


def building(x0, y0, x1, y1, h, tall, mid):
    bid = next_bid[0]
    next_bid[0] += 1
    r = float(rng.random())
    if h > 70 and (x1 - x0) > 28 and (y1 - y0) > 28:
        # podium + tower with setbacks
        ph = rng.uniform(12, 26)
        box(x0, y0, 0, x1, y1, ph, bid, r)
        tw = min(x1 - x0, rng.uniform(28, 52))
        td = min(y1 - y0, rng.uniform(26, 50))
        cx = (x0 + x1) / 2 + rng.uniform(-1, 1) * ((x1 - x0) - tw) / 2
        cy = (y0 + y1) / 2 + rng.uniform(-1, 1) * ((y1 - y0) - td) / 2
        tiers = 1 + (h > 110) + (h > 190 and rng.random() < 0.6)
        fr = {1: [1.0], 2: [0.68, 0.32], 3: [0.55, 0.28, 0.17]}[tiers]
        z = ph
        for k, f in enumerate(fr):
            th = (h - ph) * f
            box(cx - tw / 2, cy - td / 2, z, cx + tw / 2, cy + td / 2, z + th, bid, r)
            z += th
            s = rng.uniform(0.72, 0.9)
            tw *= s
            td *= s
        # mechanical penthouse
        box(cx - tw * 0.32, cy - td * 0.32, z, cx + tw * 0.32, cy + td * 0.32, z + rng.uniform(5, 11), bid, r, 1)
        top = z
        if h > 170 and rng.random() < 0.45:
            sh = h * rng.uniform(0.1, 0.22)
            box(cx - 0.8, cy - 0.8, top, cx + 0.8, cy + 0.8, top + sh, bid, r, 2)
            box(cx - 0.9, cy - 0.9, top + sh, cx + 0.9, cy + 0.9, top + sh + 1.8, bid, r, 3)
        if h > 120:
            for sx in (-1, 1):
                for sy in (-1, 1):
                    bx = cx + sx * (tw / 2 - 1.2)
                    by = cy + sy * (td / 2 - 1.2)
                    box(bx - 0.6, by - 0.6, top, bx + 0.6, by + 0.6, top + 1.2, bid, r, 3)
        if 25 < h < 170 and (tall + mid) > 25 and rng.random() < 0.18:
            add_screen(x0, y0, x1, y1, ph + 0.0, bid, r) if ph > 18 else None
    else:
        box(x0, y0, 0, x1, y1, h, bid, r)
        # rooftop clutter: AC units, water tanks, stair cores
        for _ in range(int(rng.integers(0, 4))):
            w = rng.uniform(2.5, 8)
            d = rng.uniform(2.5, 8)
            if (x1 - x0) < w + 2 or (y1 - y0) < d + 2:
                continue
            bx = rng.uniform(x0 + 1, x1 - 1 - w)
            by = rng.uniform(y0 + 1, y1 - 1 - d)
            box(bx, by, h, bx + w, by + d, h + rng.uniform(1.5, 4.5), bid, r, 1)
        if 25 < h < 170 and (tall + mid) > 25 and rng.random() < 0.28:
            add_screen(x0, y0, x1, y1, h, bid, r)


def splits(n):
    if n == 1:
        return [(-HALF, HALF)]
    f = np.sort(rng.uniform(0.3, 0.7, n - 1)) if n == 2 else np.sort(rng.uniform(0.15, 0.85, n - 1))
    cuts = [-HALF] + list(-HALF + f * 2 * HALF) + [HALF]
    return [(cuts[k], cuts[k + 1]) for k in range(n)]


CAM_Y, CAM_Z = -1300.0, 210.0
for i in range(-36, 37):
    for j in range(-28, 58):
        cx, cy = i * CELL, j * CELL
        if i == 0 and j == 0:
            continue  # the Senevon tower's block
        tall = tall_weight(cx, cy)
        mid = mid_weight(cx, cy)
        # plaza and a low boulevard in front of the tower
        if i == 0 and -3 <= j < 0:
            continue
        if rng.random() < 0.035 and tall < 60:
            continue  # park
        nx = 1 if tall > 130 else int(rng.integers(1, 3)) if tall > 45 else int(rng.integers(2, 4))
        ny = 1 if tall > 130 else int(rng.integers(1, 3)) if tall > 45 else int(rng.integers(2, 4))
        for (ax, bx) in splits(nx):
            for (ay, by) in splits(ny):
                u1, u2, u3, u4 = rng.random(4)
                h = 8 + 18 * u1 + mid * u2**1.5 + tall * (0.2 + 0.95 * u3**1.4)
                if u4 < 0.05 and tall > 80:
                    h *= 1.35
                # keep the line of sight from the final camera to the tower clear
                if abs(cx) <= 2 * CELL and cy < 0:
                    h = min(h, max(9.0, 0.72 * CAM_Z * (-cy) / -CAM_Y))
                s = rng.uniform(1.0, 4.0)
                x0, x1 = cx + ax + s, cx + bx - s
                y0, y1 = cy + ay + s, cy + by - s
                if x1 - x0 < 6 or y1 - y0 < 6:
                    continue
                # not every building fills its lot
                if rng.random() < 0.35:
                    x1 -= rng.uniform(0, (x1 - x0) * 0.25)
                    y1 -= rng.uniform(0, (y1 - y0) * 0.25)
                building(x0, y0, x1, y1, h, tall, mid)

# The Senevon tower (bid 1)
T = TOWER
box(T["x0"], T["y0"], 0, T["x1"], T["y1"], T["h"], 1, 0.0)
box(-34, -18, T["h"], 34, 18, T["h"] + 16, 1, 0.0, 1)
box(-0.9, -0.9, T["h"] + 16, 0.9, 0.9, T["h"] + 70, 1, 0.0, 2)
box(-1.1, -1.1, T["h"] + 70, 1.1, 1.1, T["h"] + 72, 1, 0.0, 3)
for sx in (-1, 1):
    for sy in (-1, 1):
        box(sx * 38 - 0.7, sy * 21 - 0.7, T["h"], sx * 38 + 0.7, sy * 21 + 0.7, T["h"] + 1.4, 1, 0.0, 3)

print("buildings", next_bid[0], "boxes", len(boxes), "screens", len(screens))

# ----------------------------------------------------------------------------------
# Meshes
# ----------------------------------------------------------------------------------
# 5 faces per box (no bottom), 4 own vertices per face, wound outward.
# Each corner picks (x0|x1, y0|y1, z0|z1).
FACES = [
    [(1, 0, 0), (1, 1, 0), (1, 1, 1), (1, 0, 1)],  # +X
    [(0, 1, 0), (0, 0, 0), (0, 0, 1), (0, 1, 1)],  # -X
    [(1, 1, 0), (0, 1, 0), (0, 1, 1), (1, 1, 1)],  # +Y
    [(0, 0, 0), (1, 0, 0), (1, 0, 1), (0, 0, 1)],  # -Y
    [(0, 0, 1), (1, 0, 1), (1, 1, 1), (0, 1, 1)],  # +Z
]
SEL = np.array([c for f in FACES for c in f], np.float32)  # (20, 3)


def build_mesh(name, verts, quads, attrs):
    me = bpy.data.meshes.new(name)
    me.vertices.add(len(verts))
    me.vertices.foreach_set("co", verts.astype(np.float32).ravel())
    me.loops.add(quads.size)
    me.loops.foreach_set("vertex_index", quads.astype(np.int32).ravel())
    me.polygons.add(len(quads))
    me.polygons.foreach_set("loop_start", np.arange(0, quads.size, 4, dtype=np.int32))
    me.update(calc_edges=True)
    for an, (kind, arr) in attrs.items():
        a = me.attributes.new(an, kind, "POINT")
        a.data.foreach_set("vector" if kind == "FLOAT_VECTOR" else "value", arr.astype(np.float32).ravel())
    ob = bpy.data.objects.new(name, me)
    scene.collection.objects.link(ob)
    return ob


B = np.array(boxes, np.float64)
lo, hi = B[:, 0:3], B[:, 3:6]
dims = hi - lo
verts = lo[:, None, :] + SEL[None, :, :] * dims[:, None, :]  # (n, 20, 3)
nb = len(B)
city = build_mesh(
    "City",
    verts.reshape(-1, 3),
    np.arange(nb * 20).reshape(-1, 4),
    {
        "bl": ("FLOAT_VECTOR", (verts - lo[:, None, :]).reshape(-1, 3)),
        "bd": ("FLOAT_VECTOR", np.repeat(dims, 20, axis=0)),
        "bid": ("FLOAT", np.repeat(B[:, 6], 20)),
        "rnd": ("FLOAT", np.repeat(B[:, 7], 20)),
        "kind": ("FLOAT", np.repeat(B[:, 8], 20)),
    },
)

S = np.array(screens, np.float64)
sv = []
suv = []
for x0, y0, z0, x1, y1, z1, nx, ny, *_ in S:
    if ny < 0:  # facing -Y
        q = [(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)]
    elif nx > 0:  # facing +X
        q = [(x1, y0, z0), (x1, y1, z0), (x1, y1, z1), (x1, y0, z1)]
    else:  # facing -X
        q = [(x0, y1, z0), (x0, y0, z0), (x0, y0, z1), (x0, y1, z1)]
    sv += q
    suv += [(0, 0, 0), (1, 0, 0), (1, 1, 0), (0, 1, 0)]
scr = build_mesh(
    "Screens",
    np.array(sv),
    np.arange(len(sv)).reshape(-1, 4),
    {
        "suv": ("FLOAT_VECTOR", np.array(suv)),
        "bid": ("FLOAT", np.repeat(S[:, 8], 4)),
        "rnd": ("FLOAT", np.repeat(S[:, 9], 4)),
        "sid": ("FLOAT", np.repeat(S[:, 10], 4)),
    },
)

# LED facade on the tower's camera side
ly = T["y0"] - 0.3
led = build_mesh(
    "LED",
    np.array([(T["x0"] + 1, ly, 4), (T["x1"] - 1, ly, 4), (T["x1"] - 1, ly, 296), (T["x0"] + 1, ly, 296)]),
    np.array([[0, 1, 2, 3]]),
    {
        "luv": ("FLOAT_VECTOR", np.array([(0, 0, 0), (1, 0, 0), (1, 1, 0), (0, 1, 0)])),
        "bid": ("FLOAT", np.ones(4)),
    },
)

G = 16000.0
ground = build_mesh("Ground", np.array([(-G, -G, 0), (G, -G, 0), (G, G, 0), (-G, G, 0)]), np.array([[0, 1, 2, 3]]), {})

# ----------------------------------------------------------------------------------
# Node helpers
# ----------------------------------------------------------------------------------


class NB:
    def __init__(self, nt):
        self.nt = nt

    def node(self, t, **props):
        n = self.nt.nodes.new(t)
        for k, v in props.items():
            setattr(n, k, v)
        return n

    def link(self, a, sock):
        if isinstance(a, (int, float)):
            if hasattr(sock, "default_value") and not isinstance(sock.default_value, float):
                sock.default_value = [a] * len(sock.default_value)
            else:
                sock.default_value = a
        elif isinstance(a, tuple):
            sock.default_value = a if len(sock.default_value) == len(a) else (*a, 1.0)
        else:
            self.nt.links.new(a, sock)

    # scalar math
    def m(self, op, a, b=None, c=None):
        n = self.node("ShaderNodeMath", operation=op)
        self.link(a, n.inputs[0])
        if b is not None:
            self.link(b, n.inputs[1])
        if c is not None:
            self.link(c, n.inputs[2])
        return n.outputs[0]

    def add(self, a, b):
        return self.m("ADD", a, b)

    def sub(self, a, b):
        return self.m("SUBTRACT", a, b)

    def mul(self, a, b):
        return self.m("MULTIPLY", a, b)

    def mn(self, a, b):
        return self.m("MINIMUM", a, b)

    def mx(self, a, b):
        return self.m("MAXIMUM", a, b)

    def ab(self, a):
        return self.m("ABSOLUTE", a)

    def lerp(self, t, a, b):  # a + (b - a) * t
        return self.m("MULTIPLY_ADD", self.sub(b, a), t, a)

    def smooth(self, v, a, b):  # smoothstep(a, b, v), clamped
        n = self.node("ShaderNodeMapRange", interpolation_type="SMOOTHSTEP", clamp=True)
        self.link(v, n.inputs["Value"])
        self.link(a, n.inputs["From Min"])
        self.link(b, n.inputs["From Max"])
        return n.outputs["Result"]

    def gauss(self, x, s):  # exp(-(x/s)^2)
        t = self.m("DIVIDE", x, s)
        return self.m("EXPONENT", self.mul(self.mul(t, t), -1.0))

    # vectors (colours are vectors too)
    def v(self, op, a, b=None, scale=None):
        n = self.node("ShaderNodeVectorMath", operation=op)
        self.link(a, n.inputs[0])
        if b is not None:
            self.link(b, n.inputs[1])
        if scale is not None:
            self.link(scale, n.inputs["Scale"])
        return n.outputs["Value"] if op in ("LENGTH", "DOT_PRODUCT", "DISTANCE") else n.outputs["Vector"]

    def vadd(self, a, b):
        return self.v("ADD", a, b)

    def vs(self, a, s):  # vector * scalar
        return self.v("SCALE", a, scale=s)

    def vlerp(self, t, a, b):
        return self.vadd(a, self.vs(self.v("SUBTRACT", b, a), t))

    def vec(self, x, y, z):
        n = self.node("ShaderNodeCombineXYZ")
        for k, c in enumerate((x, y, z)):
            self.link(c, n.inputs[k])
        return n.outputs[0]

    def sep(self, a):
        n = self.node("ShaderNodeSeparateXYZ")
        self.link(a, n.inputs[0])
        return n.outputs[0], n.outputs[1], n.outputs[2]

    def attr(self, name, out="Fac", kind="GEOMETRY"):
        return self.node("ShaderNodeAttribute", attribute_type=kind, attribute_name=name).outputs[out]

    def prop(self, name):
        return self.attr(name, "Fac", "VIEW_LAYER")

    def hash4(self, vecv, w):
        n = self.node("ShaderNodeTexWhiteNoise", noise_dimensions="4D")
        self.link(vecv, n.inputs["Vector"])
        self.link(w, n.inputs["W"])
        return n.outputs["Value"]

    def hash1(self, w):
        n = self.node("ShaderNodeTexWhiteNoise", noise_dimensions="1D")
        self.link(w, n.inputs["W"])
        return n.outputs["Value"]

    def noise2(self, vecv, scale, detail=2.0):
        n = self.node("ShaderNodeTexNoise", noise_dimensions="2D")
        self.link(vecv, n.inputs["Vector"])
        n.inputs["Scale"].default_value = scale
        n.inputs["Detail"].default_value = detail
        return n.outputs["Fac"]


def new_material(name):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    m.node_tree.nodes.clear()
    return m, NB(m.node_tree)


def finish(m, b, base, rough, emis, spec=0.5, alpha=None):
    """Principled surface + distance haze, written to the material output."""
    p = b.node("ShaderNodeBsdfPrincipled")
    b.link(base, p.inputs["Base Color"])
    b.link(rough, p.inputs["Roughness"])
    b.link(emis, p.inputs["Emission Color"])
    p.inputs["Emission Strength"].default_value = 1.0
    b.link(spec, p.inputs["Specular IOR Level"])
    vd = b.node("ShaderNodeCameraData").outputs["View Distance"]
    fogf = b.mul(b.sub(1.0, b.m("EXPONENT", b.m("DIVIDE", b.mul(vd, -1.0), b.prop("fogd")))), b.prop("fog"))
    fe = b.node("ShaderNodeEmission")
    b.link(b.vs(b.vec(*ORANGE), b.prop("fogs")), fe.inputs["Color"])
    mix = b.node("ShaderNodeMixShader")
    b.link(fogf, mix.inputs[0])
    b.nt.links.new(p.outputs[0], mix.inputs[1])
    b.nt.links.new(fe.outputs[0], mix.inputs[2])
    out = mix.outputs[0]
    if alpha is not None:  # dithered cut-out (0 or 1 in practice)
        tr = b.node("ShaderNodeBsdfTransparent")
        mx2 = b.node("ShaderNodeMixShader")
        b.link(alpha, mx2.inputs[0])
        b.nt.links.new(tr.outputs[0], mx2.inputs[1])
        b.nt.links.new(out, mx2.inputs[2])
        out = mx2.outputs[0]
    o = b.node("ShaderNodeOutputMaterial")
    b.nt.links.new(out, o.inputs["Surface"])
    return m


def reveal(b, P, rnd, matv, spread=0.22, base=0.06):
    """0 -> 1 as the material stage sweeps outward from the tower (staggered per building)."""
    px, py, _ = b.sep(P)
    dist = b.v("LENGTH", b.vec(px, py, 0.0))
    thr = b.add(b.mul(b.m("MINIMUM", b.m("DIVIDE", dist, 3600.0), 1.0), 0.75), b.add(b.mul(rnd, spread), base))
    return b.smooth(b.mul(matv, 1.08), b.sub(thr, 0.05), b.add(thr, 0.03)), dist


# ----------------------------------------------------------------------------------
# Building material
# ----------------------------------------------------------------------------------
m, b = new_material("Bld")
bl = b.attr("bl", "Vector")
bd = b.attr("bd", "Vector")
bid = b.attr("bid")
rnd = b.attr("rnd")
kind = b.attr("kind")
neon, matv, power, pxk = b.prop("neon"), b.prop("mat"), b.prop("power"), b.prop("pxk")
geo = b.node("ShaderNodeNewGeometry")
P, N = geo.outputs["Position"], geo.outputs["Normal"]
vd = b.node("ShaderNodeCameraData").outputs["View Distance"]
blx, bly, blz = b.sep(bl)
bdx, bdy, bdz = b.sep(bd)
nx, ny, nz = b.sep(N)
anx, any_, anz = b.ab(nx), b.ab(ny), b.ab(nz)
_, _, pz = b.sep(P)
px_m = b.mul(vd, pxk)  # one pixel, in metres, at this distance


def edist(c, d, an):
    return b.add(b.mn(c, b.sub(d, c)), b.mul(an, 1e5))


d = b.mn(edist(blx, bdx, anx), b.mn(edist(bly, bdy, any_), edist(blz, bdz, anz)))
w = b.mx(0.08, b.mul(px_m, 0.65))
edge = b.sub(1.0, b.smooth(d, b.mul(w, 0.5), b.mul(w, 1.5)))

wall = b.sub(1.0, b.smooth(anz, 0.5, 0.7))
is_main = b.m("LESS_THAN", kind, 0.5)
u = b.lerp(anx, blx, bly)  # along the wall
floor_h = b.add(3.2, b.mul(rnd, 0.6))
col_w = b.add(1.15, b.mul(b.m("FRACT", b.mul(rnd, 13.7)), 1.1))

# wireframe facade grid (fades where it would turn to mush)
fz = b.m("FRACT", b.m("DIVIDE", blz, floor_h))
dz = b.mul(b.mn(fz, b.sub(1.0, fz)), floor_h)
fu2 = b.m("FRACT", b.m("DIVIDE", u, b.mul(col_w, 2.0)))
du = b.mul(b.mn(fu2, b.sub(1.0, fu2)), b.mul(col_w, 2.0))
grid_px = b.m("DIVIDE", floor_h, px_m)
grid = b.mul(
    b.mul(b.sub(1.0, b.smooth(b.mn(dz, du), b.mul(w, 0.25), b.mul(w, 0.8))), b.mul(wall, is_main)),
    b.smooth(grid_px, 7.0, 14.0),
)

# neon climbing: height front rises with `neon`, a little later further out
pxy_len = b.v("LENGTH", b.vec(b.sep(P)[0], b.sep(P)[1], 0.0))
spark = b.prop("spark")
spark_r = b.mul(spark, 5600.0)
base_lit = b.sub(b.mul(b.sub(1.0, b.smooth(pxy_len, b.sub(spark_r, 40.0), b.add(spark_r, 40.0))), 14.0), 10.0)
neon_h = b.mx(b.sub(b.mul(neon, 770.0), b.add(b.mul(pxy_len, 0.1), 10.0)), base_lit)
is_neon = b.sub(1.0, b.smooth(pz, b.sub(neon_h, 3.0), b.add(neon_h, 3.0)))
front = b.mul(b.gauss(b.sub(pz, neon_h), 5.0), b.sub(1.0, neon))
white = b.vec(0.85, 0.85, 0.85)
orange = b.vec(*ORANGE)
wire_rgb = b.vadd(
    b.vadd(b.vs(white, b.sub(1.0, is_neon)), b.vs(orange, b.mul(is_neon, 3.0))), b.vs(orange, b.mul(front, 7.0))
)
wire_e = b.vadd(b.vs(wire_rgb, b.add(edge, b.mul(grid, 0.35))), b.vs(orange, b.mul(is_neon, 0.025)))

# windows
cu = b.m("FLOOR", b.m("DIVIDE", u, col_w))
cv = b.m("FLOOR", b.m("DIVIDE", blz, floor_h))
fu = b.m("FRACT", b.m("DIVIDE", u, col_w))
fv = b.m("FRACT", b.m("DIVIDE", blz, floor_h))
si = b.m("FLOOR", b.mul(b.m("FRACT", b.mul(rnd, 7.3)), 2.999))
e1 = b.m("COMPARE", si, 1.0, 0.1)
e2 = b.m("COMPARE", si, 2.0, 0.1)


def sel3(a0, a1, a2):
    return b.add(a0, b.add(b.mul(e1, a1 - a0), b.mul(e2, a2 - a0)))


ua = sel3(0.15, 0.03, 0.06)
va = sel3(0.30, 0.22, 0.08)
vb = sel3(0.80, 0.82, 0.92)
in_u = b.mul(b.m("GREATER_THAN", fu, ua), b.m("LESS_THAN", fu, b.sub(1.0, ua)))
in_v = b.mul(b.m("GREATER_THAN", fv, va), b.m("LESS_THAN", fv, vb))
win = b.mul(b.mul(in_u, in_v), b.mul(wall, is_main))
cell = b.vec(cu, cv, bid)
side_w = b.add(b.mul(nx, 2.0), b.mul(ny, 3.0))
h = b.hash4(cell, side_w)
hc = b.hash4(cell, b.add(side_w, 7.0))
occ = b.add(0.02, b.mul(b.hash1(b.mul(bid, 1.37)), 0.2))
floor_h_hash = b.hash4(b.vec(0.0, cv, bid), 3.0)
p_on = b.mul(occ, b.add(0.25, b.mul(floor_h_hash, 1.5)))
f_on = b.lerp(power, p_on, 0.78)
on = b.m("LESS_THAN", h, f_on)
warm = b.vec(1.0, 0.55, 0.2)
pale = b.vec(1.0, 0.8, 0.55)
w_col = b.vlerp(hc, warm, pale)
w_str = b.mul(b.lerp(power, 1.8, 2.6), b.add(0.55, b.mul(hc, 0.9)))
win_e = b.vs(w_col, b.mul(b.mul(win, on), w_str))
# ground-floor shopfronts glow when the building is lit
shop = b.mul(b.mul(b.m("LESS_THAN", blz, 4.5), b.mul(wall, is_main)), b.lerp(power, 0.15, 0.7))
win_e = b.vadd(win_e, b.vs(b.vec(1.0, 0.5, 0.18), b.mul(shop, 2.5)))
bounce = b.mul(b.mul(wall, b.sub(1.0, b.smooth(pz, 0.0, 90.0))), 0.012)
win_e = b.vadd(win_e, b.vs(b.vec(1.0, 0.5, 0.18), bounce))
beacon = b.m("COMPARE", kind, 3.0, 0.1)
win_e = b.vadd(win_e, b.vs(b.vec(1.0, 0.1, 0.03), b.mul(beacon, 30.0)))

shade = b.add(0.6, b.mul(b.m("FRACT", b.mul(rnd, 31.1)), 0.8))
facade = b.vs(b.vec(1.0, 0.95, 0.88), b.mul(sel3(0.16, 0.10, 0.045), shade))
glass = b.vec(0.012, 0.012, 0.014)
base_real = b.vlerp(win, facade, glass)
base_real = b.vlerp(wall, b.vec(0.035, 0.034, 0.033), base_real)
rough_real = b.lerp(win, sel3(0.75, 0.6, 0.25), 0.15)

rv, _ = reveal(b, P, rnd, matv)
base = b.vlerp(rv, b.vec(0.004, 0.004, 0.004), base_real)
emis = b.vlerp(rv, wire_e, win_e)
finish(m, b, base, b.lerp(rv, 0.9, rough_real), emis, spec=b.mul(rv, 0.5))
city.data.materials.append(m)

# ----------------------------------------------------------------------------------
# LED screens (off at rest, on with `power`)
# ----------------------------------------------------------------------------------
m, b = new_material("Screen")
suv = b.attr("suv", "Vector")
sid = b.attr("sid")
rnd = b.attr("rnd")
power, matv = b.prop("power"), b.prop("mat")
P = b.node("ShaderNodeNewGeometry").outputs["Position"]
sx, sy, _ = b.sep(suv)
stripes = b.add(0.5, b.mul(b.m("SINE", b.add(b.mul(b.add(sx, b.mul(sy, 0.6)), 11.0), b.mul(sid, 40.0))), 0.5))
blob = b.noise2(b.vadd(suv, b.vec(b.mul(sid, 17.0), 0.0, 0.0)), 2.5)
pick = b.m("FRACT", b.mul(sid, 3.1))
pal = b.vlerp(
    b.m("GREATER_THAN", pick, 0.5),
    b.vlerp(b.m("GREATER_THAN", pick, 0.25), b.vec(1.0, 0.3, 0.05), b.vec(1.0, 0.6, 0.15)),
    b.vlerp(b.m("GREATER_THAN", pick, 0.8), b.vec(1.0, 0.12, 0.04), b.vec(1.0, 0.88, 0.75)),
)
lum = b.mul(b.add(0.3, b.mul(b.mul(stripes, blob), 1.4)), b.mul(power, 6.0))
# thin dark border so a lit screen reads as a panel
border = b.mul(b.mul(b.smooth(sx, 0.01, 0.03), b.sub(1.0, b.smooth(sx, 0.97, 0.99))),
               b.mul(b.smooth(sy, 0.015, 0.04), b.sub(1.0, b.smooth(sy, 0.96, 0.985))))
rv, _ = reveal(b, P, rnd, matv)
finish(m, b, b.vec(0.006, 0.006, 0.007), 0.25, b.vs(pal, b.mul(lum, border)), spec=0.5,
       alpha=b.m("GREATER_THAN", rv, 0.5))
m.surface_render_method = "DITHERED"
scr.data.materials.append(m)

# ----------------------------------------------------------------------------------
# Senevon LED facade
# ----------------------------------------------------------------------------------
m, b = new_material("LED")
luv = b.attr("luv", "Vector")
ledv, matv = b.prop("led"), b.prop("mat")
lu, lv, _ = b.sep(luv)
img = bpy.data.images.load(os.path.join(HERE, "tex", "led.png"))
tex = b.node("ShaderNodeTexImage", image=img, interpolation="Cubic", extension="CLIP")
b.nt.links.new(luv, tex.inputs["Vector"])
ta = tex.outputs["Alpha"]
wipe = b.sub(b.mul(ledv, 1.12), 0.06)
on = b.sub(1.0, b.smooth(lv, b.sub(wipe, 0.012), wipe))
scan = b.mul(b.gauss(b.sub(lv, wipe), 0.008), b.sub(1.0, b.smooth(ledv, 0.9, 1.0)))
waves = b.add(0.5, b.mul(b.m("SINE", b.add(b.mul(lv, 16.0), b.mul(b.m("SINE", b.mul(lu, 3.0)), 1.6))), 0.5))
rows = b.m("FRACT", b.mul(lv, 72.0))
cols = b.m("FRACT", b.mul(lu, 20.0))
panel = b.mul(b.smooth(b.mn(rows, b.sub(1.0, rows)), 0.04, 0.14), b.smooth(b.mn(cols, b.sub(1.0, cols)), 0.03, 0.1))
fall = b.add(0.35, b.mul(b.smooth(lv, 0.0, 0.85), 0.65))
bg = b.vs(b.vec(*ORANGE), b.mul(b.mul(b.add(0.03, b.mul(b.mul(waves, waves), 0.2)), panel), fall))
logo = b.vs(tex.outputs["Color"], b.mul(ta, 9.0))
led_e = b.vadd(b.vs(b.vadd(logo, b.vs(bg, b.sub(1.0, ta))), on), b.vs(b.vec(1.0, 0.7, 0.4), b.mul(scan, 8.0)))
# panel seams, visible while dark
seam_v = b.m("FRACT", b.mul(lv, 58.0))
seam = b.mul(b.smooth(b.ab(b.sub(seam_v, 0.5)), 0.46, 0.5), 0.02)
finish(m, b, b.vec(0.004, 0.004, 0.005), 0.3, b.vadd(led_e, b.vec(seam, seam, seam)), spec=0.6,
       alpha=b.m("GREATER_THAN", matv, 0.02))
m.surface_render_method = "DITHERED"
led.data.materials.append(m)

# ----------------------------------------------------------------------------------
# Ground: street grid, street lights, car light streaks, far city lights
# ----------------------------------------------------------------------------------
m, b = new_material("Ground")
spark, matv, power, pxk = b.prop("spark"), b.prop("mat"), b.prop("power"), b.prop("pxk")
P = b.node("ShaderNodeNewGeometry").outputs["Position"]
vd = b.node("ShaderNodeCameraData").outputs["View Distance"]
px_m = b.mul(vd, pxk)
gx, gy, _ = b.sep(P)
qx = b.sub(b.m("FLOORED_MODULO", b.add(gx, CELL / 2), CELL), CELL / 2)
qy = b.sub(b.m("FLOORED_MODULO", b.add(gy, CELL / 2), CELL), CELL / 2)
ax, ay = b.ab(qx), b.ab(qy)
dist = b.v("LENGTH", b.vec(gx, gy, 0.0))
orange = b.vec(*ORANGE)

# wireframe: block outlines
edge_d = b.mn(b.ab(b.sub(ax, HALF)), b.ab(b.sub(ay, HALF)))
lw = b.mx(0.1, b.mul(px_m, 0.7))
gline = b.sub(1.0, b.smooth(edge_d, b.mul(lw, 0.5), b.mul(lw, 1.4)))
gline = b.mul(gline, b.smooth(b.m("DIVIDE", CELL, px_m), 9.0, 22.0))
R = b.mul(spark, 5600.0)
in_spark = b.sub(1.0, b.smooth(dist, b.sub(R, 40.0), b.add(R, 40.0)))
sfront = b.mul(b.gauss(b.sub(dist, R), 80.0), b.sub(1.0, b.smooth(spark, 0.85, 1.0)))
wire_col = b.vadd(b.vs(b.vec(0.6, 0.6, 0.6), b.sub(1.0, in_spark)), b.vs(orange, b.mul(in_spark, 2.6)))
wire_e = b.vadd(b.vs(wire_col, gline), b.vs(orange, b.mul(sfront, b.add(b.mul(gline, 10.0), 0.3))))

# real: asphalt / pavement
street = b.mx(b.m("GREATER_THAN", ax, HALF), b.m("GREATER_THAN", ay, HALF))
base_real = b.vlerp(street, b.vec(0.022, 0.021, 0.02), b.vec(0.011, 0.011, 0.012))

# street lights: both kerbs of every street, every 27.5 m
SP = 27.5
along_v = b.ab(b.sub(b.m("FLOORED_MODULO", gy, SP), SP / 2))
along_h = b.ab(b.sub(b.m("FLOORED_MODULO", gx, SP), SP / 2))
dv = b.v("LENGTH", b.vec(b.sub(ax, 47.5), along_v, 0.0))
dh = b.v("LENGTH", b.vec(b.sub(ay, 47.5), along_h, 0.0))
dl = b.mn(dv, dh)
r0 = b.mx(0.45, b.mul(px_m, 0.9))
dot = b.sub(1.0, b.smooth(dl, b.mul(r0, 0.35), r0))
glow = b.gauss(dl, 7.5)
# further out: patchy neighbourhoods, a carpet of lights to the horizon
far = b.smooth(dist, 2800.0, 4800.0)
patch = b.smooth(b.noise2(b.vs(P, 1.0 / 900.0), 1.0, 3.0), 0.42, 0.58)
keep = b.m("LESS_THAN", b.hash4(b.vec(b.m("FLOOR", b.m("DIVIDE", gx, SP)), b.m("FLOOR", b.m("DIVIDE", gy, SP)), 0.0), 1.0), 0.75)
far_k = b.lerp(far, 1.0, b.mul(patch, keep))
lamp_level = b.mul(b.lerp(power, 0.32, 1.0), far_k)
lamp_e = b.vs(b.vec(1.0, 0.52, 0.17), b.mul(b.add(b.mul(glow, 0.55), b.mul(dot, 9.0)), lamp_level))

# car light streaks on every fourth street (avenues), both directions


def streaks(coord, across, k_axis):
    k = b.m("ROUND", b.sub(b.m("DIVIDE", coord, CELL), 0.5))
    off = b.sub(coord, b.mul(b.add(k, 0.5), CELL))
    ave = b.m("COMPARE", b.m("FLOORED_MODULO", k, 4.0), 0.0, 0.1)
    rw = b.mx(0.3, b.mul(px_m, 0.8))
    l1 = b.sub(1.0, b.smooth(b.ab(b.sub(off, 2.8)), b.mul(rw, 0.4), rw))
    l2 = b.sub(1.0, b.smooth(b.ab(b.add(off, 2.8)), b.mul(rw, 0.4), rw))
    nn = b.node("ShaderNodeTexNoise", noise_dimensions="2D")
    b.link(b.vec(b.m("DIVIDE", across, 35.0), b.mul(k, 7.3), 0.0), nn.inputs["Vector"])
    nn.inputs["Scale"].default_value = 1.0
    dash = b.smooth(nn.outputs["Fac"], 0.5, 0.62)
    return b.vs(b.vadd(b.vs(b.vec(1.0, 0.08, 0.03), l1), b.vs(b.vec(1.0, 0.78, 0.55), l2)), b.mul(b.mul(dash, ave), 5.0))


cars = b.vadd(streaks(gx, gy, 0), streaks(gy, gx, 1))
cars = b.vs(cars, b.sub(1.0, far))
emis_real = b.vadd(lamp_e, b.vs(cars, street))

rv, _ = reveal(b, P, 0.0, matv, spread=0.0, base=0.12)
finish(m, b, b.vlerp(rv, b.vec(0.002, 0.002, 0.002), base_real), b.lerp(rv, 0.9, 0.55), b.vlerp(rv, wire_e, emis_real), spec=b.mul(rv, 0.5))
ground.data.materials.append(m)

# ----------------------------------------------------------------------------------
# ID material (render.py sets it as the view layer override for the hover map)
# bid -> R = bid % 256, G = bid // 256, rendered with the Raw view transform
# ----------------------------------------------------------------------------------
m, b = new_material("ID")
m.use_fake_user = True  # only used as an override: keep it in the file
bid = b.attr("bid")
r = b.m("DIVIDE", b.m("FLOORED_MODULO", bid, 256.0), 255.0)
g = b.m("DIVIDE", b.m("FLOOR", b.m("DIVIDE", bid, 256.0)), 255.0)
e = b.node("ShaderNodeEmission")
b.link(b.vec(r, g, 0.0), e.inputs["Color"])
o = b.node("ShaderNodeOutputMaterial")
b.nt.links.new(e.outputs[0], o.inputs["Surface"])

# ----------------------------------------------------------------------------------
# World: black for the wireframe, an orange-lit haze sky once the city is real
# ----------------------------------------------------------------------------------
world = bpy.data.worlds.new("Night")
scene.world = world
world.use_nodes = True
wt = world.node_tree
wt.nodes.clear()
b = NB(wt)
tc = b.node("ShaderNodeTexCoord")
dz_ = b.sep(b.v("NORMALIZE", tc.outputs["Generated"]))[2]
sky = b.vlerp(b.smooth(dz_, -0.01, 0.16), b.vs(b.vec(*ORANGE), 0.03), b.vec(0.0012, 0.0008, 0.0007))
bg = b.node("ShaderNodeBackground", name="Sky")
b.link(sky, bg.inputs["Color"])
bg.inputs["Strength"].default_value = 1.0
wo = b.node("ShaderNodeOutputWorld")
wt.links.new(bg.outputs[0], wo.inputs["Surface"])

# faint moonlight for form
sun = bpy.data.lights.new("Moon", "SUN")
sun.energy = 0.6
sun.color = (0.75, 0.8, 1.0)
so = bpy.data.objects.new("Moon", sun)
so.rotation_euler = (math.radians(55), 0, math.radians(-35))
scene.collection.objects.link(so)

# ----------------------------------------------------------------------------------
# Camera + render defaults (render.py animates the camera and stage values)
# ----------------------------------------------------------------------------------
cam = bpy.data.cameras.new("Cam")
cam.clip_start = 2.0
cam.clip_end = 30000.0
co = bpy.data.objects.new("Cam", cam)
scene.collection.objects.link(co)
scene.camera = co

scene.render.engine = "BLENDER_EEVEE"
scene.eevee.taa_render_samples = 32
scene.eevee.use_raytracing = False
scene.render.film_transparent = False

bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, "city.blend"))
print("saved", os.path.join(HERE, "city.blend"))
