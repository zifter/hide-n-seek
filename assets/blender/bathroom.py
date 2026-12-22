"""Furniture of the bathroom: cold white and pale blue.

    blender -b --factory-startup --python-exit-code 1 -P assets/blender/bathroom.py -- [bath ...]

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
WHITE, ICE, PALE, SEA, OAK = 0xF2F5F4, 0xBFD6E0, 0xDCE8EC, 0x7FA8BC, 0xB98F5E


def loft(m, key, rows, hx, hz, power, n, up, tint=None, inward=False, centre=(0, 0)):
    """Rounded rectangles stacked: rows [(inset, y), ...]; power 1 is an ellipse, small powers are square."""
    n = n // 4 if m.low else n
    # More points at the corners, where the outline turns.
    a = np.linspace(0, TAU, n + 1) + PI / n
    c, s = np.cos(a), np.sin(a)
    P = []
    for i, y, *own in rows:  # a row may have its own power
        q = (own or [power])[0]
        P.append(np.stack([centre[0] + np.sign(c) * np.abs(c) ** q * (hx - i), np.full(n + 1, y), centre[1] + np.sign(s) * np.abs(s) ** q * (hz - i)], -1))
    P = np.stack(P)
    g = np.stack([np.sign(c) * np.abs(c) ** (2 - power) / hx, 0 * c, np.sign(s) * np.abs(s) ** (2 - power) / hz], -1)
    g = g / np.linalg.norm(g, axis=1, keepdims=True) * (-1 if inward else 1)
    N = []
    for k in range(len(rows)):
        i0, y0 = rows[max(k - 1, 0)][:2]
        i1, y1 = rows[min(k + 1, len(rows) - 1)][:2]
        d = np.hypot(i1 - i0, y1 - y0) or 1
        # Outward for a rising wall: the side vector weighted by the climb, up by how far it leans in.
        N.append(g * abs(y1 - y0) / d + np.array([0, up * abs(i1 - i0) / d, 0]))
    m.grid(key, P, np.stack(N), None, tint, np.stack(N))


def disc(m, key, y, hx, hz, power, n, up, tint=None):
    n = n // 4 if m.low else n
    a = np.linspace(0, TAU, n, endpoint=False) + PI / n
    c, s = np.cos(a), np.sin(a)
    P = np.stack([np.sign(c) * np.abs(c) ** power * hx, np.full(n, y), np.sign(s) * np.abs(s) ** power * hz], -1)
    P = np.concatenate([P, [[0, y, 0]]])
    k = np.arange(n)
    m.add(key, P, np.stack([k, (k + 1) % n, np.full(n, n)], 1), P[:, [0, 2]], (0, up, 0), tint, (0, up, 0))


def bath(low):
    """The landmark: a white tub on a pale blue skirt; empty inside, with a rolled rim."""
    m = kit.Mesh(low)
    X, Z, p, n = 0.905, 0.425, 0.26, 88
    loft(m, "enamel", [(0.012, 0), (0.012, 0.05)], X, Z, p, n, 1, SEA)
    loft(m, "enamel", [(0.012, 0.05), (0.03, 0.062), (0.034, 0.08), (0.032, 0.2), (0.026, 0.36), (0.02, 0.45), (0.012, 0.485)], X, Z, p, n, 0.4, ICE)
    loft(m, "enamel", [(0.012, 0.485), (0.004, 0.50), (0.0, 0.52), (0.004, 0.541), (0.016, 0.551), (0.04, 0.553, 0.18), (0.062, 0.55, 0.13), (0.074, 0.54, 0.1)], X, Z, p, n, 1, WHITE)
    loft(m, "enamel", [(0.074, 0.54), (0.083, 0.50), (0.087, 0.32), (0.09, 0.16), (0.096, 0.136), (0.125, 0.124), (0.2, 0.121)], X, Z, 0.1, n, 0.8, WHITE, True)
    disc(m, "enamel", 0.121, X - 0.2, Z - 0.2, 0.1, n, 1, WHITE)
    m.lathe("brass", (0.55, 0.121, 0), [(0, 0.034), (0.003, 0.031), (0.003, 0.012), (0.0015, 0)], 20, 1)
    # Brass claws in relief and a band of drops.
    for sx in (-1, 1):
        for s in (-1, 1):
            with m.at((sx * 0.62, 0, s * 0.408), yaw=0 if s > 0 else PI):
                for dx in (-0.034, 0, 0.034):
                    m.lathe("brass", (dx, 0.0, 0.0), [(0, 0.017), (0.02, 0.021), (0.045, 0.019), (0.11, 0.008), (0.14, 0)], 9, 1, squash=(0.6, 1))
    return m


def step_low(low):
    m = kit.Mesh(low)
    m.box("oak", (0, 0.262, 0), (0.5, 0.036, 0.36), 0.009, 0, OAK)
    x, z = 0.232, 0.163
    for s in (-1, 1):
        with m.at((0, 0, s * z), yaw=0 if s > 0 else PI):
            panelled(m, "paint", 2 * x, 0.246, [(-0.19, 0.19, 0.045, 0.205)], WHITE, ICE, 0.01)
        with m.at((s * x, 0, 0), yaw=s * PI / 2):
            panelled(m, "paint", 2 * z, 0.246, [(-0.12, 0.12, 0.045, 0.205)], WHITE, ICE, 0.01)
    for i in range(3):  # grooves against slipping
        with m.at((0, 0.2803, -0.07 + i * 0.07), pitch=-PI / 2):
            flat(m, "oak", -0.2, 0.2, -0.006, 0.006, 0, 0, 0x7E5A34)
    return m


def washstand(low):
    """A cabinet on four legs with a shallow basin; one hides underneath."""
    m = kit.Mesh(low)
    x, z, y0, y1 = 0.485, 0.236, 0.42, 0.762
    for sx in (-1, 1):
        for sz in (-1, 1):
            m.box("paint", (sx * 0.465, 0.2125, sz * 0.215), (0.066, 0.425, 0.066), 0.007, 1, WHITE)
            m.box("brass", (sx * 0.465, 0.024, sz * 0.215), (0.0695, 0.048, 0.0695), 0.003, 1, None, "-y")
    with m.at((0, y0, z)):
        h = y1 - y0
        panelled(m, "paint", 2 * x, h, [(-0.45, -0.17, 0.045, h - 0.04), (-0.14, 0.14, 0.045, 0.16), (-0.14, 0.14, 0.18, h - 0.04), (0.17, 0.45, 0.045, h - 0.04)], WHITE, ICE, 0.011)
        for a, b in ((-0.195, 0.17), (0.195, 0.17), (0, 0.1025), (0, 0.241)):
            knob(m, "brass", a, b, -0.004 if abs(a) < 0.1 else 0.0, 0.012, 0.014 if abs(a) < 0.1 else 0.01)
    for s in (-1, 1):
        with m.at((s * x, y0, 0), yaw=s * PI / 2):
            panelled(m, "paint", 2 * z, h, [(-0.19, 0.19, 0.045, h - 0.04)], WHITE, ICE, 0.011)
    with m.at((0, y0, -z), yaw=PI):
        flat(m, "paint", -x, x, 0, h, 0, 0, WHITE)
    with m.at((0, y0 + 0.0015, 0), pitch=PI / 2):
        flat(m, "paint", -x, x, -z, z, 0, 0, SEA)
    # The top is a stone-white plate; the basin is a rim in relief with a shaded bowl.
    slab(m, "enamel", -0.5, 0.5, -0.25, 0.25, y1, 0.792, WHITE, 0.01)
    k = 40
    m.lathe("enamel", (0, 0.7922, 0.02), [(0, 0.196), (0.006, 0.19), (0.0085, 0.18), (0.0065, 0.17), (0.0022, 0.158)], k, 1, WHITE, 80, squash=(1, 1))
    m.lathe("enamel", (0, 0.7922, 0.02), [(0.0022, 0.158), (0.0016, 0.10), (0.0012, 0.03)], k, 1, SEA, 80)
    m.lathe("brass", (0, 0.7922, 0.02), [(0.0012, 0.03), (0.004, 0.027), (0.004, 0.01), (0.002, 0)], 16, 1)
    for s in (-1, 1):
        m.lathe("brass", (s * 0.05, 0.792, -0.205), [(0, 0.022), (0.006, 0.02), (0.0085, 0.012), (0.0085, 0)], 14, 1)
    return m


def hamper(low):
    """A wicker basket with a flat lid."""
    m = kit.Mesh(low)
    n = 24 if low else 44
    a = np.linspace(0, TAU, n, endpoint=False) + PI / n
    p = 0.42
    loop = np.stack([np.sign(np.cos(a)) * np.abs(np.cos(a)) ** p, 0 * a, np.sign(np.sin(a)) * np.abs(np.sin(a)) ** p], -1)
    out = np.stack([np.cos(a), 0 * a, np.sin(a)], -1)
    rows = 6 if low else 14
    h = 0.52 / rows
    for i in range(rows):
        y = (i + 0.5) * h
        r = 0.262 + 0.007 * i / rows
        w = 0.0025 * np.where((np.arange(n) // 2 + i) % 2, 1, -1)[:, None] * (0 if low else 1)
        m.tube("canvas", loop * (r + w) + [0, y, 0], h * 0.56, 4, out, SEA if i in (rows - 4, rows - 3) else (0xD9BC8A, 0xCDAE7A)[i % 2], closed=True, arc=PI, flat=0.45)
    P = np.stack([loop * r + [0, y, 0] for r, y in ((0.252, 0.0), (0.258, 0.53))])
    P = np.concatenate([P, P[:, :1]], 1)
    m.grid("canvas", P, np.concatenate([out, out[:1]])[None], None, 0x8C6C42)
    loft(m, "canvas", [(0.0, 0.528), (0.0, 0.575), (0.004, 0.588), (0.016, 0.597)], 0.283, 0.283, p, 48, 1, 0xD9BC8A)
    disc(m, "canvas", 0.597, 0.267, 0.267, p, 48, 1, 0xE0C596)
    disc(m, "canvas", 0.528, 0.283, 0.283, p, 48, -1, 0x8C6C42)
    loft(m, "linen", [(-0.0035, 0.538), (-0.0035, 0.562)], 0.283, 0.283, p, 48, 1, SEA)
    return m


def towel_rack(low):
    """A stand with one long towel, free below 0.45 m; nobody sees through it."""
    m = kit.Mesh(low)
    for s in (-1, 1):
        m.box("paint", (s * 0.575, 0.905, 0), (0.046, 1.81, 0.056), 0.006, 1, WHITE)
        m.lathe("brass", (s * 0.575, 1.81, 0), [(0, 0.016), (0.006, 0.012), (0.01, 0.018), (0.024, 0.024), (0.036, 0.016), (0.041, 0)], 12, 1)
        m.box("brass", (s * 0.575, 0.03, 0), (0.05, 0.05, 0.06), 0.003, 1, None, "-y")
    n = 14 if low else 56
    x = np.linspace(-0.545, 0.545, n + 1)
    fold = lambda x, y: (0.004 * np.sin(x * 21 + 1.2) + 0.0025 * np.sin(x * 47 + y * 3)) * np.clip((1.76 - y) / 0.5, 0, 1)
    bands = [(0.45, 0.50, PALE), (0.50, 0.53, SEA), (0.53, 0.56, PALE), (0.56, 0.64, SEA), (0.64, 0.67, PALE), (0.67, 0.70, SEA), (0.70, 1.2, PALE), (1.2, 1.74, PALE)]
    for s in (-1, 1):
        for y0, y1, t in bands:
            X, Y = np.meshgrid(x, np.linspace(y0, y1, 2))
            m.grid("linen", np.stack([X, Y, s * 0.011 + fold(X, Y)], -1), (0, 0, s), np.stack([X, Y], -1), t)
    # Over the rail, round the sides and the hem.
    b = np.linspace(0, PI, 4 if low else 8)
    Y, X = np.meshgrid(b, x[[0, -1]])
    f = fold(X, 1.74)
    m.grid("linen", np.stack([X, 1.74 + 0.011 * np.sin(Y), 0.011 * np.cos(Y) + f], -1), np.stack([0 * X, np.sin(Y), np.cos(Y)], -1), None, PALE)
    X, S = np.meshgrid(x, [-1, 1])
    m.grid("linen", np.stack([X, 0 * X + 0.45, S * 0.011 + fold(X, 0.45)], -1), (0, -1, 0), None, PALE)
    y = np.array([v[0] for v in bands] + [1.74])
    for s in (-1, 1):
        Y, S = np.meshgrid(y, [-1, 1])
        m.grid("linen", np.stack([0 * Y + s * 0.545, Y, S * 0.011 + fold(s * 0.545, Y)], -1), (s, 0, 0), None, PALE)
    for s in (-1, 1):
        m.tube("brass", [(s * 0.545, 1.74, 0), (s * 0.553, 1.74, 0)], 0.009, 8, (0, 1, 0))
    return m


def wc(low):
    m = kit.Mesh(low)
    p, n = 0.45, 44
    loft(m, "enamel", [(0.012, 0), (0.012, 0.03), (0.024, 0.045), (0.034, 0.10), (0.03, 0.2), (0.012, 0.32), (0.002, 0.365), (0.0, 0.385), (0.004, 0.395)], 0.2, 0.3, p, n, 0.3, WHITE)
    loft(m, "oak", [(0.002, 0.395), (0.0, 0.40), (0.0, 0.412), (0.008, 0.42)], 0.2, 0.3, p, n, 1, OAK)
    disc(m, "oak", 0.42, 0.192, 0.292, p, n, 1, OAK)
    m.box("enamel", (0, 0.612, -0.2), (0.38, 0.40, 0.18), 0.018, 0, WHITE, "-y")
    m.box("enamel", (0, 0.831, -0.2), (0.4, 0.038, 0.2), 0.012, 0, WHITE)
    m.lathe("brass", (0.12, 0.74, -0.11), [(0, 0.018), (0.006, 0.015), (0.009, 0)], 12, 2)
    for s in (-1, 1):
        m.lathe("brass", (s * 0.075, 0.42, -0.082), [(0, 0.014), (0.006, 0.013), (0.008, 0)], 10, 1)
    return m


MODELS = {"bath": bath, "step-low": step_low, "washstand": washstand, "hamper": hamper, "towel-rack": towel_rack, "wc": wc}

if __name__ == "__main__":
    asked = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    for name in asked or MODELS:
        kit.export("furniture/" + name, {name: MODELS[name]}, reach=0.2)
