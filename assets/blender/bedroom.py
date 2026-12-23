"""Furniture of the bedroom: moonlight, deep blue, the four-poster.

    blender -b --factory-startup --python-exit-code 1 -P assets/blender/bedroom.py -- [four-poster ...]

Sizes and collision boxes: assets/HOUSE.md.
"""
import math
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit  # noqa: E402
from joinery import cushion, flat, knob, leg, mould, panelled, pillow, slab  # noqa: E402

PI, TAU = math.pi, 2 * math.pi
NIGHT, NIGHT_FIELD, INK = 0x34507E, 0x43639A, 0x22365A
WARM, CORAL = 0xF0DDB4, 0xD9654A
BLANKET, CREAM, LINEN, OAK = 0x3A5A94, 0xEADFC8, 0xE9EDF2, 0xB98F5E


def star(m, key, x, y, r, z=0.0, tint=None, points=5):
    """A raised star on a front facing +z."""
    a = np.arange(points * 2) * PI / points + PI / 2
    q = np.stack([x + np.cos(a) * np.where(np.arange(points * 2) % 2, r * 0.45, r), y + np.sin(a) * np.where(np.arange(points * 2) % 2, r * 0.45, r), np.full(points * 2, z)], -1)
    P = np.concatenate([q, [[x, y, z + r * 0.12]]])
    k = np.arange(points * 2)
    m.add(key, P, np.stack([k, (k + 1) % (points * 2), np.full(points * 2, points * 2)], 1), P[:, :2], (0, 0, 1), tint)


def crescent(m, key, x, y, r, z=0.0, tint=None, d=0.002):
    """A flat crescent moon facing +z."""
    n = 7 if m.low else 15
    t = np.linspace(-1, 1, n)
    a = t * 2.2 + PI
    outer = np.stack([x + np.cos(a) * r, y + np.sin(a) * r], -1)
    b = t * 1.88 + PI
    k = r * math.sin(2.2) / math.sin(1.88)
    inner = np.stack([outer[0, 0] - math.cos(1.88 + PI) * k + np.cos(b) * k, y + np.sin(b) * k], -1)
    P = np.stack([np.c_[outer, np.full(n, z + d)], np.c_[inner, np.full(n, z + d)]])
    m.grid(key, P, (0, 0, 1), P[..., :2], tint, (0, 0, 1))


def turned_back(m):
    """The blanket thrown open at one corner, lining up, and a knitted throw over the foot: no higher than a crease,
    because mice walk here."""
    k = 3 if m.low else 9
    a, b, c = np.array([-0.944, 0, -0.50]), np.array([0.30, 0, -0.50]), np.array([-0.944, 0, 0.42])
    u, v = np.meshgrid(np.linspace(0, 1, k), np.linspace(0, 1, k))
    sheet = a + (b - a) * u[..., None] * (1 - v[..., None]) + (c - a) * v[..., None]
    crease = lambda P, s: 0.0022 * np.sin(P[..., 0] * 31 + 2 * np.sin(P[..., 2] * 9)) * s
    sheet[..., 1] = 0.6255 + crease(sheet, 1)
    m.grid("linen", sheet, (0, 1, 0), None, 0xF4F1E8)
    # The flap lies mirrored along the fold.
    along, w = np.linspace(0, 1, 4 if m.low else 12), np.linspace(0, 1, 3 if m.low else 6)
    fold = b + (c - b) * along[:, None]
    way = kit.unit(np.array([(c - b)[2] * -1, 0, (c - b)[0]]))
    way = way if way[2] > 0 else -way
    wide = 0.05 + 0.30 * np.sin(along * PI) ** 0.7
    P = fold[:, None] + way * (wide[:, None] * w)[..., None]
    P[..., 0] = np.maximum(P[..., 0], -0.944)
    P[..., 1] = 0.6275 + 0.0035 * np.sin(w * PI * 0.9 + 0.3) + 0.0012 * np.sin(along * 23)[:, None]
    m.grid("wool", P[:, :-1], (0, 1, 0), None, WARM)
    m.grid("wool", P[:, -2:], (0, 1, 0), None, CORAL)
    # The throw: over the foot of the bed and down its side.
    prof = [(0.34, 0.6265), (-0.20, 0.6285), (-0.62, 0.6275), (-0.90, 0.6270), (-0.985, 0.6240), (-1.0045, 0.606), (-1.0055, 0.53), (-1.006, 0.44)]
    prof = prof if not m.low else [prof[i] for i in (0, 4, 5, 7)]
    edges = np.linspace(0.50, 0.96, 8)
    for i, (z0, z1) in enumerate(zip(edges, edges[1:])):
        Q = np.array([[(x, y + (0.0014 * math.sin(z * 40 + x * 6) if y > 0.62 else 0), z + 0.02 * math.sin(x * 3)) for z in (z0, z1)] for x, y in prof])
        m.grid("wool", Q, np.array([[(-0.3 if y < 0.62 else 0, 1 if y > 0.61 else 0, 0)] * 2 for x, y in prof]) + [-0.01, 0.01, 0], None, (CORAL, WARM, CORAL, 0xE0A13A, CORAL, WARM, CORAL)[i])


