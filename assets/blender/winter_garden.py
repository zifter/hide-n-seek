"""Furniture of the winter garden: daylight, greens, and the lemon tree that grows into the second storey.

    blender -b --factory-startup --python-exit-code 1 -P assets/blender/winter_garden.py -- [lemon-tree ...]

Sizes and collision boxes: assets/HOUSE.md.
"""
import math
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit  # noqa: E402
from joinery import flat, leaves, mould, panelled, slab  # noqa: E402

PI, TAU = math.pi, 2 * math.pi
SAGE, SAGE_FIELD, CREAM = 0x8FAE92, 0x9DB99E, 0xEDE6D3
TEAK, SOIL, CLAY = 0xB58A58, 0x3B2A1E, 0xBC6A45
GREENS = (0x4F7F35, 0x5E8F3C, 0x3F6E30, 0x6F9C44)


def lemon_tree(low):
    m = kit.Mesh(low)
    r = np.random.default_rng(11)
    # A square planter with posts and panels; mice stand on its soil.
    h, w = 0.452, 0.565
    for k in range(4):
        with m.at(yaw=k * PI / 2):
            with m.at((0, 0.03, w)):
                panelled(m, "paint", 2 * w, h - 0.03, [(-0.46, -0.03, 0.05, h - 0.09), (0.03, 0.46, 0.05, h - 0.09)], CREAM, SAGE_FIELD, 0.014)
            m.box("paint", (w, 0.229, w), (0.066, 0.458, 0.066), 0.006, 1, SAGE)
    mould(m, "paint", -w, w, -w, w, [(0.0, h - 0.035), (0.016, h - 0.028), (0.016, h - 0.006), (0.01, h)], SAGE)
    with m.at((0, h, 0), pitch=-PI / 2):
        for k in range(4):  # the rim around the soil
            with m.at(roll=k * PI / 2):
                e = np.array([[-w - 0.01, -w - 0.01, 0], [w + 0.01, -w - 0.01, 0], [w - 0.05, -w + 0.05, 0], [-w + 0.05, -w + 0.05, 0]])
                m.add("paint", e, [(0, 1, 2, 3)], e[:, :2], (0, 0, 1), SAGE, (0, 0, 1))
    g = np.linspace(-1, 1, 3 if low else 9)
    X, Z = np.meshgrid(g, g)
    m.grid("oak", np.stack([X * 0.52, h - 0.004 + 0.012 * (1 - X**2) * (1 - Z**2) + (0 if low else 0.0015) * r.normal(size=X.shape), Z * 0.52], -1),
           (0, 1, 0), None, SOIL)
    # Trunk: two stems twisted into one.
    t = np.linspace(0, 1, 6 if low else 20)
    for ph in (0, PI):
        a = ph + t * 7.5
        q = 0.034 * (1 - 0.35 * t)
        path = np.stack([q * np.cos(a), 0.4 + 2.1 * t, q * np.sin(a)], -1)
        m.tube("oak", path, 0.052 - 0.016 * t, 9, (0, 0, 1), 0x8A6A48)
    # Branches into the crown.
    tips = []
    for i in range(9):
        a, y0 = i * 2.4, 2.32 + 0.05 * (i % 4)
        L, rise = r.uniform(0.45, 0.72), r.uniform(0.25, 0.75)
        s = np.linspace(0, 1, 3 if low else 6)
        path = np.stack([np.cos(a) * L * s, y0 + rise * s**1.3, np.sin(a) * L * s], -1)
        m.tube("oak", path, 0.026 * (1 - 0.7 * s) + 0.004, 5, (0, 1, 0.1), 0x8A6A48)
        tips.append(path[-1])
    # The crown: clumps of leaves on dark hearts, which close the gaps.
    clumps = [(0, 3.17, 0, 0.40), (0.52, 2.87, 0.12, 0.40), (-0.525, 2.92, 0.22, 0.42), (0.1, 2.85, -0.55, 0.40), (-0.12, 2.80, 0.56, 0.38),
              (0.42, 3.12, -0.36, 0.34), (-0.42, 3.10, -0.36, 0.35), (0.40, 3.05, 0.48, 0.32), (-0.02, 2.72, 0.02, 0.36)]
    clumps = [(x * 1.07, y, z * 1.07, R) for x, y, z, R in clumps]
    inside = lambda p: np.array([np.clip(p[0], -1, 1), np.clip(p[1], 2.305, 3.6), np.clip(p[2], -1, 1)])
    for x, y, z, R in clumps:
        m.lathe("paint", (x, y, z), [(-R * 0.62, 0), (-R * 0.42, R * 0.44), (0, R * 0.62), (R * 0.42, R * 0.44), (R * 0.62, 0)], 7, 1, 0x24431B, 120)
    # Leaves lie like shingles: they hang down and face outwards, so one side is enough.
    count = 190 if low else 1040
    total = sum(c[3] ** 2 for c in clumps)
    for x, y, z, R in clumps:
        c, n = np.array([x, y, z]), round(count * R * R / total)
        for i in range(n):
            up = 1 - 2 * (i + 0.5) / n
            a, q = i * 2.39996, math.sqrt(1 - up * up)
            u = np.array([q * math.cos(a), up, q * math.sin(a)])
            hang = np.array([0, -1.0, 0]) + r.normal(size=3) * 0.55
            d = kit.unit(hang - (hang @ u) * u + u * r.uniform(0.15, 0.75))
            p = inside(c + u * R * r.uniform(0.74, 0.92) - d * 0.05)
            end = inside(p + d * r.uniform(0.16, 0.22) * (1.55 if low else 1))
            L = np.linalg.norm(end - p)
            if L < 0.05 or any(np.linalg.norm(p - o[:3]) < o[3] * 0.62 for o in clumps):
                continue
            soft = kit.unit(u + 0.35 * kit.unit(p - [0, 2.75, 0]) + r.normal(size=3) * 0.12)
            leaves(m, "paint", p, end - p, L, GREENS[int(r.integers(4))], soft, 0.35, 0.60, u)
    # One twig on each side reaches the edge of the collision box.
    for dx, dz, across in ((1, 0, 0.12), (-1, 0, 0.22), (0, 1, -0.12), (0, -1, 0.1)):
        out = np.array([dx, 0, dz], float)
        tip = out * 0.999 + [across * abs(dz), 2.84, across * abs(dx)]
        leaves(m, "paint", tip - out * 0.17 + [0, 0.06, 0], out * 0.17 - [0, 0.06, 0], 0.18, GREENS[1], kit.unit(out + [0, 0.8, 0]), 0.35, 0.52, np.array([0, 1.0, 0]))
    for i in range(4 if low else 14):
        x, y, z, R = clumps[i % len(clumps)]
        a = r.uniform(0, TAU)
        p = [x + math.cos(a) * R * 0.95, y - R * r.uniform(0.15, 0.6), z + math.sin(a) * R * 0.95]
        p = np.clip(p, [-0.93, 2.40, -0.93], [0.93, 3.4, 0.93])
        m.lathe("paint", p, [(-0.066, 0), (-0.058, 0.010), (-0.046, 0.030), (-0.012, 0.046), (0.022, 0.041), (0.05, 0.016), (0.056, 0)], 8, 1,
                0xF6CB2E if i % 4 else 0xDFCB45, 100)
    return m


