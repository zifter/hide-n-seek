"""The attic while the old aeroplane is being mended (house/life-attic).

    blender -b --factory-startup --python-exit-code 1 -P assets/blender/life_attic.py

The plan of the plane is pinned to the gable, with the torn wing ringed in red, beside a board with the tools, one of
which is missing: it lies on the table. A new patch is sewn on the wing. On the other gable and under the slope is
what the family has kept: a kite, skis, a sledge, snowshoes. A paper glider hangs beside the chimney.
"""
import math
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import Mesh  # noqa: E402
from life import CREAM, DARK, PI, TAU, WOOD, export, flat_page, frame, line, picture, roll, tape, wall  # noqa: E402
from prints import Sheet, crayon, curve, portrait, scribble, shade  # noqa: E402

RED, TEAL, NAVY, MUSTARD, GOLD, INK, STEEL, CHALK = 0xC8402C, 0x2F8580, 0x27385A, 0xE0A13A, 0xD9A441, 0x2B2430, 0x9AA3A8, 0xE4EEF4
WEST, EAST, NORTH = 0.0, 18.0, 7.0  # the faces of the walls
BEAM1, BEAM2 = 1.5, 2.2  # the faces of the two beams under the slope: from 1.10 and from 1.75 up

sheet = Sheet(1024, 1024, 0xE9DDC4)

# The plane from above, nose to +x, in metres round the middle of the wings.
HULL = [(-1.30, 0.05), (-1.10, 0.12), (-0.90, 0.155), (-0.55, 0.205), (-0.15, 0.24), (0.25, 0.25), (0.95, 0.25), (1.17, 0.23), (1.20, 0.18)]
WING = [(-0.35, 0.22), (-0.35, 1.42), (-0.24, 1.55), (0.12, 1.58), (0.30, 1.46), (0.35, 1.25), (0.35, 0.22)]
TAIL = [(-1.25, 0.05), (-1.25, 0.42), (-1.18, 0.47), (-1.05, 0.44), (-0.98, 0.12)]


def plan(p, k, x, y, colour=CHALK, width=1.6, ring=True):
    """The plane drawn from above, k pixels to the metre, on blue paper."""
    at = lambda q: np.asarray(q, float) * k + [x, y]
    draw = lambda q, w=width, c=colour, closed=True: p.line(at(list(q) + ([q[0]] if closed else [])), w, c, 0.95, False)
    draw([(a, b) for a, b in HULL] + [(a, -b) for a, b in HULL[::-1]], width * 1.3)
    for s in (1, -1):
        draw([(a, s * b) for a, b in WING], width * 1.3)
        draw([(a, s * b) for a, b in TAIL], width * 1.3)
        for b in np.arange(0.40, 1.5, 0.18):
            draw([(-0.34, s * b), (0.335, s * b)], width * 0.55, closed=False)
        draw([(0.12, s * 0.25), (0.12, s * 1.56)], width * 0.7, closed=False)
        c = np.linspace(0, TAU, 28)
        draw(np.stack([-0.02 + 0.20 * np.cos(c), s * (1.05 + 0.20 * np.sin(c))], -1), width * 0.8), draw(np.stack([-0.02 + 0.09 * np.cos(c), s * (1.05 + 0.09 * np.sin(c))], -1), width * 0.8)
    for a, r in ((0.45, 0.15), (-0.10, 0.13)):
        c = np.linspace(0, TAU, 24)
        draw(np.stack([a + 0.19 * np.cos(c), r * np.sin(c)], -1), width * 0.8)
    draw([(1.24, -0.52), (1.21, -0.05), (1.24, 0.0), (1.27, 0.05), (1.24, 0.52), (1.29, 0.30), (1.27, 0.0), (1.21, -0.30)], width)
    draw([(-1.5, 0), (1.5, 0)], width * 0.5, closed=False)
    if ring:
        c = np.linspace(0, TAU * 1.08, 40)
        draw(np.stack([0.0 + 0.30 * np.cos(c) * (1 + 0.02 * c), -0.62 + 0.27 * np.sin(c)], -1), width * 2.4, 0xF2694A, False)