def four_poster(low):
    """The landmark. A bed somebody has just left, and a sky of brass stars under the canopy."""
    m = kit.Mesh(low)
    X, Z = 0.96, 1.06
    for sx in (-1, 1):
        for sz in (-1, 1):
            leg(m, "paint", sx * X, sz * Z, 0.42, 0.08, NIGHT, "brass")
            m.box("paint", (sx * X, 0.515, sz * Z), (0.078, 0.19, 0.078), 0.004, 1, NIGHT, "-y")
            h = 1.49
            prof = [(0, 0.030), (0.02, 0.036), (0.04, 0.026), (0.06, 0.034), (0.10, 0.037), (0.42, 0.026), (0.45, 0.034), (0.48, 0.036), (0.51, 0.026), (0.55, 0.033), (1.2, 0.024), (1.24, 0.035), (1.27, 0.024), (h, 0.036)]
            if low:
                prof = [prof[i] for i in (0, 4, 5, 7, 9, 10, 13)]
            m.lathe("paint", (sx * X, 0.61, sz * Z), prof, 10, 1, NIGHT, grain_up=True)
    # Rails between the posts, and the boards one sees from below.
    for sx in (-1, 1):
        m.box("paint", (sx * 0.9715, 0.519, 0), (0.049, 0.196, 2.044), 0.006, 2, NIGHT)
    m.box("paint", (0, 0.519, 1.0705), (1.844, 0.196, 0.049), 0.006, 0, NIGHT)
    with m.at((0, 0.426, 0), pitch=PI / 2):
        flat(m, "paint", -0.955, 0.955, -1.07, 1.055, 0, 1, INK)
    with m.at((0, 0.597, 0), pitch=-PI / 2):  # the mattress, seen only in the seams of the bedding
        flat(m, "linen", -0.955, 0.955, -1.055, 1.035, 0, 1, LINEN)
    # Bedding: a sheet over the edge, then the blanket, turned back at the pillows.
    cushion(m, "wool", -0.945, 0.945, -0.52, 1.045, 0.53, 0.622, BLANKET, 0.022, 0.05, (10, 8), ("wool", CREAM), 0.005, [], 0.01, None, 0.0025)
    cushion(m, "linen", -0.94, 0.94, -1.015, -0.44, 0.53, 0.628, LINEN, 0.018, 0.03, (11, 5), None, 0.004, [], 0.01, None, 0.004, 3)
    for s in (-1, 1):
        pillow(m, "linen", (s * 0.45, 0.688, -0.80), (0.345, 0.071, 0.195), 0xF2F0EA, 0.5, (10, 6), seed=5 + s, ripple=0.05)
        if s < 0:  # somebody's head was here a moment ago
            p, n, uv, tint, f = m.parts["linen"][-1]
            d = (p - [s * 0.45 + 0.03, 0, -0.79]) / [0.17, 1, 0.12]
            dent = np.exp(-(d[:, 0] ** 2 + d[:, 2] ** 2)) * (p[:, 1] > 0.69)
            p[:, 1] -= 0.062 * dent
            n[:] = kit.unit(n - np.stack([0.75 * d[:, 0] * dent, 0 * dent, 0.75 * d[:, 2] * dent], -1))
    turned_back(m)
    # Head board with a moon between stars.
    with m.at((0, 0.6, -1.028)):
        panelled(m, "paint", 1.84, 0.62, [(-0.86, -0.42, 0.07, 0.56), (-0.38, 0.38, 0.07, 0.56), (0.42, 0.86, 0.07, 0.56)], NIGHT, NIGHT_FIELD, 0.012, raised=False)
        crescent(m, "brass", 0.02, 0.34, 0.12, -0.011)
        for x, y, r in ((0.17, 0.42, 0.026), (-0.2, 0.27, 0.02), (0.64, 0.38, 0.03), (-0.64, 0.38, 0.03), (0.73, 0.27, 0.018), (-0.54, 0.26, 0.018)):
            star(m, "brass", x, y, r, -0.0115)
    with m.at((0, 0.45, -1.092), yaw=PI):
        flat(m, "paint", -0.94, 0.94, 0, 0.77, 0, 0, NIGHT)
    m.box("paint", (0, 1.232, -1.06), (1.86, 0.036, 0.078), 0.008, 0, NIGHT)
    # Canopy.
    slab(m, "paint", -1, 1, -1.1, 1.1, 2.1, 2.16, NIGHT, 0.012, False)
    with m.at((0, 2.1, 0), pitch=PI / 2):
        flat(m, "paint", -1, 1, -1.1, 1.1, 0, 1, INK)
        r = np.random.default_rng(12)
        for i in range(8 if low else 12):
            x, y = r.uniform(-0.82, 0.82), r.uniform(-0.95, 0.95)
            if math.hypot(x - 0.3, y + 0.35) > 0.27:
                star(m, "brass", x, y, r.uniform(0.018, 0.04), 0.0008)
        crescent(m, "brass", 0.3, -0.35, 0.17, 0)
    mould(m, "paint", -1, 1, -1.1, 1.1, [(0, 2.118), (0.006, 2.126), (0, 2.134)], 0xC9A34E)
    return m


