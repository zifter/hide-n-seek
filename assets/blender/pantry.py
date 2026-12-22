"""Furniture of the pantry: honey wood under one amber bulb, and the yellow cheese safe.

    blender -b --factory-startup --python-exit-code 1 -P assets/blender/pantry.py -- [cheese-safe ...]

Sizes and collision boxes: assets/HOUSE.md.
"""
import math
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit  # noqa: E402
from joinery import flat, mould, panelled, pillow, rings, slab  # noqa: E402

PI, TAU = math.pi, 2 * math.pi
HONEY, YELLOW, YELLOW_FIELD, CREAM, RED, TEAL = 0xCB9A5C, 0xF0B02A, 0xF5BE47, 0xEFE6CF, 0xB5442F, 0x3F7F7C


def jar(m, x, y, z, r, h, tint, lid):
    """A stoneware jar with a cork or painted lid."""
    m.lathe("enamel", (x, y, z), [(0, 0), (0, r * 0.86), (h * 0.04, r * 0.95), (h * 0.12, r), (h * 0.66, r), (h * 0.8, r * 0.86), (h * 0.86, r * 0.7), (h * 0.9, r * 0.74)], 18, 1, tint)
    m.lathe("oak", (x, y, z), [(h * 0.89, r * 0.78), (h * 0.97, r * 0.78), (h, r * 0.7), (h, 0)], 14, 1, lid)


def pantry_shelves(low):
    """Open racks: three boards on four posts, goods only on the top board."""
    m = kit.Mesh(low)
    for sx in (-1, 1):
        for sz in (-1, 1):
            m.box("oak", (sx * 1.18, 0.95, sz * 0.23), (0.039, 1.9, 0.039), 0.005, 1, 0xA8763F)
    for y0, y1, x0, x1 in ((0.42, 0.46, -1.2, 1.2), (0.88, 0.92, -0.6, 1.2), (1.86, 1.9, -1.2, 1.2)):
        for i in range(3):
            z = -0.1652 + i * 0.1652
            m.box("oak", ((x0 + x1) / 2, (y0 + y1) / 2, z), (x1 - x0 + 0.004, y1 - y0 + 0.002, 0.1635), 0.005, 0, (0xCF9F62, HONEY, 0xD5A76B)[(i + round(y1 * 7)) % 3])
    if not low:  # pegs show how the boards are held
        for y in (0.44, 0.9, 1.88):
            for sx in (-1, 1):
                if sx < 0 and y == 0.9:
                    continue
                for sz in (-1, 1):
                    with m.at((sx * 1.18, y, sz * 0.249), yaw=0 if sz > 0 else PI):
                        m.lathe("oak", (0, 0, 0), [(0, 0.009), (0.005, 0.008), (0.006, 0)], 8, 2, 0x7A5128)
    # The top board: jars, tins and a basket.
    top = 1.901
    for x, z, r, h, tint, lid in ((-1.02, 0.02, 0.085, 0.24, CREAM, 0xB98A55), (-0.80, -0.05, 0.075, 0.2, 0x6E9A9A, 0xB98A55), (-0.61, 0.05, 0.07, 0.17, CREAM, RED),
                                  (0.36, 0.0, 0.09, 0.26, 0xC96A3F, 0xB98A55), (0.58, 0.06, 0.065, 0.17, CREAM, TEAL), (0.75, -0.04, 0.08, 0.22, 0xE8C15A, 0xB98A55)):
        jar(m, x, top, z, r, h, tint, lid)
    m.lathe("canvas", (-0.13, top, 0), [(0, 0), (0, 0.15), (0.05, 0.175), (0.13, 0.19), (0.145, 0.197), (0.16, 0.19), (0.15, 0.175), (0.09, 0.165), (0.09, 0)], 26, 1, 0xBD8C52)
    r = np.random.default_rng(3)
    for i in range(2 if low else 11):  # onions
        a, q = i * 2.4, 0.115 * math.sqrt(i / 11)
        m.lathe("enamel", (-0.13 + q * math.cos(a), top + 0.13 + 0.03 * (1 - q * 7), q * math.sin(a)),
                [(-0.045, 0), (-0.036, 0.03), (0, 0.05), (0.03, 0.03), (0.045, 0.008), (0.065, 0)], 10, 1, (0xC98A4A, 0xB56B3C, 0xD6A263)[i % 3], 90)
    pillow(m, "canvas", (1.0, top + 0.085, 0), (0.13, 0.085, 0.16), 0xD9CBA8, 0.5, (10, 7), seed=4)
    return m