def pages():
    s, P = sheet, {}
    # The plan on the gable: from above, from the side, and what is to be done.
    p = P["plan"] = s.page(0, 0, 620, 360, 0x2D5C94)
    p.brush(0.05, 13, 3)
    for x in range(20, 620, 20):
        p.line([(x, 0), (x, 360)], 0.8 if x % 100 else 1.4, 0x5D88B8, 0.55, False)
    for y in range(20, 360, 20):
        p.line([(0, y), (620, y)], 0.8 if y % 100 else 1.4, 0x5D88B8, 0.55, False)
    plan(p, 100, 176, 180, width=2.4)
    side = lambda q, w=2.6: p.line(np.asarray(q, float) * [92, 92] + [470, 236], w, CHALK, 0.95, False)
    side([(-1.27, 0.10), (-0.9, -0.12), (-0.15, -0.22), (0.95, -0.23), (1.17, -0.20), (1.20, 0.0), (1.17, 0.19), (0.95, 0.22), (-1.05, 0.22), (-1.12, 0.52), (-1.28, 0.56), (-1.33, 0.28), (-1.27, 0.10)])
    side([(-0.36, -0.10), (0.0, -0.06), (0.36, -0.12), (-0.36, -0.10)], 2.0), side([(0.66, -0.24), (0.60, -0.55)], 2.4), side([(1.25, -0.46), (1.25, 0.46)], 3)
    a = np.linspace(0, TAU, 24)
    side(np.stack([0.60 + 0.12 * np.cos(a), -0.62 + 0.12 * np.sin(a)], -1), 2.4), side([(-0.32, 0.22), (-0.22, 0.38), (-0.10, 0.22)], 2.0), side([(0.20, 0.22), (0.30, 0.38), (0.42, 0.22)], 2.0)
    p.text(350, 318, 21, "RED ROBIN", CHALK, 3.4)
    p.rect(352, 24, 600, 146, 0x24507F), p.line([(352, 24), (600, 24), (600, 146), (352, 146), (352, 24)], 2.2, CHALK, 0.95, False)
    for i, t in enumerate(("PAINT NOSE", "OIL WHEELS", "PATCH WING", "FLY")):
        y = 118 - 28 * i
        p.line([(364, y - 1), (380, y - 1), (380, y + 14), (364, y + 14), (364, y - 1)], 1.8, CHALK, 1, False)
        p.text(394, y, 13, t, CHALK if i != 2 else 0xF9A38B, 2.2)
        if i < 2:
            p.line([(366, y + 7), (372, y), (386, y + 18)], 3, 0xF2694A, 1, False)
    p.line([(228, 104), (290, 60), (344, 66)], 3.2, 0xF2694A, 1), p.line([(334, 74), (345, 66), (333, 58)], 3.2, 0xF2694A, 1, False)
    # The part that is on the table.
    p = P["part"] = s.page(622, 0, 200, 140, 0x2D5C94)
    p.brush(0.05)
    for x in range(20, 200, 20):
        p.line([(x, 0), (x, 140)], 0.7, 0x5D88B8, 0.55, False)
    for y in range(20, 140, 20):
        p.line([(0, y), (200, y)], 0.7, 0x5D88B8, 0.55, False)
    p.line([(18, 30), (18, 104), (168, 104), (184, 92), (184, 44), (166, 30), (18, 30)], 2.4, CHALK, 1, False)
    for x in (48, 78, 108, 138):
        p.line([(x, 31), (x, 103)], 1.4, CHALK, 1, False)
    p.line([(18, 82), (184, 82)], 1.4, CHALK, 1, False), p.rect(60, 42, 98, 72, 0xF2694A, 0.55)
    p.line([(60, 42), (98, 42), (98, 72), (60, 72), (60, 42)], 2.4, 0xF9A38B, 1, False), p.text(20, 114, 11, "WING", CHALK, 1.9)
    # The patch on the wing: checked cloth with big stitches.
    p = P["patch"] = s.page(824, 0, 120, 100, 0xF1E3C0)
    for k in range(0, 120, 24):
        p.rect(k, 0, k + 12, 100, TEAL, 0.55)
    for k in range(0, 100, 24):
        p.rect(0, k, 120, k + 12, TEAL, 0.55)
    p.brush(0.05, 5, 2)
    for a, b in [((x, 5), (x + 9, 7)) for x in range(6, 112, 16)] + [((x, 94), (x + 9, 92)) for x in range(6, 112, 16)] + [((5, y), (7, y + 9)) for y in range(8, 90, 15)] + [((114, y), (112, y + 9)) for y in range(8, 60, 15)]:
        p.line([a, b], 3.2, 0xB0302A, 1, False)
    p = P["patch2"] = s.page(824, 102, 90, 70, 0xE98A6D)
    for y in range(6, 70, 14):
        for x in range(6 + (y // 14 % 2) * 7, 90, 14):
            p.disc(x, y, 2.6, None, CREAM)
    for a, b in [((x, 4), (x + 8, 5)) for x in range(5, 84, 14)] + [((x, 66), (x + 8, 65)) for x in range(5, 84, 14)] + [((4, y), (5, y + 8)) for y in range(6, 60, 13)] + [((86, y), (85, y + 8)) for y in range(6, 60, 13)]:
        p.line([a, b], 2.8, NAVY, 1, False)
    # The kite: a sun with a face, in four colours.
    p = P["kite"] = s.page(0, 362, 250, 330, 0xD9583F)
    mid = (125, 214)
    for q, c in (([(0, 0), (125, 0), mid, (0, 214)], 0x2F8580), ([(125, 0), (250, 0), (250, 214), mid], 0xE9B64C), ([(0, 214), mid, (125, 330), (0, 330)], 0xE9B64C), ([mid, (250, 214), (250, 330), (125, 330)], 0xD9583F)):
        p.poly(q, c)
    p.brush(0.05)
    a = np.linspace(0, TAU, 25)
    p.poly(np.stack([125 + np.cos(a) * np.where(np.arange(25) % 2, 48, 70), 214 + np.sin(a) * np.where(np.arange(25) % 2, 48, 70)], -1), CREAM), p.disc(*mid, 42, None, 0xF6C95A)
    for k in (-1, 1):
        p.disc(125 + k * 15, 222, 4, 5.5, INK), p.disc(125 + k * 25, 207, 7, 5, 0xE98B74, 0.7)
    p.line([(110, 203), (125, 194), (140, 203)], 3.4, 0x9E3F33)
    p.line([(125, 0), (125, 330)], 2, DARK, 0.7, False), p.line([(0, 214), (250, 214)], 2, DARK, 0.7, False)
    # Who flew it once.
    for i, look in enumerate(((0x9DB8C4, 0x7A4A2C, 0, 0x7A4A2C, "short", 1.0), (0xC9A56A, 0x35605C, 2, 0x2B1B14, "bun", 1.0))):
        p = P[f"pilot{i}"] = s.page(252 + 128 * i, 362, 126, 160)
        portrait(p, *look)
        p.blob([(30, 84), (30, 112), (46, 134), (63, 138), (80, 134), (96, 112), (96, 84), (90, 100), (76, 112), (50, 112), (36, 100)], 0x6E4527)  # the cap
        for k in (-1, 1):
            p.disc(63 + k * 15, 118, 13, 11, 0x3A2A20), p.disc(63 + k * 15, 118, 9.5, 8, 0xBFE0E6), p.line([(63 + k * 15 - 5, 119), (63 + k * 15 + 2, 124)], 2, 0xFFFFFF, 1, False)
        p.blob([(30, 46), (63, 34), (96, 46), (92, 58), (63, 48), (34, 58)], (RED, CREAM)[i]), p.brush(0.03, 5, 2)
    # The day it flew.
    p = P["flight"] = s.page(508, 362, 230, 160, 0xA9D2DE)
    p.brush(0.06, 11, 2)
    for x, y, r in ((46, 120, 18), (70, 126, 24), (96, 118, 16), (180, 74, 15), (198, 80, 19)):
        p.disc(x, y, r * 1.4, r * 0.7, 0xF6F4EA, 0.9)
    p.blob([(-10, -10), (-10, 26), (70, 44), (150, 26), (240, 42), (240, -10)], 0x86A874), p.blob([(-10, -10), (80, 24), (240, 14), (240, -10)], 0x5F8A56)
    p.rect(164, 34, 196, 56, 0xF3E3BF), p.poly([(158, 56), (202, 56), (180, 74)], RED), p.rect(176, 34, 184, 46, DARK)
    p.blob([(62, 86), (80, 98), (130, 100), (152, 92), (150, 80), (120, 76), (80, 80)], RED), p.poly([(60, 84), (52, 110), (68, 108), (78, 92)], CREAM), p.poly([(94, 90), (130, 92), (150, 66), (118, 62)], CREAM)
    p.line([(156, 68), (156, 106)], 3, DARK, 1, False), p.disc(110, 104, 7, None, 0xE3AE80), p.disc(110, 107, 7, 6, 0x6E4527), p.line([(104, 101), (84, 108), (70, 104)], 4, MUSTARD)
    p.brush(0.04, 5, 2)
    # Cloth on the floor under the wing.
    p = P["drops"] = s.page(252, 524, 300, 200, 0xE7DBC0)
    p.brush(0.05, 9, 3)
    r = np.random.default_rng(3)
    for k in (75, 150, 225):
        p.line([(k, 0), (k, 200)], 1.4, 0xC7B892, 0.7, False)
    p.line([(0, 100), (300, 100)], 1.4, 0xC7B892, 0.7, False)
    for c, x, y in ((RED, 90, 130), (TEAL, 210, 70), (RED, 190, 150)):
        p.disc(x, y, 22, 17, c, 0.95)
        for _ in range(16):
            d, q = r.uniform(24, 62), r.uniform(0, TAU)
            p.disc(x + d * math.cos(q), y + d * math.sin(q), r.uniform(1.5, 6), None, c, 0.95)
    a = np.linspace(0, TAU, 30)
    p.line(np.stack([54 + 20 * np.cos(a), 48 + 20 * np.sin(a)], -1), 3.4, RED, 0.9), p.line(np.stack([254 + 17 * np.cos(a), 156 + 17 * np.sin(a)], -1), 3, TEAL, 0.9)
    # The banner the plane pulled behind it.
    p = P["banner"] = s.page(0, 726, 720, 120, 0xF1E4C6)
    p.brush(0.05, 11, 3)
    p.rect(0, 0, 720, 9, RED), p.rect(0, 111, 720, 120, RED)
    end = p.text(98, 36, 49, "COME FLY WITH US", RED, 10)
    assert end < 655, end
    a = np.arange(10) * PI / 5 + PI / 2
    for x in (50, 680):
        p.poly(np.stack([x + np.cos(a) * np.where(np.arange(10) % 2, 13, 30), 58 + np.sin(a) * np.where(np.arange(10) % 2, 13, 30)], -1), NAVY)
    # The new cloth for the wing, with the pieces drawn on it.
    p = P["red cloth"] = s.page(554, 524, 300, 110, 0xC94A33)
    p.brush(0.05, 9, 3)
    for q in ([(14, 16), (120, 16), (120, 92), (14, 92)], [(134, 16), (232, 26), (232, 84), (134, 92)]):
        for a, b in zip(q, q[1:] + q[:1]):
            for t in np.arange(0.02, 0.98, 0.12):
                a_, b_ = np.array(a, float), np.array(b, float)
                p.line([a_ + (b_ - a_) * t, a_ + (b_ - a_) * (t + 0.07)], 2.4, CREAM, 0.95, False)
    p.text(46, 48, 15, "WING", CREAM, 2.4), p.poly([(246, 0), (300, 0), (300, 110), (262, 110)], 0xE9DDC4), p.line([(246, 0), (262, 110)], 2.2, 0x9C3423, 1, False)
    # Low on the gable, by a small hand.
    p = P["drawing"] = s.page(740, 362, 160, 116, 0xFBF6EA)
    crayon(p, [(26, 58), (120, 66), (134, 56), (118, 44), (26, 48), (26, 58)], RED, 5), scribble(p, 34, 48, 116, 62, RED, 4, 6)
    crayon(p, [(16, 76), (26, 58), (24, 46)], RED, 5), crayon(p, [(60, 46), (48, 18), (70, 18), (86, 46)], 0x3C7EA0, 4), crayon(p, [(140, 34), (140, 78)], 0x8A5A34, 5)
    p.disc(84, 78, 9, 8, 0x9C8B80), p.disc(77, 88, 6, None, 0xC9A79A), p.disc(91, 88, 6, None, 0xC9A79A), p.disc(82, 79, 1.5, None, INK), p.disc(88, 79, 1.5, None, INK)
    for x, y in ((20, 100), (120, 98)):
        crayon(p, [(x, y), (x + 8, y + 7), (x + 18, y + 7), (x + 26, y)], 0x7FB4D6, 4)
    return P


# ---- things, in a wall's frame unless they say otherwise: +x is on the viewer's left

def tool_board(m, w, h):
    """Boards with the painted outlines of the tools, and the tools."""
    for i in range(5):
        y = -h / 2 + h * (i + 0.5) / 5
        m.box("paint", (0, y, 0.008), (w, h / 5 - 0.006, 0.016), 0.003, 0, (0x2F5B5A, 0x336160, 0x2B5554)[i % 3], "-z")
    for s in (-1, 1):
        m.box("paint", (s * w * 0.40, 0, 0.003), (0.05, h, 0.006), 0, 1, DARK, "-z")
    pale = 0xE9E2CC
    shape = lambda q, c=pale, z=0.0172: m.add("paint", [(*a, z) for a in q], [(0, i, i + 1) for i in range(1, len(q) - 1)], q, (0, 0, 1), c, (0, 0, 1), shift=False)

    def nail(x, y):
        if not m.low:
            m.box("paint", (x, y, 0.028), (0.010, 0.010, 0.026), 0, 0, STEEL, "-z")
    # A hammer.
    shape([(0.655, 0.32), (0.655, 0.40), (0.415, 0.40), (0.415, 0.32)]), shape([(0.56, 0.318), (0.505, 0.318), (0.505, -0.06), (0.56, -0.06)])
    m.box("paint", (0.532, 0.15, 0.036), (0.032, 0.40, 0.024), 0.006, 1, 0xC98F4E)
    m.box("paint", (0.532, 0.36, 0.036), (0.13, 0.052, 0.042), 0.006, 0, STEEL), m.box("paint", (0.625, 0.36, 0.036), (0.05, 0.030, 0.030), 0.004, 0, STEEL)
    nail(0.495, 0.325), nail(0.570, 0.325)
    # A saw.
    blade = [(0.36, 0.385), (-0.14, 0.33), (-0.14, 0.27), (0.36, 0.235)]
    shape([(0.375, 0.40), (-0.155, 0.342), (-0.155, 0.255), (0.375, 0.218)]), shape(blade, 0xC4CCCF, 0.032)
    m.add("paint", [(*a, 0.0315) for a in blade], [(0, 2, 1), (0, 3, 2)], blade, (0, 0, -1), 0x8A9296, (0, 0, -1), shift=False)
    for a, b, c, d in ((0.40, 0.31, 0.036, 0.19), (0.47, 0.31, 0.036, 0.17), (0.435, 0.385, 0.10, 0.036), (0.435, 0.235, 0.10, 0.036)):
        m.box("paint", (a - 0.06, b, 0.034), (c, d, 0.026 if d > c else 0.022), 0.006, 1, 0xA9672F)
    nail(0.10, 0.355)
    # Spanners, from the great one down; the third is out.
    for i, (x, k) in enumerate(((0.02, 1.0), (-0.11, 0.84), (-0.225, 0.70), (-0.325, 0.58))):
        L = 0.40 * k
        for tint, z, e in ((pale, 0.0172, 0.010), (STEEL, 0.034, 0.0)):
            if (z > 0.02 and i == 2) or (m.low and z < 0.02):
                continue
            hexa = lambda cy, r: [(x + (r + e) * math.cos(a), cy + (r + e) * math.sin(a)) for a in np.arange(6) * PI / 3 + 0.4]
            for q in ([(x + 0.017 * k + e, -0.05), (x - 0.017 * k - e, -0.05), (x - 0.017 * k - e, -0.05 - L), (x + 0.017 * k + e, -0.05 - L)], hexa(-0.05, 0.040 * k), hexa(-0.05 - L, 0.036 * k)):
                shape(q, tint, z)
                z += 0.0011
        if i != 2:
            nail(x, -0.015)
    # A plane for wood, a brace, a brush, a pair of pliers.
    m.box("paint", (0.50, -0.27, 0.045), (0.24, 0.07, 0.058), 0.008, 0, 0xB9783C), m.box("paint", (0.53, -0.215, 0.045), (0.035, 0.07, 0.03), 0.006, 1, 0x8A4A24), m.box("paint", (0.46, -0.21, 0.045), (0.012, 0.09, 0.042), 0.002, 1, STEEL)
    m.box("paint", (0.50, -0.314, 0.04), (0.30, 0.018, 0.075), 0.003, 0, DARK)
    path = [(0.29, 0.15, 0.036), (0.29, 0.08, 0.036), (0.21, 0.07, 0.036), (0.21, -0.06, 0.036), (0.29, -0.07, 0.036), (0.29, -0.24, 0.036)]
    m.tube("paint", path, 0.0085, 6, (0, 0, 1), STEEL, caps=True), m.lathe("paint", (0.29, 0.15, 0.036), [(0, 0.012), (0.02, 0.028), (0.035, 0.026), (0.045, 0)], 10, 1, 0x8A4A24), m.tube("paint", [(0.21, 0.045, 0.036), (0.21, -0.035, 0.036)], 0.016, 8, (0, 0, 1), 0x8A4A24)
    for x, c, t in ((-0.44, 0.0, RED), (-0.52, 0.03, TEAL), (-0.60, -0.02, CREAM)):  # brushes, still wet
        m.box("paint", (x, 0.25 + c, 0.032), (0.020, 0.20, 0.012), 0.004, 1, 0xC98F4E), m.box("paint", (x, 0.13 + c, 0.032), (0.045, 0.05, 0.016), 0.003, 1, STEEL), m.box("paint", (x, 0.075 + c, 0.032), (0.043, 0.065, 0.014), 0.004, 1, t)
    for s in (-1, 1):
        m.tube("paint", [(-0.52 + s * 0.012, -0.10, 0.034), (-0.52 - s * 0.02, -0.17, 0.034), (-0.52 - s * 0.045, -0.26, 0.034), (-0.52 - s * 0.03, -0.36, 0.034)], (0.009, 0.013, 0.013, 0.010), 6, (0, 0, 1), RED if s > 0 else 0xB0372A, caps=True)
    m.lathe("paint", (-0.52, -0.17, 0.034), [(0, 0.018), (0.017, 0.018), (0.02, 0)], 8, 2, STEEL)


def propeller(m, L, k=1.0):
    """An old propeller, across."""
    n = 5 if m.low else 13
    r = np.linspace(0.04, 0.5, n) * L
    w = 0.105 * L * np.sin(np.clip(r / (0.5 * L), 0, 1) * PI * 0.88) ** 0.6 + 0.012
    for s in (1, -1):
        for d in (1, -1):
            e = np.array([-1, -0.45, 0.45, 1])
            P = np.stack([np.repeat(s * r[:, None], 4, 1), w[:, None] * (e[None] * 0.5 + 0.12 * s), 0.045 + d * 0.012 * (1 - np.abs(e))[None] * np.ones((n, 1)) + s * 0.020 * e[None] * (1 - r[:, None] / L)], -1)
            for a, b, c in ((0, n - (2 if m.low else 4), 0xB5763A), (n - (3 if m.low else 5), n, 0xE0A13A)):
                m.grid("paint", P[a:b], (0, 0, d), None, c, None, False)
    m.lathe("paint", (0, 0, 0.015), [(0, 0.085), (0.045, 0.085), (0.050, 0.075), (0.052, 0.045), (0.075, 0.040), (0.080, 0)], 16, 2, 0x8A4A24)
    for i in range(0 if m.low else 4):
        a = i * PI / 2
        m.lathe("paint", (0.063 * math.cos(a), 0.063 * math.sin(a), 0.064), [(0, 0.010), (0.007, 0.010), (0.008, 0)], 6, 2, STEEL)


def kite(m, page, w, h):
    """On two nails, its tail along the wall."""
    c = np.array([0, h * 0.148])
    q = np.array([(0, -h / 2), (-w / 2, c[1]), (0, h / 2), (w / 2, c[1])])
    u0, v0, u1, v1 = page.uv
    uv = np.array([(u0 + (u1 - u0) * (0.5 - a / w), v1 - (v1 - v0) * (0.5 + b / h)) for a, b in [c, *q]])
    m.add("prints", [(*c, 0.045), *[(a, b, 0.020) for a, b in q]], [(0, 1, 2), (0, 2, 3), (0, 3, 4), (0, 4, 1)], uv, (0, 0, 1), None, (0, 0, 1), shift=False)
    m.tube("paint", [(a, b, 0.020) for a, b in q], 0.007, 5, (0, 0, 1), DARK, closed=True)
    t = np.linspace(0, 1, 6 if m.low else 22)
    tail = np.stack([0.10 * np.sin(t * 9) + 0.75 * t**1.3, -h / 2 - 0.05 - 0.72 * t + 0.25 * t**3, 0 * t + 0.018], -1)
    m.tube("linen", tail, 0.004, 4, (0, 0, 1), CREAM)
    for i in range(0, 6, 2 if m.low else 1):
        a = tail[round((i + 0.7) / 6 * (len(t) - 1))]
        for s in (-1, 1):
            m.add("linen", [a, a + [s * 0.085, 0.045, 0.008], a + [s * 0.085, -0.035, 0.008]], [(0, 1, 2)], [(0, 0), (0.1, 0), (0.1, 0.1)], (0, 0, 1), (RED, TEAL, MUSTARD)[i % 3], (0, 0, 1), shift=False)


def ski(m, L, tint):
    """Upright, its tip up, the sole to the wall."""
    t = np.linspace(0, 1, 5 if m.low else 14)
    up = np.clip((t - 0.86) / 0.14, 0, 1)
    w = 0.045 * np.clip((1.012 - t) / 0.10, 0, 1) ** 0.55
    for d, z in ((1, 0.014), (-1, 0.0)):
        P = np.stack([np.stack([s * w, t * L, 0.010 + z + 0.050 * up**2], -1) for s in (1, -1)], 1)
        for a, b, c in ((0, len(t), tint),):
            m.grid("paint", P[a:b], (0, 0, d), None, c, None, False)
    m.box("paint", (0, 0.44 * L, 0.030), (0.075, 0.17, 0.014), 0.003, 1, DARK, "-z")
    m.tube("paint", [(0.044, 0.45 * L, 0.03), (0.030, 0.45 * L, 0.062), (-0.030, 0.45 * L, 0.062), (-0.044, 0.45 * L, 0.03)], 0.009, 6, (0, 1, 0), 0xA9672F)
    m.box("paint", (0, 0.70 * L, 0.0252), (0.088, 0.04, 0.002), 0, 0, CREAM, "-z")


def sledge(m, L):
    """Hung by its runners flat on the beams, the seat to the room."""
    for i in range(4):
        m.box("paint", (-0.02, -0.12 + 0.08 * i, 0.070), (L * 0.80, 0.066, 0.014), 0.004, 0, (0xC98F4E, 0xBD8242)[i % 2])
    for x in (-0.28, 0.24):
        m.box("paint", (x * L, 0, 0.054), (0.04, 0.34, 0.020), 0.003, 1, 0x8A4A24)
    for s in (-1, 1):
        t = np.linspace(0, 1, 3 if m.low else 8)
        nose = np.stack([L * 0.42 + 0.09 * np.sin(t * PI * 0.9), 0 * t + s * 0.16, 0.012 + 0.04 * (1 - np.cos(t * PI * 0.9))], -1)
        m.tube("paint", np.concatenate([[(-L * 0.5, s * 0.16, 0.012)], nose]), 0.012, 6, (0, 1, 0), RED, caps=True)
    m.tube("linen", [(L * 0.46, 0.16, 0.06), (L * 0.60, 0.02, 0.05), (L * 0.46, -0.16, 0.06)], 0.007, 5, (0, 0, 1), CREAM)


def snowshoe(m, h):
    t = np.linspace(0, TAU, 9 if m.low else 24, endpoint=False)
    y = np.sin(t)
    q = np.stack([0.125 * np.cos(t) * (1 + 0.28 * y) * (1 - 0.25 * (y < -0.4) * (-y - 0.4)), y * h / 2, 0 * t + 0.016], -1)
    m.tube("paint", q, 0.010, 6, (0, 0, 1), 0xA9672F, closed=True)
    m.tube("paint", [(0.006, -h / 2, 0.016), (0.006, -h / 2 - 0.14, 0.016)], 0.012, 6, (0, 0, 1), 0xA9672F, caps=True)
    if m.low:
        return
    for k in np.linspace(-0.78, 0.78, 8):
        w = 0.125 * math.sqrt(1 - k * k) * (1 + 0.28 * k)
        for s in (-1, 1):
            m.box("linen", (0, k * h / 2, 0.015 + 0.0015 * s), (2 * w, 0.005, 0.0012), 0, 0, 0xEADFC4, "-z", roll=s * 0.35)
    m.box("paint", (0, 0.0, 0.022), (0.21, 0.05, 0.006), 0.002, 0, DARK)


def cap_and_goggles(m):
    """A flying cap on a peg, its face to the room, with the goggles pushed up, and a long red scarf under it."""
    m.lathe("paint", (0, 0, 0.010), [(0, 0.115), (0.03, 0.113), (0.065, 0.092), (0.088, 0.055), (0.095, 0)], 16, 2, 0x7A4A2C, squash=(1, 1.1))
    for s in (-1, 1):
        q = [(s * 0.115, 0.03), (s * 0.06, -0.02), (s * 0.075, -0.20), (s * 0.115, -0.21), (s * 0.128, -0.05)]
        m.add("paint", [(*a, 0.035) for a in q], [(0, 1, 2), (0, 2, 3), (0, 3, 4)], q, (0, 0, 1), 0x6E4527, (0, 0, 1), shift=False)
        m.lathe("paint", (s * 0.045, 0.025, 0.078), [(0, 0.046), (0.022, 0.044), (0.024, 0.036), (0.018, 0.034)], 14, 2, GOLD)
        m.lathe("paint", (s * 0.045, 0.025, 0.078), [(0.018, 0.035), (0.0185, 0)], 12, 2, 0xBFE0E6)
    m.box("paint", (0, 0.025, 0.062), (0.236, 0.030, 0.045), 0.004, 0, 0x3A2A20)


def scarf(m, w, h, tint, stripe):
    rows = np.linspace(0, 1, 3 if m.low else 9)
    for s, k, z in ((-1, 1.0, 0.018), (1, 0.82, 0.030)):
        for a, b, c in ((0, 0.70, tint), (0.70, 0.78, stripe), (0.78, 0.86, tint), (0.86, 0.94, stripe), (0.94, 1.0, tint)):
            t = np.array([a, b]) if m.low else np.unique(np.r_[a, rows[(rows > a) & (rows < b)], b])
            P = np.array([[(s * 0.045 + e * w / 2 * (0.55 + 0.45 * min(1, r * 3)) + 0.012 * math.sin(r * 7 + s), -h * k * r, z + 0.010 * math.sin(r * 6 + e)) for e in (-1, 0, 1)] for r in t])
            m.grid("linen", P, (0, 0, 1), None, c, None, False)


def glider(m, span):
    """A glider of sticks and paper, its nose at +x, in the air."""
    L = span * 0.78
    m.tube("paint", [(-L * 0.52, 0.03, 0), (L * 0.10, 0.0, 0), (L * 0.42, -0.005, 0)], 0.009, 6, (0, 1, 0), 0xC98F4E, caps=True)
    m.box("paint", (L * 0.44, -0.012, 0), (0.09, 0.05, 0.034), 0.010, 0, RED)
    for s in (-1, 1):
        n = 3 if m.low else 7
        t = np.linspace(0, 1, n)
        ribs = np.linspace(0, 1, 3 if m.low else 5)
        chord = 0.20 * (1 - 0.35 * t**2)
        P = np.array([[(L * 0.20 - c * k, 0.03 + 0.16 * span * a * 0.5 + 0.018 * math.sin(k * PI), s * a * span / 2) for k in ribs] for a, c in zip(t, chord)])
        for d in (1, -1):
            for i in range(n - 1):
                m.grid("linen", P[i:i + 2] - [0, 0.002 * (d < 0), 0], (0, d, 0), None, (CREAM, 0xF2D9A8, CREAM, RED, CREAM, TEAL)[i * (3 if m.low else 1)], None, False)
        if not m.low:
            m.tube("paint", P[:, 0] + [0.002, 0, 0], 0.004, 5, (1, 0, 0), 0xA9672F)
        T = np.array([[(-L * 0.38 - c, 0.035, s * a) for c in (0, 0.10)] for a in (0, 0.15)])
        for d in (1, -1):
            m.grid("linen", T - [0, 0.002 * (d < 0), 0], (0, d, 0), None, RED, None, False)
    F = [(-L * 0.38, 0.035, 0), (-L * 0.50, 0.145, 0), (-L * 0.54, 0.14, 0), (-L * 0.52, 0.035, 0)]
    for d in (1, -1):
        m.add("linen", np.array(F) + [0, 0, 0.001 * d], [(0, 1, 2, 3)], [(a, b) for a, b, _ in F], (0, 0, d), TEAL, (0, 0, d), shift=False)


def streamer(m, page, w, h):
    """A long cloth on a cord, its middle at the origin."""
    n, k = (6, 3) if m.low else (22, 5)
    X, T = np.meshgrid(np.linspace(0, 1, n), np.linspace(0, 1, k))
    u0, v0, u1, v1 = page.uv
    sag = 0.05 * 4 * X * (1 - X)
    m.grid("prints", np.stack([w / 2 - X * w, h / 2 - T * h - sag, 0.020 + 0.012 * T * np.sin(X * TAU * 3.4) + 0.004 * np.sin(X * 40)], -1), (0, 0, 1), np.stack([u0 + (u1 - u0) * X, v0 + (v1 - v0) * T], -1), None, None, shift=False)
    x = np.linspace(-1, 1, 5 if m.low else 13)
    m.tube("linen", np.stack([x * w * 0.53, h / 2 + 0.006 - 0.05 * (1 - np.clip(x * 1.06, -1, 1) ** 2), 0 * x + 0.02], -1), 0.006, 5, (0, 0, 1), RED)
    for s in (-1, 1):
        m.lathe("paint", (s * w * 0.53, h / 2 + 0.01, 0), [(0, 0.008), (0.024, 0.008), (0.026, 0.018), (0.032, 0)], 8, 2, STEEL)


def oar(m, L, tint):
    """Upright, its blade up."""
    m.tube("paint", [(0, -L / 2, 0.022), (0, L * 0.27, 0.022)], 0.019, 7, (0, 0, 1), 0xC98F4E, caps=True)
    m.tube("paint", [(0, -L / 2 + 0.02, 0.022), (0, -L / 2 + 0.16, 0.022)], 0.024, 7, (0, 0, 1), DARK, caps=True)
    q = [(0.030, 0.26), (0.080, 0.33), (0.090, 0.47), (0.060, 0.5), (-0.060, 0.5), (-0.090, 0.47), (-0.080, 0.33), (-0.030, 0.26)]
    q = [(a, b * L) for a, b in q]
    m.add("paint", [(*a, 0.030) for a in q], [(0, i, i + 1) for i in range(1, 7)], q, (0, 0, 1), tint, (0, 0, 1), shift=False)
    m.add("paint", [(*a, 0.014) for a in q], [(0, i, i + 1) for i in range(1, 7)], q, (0, 0, -1), tint, (0, 0, -1), shift=False)
    m.box("paint", (0, 0.40 * L, 0.0305), (0.175, 0.05, 0.002), 0, 0, CREAM, "-z")


def lifebelt(m, r):
    """A ring of a boat, white with red bands."""
    n = 8 if m.low else 24
    for i in range(8):
        a = np.linspace(i, i + 1, n // 8 + 2) * PI / 4 + (PI / 8)
        wide = 0.105 if i % 2 else 0.112
        m.tube("paint", np.stack([np.cos(a) * r * 0.78, np.sin(a) * r * 0.78, 0 * a + 0.048], -1), wide * 0.82, 8, (0, 0, 1), RED if i % 2 == 0 else CREAM, arc=PI * 1.25, flat=0.5)
    if m.low:
        return
    a = np.linspace(0, TAU, 25)
    m.tube("linen", np.stack([np.cos(a) * r * (1.05 + 0.05 * np.cos(4 * a)), np.sin(a) * r * (1.05 + 0.05 * np.cos(4 * a)), 0 * a + 0.0315], -1), 0.0085, 4, (0, 0, 1), 0xEADFC4)


def rag_rug(m, x, z, r):
    """A round rug of rags, drawn flat."""
    a = np.linspace(0, TAU, (13 if m.low else 27))
    k = 1 + 0.008 * np.sin(a * 9)
    e = np.linspace(0, 1, 5 if m.low else 10)
    tints = (0xB8492F, CREAM, 0x35706C, 0xC98A7A, 0x8A3140, CREAM, 0x3F6E9A, 0xB8492F, 0x35706C)
    for i, (u, v) in enumerate(zip(e, e[1:])):
        P = np.stack([np.stack([x + np.cos(a) * r * q * k, 0 * a + 0.0045, z + np.sin(a) * r * q * k], -1) for q in (u, v)])
        m.grid("linen", P, (0, 1, 0), None, tints[i], None, False)


def web(m, a, b, corner, n=5):
    """A cobweb in a corner, between the points a and b."""
    if m.low:
        return
    a, b, c = (np.array(q, float) for q in (a, b, corner))
    rays = [c + (a + (b - a) * t - c) * (0.86 + 0.14 * abs(2 * t - 1)) for t in np.linspace(0, 1, n)]
    out = np.cross(a - c, b - c)
    out = out / np.linalg.norm(out)
    for i, q in enumerate(rays):  # none in the plane of another
        m.tube("linen", [c + (q - c) * 0.05 + out * 0.001 * i, q + out * 0.001 * i], 0.0016, 3, out, 0xDAD4C6)
    for j, k in enumerate((0.28, 0.46, 0.64, 0.82)):
        ring = [c + (q - c) * k - out * 0.001 * (j + 1) for q in rays]
        path = [ring[0]] + [p for u, v in zip(ring, ring[1:]) for p in ((u + v) / 2 * 0.94 + c * 0.06, v)]
        m.tube("linen", path, 0.0014, 3, out, 0xDAD4C6)


def suitcase(m, x, y, z, w, h, d, tint, yaw=0.0):
    with m.at((x, y, z), yaw=yaw):
        m.box("paint", (0, h / 2, 0), (w, h, d), 0.016, 0, tint)
        for k in (-0.3, 0.3):
            m.box("paint", (k * w, h / 2, 0), (0.034, h + 0.006, d + 0.006), 0.004, 1, DARK)
        for k in (-0.12, 0.13):
            with m.at((k * w, h * 0.45, -d / 2 - 0.0008), roll=k):
                m.box("paint", (0, 0, 0), (0.09, 0.06, 0.0014), 0, 0, (MUSTARD, TEAL)[k > 0], "+z")


def hatbox(m, x, y, z, r, h, tint, stripe):
    n = 16
    m.lathe("paint", (x, y, z), [(0, r * 0.96), (h * 0.72, r * 0.96)], n, 1, tint)
    m.lathe("paint", (x, y, z), [(h * 0.70, r), (h, r), (h + 0.001, 0)], n, 1, stripe)
    m.tube("linen", [(x, y + 0.004, z + r * 0.975), (x, y + h * 0.70, z + r * 0.985)], 0.010, 4, (0, 0, 1), stripe, flat=0.3)


def attic(low):
    m = Mesh(low)
    p = PAGES
    # The east gable: the plan of the plane and the tools.
    with wall(m, "e", 3.86, 1.60, 0.012, 0.012, EAST):
        picture(m, p["plan"], 2.62, 1.52, 0.004, 0.012)
        for x, y, a in ((-1.27, 0.72, 0.7), (1.27, 0.72, -0.7), (-1.27, -0.71, -0.7), (1.24, -0.71, 0.7)):
            tape(m, x, y, 0.016 if y < 0 else 0.0046, a, 0xE8D7A2, 0.16, 0.045)
    with wall(m, "e", 6.06, 1.62, 0.010, 0, EAST):
        tool_board(m, 1.46, 1.04)
    with wall(m, "e", 5.52, 0.56, 0.012, 0.05, EAST):
        picture(m, p["drawing"], 0.42, 0.305, 0, 0.010)
    # The north wall: an old propeller over the stairs, who flew, and the clothes they flew in.
    with wall(m, "n", 14.7, 1.84, 0.010, 0.10, NORTH):
        propeller(m, 2.50)
    with wall(m, "n", 11.22, 1.80, 0.010, 0, NORTH):
        frame(m, p["flight"], 1.02, 0.72, WOOD, 0.05)
    for i, (x, a) in enumerate(((10.36, 0.02), (12.06, -0.02))):
        with wall(m, "n", x, 1.80, 0.010, a, NORTH):
            frame(m, p[f"pilot{i}"], 0.48, 0.60, (RED, TEAL)[i], 0.038)
    with wall(m, "n", 9.35, 1.86, 0.010, 0, NORTH):
        m.box("paint", (0, 0.10, 0.012), (0.62, 0.08, 0.024), 0.004, 0, DARK, "-z")
        with m.at((0.16, 0.0, 0)):
            cap_and_goggles(m)
        with m.at((-0.16, 0.08, 0.008)):
            scarf(m, 0.15, 0.92, RED, CREAM)
    # The west gable: the kite and the skis.
    with wall(m, "w", 4.42, 1.62, 0.008, 0.16, WEST):
        kite(m, p["kite"], 1.22, 1.52)
    for z, a, t in ((2.86, 0.11, 0xB5452F), (3.02, -0.11, 0xB5452F)):
        with wall(m, "w", z, 0.44, 0.010 + 0.034 * (a < 0), a, WEST):
            ski(m, 1.92, t)
    with wall(m, "w", 6.05, 1.72, 0.010, -0.02, WEST):
        frame(m, p["pilot1"], 0.52, 0.66, DARK, 0.04)
    # Under the slope: on the lower beam, and hung from it.
    with wall(m, "s", 3.70, 1.46, 0.012, 0.03, BEAM1):
        sledge(m, 1.15)
    for x, a in ((5.35, 0.16), (5.72, -0.10)):
        with wall(m, "s", x, 1.47, 0.012, a, BEAM1):
            snowshoe(m, 0.46)
    for x, w, h, t, a in ((7.75, 0.62, 0.23, 0x8C4A32, 0.0), (15.35, 0.56, 0.21, 0x35605C, 0.0)):
        with m.at((x, 1.502, 1.44), yaw=PI):
            suitcase(m, 0, 0, 0, w, h, 0.16, t, a)
    hatbox(m, 8.42, 1.502, 1.45, 0.125, 0.20, 0xE7A396, 0x8A3140), hatbox(m, 1.05, 1.502, 1.45, 0.125, 0.20, 0xA9C4B4, TEAL), hatbox(m, 16.10, 1.502, 1.45, 0.120, 0.17, 0xF0D9A6, RED)
    for j in range(3):
        roll(m, (10.55 + 0.05 * j, 1.532 + 0.052 * (j == 2), 1.42 + 0.062 * (j if j < 2 else 0.5)), (11.45 - 0.07 * j, 1.532 + 0.052 * (j == 2), 1.42 + 0.062 * (j if j < 2 else 0.5)), 0.029, (0x5D88B8, 0xEFE0BC, 0x5D88B8)[j], (RED, NAVY, CREAM)[j])
    with wall(m, "s", 11.95, 1.40, 0.010, 1.42, BEAM1):  # a fishing rod along the beam
        m.tube("paint", [(0, -0.95, 0.02), (0, 0.95, 0.02)], (0.012, 0.004), 6, (0, 0, 1), 0xA9672F, caps=True)
        m.lathe("paint", (0.02, -0.70, 0.02), [(0, 0.034), (0.02, 0.034), (0.022, 0.012), (0.034, 0.012), (0.035, 0)], 12, 2, GOLD)
    # On the old wardrobe.
    suitcase(m, 7.15, 2.202, 6.66, 0.60, 0.20, 0.38, 0x6D3B4E), hatbox(m, 7.72, 2.202, 6.66, 0.17, 0.22, 0xEFE3C8, 0x2F8580)
    for j in range(2):
        roll(m, (7.98, 2.235, 6.52 + 0.075 * j), (8.44, 2.235, 6.56 + 0.075 * j), 0.032, 0xEFE0BC, (RED, NAVY)[j])
    # The work: the wing with its patches, needle and thread; the plan on the table with the missing spanner.
    flat_page(m, p["patch"], 13.62, 4.05, 0.36, 0.30, 0.10, WING_TOP)
    flat_page(m, p["patch2"], 13.62, 3.16, 0.30, 0.23, -0.2, WING_TOP)
    for side, page, x, w, h in (("s", "patch2", 13.79, 0.27, 0.20), ("s", "patch", 14.11, 0.20, 0.17), ("n", "patch", 13.79, 0.24, 0.20)):  # on the body
        with wall(m, side, x, 0.725, 0.004, 0.06, 3.85 if side == "s" else 3.35):
            picture(m, p[page], w, h)
    thread = np.array([(13.76, 4.17), (13.86, 4.19), (13.88, 4.10), (13.84, 4.02)])
    q = curve(thread, 2 if low else 5)
    m.tube("linen", np.stack([q[:, 0], 0 * q[:, 0] + WING_TOP + 0.002, q[:, 1]], -1), 0.0028, 4, (0, 1, 0), 0xB0302A)
    m.tube("paint", [(13.84, WING_TOP + 0.003, 4.02), (13.90, WING_TOP + 0.003, 3.93)], 0.0028, 4, (0, 1, 0), 0xE6ECEF, caps=True)
    flat_page(m, p["part"], 11.02, 4.60, 0.60, 0.42, 0.10, 0.4525)
    with m.at((11.23, 0.4555, 4.42), yaw=0.5):
        m.box("paint", (0, 0, 0), (0.26, 0.004, 0.030), 0, 0, 0xE7C27A, "-y")
        for i in range(0 if low else 12):
            m.box("paint", (-0.115 + 0.021 * i, 0.0024, 0.008), (0.002, 0.0006, 0.010 if i % 2 else 0.014), 0, 0, INK, "-y")
    with m.at((10.80, 0.4535, 4.46), yaw=-0.7):
        for a, w, d, h in ((0, 0.16, 0.022, 0.0040), (0.085, 0.050, 0.050, 0.0052), (-0.085, 0.044, 0.044, 0.0052)):
            m.box("paint", (a, h / 2, 0), (w, h, d), 0, 0, STEEL, "-y")
    m.tube("paint", [(10.98, 0.4562, 4.80), (11.14, 0.4562, 4.77)], 0.0036, 5, (0, 1, 0), RED, caps=True)
    flat_page(m, p["drops"], 13.55, 4.30, 1.35, 0.90, 0.14, 0.0045)
    flat_page(m, p["red cloth"], 10.35, 3.30, 1.60, 0.587, -0.22, 0.0045)
    for i, (x, z, a, k, t) in enumerate(((13.06, 4.06, 0.4, 0.075, RED), (13.10, 4.03, 1.5, 0.065, TEAL), (13.05, 4.02, 2.6, 0.060, RED))):  # scraps, on one heap on the sheet
        q = np.array([(-1, -0.6), (0.9, -0.8), (0.3, 0.9)]) * k
        with m.at((x, 0.006 + 0.001 * i, z), yaw=a):
            m.add("linen", [(u, 0, v) for u, v in q], [(0, 1, 2)], q, (0, 1, 0), t, (0, 1, 0), shift=False)
    rag_rug(m, 6.95, 2.60, 0.98)
    # On the upper beam: the banner, and the oars of a boat long sold.
    with wall(m, "s", 10.95, 2.16, 0.010, 0, BEAM2):
        streamer(m, p["banner"], 3.0, 0.50)
    for k in (0, 1):
        with wall(m, "s", 4.45 + 0.1 * k, 2.05 + 0.13 * k, 0.012 + 0.036 * k, PI / 2 + (0.035 if k else -0.03), BEAM2):
            oar(m, 2.5, (RED, TEAL)[k])
    # Over the way down.
    with wall(m, "n", 3.95, 1.80, 0.010, 0, NORTH):
        lifebelt(m, 0.40)
    for s in (-1, 1):
        with wall(m, "n", 3.95 + s * 1.30, 1.80, 0.010, s * 0.03, NORTH):
            frame(m, p["flight" if s > 0 else "pilot0"], 0.86 if s > 0 else 0.56, 0.62 if s > 0 else 0.70, (WOOD, MUSTARD)[s < 0], 0.045)
    # Cobwebs where nobody dusts.
    web(m, (0.012, 2.36, 6.35), (0.012, 1.80, 6.98), (0.012, 2.36, 6.98))
    web(m, (17.2, 2.36, 6.985), (17.985, 1.75, 6.985), (17.985, 2.36, 6.985))
    web(m, (6.32, 1.52, 1.515), (5.98, 1.74, 1.515), (6.32, 1.74, 1.515), 4)
    # The paper glider beside the chimney.
    with m.at((7.62, 2.22, 2.62), yaw=0.7, roll=0.05):
        glider(m, 0.92)
        for x in (-0.16, 0.24):
            m.tube("linen", [(x, 0.02, 0), (0.05, 0.275, 0)], 0.0018, 4, (0, 0, 1), CREAM)
    return m


WING_TOP = 0.5835
PAGES = pages()

if __name__ == "__main__":
    export("attic", attic, sheet)