def nightstand(low):
    m = kit.Mesh(low)
    x, z, y0, y1 = 0.225, 0.183, 0.06, 0.52
    with m.at((0, y0, z)):
        panelled(m, "paint", 2 * x, y1 - y0, [(-0.19, 0.19, 0.035, 0.27), (-0.19, 0.19, 0.30, 0.425)], NIGHT, NIGHT_FIELD, 0.011)
        knob(m, "brass", 0, 0.3625, -0.004, 0.013, 0.02)
        knob(m, "brass", 0.15, 0.16, -0.004, 0.011, 0.018)
        crescent(m, "brass", 0.005, 0.155, 0.045, -0.0035)
    for s in (-1, 1):
        with m.at((s * x, y0, 0), yaw=s * PI / 2):
            panelled(m, "paint", 2 * z, y1 - y0, [(-0.145, 0.145, 0.035, 0.425)], NIGHT, NIGHT_FIELD, 0.011)
    with m.at((0, y0, -z), yaw=PI):
        flat(m, "paint", -x, x, 0, y1 - y0, 0, 1, NIGHT)
    mould(m, "paint", -x, x, -z, z, [(0.012, 0), (0.012, 0.04), (0.007, 0.052), (0, y0)], INK)
    slab(m, "oak", -0.24, 0.24, -0.2, 0.2, y1, 0.55, OAK, 0.01)
    return m


def bed_chest(low):
    """The step up to the bed, with a firm flat pad."""
    m = kit.Mesh(low)
    x, z, y0, y1 = 0.58, 0.2, 0.05, 0.3
    for s in (-1, 1):
        with m.at((0, y0, s * z), yaw=0 if s > 0 else PI):
            panelled(m, "paint", 2 * x, y1 - y0, [(-0.545 + i * 0.37, -0.195 + i * 0.37, 0.035, 0.215) for i in range(3)], NIGHT, NIGHT_FIELD, 0.011)
            star(m, "brass", 0, 0.125, 0.035, -0.0035)
            for i in (-1, 1):  # sprigs in warm paint beside the star
                for k in range(5):
                    with m.at((i * (0.37 + 0.055 * (k - 2)), 0.125 + 0.03 * math.sin(k * 1.6), -0.0030), roll=0.5 * (-1) ** k):
                        m.box("paint", (0, 0, 0), (0.040, 0.016, 0.0012), 0, 0, (CORAL, WARM)[k % 2], "-z")
        with m.at((s * x, y0, 0), yaw=s * PI / 2):
            panelled(m, "paint", 2 * z, y1 - y0, [(-0.16, 0.16, 0.035, 0.215)], NIGHT, NIGHT_FIELD, 0.011)
    mould(m, "paint", -x, x, -z, z, [(0.014, 0), (0.014, 0.032), (0.008, 0.044), (0, y0)], INK)
    slab(m, "paint", -0.6, 0.6, -0.22, 0.22, y1, 0.322, NIGHT, 0.006)
    cushion(m, "wool", -0.588, 0.588, -0.208, 0.208, 0.322, 0.362, BLANKET, 0.012, 0.03, (16, 8), ("wool", CREAM), 0.004)
    return m