def planting_table(low, d=2.4):
    """A slatted trough on legs, full of young plants."""
    m = kit.Mesh(low)
    r = np.random.default_rng(int(d * 10))
    x, z = 0.35, d / 2
    for sx in (-1, 1):
        for sz in (-1, 1):
            m.box("oak", (sx * (x - 0.041), 0.4, sz * (z - 0.041)), (0.076, 0.8, 0.076), 0.008, 1, 0x9C7446)
    n = 4
    hh = 0.38 / n
    for i in range(n):
        y, tint = 0.42 + (i + 0.5) * hh, (0xB58A58, 0xAB7F4C, 0xBE9361, 0xB08552)[i]
        for s in (-1, 1):
            m.box("oak", (s * (x - 0.0165), y, 0), (0.022, hh - 0.006, d - 0.155), 0.004, 2, tint)
            m.box("oak", (0, y, s * (z - 0.0165)), (0.7 - 0.155, hh - 0.006, 0.022), 0.004, 0, tint)
    with m.at((0, 0.425, 0), pitch=PI / 2):
        flat(m, "oak", -x + 0.03, x - 0.03, -z + 0.03, z - 0.03, 0, 1, 0x7A5936)
    # Dark lining behind the gaps of the slats.
    for s in (-1, 1):
        with m.at((s * (x - 0.029), 0.42, 0), yaw=s * PI / 2):
            flat(m, "oak", -z + 0.05, z - 0.05, 0, 0.37, 0, 0, SOIL)
        with m.at((0, 0.42, s * (z - 0.029)), yaw=0 if s > 0 else PI):
            flat(m, "oak", -x + 0.05, x - 0.05, 0, 0.37, 0, 0, SOIL)
    # The soil meets the boards below their top edge on all sides, or one looks under it.
    a, b = np.linspace(-0.324, 0.324, 3 if low else 7), np.linspace(0.026 - z, z - 0.026, 5 if low else 25)
    A, B = np.meshgrid(a, b)
    Y = 0.772 + 0.053 * (1 - (A / 0.324) ** 2) * (1 - (np.abs(B) / (z - 0.026)) ** 16) * (1 if low else 1 + 0.12 * r.normal(size=A.shape))
    m.grid("oak", np.stack([A, Y, B], -1), (0, 1, 0), None, SOIL)
    # Beds across the trough: lettuces, ferns, and yellow and white flowers.
    kinds = ["lettuce", "flower", "fern"]
    beds = round(d / 0.2) - 1
    for i in range(beds):
        zz = -z + 0.16 + i * (d - 0.32) / (beds - 1)
        kind = kinds[(i // 2) % 3]
        for j, xx in enumerate((-0.18, 0.02, 0.2) if kind != "fern" else (-0.13, 0.14)):
            p = np.array([xx + r.uniform(-0.02, 0.02), 0.815, zz + r.uniform(-0.02, 0.02)])
            if kind == "lettuce":
                for k in range(4 if low else 11):
                    a = k * 2.4 + r.uniform(0, 1)
                    up = 0.35 + 0.12 * (k % 11)
                    leaves(m, "paint", p, (math.cos(a), up, math.sin(a)), 0.135 * (1.2 if low else 1), (0x8DB84E, 0x7FA945, 0xA3C85E)[k % 3], (math.cos(a) * 0.4, 1, math.sin(a) * 0.4), 0.6, 0.85)
            elif kind == "fern":
                for k in range(4 if low else 14):
                    a = k * 2.4 + r.uniform(0, 1)
                    leaves(m, "paint", p, (math.cos(a), r.uniform(0.7, 1.9), math.sin(a)), r.uniform(0.19, 0.27), GREENS[k % 4], (math.cos(a) * 0.5, 1, math.sin(a) * 0.5), 0.3, 0.24)
            else:
                for k in range(1 if low else 3):
                    a, top = k * 2.1 + j, r.uniform(0.09, 0.15)
                    q = p + [math.cos(a) * 0.028, 0, math.sin(a) * 0.028]
                    if not low:
                        m.tube("paint", [q, q + [0, top, 0]], 0.0028, 4, (0, 0, 1), GREENS[1])
                    c = q + [0, top, 0]
                    for f in range(3 if low else 5):
                        b = f * TAU / 5 + a
                        leaves(m, "paint", c, (math.cos(b), 0.35, math.sin(b)), 0.044 * (1.5 if low else 1), 0xF4F0E4 if (i + j) % 3 else 0xF3C433, (0, 1, 0), 0.3, 0.75)
                    if not low:
                        m.lathe("paint", c, [(0, 0.009), (0.007, 0.007), (0.009, 0)], 6, 1, 0xE09A24, 90)
                for k in range(2 if low else 5):
                    a = k * 1.3 + j
                    leaves(m, "paint", p, (math.cos(a), 0.9, math.sin(a)), 0.085, GREENS[k % 4], (0, 1, 0), 0.3, 0.3)
    return m


def plant_steps(low):
    """Three flat treads for potted cacti; sage paint, bright worn treads."""
    m = kit.Mesh(low)
    for y, z0, z1 in ((0.3, 0.14, 0.42), (0.6, -0.14, 0.14), (0.9, -0.42, -0.14)):
        a = z0 - 0.016 if y < 0.9 else z0 + 0.001  # each tread runs in under the riser behind it
        m.box("oak", (0, y - 0.0175, (a + z1 + 0.007) / 2), (1.6, 0.035, z1 + 0.007 - a), 0.007, 0, (0xD0A56C, 0xC79A62, 0xD6AC74)[round(y / 0.3) - 1])
        h = 0.265
        with m.at((0, y - 0.3, z1 - 0.012)):
            panelled(m, "paint", 1.56, h, [(-0.72 + i * 0.365, -0.72 + i * 0.365 + 0.345, 0.04, h - 0.035) for i in range(4)], SAGE, SAGE_FIELD, 0.01)
        for s in (-1, 1):
            back = max(z0 - 0.012, -0.417)  # each side panel ends where the next begins
            w = z1 - 0.012 - back
            with m.at((s * 0.78, 0, back + w / 2), yaw=s * PI / 2):
                panelled(m, "paint", w, y - 0.035, [(-w / 2 + 0.05, w / 2 - 0.05, 0.06, y - 0.09)], SAGE, SAGE_FIELD, 0.01)
    with m.at((0, 0, -0.417), yaw=PI):
        flat(m, "paint", -0.78, 0.78, 0, 0.865, 0, 0, SAGE)
    return m


def potting_table(low):
    """Four planks on slim legs, free underneath."""
    m = kit.Mesh(low)
    for i, tint in enumerate((0xC4975F, 0xB98B52, 0xCB9F68, 0xBD9058)):
        m.box("oak", (0, 0.777, -0.225 + i * 0.15), (1.6, 0.046, 0.147), 0.006, 0, tint)
    for sx in (-1, 1):
        m.box("paint", (sx * 0.768, 0.749, 0), (0.05, 0.012, 0.47), 0.003, 2, SAGE)
        for sz in (-1, 1):
            m.box("paint", (sx * 0.77, 0.3775, sz * 0.27), (0.054, 0.755, 0.054), 0.007, 1, SAGE)
            m.box("brass", (sx * 0.77, 0.035, sz * 0.27), (0.059, 0.05, 0.059), 0.004, 1, None, "-y")
    return m


def staves(m, R, h, bulge, n, tints, y0=0.0):
    """Barrel staves with their joints, open at the top."""
    rows = np.linspace(0, 1, 4 if m.low else 8)
    k = n if not m.low else n // 2
    rad = lambda t: R * (1 - bulge * (2 * t - 1) ** 2)
    for i in range(k):
        a0, a1 = i * TAU / k + 0.012, (i + 1) * TAU / k - 0.012
        cols = np.array([a0, a1]) if m.low else np.linspace(a0, a1, 3)
        A, T = np.meshgrid(cols, rows)
        rr = rad(T)
        P = np.stack([np.cos(A) * rr, y0 + T * h, np.sin(A) * rr], -1)
        m.grid("oak", P, np.stack([np.cos(A), 0 * A, np.sin(A)], -1), np.stack([T * h, A * R], -1), tints[i % len(tints)])
    return rad


def rain_barrel(low):
    m = kit.Mesh(low)
    h = 0.845
    rad = staves(m, 0.316, h, 0.12, 16, (0x9A744A, 0x8C683F, 0xA47E52, 0x94703F))
    sides = 28
    m.lathe("oak", (0, 0, 0), [(0.02, rad(0) - 0.006), (0.4, 0.306), (0.82, rad(1) - 0.006)], sides, 1, 0x2A1E15)
    # Rim, inner wall and the water.
    m.lathe("oak", (0, 0, 0), [(h, rad(1)), (h + 0.0003, rad(1) - 0.03), (h - 0.02, rad(1) - 0.03)], sides, 1, 0xA98557)
    m.lathe("enamel", (0, 0, 0), [(h - 0.004, rad(1) - 0.029), (h - 0.004, 0.1), (h - 0.004, 0)], sides, 1, 0x2F6E78)
    for t in (0.07, 0.29, 0.71, 0.93):
        y, r = t * h, rad(t)
        m.lathe("iron", (0, 0, 0), [(y - 0.019, r - 0.002), (y - 0.018, r + 0.0035), (y + 0.018, r + 0.0035), (y + 0.019, r - 0.002)], sides, 1)
    # Lily pads: the barrel is a small pond.
    for x, z, r, ph in ((0.08, 0.06, 0.07, 0.4), (-0.10, -0.03, 0.055, 2.0), (0.02, -0.13, 0.045, 4.0)):
        m.lathe("enamel", (x, h - 0.0025, z), [(0, r), (0.0015, r * 0.7), (0.0015, 0)], 12, 1, 0x5C8F45, 80, ph, TAU - 0.5)
    return m


def pot(m, x, y, z, r, h, tint, upside=False):
    p = [(0, 0), (0, r * 0.66), (h * 0.74, r * 0.90), (h * 0.76, r), (h * 0.97, r), (h, r * 0.96), (h, r * 0.86), (h * 0.8, r * 0.82), (h * 0.3, r * 0.68), (h * 0.3, 0)]
    if upside:
        p = [(h - a, b) for a, b in p[:6]][::-1]
    m.lathe("stone", (x, y, z), p, 24, 1, tint)


def pot_stack(low):
    """Clay pots: a large one upside down, others stacked around and on it."""
    m = kit.Mesh(low)
    pot(m, 0, 0, 0, 0.207, 0.27, CLAY, True)
    for i, r in enumerate((0.176, 0.173, 0.170)):
        pot(m, 0.012, 0.27 + i * 0.024, -0.006, r, 0.142, (0xC47350, 0xB3623F, 0xC97C58)[i])
    m.lathe("stone", (0.012, 0, -0.006), [(0.4555, 0.148), (0.457, 0.07), (0.457, 0)], 24, 1, 0x4A3426)  # full of soil: mice stand on it
    for s, (x, z) in enumerate(((0.177, 0.177), (-0.177, 0.177), (0.177, -0.177), (-0.177, -0.177))):
        pot(m, x, 0, z, 0.043, 0.07, (0xC97C58, 0xB3623F, 0xC06B48, 0xCB805E)[s], s % 2 == 1)
    return m


MODELS = {
    "lemon-tree": lemon_tree, "planting-table": planting_table, "planting-table-short": lambda low: planting_table(low, 1.6),
    "plant-steps": plant_steps, "potting-table": potting_table, "rain-barrel": rain_barrel, "pot-stack": pot_stack,
}

if __name__ == "__main__":
    asked = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    for name in asked or MODELS:
        kit.export("furniture/" + name, {name: MODELS[name]}, reach=0.3 if name == "lemon-tree" else 0.2)