def cheese_safe(low):
    """The landmark: a yellow cupboard with cheese holes for air."""
    m = kit.Mesh(low)
    x, z, y0, y1 = 0.485, 0.283, 0.07, 0.86
    h = y1 - y0
    with m.at((0, y0, z)):
        panelled(m, "paint", 2 * x, h, [(-0.44, -0.012, 0.05, h - 0.05), (0.012, 0.44, 0.05, h - 0.05)], YELLOW, YELLOW_FIELD, 0.012, raised=False)
        # Round air holes: brass rings around dark gauze.
        for s in (-1, 1):
            for hx, hy, r in ((0.10, 0.56, 0.062), (0.27, 0.60, 0.042), (0.33, 0.44, 0.066), (0.16, 0.37, 0.048), (0.27, 0.23, 0.040), (0.11, 0.18, 0.056), (0.36, 0.13, 0.030)):
                xx = s * (0.012 + hx)
                m.lathe("brass", (xx, hy, -0.012), [(0, r + 0.010), (0.006, r + 0.008), (0.008, r + 0.002), (0.002, r)], 18, 2)
                m.lathe("paint", (xx, hy, -0.0105), [(0.001, r + 0.001), (0.001, 0)], 18, 2, 0x4A2E12)
            m.box("brass", (s * 0.034, 0.40, -0.003), (0.018, 0.13, 0.02), 0.004, 1)
            for y in (0.14, 0.65):
                m.box("brass", (s * 0.452, y, 0.002), (0.016, 0.07, 0.008), 0.003, 1, None, "-z")
    for s in (-1, 1):
        with m.at((s * x, y0, 0), yaw=s * PI / 2):
            panelled(m, "paint", 2 * z, h, [(-0.22, 0.22, 0.06, 0.36), (-0.22, 0.22, 0.43, h - 0.05)], YELLOW, YELLOW_FIELD, 0.012)
    with m.at((0, y0, -z), yaw=PI):
        flat(m, "paint", -x, x, 0, h, 0, 0, YELLOW)
    mould(m, "paint", -x, x, -z, z, [(0.012, 0), (0.012, 0.045), (0.007, 0.058), (0, y0)], 0xD08E1C)
    mould(m, "paint", -x, x, -z, z, [(0, y1 - 0.03), (0.007, y1 - 0.022), (0.011, y1 - 0.006), (0.011, y1)], 0xD08E1C)
    slab(m, "oak", -0.5, 0.5, -0.3, 0.3, y1, 0.9, 0xD9AE72, 0.012)
    return m


def flour_sacks(low):
    """Two full sacks, the upper one pressed flat enough to stand on."""
    m = kit.Mesh(low)
    pillow(m, "canvas", (0, 0.125, 0), (0.28, 0.125, 0.275), 0xE6DAC0, 0.36, (16, 10), seed=2, ripple=0.05)
    pillow(m, "canvas", (0.005, 0.345, 0), (0.262, 0.115, 0.255), 0xEFE5CF, 0.34, (16, 10), seed=6, ripple=0.05)
    for y, hx, hz, tint in ((0.125, 0.281, 0.276, TEAL), (0.345, 0.263, 0.256, RED)):
        # A woven stripe around each sack.
        for dy in (-0.03, 0.03):
            n = 16 if low else 36
            a = np.linspace(0, TAU, n, endpoint=False)
            p = 0.36
            loop = np.stack([np.sign(np.cos(a)) * np.abs(np.cos(a)) ** p * hx, 0 * a + y + dy, np.sign(np.sin(a)) * np.abs(np.sin(a)) ** p * hz], -1)
            m.tube("canvas", loop * [0.995, 1, 0.995], 0.007, 5, np.stack([np.cos(a), 0 * a, np.sin(a)], -1), tint, closed=True, arc=PI)
    # The tied ears of the sacks.
    for sx, sz, y in ((1, 1, 0.13), (-1, 1, 0.35), (1, -1, 0.35)):
        m.lathe("canvas", (sx * 0.222, y, sz * 0.222), [(-0.04, 0.01), (0, 0.045), (0.05, 0.018), (0.06, 0.012), (0.085, 0.026), (0.088, 0)], 9, 1, 0xE6DAC0, 70)
    return m


