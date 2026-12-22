"""Furniture of the stair hall: red wood, sunset light, and the clock tower the mice climb.

    blender -b --factory-startup --python-exit-code 1 -P assets/blender/stair_hall.py -- [clock-tower ...]

Sizes and collision boxes: assets/HOUSE.md.
"""
import math
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit  # noqa: E402
from joinery import cushion, flat, knob, leg, mould, panelled, pull, rings, slab  # noqa: E402

RED, RED_PANEL, DEEP = 0x7D3B24, 0x8A4630, 0x5A2817  # mahogany: frame, field, mouldings
CLOTH, CREAM = 0x9C3A33, 0xE9DBBE
PI = math.pi


def settle(low, w=1.4):
    """A backless settle: turned legs, a deep red pad with buttons."""
    m = kit.Mesh(low)
    x, z = w / 2, 0.25
    for sx in (-1, 1):
        for sz in (-1, 1):
            leg(m, "walnut", sx * (x - 0.03), sz * (z - 0.03), 0.42, 0.06, RED, "brass")
    slab(m, "walnut", -x, x, -z, z, 0.42, 0.447, RED, 0.006)
    n = 3 if w > 1 else 2
    marks = [(-1 + (2 * i + 1) / n, 0.0) for i in range(n)]
    cushion(m, "wool", -x + 0.012, x - 0.012, -z + 0.012, z - 0.012, 0.447, 0.529, CLOTH, 0.024, 0.04,
            (20 if w > 1 else 14, 10), ("wool", CREAM), 0.0045, marks, 0.014, ("wool", CREAM), 0.003)
    return m


def piano_bench(low):
    m = kit.Mesh(low)
    for sx in (-1, 1):
        for sz in (-1, 1):
            leg(m, "walnut", sx * 0.375, sz * 0.175, 0.42, 0.05, RED, "brass")
    slab(m, "walnut", -0.4, 0.4, -0.2, 0.2, 0.42, 0.443, RED, 0.006)
    cushion(m, "wool", -0.385, 0.385, -0.185, 0.185, 0.443, 0.479, CLOTH, 0.02, 0.03, (16, 10), ("wool", CREAM), 0.004,
            [(-0.5, 0), (0, 0), (0.5, 0)], 0.009, ("wool", CREAM), 0.002)
    return m


def sideboard(low):
    """Two doors and three drawers on tall legs."""
    m = kit.Mesh(low)
    for sx in (-1, 1):
        for sz in (-1, 1):
            leg(m, "walnut", sx * 0.765, sz * 0.175, 0.42, 0.07, RED, "brass")
    y0, y1, f = 0.42, 0.82, 0.2
    w, h = 1.58, y1 - y0
    with m.at((0, y0, f)):
        doors = [(-0.75, -0.27, 0.05, h - 0.035), (0.27, 0.75, 0.05, h - 0.035)]
        ys = [0.05, 0.158, 0.266, h - 0.035]
        drawers = [(-0.225, 0.225, a + (0.006 if i else 0), b - (0.006 if i < 2 else 0)) for i, (a, b) in enumerate(zip(ys, ys[1:]))]
        panelled(m, "walnut", w, h, doors + drawers, RED, RED_PANEL, 0.011)
        for s in (-1, 1):
            knob(m, "brass", s * 0.298, 0.2, -0.004, 0.013, 0.02)
        for _, _, a, b in drawers:
            pull(m, "brass", 0, (a + b) / 2 + 0.01, -0.005, 0.1)
    for s in (-1, 1):
        with m.at((s * w / 2, y0, 0), yaw=s * PI / 2):
            panelled(m, "walnut", 2 * f, h, [(-0.14, 0.14, 0.05, h - 0.035)], RED, RED_PANEL, 0.011)
    with m.at((0, y0, -f), yaw=PI):
        flat(m, "walnut", -w / 2, w / 2, 0, h, 0, 0, RED)
    with m.at((0, y0, 0), pitch=PI / 2):
        flat(m, "walnut", -w / 2, w / 2, -f, f, 0, 0, DEEP)
    slab(m, "walnut", -0.8, 0.8, -0.21, 0.21, y1, 0.85, RED, 0.01)
    if not low:
        mould(m, "walnut", -w / 2, w / 2, -f, f, [(0, y0 - 0.001), (0.007, y0 + 0.004), (0.007, y0 + 0.014), (0, y0 + 0.022)], DEEP)
    return m


