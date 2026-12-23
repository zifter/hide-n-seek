"""The bathroom just after a bath (house/life-bathroom).

    blender -b --factory-startup --python-exit-code 1 -P assets/blender/life_bathroom.py

Somebody climbed out of the tub: wet feet lead over the mat to the door, small paws beside them, and a finger has
drawn a face on the steamy mirror. Over the tub hangs a shower with its ring of striped curtain; a whale of tiles
swims along the wall.
"""
import math
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import Mesh  # noqa: E402
from life import PI, TAU, WOOD, cloth, export, frame, picture, wall  # noqa: E402
from prints import Sheet, shade, whale  # noqa: E402

CORAL, CREAM, SEA, NAVY, TEAL, YELLOW, WHITE, WET = 0xE0705A, 0xF7EEDC, 0x5E9DB8, 0x2F4F78, 0x2F8580, 0xE8B23C, 0xF6F8F6, 0x7FA3AE
SOUTH, NORTH, WEST, EAST = 0.0, 5.95, 0.05, 5.0

sheet = Sheet(1024, 256, 0xDCE9EC)


def pages():
    s, P = sheet, {}
    # A whale and its company, on tiles.
    p = P["whale"] = s.page(0, 0, 560, 224, 0xCFE6EC)
    for k in range(8):
        p.rect(0, k * 14, 560, k * 14 + 14, shade(0x63AFC6, 0.80 + 0.045 * k))
    for x in range(-20, 580, 40):
        p.blob([(x, 112), (x + 20, 126), (x + 40, 112), (x + 20, 104)], 0x63AFC6), p.blob([(x + 6, 111), (x + 20, 119), (x + 34, 111), (x + 20, 107)], 0xF4FAFA, 0.8)
    whale(p, 250, 88, 52, 0x2F5F8A)
    p.disc(480, 184, 20, None, YELLOW)
    p.poly([(438, 116), (510, 116), (496, 100), (452, 100)], CORAL), p.poly([(474, 118), (474, 172), (506, 122)], CREAM), p.line([(472, 114), (472, 176)], 3, 0x7A4A2C)
    for x, y, d, c in ((60, 40, 1, CORAL), (100, 70, 1, YELLOW), (400, 36, -1, CORAL), (450, 62, -1, 0xF4FAFA), (520, 34, -1, YELLOW)):
        p.disc(x, y, 14, 8, c), p.poly([(x - d * 11, y), (x - d * 24, y + 9), (x - d * 24, y - 9)], c), p.disc(x + d * 7, y + 2, 2, None, 0x22303C)
    for x, h in ((24, 40), (150, 28), (352, 34), (546, 44)):
        for j in (-1, 0, 1):
            p.line([(x + j * 7, 0), (x + j * 9 + 5, h * 0.5), (x + j * 11 - 2, h - abs(j) * 8)], 4, 0x3E8A6A)
    for i in range(6):
        p.disc(70 + i * 9, 88 + i * 5, 2 + i % 3, None, 0xF4FAFA, 0.8)
    p.brush(0.03, 6, 2)
    for x in range(0, 561, 56):
        p.line([(x, 0), (x, 224)], 2.2, 0xEEF4F2, 1, False)
    for y in range(0, 225, 56):
        p.line([(0, y), (560, y)], 2.2, 0xEEF4F2, 1, False)
    # The mirror: steam, and what a finger drew.
    p = P["mirror"] = s.page(562, 0, 150, 200, 0xC9DDE4)
    p.brush(0.05, 18, 1.5)
    p.rect(0, 0, 150, 34, 0xAFC9D3, 0.6)
    clear = 0x7FA6B8
    p.disc(75, 96, 42, 38, clear), p.disc(75, 96, 35, 31, 0xC4D9E1), p.disc(34, 140, 21, None, clear), p.disc(34, 140, 14, None, 0xC4D9E1), p.disc(116, 140, 21, None, clear), p.disc(116, 140, 14, None, 0xC4D9E1)
    p.disc(61, 104, 5, None, clear), p.disc(89, 104, 5, None, clear), p.line([(56, 82), (75, 72), (94, 82)], 6, clear)
    for x, y in ((48, 60), (75, 66), (103, 58), (34, 118)):  # it runs
        p.line([(x, y), (x + 1, y - p.rng.uniform(16, 36))], 3, clear, 0.8)
    p.poly([(118, 0), (150, 0), (150, 60)], 0xFFFFFF, 0.25)
    # The rules of the house, and a sea horse.
    p = P["rules"] = s.page(714, 0, 116, 160, 0xFBF6EA)
    p.rect(6, 6, 110, 154, 0xEAF3F4), p.text(22, 130, 13, "WASH", CORAL, 2.6)
    for i, y in enumerate((106, 72, 38)):
        p.rect(14, y - 11, 32, y + 13, WHITE), p.line([(17, y), (22, y - 6), (31, y + 11)], 3.6, TEAL)
        if i == 0:
            p.disc(62, y, 14, 9, 0x9C8B80), p.disc(76, y + 6, 7, None, 0x9C8B80), p.disc(73, y + 13, 5, None, 0xC9A79A), p.line([(48, y), (40, y + 8)], 2, 0xC47C70)
        elif i == 1:
            p.disc(56, y, 6, 12, 0xF0C0A0), p.disc(78, y, 6, 12, 0xF0C0A0)
        else:
            p.line([(46, y - 4), (90, y + 6)], 5, SEA), p.rect(80, y + 6, 94, y + 13, WHITE)
        p.line([(42, y - 15), (100, y - 15)], 1, 0x9DB4BC, 1, False)
    p = P["horse"] = s.page(832, 0, 116, 160, 0xF6D9CC)
    p.brush(0.05)
    p.line([(62, 122), (76, 100), (58, 78), (66, 52), (52, 32), (40, 40), (48, 48)], 15, CORAL), p.disc(58, 126, 17, 13, CORAL), p.line([(46, 122), (28, 114)], 8, CORAL), p.disc(54, 130, 2.6, None, 0x22303C)
    p.poly([(74, 92), (92, 100), (88, 78)], YELLOW), p.line([(60, 140), (70, 148), (72, 136)], 4, CORAL)
    for x, y in ((24, 60), (30, 76), (22, 92), (96, 130)):
        p.disc(x, y, 5, None, WHITE, 0.8)
    p.brush(0.04, 5, 2)
    return P