def crate(low):
    """A slatted box with a flat, solid lid."""
    m = kit.Mesh(low)
    r = 0.28
    for sx in (-1, 1):
        for sz in (-1, 1):
            m.box("oak", (sx * (r - 0.0315), 0.195, sz * (r - 0.0315)), (0.045, 0.39, 0.045), 0.004, 1, 0x9A6E3C)
    tints = (0xC79458, 0xB9854A, 0xD0A066)
    for i in range(3):
        y = 0.066 + i * 0.128
        for s in (-1, 1):
            m.box("oak", (s * (r - 0.0045), y, 0), (0.013, 0.108, 0.552), 0.003, 2, tints[(i + s) % 3])
            m.box("oak", (0, y, s * (r - 0.0045)), (0.535, 0.108, 0.013), 0.003, 0, tints[(i + s + 1) % 3])
    for k in range(4):
        with m.at(yaw=k * PI / 2):
            with m.at((0, 0, r - 0.014)):
                flat(m, "oak", -r + 0.03, r - 0.03, 0.005, 0.39, 0, 0, 0x3A2817)
            if not low:
                for x in (-0.247, 0.247):
                    for y in (0.066, 0.194, 0.322):
                        for dy in (-0.028, 0.028):
                            m.lathe("iron", (x, y + dy, r + 0.0018), [(0, 0.0055), (0.0018, 0.004), (0.0022, 0)], 6, 2)
    for i in range(4):
        m.box("oak", (0, 0.405, -0.21 + i * 0.14), (0.56, 0.03, 0.1375), 0.005, 0, tints[i % 3])
    if low:
        m.box("iron", (0, 0.2, r + 0.0025), (0.02, 0.02, 0.002), 0, 0)
    return m


def step_stool(low):
    """Two flat steps, 0.4 m each, closed underneath."""
    m = kit.Mesh(low)
    for y, z0, z1 in ((0.4, 0.0, 0.25), (0.8, -0.25, 0.0)):
        m.box("oak", (0, y - 0.018, (z0 + z1) / 2 + 0.003), (0.5, 0.036, z1 - z0 + 0.008), 0.007, 0, 0xD2A468)
        with m.at((0, y - 0.4, z1 - 0.01)):
            panelled(m, "paint", 0.47, 0.364, [(-0.18, 0.18, 0.05, 0.315)], CREAM, YELLOW_FIELD, 0.01)
        for s in (-1, 1):
            back = max(z0 - 0.01, -0.248)  # each side panel ends where the next begins
            w = z1 - 0.01 - back
            with m.at((s * 0.235, 0, back + w / 2), yaw=s * PI / 2):
                panelled(m, "paint", w, y - 0.036, [(-w / 2 + 0.045, w / 2 - 0.045, 0.06, y - 0.09)], CREAM, YELLOW_FIELD, 0.01)
    with m.at((0, 0, -0.248), yaw=PI):
        flat(m, "paint", -0.235, 0.235, 0, 0.764, 0, 0, CREAM)
    return m


MODELS = {"pantry-shelves": pantry_shelves, "cheese-safe": cheese_safe, "flour-sacks": flour_sacks, "crate": crate, "step-stool": step_stool}

if __name__ == "__main__":
    asked = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    for name in asked or MODELS:
        kit.export("furniture/" + name, {name: MODELS[name]}, reach=0.2)