def chest(low):
    """A blanket chest: three fields, straps, a lock, and a flat lid."""
    m = kit.Mesh(low)
    x, z, y0, y1 = 0.485, 0.265, 0.07, 0.407
    for s in (-1, 1):
        with m.at((0, y0, s * z), yaw=0 if s > 0 else PI):
            f = [(-0.435 + i * 0.3, -0.165 + i * 0.3, 0.045, y1 - y0 - 0.04) for i in range(3)]
            panelled(m, "walnut", 2 * x, y1 - y0, f, RED, RED_PANEL, 0.012)
        with m.at((s * x, y0, 0), yaw=s * PI / 2):
            panelled(m, "walnut", 2 * z, y1 - y0, [(-0.2, 0.2, 0.045, y1 - y0 - 0.04)], RED, RED_PANEL, 0.012)
            pull(m, "brass", 0, 0.2, -0.004, 0.12)
    prof = [(0.013, 0.0), (0.013, 0.045), (0.009, 0.056), (0.002, 0.062), (0, y0)]
    mould(m, "walnut", -x, x, -z, z, prof, DEEP)
    slab(m, "walnut", -0.5, 0.5, -0.28, 0.28, 0.405, 0.45, RED, 0.012)
    for s in (-1, 1):
        # Straps run over the lid and down the front.
        m.box("brass", (s * 0.15, 0.4505, 0), (0.035, 0.005, 0.545), 0.0015, 2, 0xA9803F, "-y")
        m.box("brass", (s * 0.15, 0.427, 0.2815), (0.035, 0.05, 0.004), 0.001, 1, 0xA9803F, "-z")
        m.box("brass", (s * 0.15, 0.362, z + 0.002), (0.035, 0.075, 0.004), 0.001, 1, 0xA9803F, "-z")
    m.box("brass", (0, 0.355, z + 0.004), (0.07, 0.085, 0.008), 0.003, 1, None, "-z")
    m.box("brass", (0, 0.4, z + 0.013), (0.034, 0.05, 0.006), 0.002, 1, None, "-z")
    m.box("brass", (0, 0.345, z + 0.0085), (0.007, 0.024, 0.0015), 0, 1, 0x17120D, "-z")
    return m


def cat_basket(low):
    """The cat's bed: a wicker tray, 0.1 m high, with a flat quilted pad."""
    m = kit.Mesh(low)
    n = 20 if low else 40
    a = np.linspace(0, 2 * PI, n, endpoint=False)
    p = 2 / 3.6  # a rounded square
    loop = np.stack([np.sign(np.cos(a)) * np.abs(np.cos(a)) ** p, 0 * a, np.sign(np.sin(a)) * np.abs(np.sin(a)) ** p], -1)
    out = np.stack([np.cos(a), 0 * a, np.sin(a)], -1)
    for k, (y, r) in enumerate([(0.012, 0.366), (0.034, 0.374), (0.056, 0.381)]):
        m.tube("canvas", loop * r + [0, y, 0], 0.0135, 5, out, (0xB98A55, 0xA87846, 0xB98A55)[k], closed=True)
    if not low:  # a plaited rim
        for ph in (0, PI):
            t = np.linspace(0, 2 * PI, 108, endpoint=False)
            q = np.stack([np.sign(np.cos(t)) * np.abs(np.cos(t)) ** p, 0 * t, np.sign(np.sin(t)) * np.abs(np.sin(t)) ** p], -1)
            w = 18 * t + ph
            path = q * (0.383 + 0.006 * np.cos(w))[:, None] + np.stack([0 * t, 0.082 + 0.006 * np.sin(w), 0 * t], -1)
            m.tube("canvas", path, 0.009, 4, np.stack([np.cos(t), 0 * t, np.sin(t)], -1), 0xC4945C, closed=True)
    else:
        m.tube("canvas", loop * 0.383 + [0, 0.082, 0], 0.014, 6, out, 0xC4945C, closed=True)
    grid = [(i / 2, j / 2) for i in (-1, 0, 1) for j in (-1, 0, 1)]
    cushion(m, "wool", -0.35, 0.35, -0.35, 0.35, 0.03, 0.1, 0x3F7F7C, 0.02, 0.15, (10, 10), ("wool", CREAM), 0.005, grid, 0.012,
            ("wool", CREAM))
    return m