def foot(m, x, z, turn, side, y=9 / 2048):
    """A wet print, its toes ahead (+x before the turn). Where its parts overlap, one lies a grid step higher."""
    c, s = math.cos(turn), math.sin(turn)
    def drop(u, v, a, b, n=8, y=y):
        n = 6 if m.low else n
        t = np.linspace(0, TAU, n, endpoint=False)
        U, V = u + a * np.cos(t), (v + b * np.sin(t)) * side
        P = np.stack([x + U * c - V * s, np.full(n, y), z + U * s + V * c], -1)
        m.add("paint", P, [(0, i, i + 1) for i in range(1, n - 1)], P[:, [0, 2]], (0, 1, 0), WET, (0, 1, 0), shift=False)
    drop(-0.055, 0, 0.032, 0.024), drop(0.030, 0.004, 0.040, 0.031)
    if not m.low:
        drop(-0.012, 0.010, 0.030, 0.013, y=y + 1 / 2048)
        for i in range(5):
            drop(0.083 - 0.007 * i, -0.022 + 0.0125 * i, 0.010 - 0.001 * i, 0.0065 - 0.0006 * i, 6, y + 1 / 2048)


def paw(m, x, z, turn, y=0.0045):
    c, s = math.cos(turn), math.sin(turn)
    for u, v, r in ((0, 0, 0.013), (0.020, -0.012, 0.0062), (0.024, 0, 0.0062), (0.020, 0.012, 0.0062)):
        t = np.linspace(0, TAU, 6, endpoint=False)
        U, V = u + r * np.cos(t), v + r * np.sin(t)
        P = np.stack([x + U * c - V * s, np.full(6, y), z + U * s + V * c], -1)
        m.add("paint", P, [(0, i, i + 1) for i in range(1, 5)], P[:, [0, 2]], (0, 1, 0), WET, (0, 1, 0), shift=False)


