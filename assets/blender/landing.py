"""Furniture of the landing: soft sand, nearly empty.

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

PI, TAU = math.pi, 2 * math.pi
SAND, FIELD, DEEP, LINEN = 0xDCC6A0, 0xE8D7B6, 0xB99A6C, 0xF1E6D0


def curtain(m, key, x0, x1, y0, y1, z, folds, depth, tint):
    """Gathered cloth behind a door, facing +z."""
    n = folds * (2 if m.low else 8)
    x = np.linspace(x0, x1, n + 1)
    y = np.linspace(y0, y1, 2 if m.low else 5)
    X, Y = np.meshgrid(x, y)
    t = (X - x0) / (x1 - x0) * folds * TAU
    tight = 0.55 + 0.45 * np.sin((Y - y0) / (y1 - y0) * PI)
    Z = z + depth * (np.sin(t) * 0.8 + 0.2 * np.sin(2.3 * t + 1)) * tight
    m.grid(key, np.stack([X, Y, Z], -1), (0, 0, 1), None, tint)


def linen_cupboard(low):
    """The landmark: a tall cupboard whose upper doors show gathered linen, with three drawers below."""
    m = kit.Mesh(low)
    x, z, y0, y1 = 0.67, 0.226, 0.09, 1.92
    with m.at((0, y0, z)):
        ys = 0.58
        drawers = [(-0.63, -0.225, 0.05, 0.27), (-0.63, -0.225, 0.30, 0.52), (-0.205, 0.205, 0.05, 0.27), (-0.205, 0.205, 0.30, 0.52),
                   (0.225, 0.63, 0.05, 0.27), (0.225, 0.63, 0.30, 0.52)]
        panelled(m, "paint", 2 * x, ys, drawers, SAND, FIELD, 0.012)
        for cx in (-0.4275, 0, 0.4275):
            for cy in (0.16, 0.41):
                knob(m, "brass", cx, cy, -0.004, 0.014, 0.018)
        # Two doors: frames of their own around the cloth.
        h = y1 - y0
        flat(m, "paint", -x, x, ys, ys + 0.03, 0, 0, SAND)
        for s in (-1, 1):
            a, b = sorted((s * 0.006, s * (x - 0.0015)))
            for x0, x1, ya, yb in ((a, a + 0.06, ys + 0.03, h), (b - 0.06, b, ys + 0.03, h), (a + 0.06, b - 0.06, ys + 0.03, ys + 0.095), (a + 0.06, b - 0.06, h - 0.075, h)):
                m.box("paint", ((x0 + x1) / 2, (ya + yb) / 2, -0.012), (x1 - x0, yb - ya, 0.03), 0.004, 1 if yb - ya > x1 - x0 else 0, SAND, "-z")
            curtain(m, "linen", a + 0.055, b - 0.055, ys + 0.09, h - 0.07, -0.026, 9, 0.009, LINEN)
            for y in (ys + 0.12, h - 0.10):  # rods
                m.tube("brass", [(a + 0.058, y, -0.012), (b - 0.058, y, -0.012)], 0.005, 6, (0, 0, 1))
            knob(m, "brass", s * 0.036, ys + 0.55, 0.002, 0.013, 0.02)
        for a, b in ((-0.008, 0.008), (-x, -x + 0.02), (x - 0.02, x)):  # behind the joints of the doors
            flat(m, "paint", a, b, ys + 0.03, h, -0.02, 1, DEEP)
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