def garland_beam(low):
    """The plank from the clock to the gallery. Bright, worn oak: mice walk here."""
    m = kit.Mesh(low)
    for i, tint in enumerate((0xC79A63, 0xBB8C55, 0xCB9F69)):
        x = -0.139 + i * 0.139
        m.box("oak", (x, 0.055, 0), (0.137, 0.05, 0.9), 0.006, 2, tint)
    for z in (-0.33, 0.33):
        m.box("oak", (0, 0.015, z), (0.4, 0.03, 0.07), 0.005, 0, 0x8E6237, "+y")
    # Swags of leaves hang below the two long edges.
    r = np.random.default_rng(5)
    greens = (0x5C7A3C, 0x6E8C46, 0x4B6A35)
    for sx in (-1, 1):
        t = np.linspace(-0.44, 0.44, 7 if low else 23)
        y = 0.018 - 0.055 * np.abs(np.sin((t + 0.44) / 0.88 * 2 * PI))
        path = np.stack([np.full(len(t), sx * 0.216), y, t], -1)
        m.tube("paint", path, 0.005, 5, (sx, 0, 0), 0x4B5A2C)
        for i in range(8 if low else 44):
            s = r.uniform(-0.43, 0.43)
            yy = 0.018 - 0.055 * abs(math.sin((s + 0.44) / 0.88 * 2 * PI))
            L, W, yaw, drop = r.uniform(0.045, 0.07), r.uniform(0.014, 0.019), r.uniform(0, 2 * PI), r.uniform(0.5, 1.2)
            tint = greens[i % 3]
            side = 1 if i % 2 else -1
            leaf = np.array([[0, 0, 0], [L * 0.45, 0.004, W], [L, 0, 0], [L * 0.45, 0.004, -W]])
            with m.at((sx * 0.216, yy, s), yaw=yaw, roll=-drop):
                m.add("paint", leaf, [(0, 1, 2, 3)], leaf[:, [0, 2]], (0, 1, 0), tint)
                m.add("paint", leaf, [(0, 1, 2, 3)], leaf[:, [0, 2]], (0, -1, 0), tint)
        for s in (-0.22, 0.22):
            m.lathe("paint", (sx * 0.216, -0.062, s), [(0, 0), (0.002, 0.009), (0.013, 0.0145), (0.024, 0.009), (0.027, 0)], 9, 1, 0xB23A2E, 80)
    return m


def piano(low):
    """An upright piano; the space under the keyboard stays open."""
    m = kit.Mesh(low)
    x, b, f = 0.69, -0.3, 0.012
    top = 1.11
    # Body: sides, back, lower and upper front.
    for s in (-1, 1):
        with m.at((s * x, 0, (b + f) / 2), yaw=s * PI / 2):
            panelled(m, "walnut", f - b, top, [(-0.1, 0.1, 0.1, 0.52), (-0.1, 0.1, 0.62, 1.03)], RED, RED_PANEL, 0.01)
    with m.at((0, 0, b), yaw=PI):
        flat(m, "walnut", -x, x, 0, top, 0, 0, DEEP)
    with m.at((0, 0, f)):
        panelled(m, "walnut", 2 * x, 0.556, [(-0.62, 0.62, 0.09, 0.5)], RED, RED_PANEL, 0.012)
    with m.at((0, 0, f)):  # behind the keys
        flat(m, "walnut", -x, x, 0.64, 0.695, 0, 0, DEEP)
    with m.at((0, 0.695, f)):
        panelled(m, "walnut", 2 * x, top - 0.695, [(-0.63, -0.27, 0.12, 0.36), (-0.22, 0.22, 0.12, 0.36), (0.27, 0.63, 0.12, 0.36)], RED,
                 RED_PANEL, 0.012)
        # The fallboard leans on the front, with the maker's plate: a little brass moon.
        flat(m, "walnut", -0.6, 0.6, 0.012, 0.098, 0.005, 0, DEEP)
        m.lathe("brass", (0, 0.056, 0.005), [(0, 0.02), (0.002, 0.018), (0.002, 0)], 16, 2)
        m.lathe("walnut", (0.008, 0.061, 0.0065), [(0, 0.0155), (0.0012, 0.0145), (0.0012, 0)], 14, 2, DEEP)
        for s in (-1, 1):  # candle plates
            m.lathe("brass", (s * 0.245, 0.24, 0), [(0, 0.022), (0.004, 0.019), (0.006, 0.008), (0.008, 0)], 12, 2)
    # Lid and plinth.
    slab(m, "walnut", -0.7, 0.7, -0.3, 0.024, top, 1.15, RED, 0.012)
    mould(m, "walnut", -x, x, b, f, [(0.009, 0), (0.009, 0.05), (0.005, 0.06), (0, 0.066)], DEEP, "+x-x+z")
    # Key bed on two turned legs.
    m.box("walnut", (0, 0.602, 0.155), (1.396, 0.094, 0.286), 0.006, 0, RED, "-z")
    for s in (-1, 1):
        m.box("walnut", (s * 0.647, 0.6755, 0.155), (0.1, 0.053, 0.286), 0.008, 2, RED, "-y-z")
        with m.at((s * 0.65, 0, 0.26)):
            leg(m, "walnut", 0, 0, 0.558, 0.078, RED, "brass")
    m.box("walnut", (0, 0.661, 0.277), (1.194, 0.026, 0.026), 0.004, 0, DEEP, "-y-x+x")
    n = 34
    w = 1.194 / n
    if low:
        with m.at((0, 0.69, 0), pitch=-PI / 2):
            flat(m, "paint", -0.597, 0.597, -0.264, -0.02, 0, 0, CREAM)
        with m.at((0, 0, 0.264)):
            flat(m, "paint", -0.597, 0.597, 0.66, 0.69, 0, 0, CREAM)
    else:
        for i in range(n):
            m.box("paint", (-0.597 + (i + 0.5) * w, 0.672, 0.142), (w - 0.0022, 0.036, 0.244), 0, 2, 0xF0E6D0 if i % 5 else 0xE9DCC0, "-y-z")
        with m.at((0, 0.66, 0), pitch=-PI / 2):  # dark between the keys
            flat(m, "paint", -0.597, 0.597, -0.262, -0.02, 0, 0, 0x2A211B)
    for i in range(n - 1):
        if i % 7 in (0, 1, 3, 4, 5):
            m.box("paint", (-0.597 + (i + 1) * w, 0.697, 0.098), (0.017, 0.018, 0.152), 0.003, 2, 0x1D1A1A, "-y-z")
    for k in (-1, 1):  # pedals lie flat against the plinth
        m.box("brass", (k * 0.05, 0.035, f + 0.0105), (0.045, 0.02, 0.01), 0.003, 0, None, "-z")
    return m