def rolled(m, x, y, z, r, long, tint):
    """A rolled towel, its end towards the viewer."""
    m.lathe("linen", (x, y, z), [(0, 0), (0, r), (long, r), (long, 0)], 12, 2, tint)
    if not m.low:
        q = np.linspace(0.5, 3.2 * TAU, 34)
        m.tube("linen", np.stack([x + np.cos(q) * r * q / (3.3 * TAU), y + np.sin(q) * r * q / (3.3 * TAU), np.full(len(q), z + long)], -1), 0.0028, 3, (0, 0, 1), shade(tint, 0.72), arc=PI)


def shower(m, x, z):
    """A rose on a pipe from the ceiling, and a ring with a short striped curtain, all out of reach."""
    m.tube("brass", [(x, 2.56, z), (x, 2.40, z)], 0.016, 8, (1, 0, 0))
    m.lathe("brass", (x, 2.545, z), [(-0.014, 0.018), (-0.010, 0.05), (0.004, 0.055)], 16, 1)
    m.lathe("brass", (x, 2.33, z), [(0, 0), (0, 0.135), (0.012, 0.142), (0.024, 0.13), (0.05, 0.045), (0.09, 0.018)], 24, 1)
    if not m.low:
        for r, n in ((0.045, 8), (0.095, 14)):
            for k in range(n):
                a = k * TAU / n
                m.box("paint", (x + r * math.cos(a), 2.3296, z + r * math.sin(a)), (0.009, 0.001, 0.009), 0, 0, 0x4A3A28, "+y")
    a_, b_ = 0.72, 0.46
    n = 16 if m.low else 40
    q = np.linspace(0, TAU, n, endpoint=False)
    m.tube("brass", np.stack([x + a_ * np.cos(q), np.full(n, 2.52), z + b_ * np.sin(q)], -1), 0.010, 6, (0, 1, 0), closed=True)
    for k in range(4):
        w = PI / 4 + k * PI / 2
        c = (x + a_ * math.cos(w), z + b_ * math.sin(w))
        m.tube("brass", [(c[0], 2.52, c[1]), (c[0], 2.56, c[1])], 0.006, 5, (1, 0, 0))
    parts = 28
    for i in range(parts):
        w = np.linspace(TAU * i / parts, TAU * (i + 1) / parts, 3 if m.low else 5)
        k = np.linspace(0, 1, 2 if m.low else 5)
        rad = 1 + 0.018 * np.sin(w * parts * 1.0)[None] * (0.3 + k[:, None])
        Y = 2.512 - (0.185 + 0.012 * np.abs(np.sin((w - w[0]) / (w[-1] - w[0]) * PI)))[None] * k[:, None]
        P = np.stack([x + a_ * np.cos(w)[None] * rad, Y, z + b_ * np.sin(w)[None] * rad], -1)
        n_ = (P - [x, 0, z]) * [1 / a_**2, 0, 1 / b_**2]
        for sign in (1, -1):
            m.grid("linen", P + 0.0013 * sign * n_ / np.linalg.norm(n_, axis=-1, keepdims=True), n_ * sign, None, (CORAL, WHITE)[i % 2])