def screen(low):
    """Three leaves of linen in painted frames; the phases of the moon in brass."""
    m = kit.Mesh(low)
    H, T = 1.5, 0.04

    def leaf(w, moons):
        """A leaf in the xy plane around x 0, seen from both sides."""
        for s in (-1, 1):
            m.box("paint", (s * (w / 2 - 0.024), H / 2, 0), (0.048, H, T), 0.005, 1, NIGHT)
        for y0, y1 in ((0.0, 0.11), (0.98, 1.03), (H - 0.06, H)):
            m.box("paint", (0, (y0 + y1) / 2, 0), (w - 0.096, y1 - y0, T - 0.004), 0.004, 0, NIGHT, "-x+x")
        for s in (-1, 1):
            with m.at((0, 0, 0), yaw=0 if s > 0 else PI):
                n = max(2, round(w * 4))
                for i in range(n):  # stretched cloth, a little hollow
                    a, b = (-w / 2 + 0.046 + (w - 0.092) * (i + k) / n for k in (0, 1))
                    for y0, y1 in ((0.108, 0.982), (1.028, H - 0.058)):
                        flat(m, "linen", a, b, y0, y1, 0.006, 1, 0xDDE4EE if i % 2 else 0xD2DBE9)
                for x, y, r, kind in moons:
                    if kind == 0:
                        m.lathe("brass", (x, y, 0.006), [(0, r), (0.003, r * 0.95), (0.004, r * 0.6), (0.004, 0)], 24, 2)
                    else:
                        with m.at((x, y, 0.006), yaw=0 if kind > 0 else 0, roll=0 if kind > 0 else PI):
                            crescent(m, "brass", 0, 0, r)

    with m.at((-0.28, 0, -0.18)):
        leaf(1.16, [(-0.4, 1.235, 0.07, 1), (-0.2, 1.235, 0.08, 1), (0, 1.235, 0.09, 0), (0.2, 1.235, 0.08, -1), (0.4, 1.235, 0.07, -1)])
    for x in (-0.88, 0.32):
        with m.at((x, 0, 0.1), yaw=PI / 2):
            leaf(0.6, [(0, 1.235, 0.085, 0)])
    for x in (-0.857, 0.297):  # hinges in the inner corners
        for y in (0.25, 1.2):
            m.lathe("brass", (x, y, -0.157), [(0, 0.006), (0.09, 0.006)], 8, 1)
    return m


def vanity(low):
    m = kit.Mesh(low)
    for sx in (-1, 1):
        for sz in (-1, 1):
            leg(m, "paint", sx * 0.57, sz * 0.22, 0.712, 0.058, NIGHT, "brass")
    slab(m, "paint", -0.6, 0.6, -0.25, 0.25, 0.71, 0.748, NIGHT, 0.004)
    slab(m, "oak", -0.592, 0.592, -0.242, 0.242, 0.748, 0.76, OAK, 0.005, False)
    for x in (-0.3, 0, 0.3):
        with m.at((x, 0.729, 0.25)):
            star(m, "brass", 0, 0, 0.014, 0.0005)
    mould(m, "paint", -0.6, 0.6, -0.25, 0.25, [(0, 0.712), (0.003, 0.713), (0.003, 0.717), (0, 0.718)], INK)
    return m


def pouf(low):
    m = kit.Mesh(low)
    for sx in (-1, 1):
        for sz in (-1, 1):
            m.lathe("brass", (sx * 0.13, 0, sz * 0.13), [(0, 0), (0, 0.014), (0.03, 0.02), (0.062, 0.02)], 10, 1)
    with m.at((0, 0.06, 0), pitch=PI / 2):
        flat(m, "wool", -0.14, 0.14, -0.14, 0.14, 0, 0, INK)
    cushion(m, "wool", -0.195, 0.195, -0.195, 0.195, 0.06, 0.24, BLANKET, 0.001, 0.1, (10, 10), ("wool", CREAM), 0.005)
    cushion(m, "wool", -0.193, 0.193, -0.193, 0.193, 0.241, 0.422, BLANKET, 0.02, 0.1, (10, 10), ("wool", CREAM), 0.005, [(0, 0)], 0.012, ("wool", CREAM))
    return m


MODELS = {"four-poster": four_poster, "nightstand": nightstand, "bed-chest": bed_chest, "screen": screen, "vanity": vanity, "pouf": pouf}

if __name__ == "__main__":
    asked = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    for name in asked or MODELS:
        kit.export("furniture/" + name, {name: MODELS[name]}, reach=0.03 if name == "screen" else 0.2)