def digit_ring(m, cy, z, r, key, tint):
    """Twelve plain marks: long ones at the quarters."""
    for i in range(12):
        a = i * PI / 6
        L, w = (0.085, 0.026) if i % 3 == 0 else (0.055, 0.014)
        rr = r - L / 2
        with m.at((math.sin(a) * rr, cy + math.cos(a) * rr, z), roll=-a):
            flat(m, key, -w / 2, w / 2, -L / 2, L / 2, 0, 1, tint)


def gear(m, x, y, z, r, teeth, tint, hub=0.25):
    """A flat gear with a rim, spokes and teeth, 8 mm thick, facing +z."""
    d = 0.008
    if m.low:
        m.lathe("brass", (x, y, z), [(0, r), (d, r), (d, r * 0.72)], 14, 2, tint)
        return
    n = teeth * 4
    a = np.arange(n) / n * 2 * PI
    rr = np.where(np.arange(n) % 4 < 2, r, r * 0.88)
    edge = np.stack([np.cos(a) * rr, np.sin(a) * rr], -1)
    inner = np.stack([np.cos(a), np.sin(a)], -1) * r * 0.70
    P = np.concatenate([np.c_[edge, np.full(n, d)], np.c_[inner, np.full(n, d)]]) + [x, y, z]
    i = np.arange(n)
    j = (i + 1) % n
    m.add("brass", P, np.stack([i, j, j + n, i + n], 1), P[:, :2], (0, 0, 1), tint, (0, 0, 1))
    for k in range(n):  # the toothed edge
        q = np.array([[*edge[k], d], [*edge[(k + 1) % n], d], [*edge[(k + 1) % n], 0], [*edge[k], 0]]) + [x, y, z]
        o = [*(edge[k] + edge[(k + 1) % n]), 0]
        m.add("brass", q, [(0, 1, 2, 3)], q[:, :2], o, tint)
    for k in range(5):
        with m.at((x, y, z), roll=k * 2 * PI / 5 + 0.3):
            m.box("brass", (r * 0.42, 0, d / 2 - 0.0005), (r * 0.62, r * 0.13, d - 0.002), 0, 0, tint, "-z-x+x")
    m.lathe("brass", (x, y, z), [(0, r * hub), (d + 0.0015, r * hub * 0.92), (d + 0.0015, 0)], 12, 2, 0xB98B3F)