def bathroom(low):
    m = Mesh(low)
    p = PAGES
    shower(m, 2.62, 2.90)
    # The whale along the east wall, framed by a line of tile.
    with wall(m, "e", 2.45, 1.62, 0.010, 0, EAST):
        frame(m, p["whale"], 2.56, 1.06, SEA, 0.05, 0.022)
    # Over the basin: the mirror, taps, a shelf.
    with wall(m, "e", 4.90, 1.62, 0.010, 0, EAST):
        frame(m, p["mirror"], 0.62, 0.80, 0xF2F5F4, 0.045, 0.034)
        m.box("paint", (0, -0.455, 0.050), (0.86, 0.016, 0.10), 0.004, 0, WOOD, "-z")
        for s in (-1, 1):
            m.box("brass", (s * 0.33, -0.482, 0.03), (0.014, 0.04, 0.05), 0.002, 1, None, "-z+y")
        for x, h, r, t in ((0.36, 0.105, 0.026, TEAL), (0.29, 0.080, 0.030, YELLOW), (0.215, 0.12, 0.022, CORAL)):
            m.lathe("paint", (x, -0.447, 0.052), [(0, 0), (0, r), (h * 0.62, r), (h * 0.76, r * 0.42), (h * 0.82, r * 0.42)], 10, 1, t)
            m.lathe("paint", (x, -0.447 + h * 0.82, 0.052), [(0, r * 0.52), (h * 0.2, r * 0.52), (h * 0.2, 0)], 8, 1, WHITE)
        m.lathe("brass", (-0.30, -0.447, 0.052), [(0, 0), (0, 0.028), (0.075, 0.032), (0.075, 0.027), (0.01, 0.024), (0.01, 0)], 10, 1)
        for k, (dx, t) in enumerate(((-0.014, CORAL), (0.004, TEAL), (0.017, YELLOW))):
            m.box("paint", (-0.30 + dx, -0.365, 0.048 + 0.004 * k), (0.009, 0.15, 0.006), 0.002, 1, t, "-y", roll=0.14 * (1 - k))
            m.box("paint", (-0.30 + dx - 0.010 * (1 - k), -0.297, 0.055 + 0.004 * k), (0.011, 0.026, 0.013), 0, 1, WHITE, roll=0.14 * (1 - k))
        m.box("paint", (0.02, -0.434, 0.052), (0.14, 0.026, 0.062), 0.008, 0, 0xF0C9D2)  # soap
        for s in (-1, 1):
            m.lathe("brass", (s * 0.12, -0.60, 0), [(0, 0.026), (0.008, 0.026), (0.012, 0.012), (0.040, 0.012)], 12, 2)
            for a in (0, PI / 2):
                m.box("brass", (s * 0.12, -0.60, 0.046 + 0.001 * a), (0.062, 0.012, 0.012), 0.003, 0, roll=a + 0.4 * s)
        m.tube("brass", [(0, -0.60, 0), (0, -0.585, 0.045), (0, -0.60, 0.090), (0, -0.635, 0.098)], [0.016, 0.014, 0.013, 0.012], 8, (1, 0, 0), caps=True)
    # Hooks with towels and what else is needed, on the west wall.
    with wall(m, "w", 3.18, 1.58, 0.010, 0, WEST):
        m.box("paint", (0, 0.05, 0.012), (1.70, 0.09, 0.024), 0.006, 0, 0xF2F5F4, "-z")
        for i in range(6):
            x = 0.70 - i * 0.28
            m.tube("brass", [(x, 0.05, 0.02), (x, 0.035, 0.055), (x, 0.06, 0.072)], 0.006, 6, (1, 0, 0), caps=True)
        for x, w, long, t, b, sd in ((0.70, 0.24, 0.66, TEAL, WHITE, 1), (0.42, 0.24, 0.50, YELLOW, WHITE, 2), (-0.14, 0.25, 0.62, CORAL, CREAM, 3)):
            cloth(m, "linen", [(x - w / 2, 0.0, -long + 0.03), (x - w * 0.2, 0.035, -long), (x, 0.055, -long), (x + w * 0.2, 0.035, -long), (x + w / 2, 0.0, -long + 0.03)], t, 0.030, 2.6, 0.012, 6, False, [(0.74, 0.80, b), (0.85, 0.95, b)], sd, 0.004, 2)
        x = 0.14  # the brush for the back
        m.box("paint", (x, -0.20, 0.045), (0.024, 0.42, 0.016), 0.006, 1, WOOD), m.box("paint", (x, -0.45, 0.040), (0.085, 0.15, 0.022), 0.010, 1, WOOD), m.box("linen", (x, -0.45, 0.066), (0.068, 0.13, 0.030), 0.006, 1, CREAM, "-z")
        x = -0.42  # a net with a sponge
        m.tube("linen", [(x, 0.05, 0.05), (x, -0.12, 0.045)], 0.004, 5, (0, 0, 1), CREAM)
        m.lathe("linen", (x, -0.26, 0.040), [(-0.075, 0), (-0.07, 0.035), (-0.03, 0.058), (0.02, 0.062), (0.07, 0.045), (0.11, 0.015), (0.14, 0.005)], 9, 1, YELLOW, squash=(0.62, 1.1))
        m.lathe("linen", (-0.70, -0.02, 0.042), [(-0.10, 0.02), (-0.085, 0.085), (-0.075, 0.092), (-0.06, 0.080), (0.0, 0.075), (0.05, 0.035), (0.06, 0)], 12, 1, 0xF0C9D2, squash=(0.42, 1.1))  # a cap
    # Rolled towels on a shelf over the hamper.
    with wall(m, "s", 4.42, 1.72, 0.004, 0, SOUTH):
        m.box("paint", (0, -0.012, 0.058), (0.80, 0.024, 0.112), 0.005, 0, WOOD, "-z")
        for s in (-1, 1):
            m.box("brass", (s * 0.30, -0.055, 0.035), (0.016, 0.066, 0.06), 0.003, 1, None, "-z+y")
        for i in range(4):
            rolled(m, -0.255 + i * 0.17, 0.082, 0.008, 0.081, 0.104, (CORAL, WHITE, TEAL, YELLOW)[i])
        for i in range(3):
            rolled(m, -0.17 + i * 0.17, 0.222, 0.008, 0.081, 0.104, (WHITE, YELLOW, CORAL)[i])
    for page, x, t in (("rules", 0.62, CORAL), ("horse", 1.45, TEAL)):
        with wall(m, "n", x, 1.60, 0.010, 0, NORTH):
            frame(m, p[page], 0.50, 0.68, t, 0.035)
    # The mat, and the way they went.
    for i in range(9):
        w = 0.42 / 9
        z = 3.52 + w * i
        P = np.array([[[2.55, 0.0070, z], [3.45, 0.0070, z]], [[2.55, 0.0070, z + w], [3.45, 0.0070, z + w]]])
        m.grid("linen", P, (0, 1, 0), None, (CORAL, CREAM)[i % 2], (0, 1, 0))
    for i in range(0 if low else 18):
        for s in (-1, 1):
            m.box("linen", (3.0 + s * 0.465, 0.0035, 3.54 + i * 0.0225), (0.030, 0.004, 0.008), 0, 0, CREAM, "-y")
    a, b, c = np.array([3.05, 4.02]), np.array([3.35, 4.75]), np.array([2.95, 5.70])
    n = 9
    for i in range(n):
        t = (i + 0.3) / n
        q = (1 - t) ** 2 * a + 2 * t * (1 - t) * b + t * t * c
        g = 2 * (1 - t) * (b - a) + 2 * t * (c - b)
        d = math.atan2(g[1], g[0])
        s = (-1) ** i
        foot(m, q[0] - math.sin(d) * 0.085 * s, q[1] + math.cos(d) * 0.085 * s, d, -s)
    for i in range(5 if low else 20):
        t = (i + 0.5) / (5 if low else 20)
        d = 1.9 + 0.35 * math.sin(t * 9)
        paw(m, 2.62 - 0.35 * t + 0.10 * math.sin(t * 9) + 0.022 * (-1) ** i, 4.02 + 1.55 * t, d)
    # Drops and a dried ring of soap by the step.
    r, wet = np.random.default_rng(9), [(1.62, 3.55, 0.09)]
    for k in range(10 if low else 34):
        x, z = 1.62 + r.normal(0, 0.42), 3.62 + abs(r.normal(0, 0.30))
        w = r.uniform(0.007, 0.022)
        if not 1.15 < x < 2.45 or z > 4.3 or any(math.hypot(x - a, z - b) < w + c + 0.002 for a, b, c in wet):
            continue
        wet.append((x, z, w))
        t = np.linspace(0, TAU, 7, endpoint=False)
        P = np.stack([x + w * np.cos(t), np.full(7, 0.0045), z + w * 0.8 * np.sin(t)], -1)
        m.add("paint", P, [(0, i, i + 1) for i in range(1, 6)], P[:, [0, 2]], (0, 1, 0), WET, (0, 1, 0), shift=False)
    t = np.linspace(0, TAU, 9 if low else 22)
    P = np.stack([np.stack([1.62 + k * 0.085 * np.cos(t), np.full(len(t), 0.0046), 3.55 + k * 0.055 * np.sin(t)], -1) for k in (1.0, 0.78)])
    m.grid("paint", P, (0, 1, 0), None, 0xEAF2F2, (0, 1, 0))
    return m


PAGES = pages()

if __name__ == "__main__":
    export("bathroom", bathroom, sheet, merge=("paint", "brass"))
