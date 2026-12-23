"""Furniture of the landing: soft sand, and linen in blue, white and coral.

    blender -b --factory-startup --python-exit-code 1 -P assets/blender/landing.py -- [linen-cupboard ...]

Sizes and collision boxes: assets/HOUSE.md.
"""
import math
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit  # noqa: E402
from joinery import flat, knob, mould, panelled, slab  # noqa: E402
from life import folded  # noqa: E402

PI, TAU = math.pi, 2 * math.pi
SAND, FIELD, DEEP, LINEN = 0xDCC6A0, 0xE8D7B6, 0xB99A6C, 0xF1E6D0
BLUE, WHITE, CREAM, CORAL = 0x6FA3CC, 0xF7F2E6, 0xF0DDB4, 0xDD8068


def curtain(m, x, s, y0, y1, z):
    """Half of the gathered curtain, drawn to the side s and tied there; facing +z."""
    y = np.linspace(y0, y1, 4 if m.low else 9)
    wide = np.interp(y, [y0, y0 + 0.40, y0 + 0.62, y1], [0.17, 0.085, 0.13, 0.27])
    k = np.linspace(0, 1, 9 if m.low else 25)
    t = k * 4 * TAU
    deep = np.interp(y, [y0, y0 + 0.40, y1], [0.011, 0.006, 0.012])[:, None]
    P = np.stack([x - s * k[None] * wide[:, None], np.repeat(y[:, None], len(k), 1), z + deep * np.sin(t)[None] + 0 * wide[:, None]], -1)
    m.grid("linen", P, (0, 0, 1), None, LINEN)
    m.box("linen", (x - s * 0.043, y0 + 0.40, z), (0.094, 0.026, 0.026), 0.004, 0, BLUE, "-z")


def linen_cupboard(low):
    """The landmark: a tall cupboard over six drawers. It stands open: its curtains are tied back, folded linen fills
    the shelves, and one sheet has slipped over the drawers."""
    m = kit.Mesh(low)
    x, z, y0, y1 = 0.67, 0.226, 0.09, 1.92
    h, ys = y1 - y0, 0.58
    with m.at((0, y0, z)):
        drawers = [(a, b, c, d) for a, b in ((-0.63, -0.225), (-0.205, 0.205), (0.225, 0.63)) for c, d in ((0.05, 0.27), (0.30, 0.52))]
        panelled(m, "paint", 2 * x, ys, drawers, SAND, FIELD, 0.012)
        for cx in (-0.4275, 0, 0.4275):
            for cy in (0.16, 0.41):
                knob(m, "brass", cx, cy, -0.004, 0.014, 0.018)
        # The frame round the opening.
        for x0, x1, ya, yb in ((-x + 0.0015, -x + 0.05, ys, h), (x - 0.05, x - 0.0015, ys, h), (-x + 0.05, x - 0.05, ys, ys + 0.03), (-x + 0.05, x - 0.05, h - 0.09, h)):
            m.box("paint", ((x0 + x1) / 2, (ya + yb) / 2, -0.015), (x1 - x0, yb - ya, 0.03), 0.004, 1 if yb - ya > x1 - x0 else 0, SAND, "-z")
    # Inside: back, sides, shelves.
    xi, zi, lo, hi = x - 0.02, -z + 0.015, y0 + ys + 0.03, y1 - 0.03
    with m.at((0, 0, zi)):
        flat(m, "paint", -xi, xi, lo - 0.02, hi, 0, 1, DEEP)
    for s in (-1, 1):
        with m.at((s * xi, 0, 0), yaw=-s * PI / 2):
            flat(m, "paint", -z, z - 0.03, lo - 0.02, hi, 0, 1, DEEP)
    front = z - 0.045
    shelves = [lo - 0.004, 1.085, 1.465]
    for i, y in enumerate(shelves):
        m.box("paint", (0, y - 0.011, (zi + front) / 2), (2 * xi, 0.022, front - zi), 0.003, 0, FIELD, "-z-x+x" + ("-y" if i == 0 else ""))
    with m.at((0, hi, 0), pitch=PI / 2):
        flat(m, "paint", -xi, xi, zi, z - 0.03, 0, 0, DEEP)
    tones = [[(BLUE, 5), (WHITE, 4), (CORAL, 4)], [(WHITE, 4), (CREAM, 5), (BLUE, 3)], [(CORAL, 3), (BLUE, 4), (WHITE, 3)]]
    for row, (y, stacks) in enumerate(zip(shelves, tones)):
        for i, (tint, n) in enumerate(stacks):
            sheets = [((0.048 + 0.006 * ((i + j + row) % 3)), tint if (j + i) % 3 else (WHITE if tint != WHITE else CREAM)) for j in range(n)]
            folded(m, -0.40 + i * 0.40, y + 0.0005, -0.015, 0.33, 0.33, sheets, seed=row * 5 + i)
    m.tube("brass", [(-x + 0.05, 1.80, 0.200), (x - 0.05, 1.80, 0.200)], 0.006, 6, (0, 0, 1))
    for s in (-1, 1):
        curtain(m, s * (x - 0.052), s, lo, 1.80, 0.198)
    # The sheet that slipped: from the lowest shelf over the drawers, with its embroidered border.
    a, b, top, end = -0.12, 0.30, lo + 0.052, 0.235
    k = np.linspace(0, 1, 5 if low else 15)
    X = a + (b - a) * k
    fold = lambda v: 0.0065 * np.sin(k * 15 + 1) * v + 0.002 * v
    rows = [(0.05, top + 0.05, 0), (front + 0.01, top + 0.012, 0), (z + 0.006, lo + 0.022, 0.2), (z + 0.010, lo - 0.05, 0.6)]
    # The corner hangs lower on one side.
    down = [0.35, 0.70, 0.78, 0.82, 0.90, 0.94, 1.0]
    low_edge = end + 0.16 * (1 - k) ** 1.3
    P = [np.stack([X, np.full(len(k), y), zz + fold(v)], -1) for zz, y, v in rows]
    P += [np.stack([X, (lo - 0.05) * (1 - q) + low_edge * q, z + 0.012 + fold(1)], -1) for q in down]
    P = np.array(P)
    n = np.array([0, 0.5, 1.0])
    for i, j, tint in ((0, 5, BLUE), (5, 6, WHITE), (6, 7, BLUE), (7, 8, WHITE), (8, 9, BLUE), (9, 10, WHITE)):
        if j < len(P):
            m.grid("linen", P[i:j + 1], n, None, tint)
    for s in (-1, 1):
        with m.at((s * x, y0, 0), yaw=s * PI / 2):
            panelled(m, "paint", 2 * z, y1 - y0, [(-0.16, 0.16, 0.06, 0.52), (-0.16, 0.16, 0.62, 1.74)], SAND, FIELD, 0.012)
    with m.at((0, y0, -z), yaw=PI):
        flat(m, "paint", -x, x, 0, y1 - y0, 0, 1, SAND)
    mould(m, "paint", -x, x, -z, z, [(0.02, 0), (0.02, 0.06), (0.012, 0.075), (0, y0)], DEEP)
    mould(m, "paint", -x, x, -z, z, [(0, y1 - 0.02), (0.008, y1 - 0.01), (0.012, y1 + 0.01), (0.022, y1 + 0.022)], DEEP)
    slab(m, "paint", -0.7, 0.7, -0.25, 0.25, y1 + 0.022, 2.0, SAND, 0.014)
    return m


MODELS = {"linen-cupboard": linen_cupboard}

if __name__ == "__main__":
    asked = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    for name in asked or MODELS:
        kit.export("furniture/" + name, {name: MODELS[name]}, reach=0.1)