def clock_tower(low):
    """The mice's own staircase: a case clock 4.45 m high, hollow, open to +z, with six ledges."""
    m = kit.Mesh(low)
    W, D, T = 0.6, 0.5, 0.05
    inside, light = 0xB07A48, 0xD2AB76
    top = 4.3

    def wall(s, gap):
        """A side wall with a mouse door of height `gap` between z -0.2 and 0.25."""
        o = s * (W - 0.004)
        with m.at((o, 0, 0), yaw=s * PI / 2):
            # Seen from outside; local x runs along -z on the right wall and along +z on the left one.
            a, b = (-0.25, 0.2) if s > 0 else (-0.2, 0.25)
            for x0, x1 in ((-D, a), (b, D)):
                flat(m, "oak", x0, x1, 0, gap, 0, 1, RED)
            rows = [(gap + 0.12, 1.7), (1.82, 2.86), (2.98, 4.18)]
            with m.at((0, gap, 0)):
                panelled(m, "oak", 2 * D, top - gap, [(-0.36, 0.36, p - gap, q - gap) for p, q in rows], RED, RED_PANEL, 0.014, lip=0.012)
            # Reveal of the door, and a bright brass frame: mice are welcome here.
            for x, n in ((a, 1), (b, -1)):
                with m.at((x, 0, -T + 0.004), yaw=n * PI / 2):
                    q = (-(T - 0.004), 0) if n > 0 else (0, T - 0.004)
                    flat(m, "oak", *q, 0, gap, 0, 1, light)
            with m.at((0, gap, -T + 0.004), pitch=PI / 2):
                flat(m, "oak", a, b, 0, T - 0.004, 0, 0, light)
            fr, d = 0.028, 0.012
            for x in (a - fr / 2, b + fr / 2):
                m.box("brass", (x, gap / 2, d / 2), (fr, gap, d), 0.003, 1, None, "-z-y+y")
            m.box("brass", ((a + b) / 2, gap + fr / 2, d / 2), (b - a + 2 * fr, fr, d), 0.003, 0, None, "-z")
        # Inside.
        with m.at((s * (W - T), 0, 0), yaw=-s * PI / 2):
            a, b = (-0.2, 0.25) if s > 0 else (-0.25, 0.2)
            for x0, x1 in ((-D, a), (b, D)):
                flat(m, "oak", x0, x1, 0, gap, 0, 1, inside)
            flat(m, "oak", -D, D, gap, top, 0, 1, inside)
        # The edge towards the hall.
        with m.at((s * (W - T / 2), 0, D)):
            flat(m, "oak", -T / 2 + (0.0 if s > 0 else 0.004), T / 2 - (0.004 if s > 0 else 0.0), 0, top, 0, 1, DEEP)
        with m.at((s * (W - T / 2), 0, -D), yaw=PI):
            flat(m, "oak", -T / 2 + (0.004 if s > 0 else 0.0), T / 2 - (0.0 if s > 0 else 0.004), 0, top, 0, 1, RED)

    wall(-1, 0.42)
    wall(1, 0.95)
    # The dial side, with the way out at the top left. Local x is -x.
    I = W - T
    with m.at((0, 0, -D), yaw=PI):
        panelled(m, "oak", 2 * I, 2.88, [(-0.43, 0.43, 0.16, 1.36), (-0.43, 0.43, 1.5, 2.74)], RED, RED_PANEL, 0.014, lip=0.012)
        flat(m, "oak", -I, 0.05, 2.88, 3.3, 0, 0, RED)
        flat(m, "oak", -I, I, 3.3, top, 0, 0, RED_PANEL)
        # Reveal and brass frame of the way out.
        with m.at((0.05, 0, -T), yaw=PI / 2):
            flat(m, "oak", -T, 0, 2.88, 3.3, 0, 1, light)
        with m.at((0, 3.3, -T), pitch=PI / 2):
            flat(m, "oak", 0.05, I, 0, T, 0, 0, light)
        with m.at((0, 2.88, 0), pitch=-PI / 2):
            flat(m, "oak", 0.05, I, 0, T, 0, 0, light)
        m.box("brass", (0.036, 3.09, 0.0045), (0.028, 0.42, 0.009), 0.003, 1, None, "-z-y+y")
        m.box("brass", (0.286, 3.314, 0.0045), (0.528, 0.028, 0.009), 0.003, 0, None, "-z")
        # The dial.
        c, r = 3.8, 0.41
        m.lathe("brass", (0, c, 0), [(0, r + 0.045), (0.006, r + 0.042), (0.0095, r + 0.024), (0.006, r + 0.006), (0.0035, r)], 48, 2)
        m.lathe("paint", (0, c, 0), [(0.0035, r), (0.0035, r * 0.6), (0.0035, 0.1), (0.0035, 0)], 48, 2, 0xF1E8D2)
        digit_ring(m, c, 0.0046, r - 0.03, "paint", 0x2B2320)
        if not low:
            for q in range(60):
                a = q * PI / 30
                if q % 5:
                    with m.at((math.sin(a) * (r - 0.016), c + math.cos(a) * (r - 0.016), 0.0046), roll=-a):
                        flat(m, "paint", -0.002, 0.002, -0.007, 0.007, 0, 1, 0x2B2320)
        # Ten past ten; the counterweights are a cheese and a paw.
        for ang, L, w, z in ((-0.98, 0.21, 0.017, 0.0058), (1.05, 0.31, 0.012, 0.0072)):
            with m.at((0, c, z), roll=-ang):
                tip = np.array([[-w, -0.05, 0], [w, -0.05, 0], [w * 1.25, L * 0.72, 0], [0, L, 0], [-w * 1.25, L * 0.72, 0]])
                m.add("paint", tip, [(0, 1, 2), (0, 2, 4), (4, 2, 3)], tip[:, [1, 0]], (0, 0, 1), 0x2B2320, (0, 0, 1))
        m.lathe("brass", (0, c, 0.004), [(0.003, 0.03), (0.0055, 0.026), (0.0055, 0)], 16, 2)
    # Inside of the dial side: gears, flat on the wall.
    with m.at((0, 0, -D + T)):
        flat(m, "oak", -I, I, 0, 2.88, 0, 1, inside)
        flat(m, "oak", -0.05, I, 2.88, 3.3, 0, 1, inside)
        flat(m, "oak", -I, I, 3.3, top, 0, 1, inside)
        gear(m, -0.13, 3.83, 0.0003, 0.25, 22, 0xC9993F)
        gear(m, 0.225, 3.60, 0.0003, 0.155, 14, 0xB07F37)
        gear(m, 0.27, 4.0, 0.0003, 0.185, 16, 0xD0A24C)
        gear(m, 0.37, 3.27, 0.0003, 0.12, 11, 0xC08A44)
        # The pendulum is inlaid in the back wall and points the way up.
        m.box("brass", (0, 2.1, 0.003), (0.022, 1.9, 0.006), 0.0015, 1, 0xB98B3F, "-z")
        m.lathe("brass", (0, 1.12, 0), [(0, 0.12), (0.005, 0.117), (0.009, 0.09), (0.0095, 0)], 24, 2)
    # Ledges: bright worn boards with a red runner, a lip of brass.
    for i in range(6):
        y = 0.48 * (i + 1)
        s = 1 if i % 2 == 0 else -1
        x0, x1 = (0.05, I) if s > 0 else (-I, -0.05)
        slab(m, "oak", x0, x1, -D + T, D - 0.002, y - 0.04, y, light, 0.006, True, ("+z-x" if s > 0 else "+z+x") + ("+x" if i == 0 else ""))  # the first shows in the mouse door
        m.box("wool", ((x0 + x1) / 2, y + 0.0015, 0.025), (0.3, 0.005, 0.86), 0.002, 2, CLOTH, "-y")
    # Crown and base.
    slab(m, "oak", -W, W, -D, D, top + 0.05, 4.45, RED, 0.03, False)
    mould(m, "oak", -W, W, -D, D, [(-0.004, top), (0.006, top + 0.012), (0.008, top + 0.032), (0.0, top + 0.05)], DEEP)
    with m.at((0, top, 0), pitch=PI / 2):
        flat(m, "oak", -W + 0.004, W - 0.004, -D, D, 0, 0, inside)
    return m


MODELS = {
    "settle": settle, "settle-short": lambda low: settle(low, 0.8), "piano-bench": piano_bench, "sideboard": sideboard, "chest": chest,
    "cat-basket": cat_basket, "garland-beam": garland_beam, "piano": piano, "clock-tower": clock_tower,
}

if __name__ == "__main__":
    asked = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    for name in asked or MODELS:
        kit.export("furniture/" + name, {name: MODELS[name]}, reach=0.2, ground=name != "garland-beam")
