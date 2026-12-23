"""The nursery in the middle of a game (house/life-nursery).

    blender -b --factory-startup --python-exit-code 1 -P assets/blender/life_nursery.py

The children play the flight of the red aeroplane from the attic: it hangs among clouds and paper darts, flies over
the town they painted on a long roll of paper, and a road of tape leads from the castle to the dollhouse. The board
low on the wall keeps the score of cats and mice.
"""
import math
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import Mesh  # noqa: E402
from life import DARK, PI, TAU, WOOD, cutout, export, frame, picture, tape, wall  # noqa: E402
from prints import Sheet, crayon, curve, scribble  # noqa: E402

RED, YELLOW, GREEN, BLUE, WHITE, VIOLET, TEAL = 0xD9503F, 0xE8B23C, 0x5E9E5A, 0x4F8FC0, 0xF7F2E6, 0x8B6BB1, 0x2F8580
NORTH, WEST, EAST = 5.95, 0.05, 5.95

sheet = Sheet(1024, 384, 0xF2E8CE)


def aeroplane(p, x, y, s, c=0xD9503F):
    p.blob([(x - 34 * s, y + 3 * s), (x - 10 * s, y + 9 * s), (x + 20 * s, y + 8 * s), (x + 30 * s, y), (x + 20 * s, y - 8 * s), (x - 10 * s, y - 6 * s)], c)
    p.poly([(x - 36 * s, y + 2 * s), (x - 42 * s, y + 20 * s), (x - 28 * s, y + 18 * s), (x - 22 * s, y + 5 * s)], c)
    for d in (14, -12):
        p.rect(x - 8 * s, y + d * s, x + 18 * s, y + (d + 4) * s, 0xE8B23C)
    p.line([(x - 4 * s, y - 10 * s), (x - 2 * s, y + 16 * s)], 2 * s, 0x5A3A24), p.line([(x + 13 * s, y - 10 * s), (x + 15 * s, y + 16 * s)], 2 * s, 0x5A3A24)
    p.line([(x + 32 * s, y - 13 * s), (x + 32 * s, y + 13 * s)], 3.4 * s, 0x5A3A24), p.disc(x + 4 * s, y + 13 * s, 6 * s, None, 0x9C8B80), p.disc(x - 1 * s, y + 19 * s, 4 * s, None, 0xC9A79A), p.disc(x + 8 * s, y + 19 * s, 4 * s, None, 0xC9A79A)


def pages():
    s, P = sheet, {}
    r = np.random.default_rng(5)
    # The town on a roll of paper.
    p = P["town"] = s.page(0, 0, 560, 206, 0xF6F0DE)
    for k in range(26):  # a sky in broad strokes
        y = 88 + k * 4.6
        p.line([(6 + r.uniform(0, 26), y), (280, y + r.uniform(-4, 4)), (552 - r.uniform(0, 30), y + r.uniform(-3, 3))], 5, 0xA9D4E8, 0.8)
    p.disc(500, 176, 17, None, 0xF0B43C)
    for a in np.linspace(0, TAU, 11)[:-1]:
        p.line([(500 + 21 * math.cos(a), 176 + 21 * math.sin(a)), (500 + 31 * math.cos(a), 176 + 31 * math.sin(a))], 4, 0xF0B43C)
    x = 14
    for i, (w, h, c, t) in enumerate(((52, 62, RED, BLUE), (40, 92, YELLOW, RED), (66, 48, TEAL, YELLOW), (38, 78, 0xE98A6D, VIOLET), (58, 58, BLUE, RED), (44, 100, 0xC9A4D6, TEAL), (62, 52, GREEN, RED), (42, 80, YELLOW, BLUE), (60, 46, RED, GREEN))):
        p.poly([(x, 22), (x + w, 22), (x + w + r.uniform(-3, 3), 22 + h), (x + r.uniform(-3, 3), 22 + h)], c, 0.94)
        if i % 3 != 1:
            p.poly([(x - 5, 22 + h), (x + w / 2, 22 + h + 24), (x + w + 5, 22 + h)], t)
        for a in range(int(w // 20)):
            for b in range(int(h // 24)):
                p.rect(x + 7 + a * 18, 34 + b * 22, x + 17 + a * 18, 46 + b * 22, 0xFFF3C4)
        x += w + 9
    p.line([(0, 14), (180, 18), (380, 12), (560, 17)], 12, 0x8A8F96), p.line([(0, 14), (180, 18), (380, 12), (560, 17)], 2, 0xFFFFFF)
    aeroplane(p, 236, 158, 1.05)
    for k in range(7):
        p.disc(178 - k * 17, 158 + 6 * math.sin(k), 5 + (k % 2) * 2, 4, 0xFFFFFF, 0.9)
    for cx, cy in ((96, 176), (380, 180)):
        for a, b, q in ((0, 0, 13), (15, 4, 15), (31, -1, 11)):
            p.disc(cx + a, cy + b, q, q * 0.8, 0xFFFFFF)
    for hx, c in ((548, RED), (18, BLUE)):  # a hand that leaned on it
        p.disc(hx - 8, 96, 8, 9, c, 0.8)
        for k in range(4):
            p.disc(hx - 16 + k * 5, 110 + (k % 3) * 2, 2.4, 6, c, 0.8)
    p.brush(0.03, 5, 3)
    # The board with the score.
    p = P["board"] = s.page(562, 0, 230, 150, 0x35524A)
    p.brush(0.10, 14, 4)
    chalk = 0xEFEDE0
    for a, b, c, d in ((94, 26, 94, 116), (124, 26, 124, 116), (66, 56, 152, 56), (66, 86, 152, 86)):
        p.line([(a, b), (c, d)], 2.6, chalk, 0.9, True, 0.4)
    for x, y, k in ((80, 101, 0), (109, 71, 0), (138, 41, 0), (109, 101, 1), (80, 71, 1), (138, 71, 1), (80, 41, 2)):
        if k == 0:  # mice win
            p.disc(x, y, 8, 7, 0xF0B8A8), p.disc(x - 6, y + 8, 4.4, None, 0xF0B8A8), p.disc(x + 6, y + 8, 4.4, None, 0xF0B8A8)
        elif k == 1:
            p.poly([(x - 9, y - 7), (x + 9, y - 7), (x + 9, y + 11), (x + 3, y + 5), (x - 3, y + 5), (x - 9, y + 11)], 0xF0C264)
    p.line([(70, 111), (148, 31)], 3, RED, 0.9)
    p.text(12, 124, 13, "MICE", 0xF0B8A8, 2.2), p.text(172, 124, 13, "CATS", 0xF0C264, 2.2)
    for k in range(7):
        p.line([(14 + k * 7 - (30 if k == 4 else 0), 92 + (0 if k == 4 else 0)), (14 + k * 7 + (2 if k != 4 else 0), 112)], 2.2, chalk, 0.9, False)
    for k in range(3):
        p.line([(176 + k * 8, 92), (178 + k * 8, 112)], 2.2, chalk, 0.9, False)
    p.disc(196, 40, 22, 9, chalk, 0.13), p.disc(30, 40, 18, 12, chalk, 0.10)
    # The kite.
    p = P["kite"] = s.page(794, 0, 130, 170, RED)
    p.poly([(0, 110), (65, 110), (65, 170), (0, 170)], YELLOW), p.poly([(65, 0), (130, 0), (130, 110), (65, 110)], BLUE), p.poly([(0, 0), (65, 0), (65, 110), (0, 110)], TEAL)
    p.line([(65, 0), (65, 170)], 3, 0x5A3A24), p.line([(0, 110), (130, 110)], 3, 0x5A3A24)
    for k in (-1, 1):
        p.disc(65 + k * 20, 118, 9, 11, WHITE), p.disc(65 + k * 18, 116, 4, 5, 0x222222)
    p.line([(42, 88), (65, 74), (88, 88)], 5, WHITE), p.brush(0.04)
    # Letters with pictures.
    for i, (ch, c) in enumerate((("A", RED), ("B", BLUE), ("C", YELLOW), ("D", GREEN), ("E", VIOLET), ("F", TEAL))):
        p = P["abc%d" % i] = s.page(562 + (i % 3) * 62, 152 + (i // 3) * 78, 60, 76, 0xFDF8EC)
        p.rect(0, 0, 60, 7, c), p.rect(0, 69, 60, 76, c)
        p.text(18, 42, 21, ch, c, 4.4)
        if i == 0:
            aeroplane(p, 30, 22, 0.55)
        elif i == 1:
            p.poly([(14, 14), (46, 14), (30, 36)], BLUE), p.disc(30, 20, 5, None, WHITE)
        elif i == 2:
            p.disc(30, 21, 9, 8, 0xE08A3C), p.poly([(22, 24), (23, 36), (30, 28)], 0xE08A3C), p.poly([(38, 24), (37, 36), (30, 28)], 0xE08A3C)
        elif i == 3:
            p.disc(30, 22, 11, None, GREEN), p.disc(30, 22, 5, None, 0xFDF8EC)
        elif i == 4:
            p.disc(28, 20, 11, 8, 0x9AA4B4), p.disc(40, 24, 7, None, 0x9AA4B4), p.line([(46, 22), (50, 12)], 3, 0x9AA4B4)
        else:
            p.disc(28, 22, 12, 7, 0xE98A6D), p.poly([(40, 22), (50, 30), (50, 14)], 0xE98A6D), p.disc(21, 24, 1.6, None, 0x222222)
    # Two drawings at the height of whoever is small.
    p = P["castle"] = s.page(750, 172, 124, 92, 0xFBF6EA)
    for x, h, c in ((14, 34, BLUE), (40, 48, YELLOW), (66, 60, RED), (90, 40, GREEN)):
        scribble(p, x, 10, x + 20, 10 + h, c, 3.6, 8)
    p.disc(76, 78, 6, 5, 0x9C8B80), p.disc(71, 84, 3.6, None, 0xC9A79A), p.disc(81, 84, 3.6, None, 0xC9A79A)
    crayon(p, [(84, 74), (84, 90)], 0x5A3A24, 2), p.poly([(85, 90), (98, 86), (85, 81)], RED)
    p = P["flight"] = s.page(876, 172, 146, 100, 0xF4F0E2)
    aeroplane(p, 78, 52, 1.1)
    crayon(p, [(6, 22), (30, 30), (12, 40), (36, 48)], 0x7FB4D6, 3), crayon(p, [(0, 8), (50, 14), (100, 6), (146, 12)], GREEN, 5)
    return P


def biplane(m, s=1.0):
    """The red aeroplane as a toy, its nose at +x."""
    prof = [(-0.30, 0.012), (-0.18, 0.030), (0.02, 0.048), (0.14, 0.052), (0.20, 0.046), (0.215, 0.030), (0.218, 0)]
    m.lathe("paint", (0, 0, 0), [(a * s, b * s) for a, b in prof], 12, 0, RED)
    m.lathe("paint", (0, 0, 0), [(0.216 * s, 0.016 * s), (0.236 * s, 0.014 * s), (0.244 * s, 0)], 8, 0, YELLOW)
    for y, w in ((0.085, 0.56), (-0.040, 0.50)):
        m.box("paint", (0.075 * s, y * s, 0), (0.13 * s, 0.012 * s, w * s), 0.004, 2, YELLOW)
        for k in (-1, 1):
            m.box("paint", (0.075 * s, y * s, k * (w / 2 - 0.03) * s), (0.132 * s, 0.014 * s, 0.03 * s), 0.004, 2, RED)
    for k in (-1, 1):
        for x in (0.03, 0.12):
            m.box("paint", (x * s, 0.022 * s, k * 0.17 * s), (0.008 * s, 0.115 * s, 0.008 * s), 0, 1, DARK, "-y+y")
        m.lathe("paint", (0.10 * s, -0.095 * s, k * 0.07 * s), [(-0.009 * s, 0), (-0.009 * s, 0.028 * s), (0.009 * s, 0.028 * s), (0.009 * s, 0)], 12, 2, DARK)
        m.box("paint", (0.10 * s, -0.068 * s, k * 0.055 * s), (0.01 * s, 0.06 * s, 0.008 * s), 0, 1, DARK, "-y+y")
    m.box("paint", (-0.265 * s, 0.006 * s, 0), (0.07 * s, 0.009 * s, 0.20 * s), 0.003, 2, YELLOW)
    m.box("paint", (-0.275 * s, 0.045 * s, 0), (0.065 * s, 0.08 * s, 0.009 * s), 0.003, 1, YELLOW)
    m.box("paint", (0.238 * s, 0, 0), (0.007 * s, 0.17 * s, 0.022 * s), 0.002, 1, WOOD, roll=0.0, pitch=0.5)


def dart(m, s, tint):
    """A folded paper aeroplane, its nose at +x; seen from both sides."""
    nose, tail = np.array([0.16, 0, 0]) * s, -0.13 * s
    for k in (-1, 1):
        wing = np.array([nose, (tail, 0.012 * s, k * 0.012 * s), (tail, 0.030 * s, k * 0.105 * s)])
        keel = np.array([nose, (tail, 0.012 * s, k * 0.012 * s), (tail, -0.05 * s, 0)])
        for P in (wing, keel):
            n = np.cross(P[1] - P[0], P[2] - P[0])
            n = n / np.linalg.norm(n)
            for sign in (1, -1):
                m.add("paint", P + n * sign * 0.0006, [(0, 1, 2)], P[:, [0, 2]], n * sign, tint, n * sign, shift=False)


def cloud(m, w):
    """A cloud of three discs of card, thick enough to see from the side."""
    for x, y, r, z in ((-0.30, -0.02, 0.20, 0.0), (0.0, 0.05, 0.28, 0.004), (0.31, -0.03, 0.19, 0.002)):
        prof = [(-0.012 - z, 0), (-0.012 - z, r * w - 0.006), (0, r * w), (0.012 + z, r * w - 0.006), (0.012 + z, 0)]
        m.lathe("paint", (x * w, y * w, 0), prof, 16, 2, WHITE)


def teddy(m):
    """A bear that sits with its back to the wall; 0.27 high, 0.17 deep."""
    fur, light = 0xB97F4A, 0xE9CC9A
    ball = lambda c, r, t, n=10: m.lathe("linen", c, [(math.sin(a) * r[1], math.cos(a) * r[0]) for a in np.linspace(-PI / 2, PI / 2, 5 if m.low else 7)], n, 1, t, squash=(1, r[2] / r[0]))
    ball((0, 0.085, 0.075), (0.066, 0.085, 0.056), fur), ball((0, 0.205, 0.080), (0.060, 0.056, 0.052), fur, 12)
    ball((0, 0.190, 0.122), (0.026, 0.022, 0.018), light, 8)
    m.lathe("paint", (0, 0.197, 0.139), [(-0.006, 0), (0, 0.009), (0.006, 0)], 6, 1, 0x2B211C)
    for s in (-1, 1):
        ball((s * 0.046, 0.250, 0.076), (0.022, 0.022, 0.012), fur, 8), ball((s * 0.078, 0.105, 0.095), (0.026, 0.048, 0.026), fur, 8)
        m.lathe("linen", (s * 0.046, 0.030, 0.095), [(0, 0.030), (0.03, 0.031), (0.07, 0.030), (0.085, 0.018), (0.086, 0)], 8, 2, fur)
        m.lathe("linen", (s * 0.046, 0.030, 0.182), [(0, 0.020), (0.001, 0)], 8, 2, light)
        m.lathe("paint", (s * 0.023, 0.216, 0.128), [(-0.005, 0), (0, 0.006), (0.005, 0)], 6, 1, 0x2B211C)
        m.box("linen", (s * 0.024, 0.153, 0.130), (0.036, 0.026, 0.010), 0.004, 0, RED)


def toy_shelf(m):
    """High on the wall over the letters: the bear, a train, a drum and rings on a stick."""
    m.box("paint", (0, -0.012, 0.10), (1.36, 0.024, 0.19), 0.005, 0, RED, "-z")
    for x in (-0.5, 0.5):
        m.box("paint", (x, -0.075, 0.055), (0.024, 0.104, 0.10), 0.005, 1, BLUE, "-z+y")
    with m.at((0.48, 0.0, 0.012)):
        teddy(m)
    for i, (x, t) in enumerate(((0.20, RED), (0.045, YELLOW), (-0.11, GREEN))):  # the train runs to the viewer's right
        m.box("paint", (x - 0.12, 0.045, 0.10), (0.13, 0.05, 0.085), 0.006, 0, t)
        for dx in (-0.038, 0.038):
            for z in (0.055, 0.145):
                m.lathe("paint", (x - 0.12 + dx, 0.021, z), [(-0.006, 0), (-0.006, 0.020), (0.006, 0.020), (0.006, 0)], 10, 2, DARK)
        if i < 2:
            for k in range(2):
                m.box("paint", (x - 0.15 + 0.06 * k, 0.088, 0.10), (0.045, 0.035, 0.05), 0.004, 0, (BLUE, WHITE, VIOLET)[(i + k) % 3], "-y", yaw=0.2 * k)
    m.box("paint", (-0.205, 0.095, 0.10), (0.055, 0.055, 0.08), 0.005, 1, RED, "-y")
    m.lathe("paint", (-0.262, 0.068, 0.10), [(0, 0.014), (0.045, 0.014), (0.055, 0.022), (0.065, 0.022), (0.065, 0)], 10, 1, DARK)
    m.lathe("paint", (-0.47, 0.0, 0.10), [(0, 0.075), (0.014, 0.078), (0.014, 0.072), (0.106, 0.072), (0.106, 0.078), (0.12, 0.075), (0.12, 0)], 16, 1, WHITE)
    for k in range(8):
        a = k * TAU / 8
        m.box("paint", (-0.47 + 0.0735 * math.cos(a), 0.06, 0.10 + 0.0735 * math.sin(a)), (0.010, 0.09, 0.006), 0, 1, RED, "-y+y", yaw=PI / 2 - a, roll=0.35 * (-1) ** k)


def nursery(low):
    m = Mesh(low)
    p = PAGES
    # The sky under the ceiling.
    top = 2.545
    thread = lambda x, y, z: m.tube("paint", [(x, y, z), (x, top, z)], 0.0018, 3, (1, 0, 0), WHITE)
    with m.at((3.15, 2.345, 2.95), yaw=0.75, roll=0.08):
        biplane(m, 1.12)
    thread(3.15, 2.42, 2.95)
    for x, z, w, yaw in ((2.35, 2.35, 0.50, 0.2), (3.95, 2.45, 0.44, -0.3), (2.35, 4.15, 0.40, 0.1)):
        with m.at((x, 2.36, z), yaw=yaw):
            cloud(m, w)
        thread(x, 2.36 + 0.24 * w, z)
    for i, (x, z, yaw, s, t) in enumerate(((3.80, 1.55, 2.4, 1.0, WHITE), (2.75, 1.75, 0.6, 0.9, 0xF3C6B4), (3.95, 4.55, -0.9, 1.0, 0xBFDDEB), (3.05, 4.85, 2.0, 0.85, WHITE), (4.35, 2.95, 1.2, 0.8, 0xF6E0A0))):
        with m.at((x, 2.29 + 0.05 * (i % 3), z), yaw=yaw, roll=0.12):
            dart(m, s, t)
        thread(x, 2.295 + 0.05 * (i % 3), z)
    # The town, taped up over the castle.
    with wall(m, "e", 3.28, 1.56, 0.012, -0.018, EAST):
        picture(m, p["town"], 2.24, 0.824, 0, 0.012)
        for x, y, a in ((-1.08, 0.40, 0.7), (1.08, 0.40, -0.7), (0.35, 0.41, 0.0), (-1.10, -0.39, -0.7), (1.10, -0.39, 0.6)):
            tape(m, x, y, 0.0125 if y < 0 else 0.0015, a, (RED, BLUE, GREEN)[int(abs(x * 7)) % 3], 0.12, 0.035)
    # The board, low enough for everybody, with its ledge of chalk.
    with wall(m, "w", 3.30, 0.80, 0.010, 0, WEST):
        frame(m, p["board"], 1.06, 0.71, WOOD, 0.035, 0.024)
        m.box("paint", (0, -0.372, 0.030), (0.80, 0.016, 0.055), 0.003, 0, WOOD, "-z")
        for i, (x, t) in enumerate(((0.22, WHITE), (0.14, 0xF0B8A8), (0.02, 0xF0C264), (-0.24, WHITE))):
            m.lathe("paint", (x, -0.357, 0.036), [(0, 0.0065), (0.055, 0.0065), (0.055, 0)], 6, 0, t)
        m.box("paint", (-0.12, -0.346, 0.034), (0.10, 0.036, 0.038), 0.006, 0, 0x8C6A4A)
    # The kite with its tail along the wall.
    with wall(m, "w", 1.75, 1.72, 0.012, 0.30, WEST):
        page = p["kite"]
        cutout(m, page, 0.72, 0.94, [(65, 0), (2, 110), (65, 169), (128, 110)], 0.004, 0.03)
    q = np.linspace(0, 1, 9 if low else 26)
    c = np.stack([np.full(len(q), WEST + 0.016), 1.28 - 0.34 * np.sin(q * 5.2) * (0.4 + 0.6 * q) * 0.55, 1.57 - 1.42 * q], -1)
    m.tube("paint", c, 0.004, 4, (1, 0, 0), WHITE)
    for i in range(6):
        k = int((i + 0.7) / 6 * (len(q) - 1))
        with m.at(c[k] + [0.004, 0, 0], yaw=PI / 2, roll=0.5 * math.sin(i * 2)):
            for s in (-1, 1):
                P = np.array([(0, 0, 0.004), (s * 0.06, 0.036, 0.002), (s * 0.06, -0.036, 0.002)])
                m.add("linen", P, [(0, 1, 2)], P[:, :2], (0, 0, 1), (RED, YELLOW, BLUE, GREEN)[i % 4], (0, 0, 1))
    # Letters over the door side, and the shelf.
    for i in range(6):
        with wall(m, "n", 0.42 + i * 0.335, 1.56 + 0.03 * math.sin(i * 2.2), 0.012, 0.05 * math.sin(i * 3.1), NORTH):
            picture(m, p[f"abc{i}"], 0.27, 0.342)
            m.lathe("paint", (0, 0.145, 0), [(0, 0.004), (0.006, 0.011), (0.013, 0.011), (0.015, 0)], 7, 2, (BLUE, RED, GREEN)[i % 3])
    with wall(m, "n", 1.26, 1.92, 0.0, 0, NORTH):
        toy_shelf(m)
    for page, side, face, x, y, a in (("castle", "n", NORTH, 1.05, 0.50, 0.05), ("flight", "n", NORTH, 4.20, 0.50, -0.04)):
        with wall(m, side, x, y, 0.014, a, face):
            picture(m, p[page], 0.38, 0.27, 0, 0.012)
            for k in (-1, 1):
                tape(m, k * 0.17, 0.125, 0.0012, -k * 0.7, (RED, BLUE)[k > 0], 0.06, 0.02)
    # The road of tape from the castle to the dollhouse.
    way = curve([(4.10, 2.95), (3.75, 2.45), (4.0, 1.95), (3.55, 1.55), (3.0, 1.45), (2.80, 1.10)], 3 if low else 9)
    g = np.gradient(way, axis=0)
    g = g / np.linalg.norm(g, axis=1, keepdims=True)
    side = np.stack([-g[:, 1], g[:, 0]], -1)
    ln = np.r_[0, np.cumsum(np.linalg.norm(np.diff(way, axis=0), axis=1))]
    strip = lambda i, j, w, y, t, off=0: m.grid("paint", np.stack([np.stack([(way + side * (off + k * w))[i:j, 0], np.full(j - i, y), (way + side * (off + k * w))[i:j, 1]], -1) for k in (-1, 1)], 1), (0, 1, 0), None, t, (0, 1, 0))
    strip(0, len(way), 0.095, 0.0045, 0x6F7780)
    for k in (-1, 1):
        strip(0, len(way), 0.006, 0.0060, WHITE, k * 0.080)
    for i in range(0, len(way) - 1, 2):
        strip(i, i + 2, 0.007, 0.0062, WHITE)
    return m


PAGES = pages()

if __name__ == "__main__":
    export("nursery", nursery, sheet)
