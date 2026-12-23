"""The bedroom after the ball (house/life-bedroom).

    blender -b --factory-startup --python-exit-code 1 -P assets/blender/life_bedroom.py

Somebody came home late, threw the gown over the screen, put the masks back on the wall and fell into bed. Confetti
leads from the door to the bed, paper lanterns still burn on their string, and the invitation is stuck to the mirror.
"""
import math
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import Mesh  # noqa: E402
from life import CREAM, DARK, GLOW, PI, TAU, beads, cutout, export, frame, line, lit, oval, picture, wall  # noqa: E402
from prints import Sheet, curve  # noqa: E402

CORAL, GOLD, NAVY, VIOLET, SKY, WHITE, WARM = 0xD9583F, 0xD9A23E, 0x22365A, 0x8B6BB1, 0x7FB4D6, 0xF7F2E6, 0xF0DDB4
SOUTH, NORTH, WEST, EAST = 0.0, 5.95, 0.05, 6.95

sheet = Sheet(1024, 256, 0xD9A23E)


def dots(a, b, n):
    return [(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t) for t in np.linspace(0, 1, n)]


def pages():
    s, P = sheet, {}
    # The night sky: a cat that has chased a mouse round the pole since the beginning.
    p = P["sky"] = s.page(0, 0, 420, 232, 0x1F3158)
    p.brush(0.10, 16, 4)
    for k in range(3):
        a = np.linspace(0, TAU, 60)
        p.line(np.stack([210 + (60 + 45 * k) * 1.25 * np.cos(a), 116 + (34 + 32 * k) * np.sin(a)], -1), 0.9, 0x6E86B8, 0.7, False)
    for i in range(90):
        x, y = p.rng.uniform(12, 408), p.rng.uniform(12, 220)
        p.disc(x, y, p.rng.uniform(0.7, 1.7), None, 0xF3E3B4)
    cat = [(52, 150), (74, 176), (84, 158), (106, 160), (118, 178), (130, 152), (120, 128), (92, 120), (60, 128), (52, 150)]
    back = [(120, 128), (150, 112), (190, 104), (214, 84), (190, 74), (150, 82), (112, 88), (92, 120)]
    tail = [(214, 84), (240, 96), (246, 124), (232, 136)]
    mouse = [(300, 96), (318, 116), (344, 114), (360, 96), (344, 82), (316, 82), (300, 96)]
    ears = [(344, 114), (350, 130), (362, 122), (358, 104)]
    mt = [(300, 96), (280, 88), (268, 100), (254, 94)]
    for q, c in ((cat, 0xF1C66A), (back, 0xF1C66A), (tail, 0xF1C66A), (mouse, 0xF3A48C), (ears, 0xF3A48C), (mt, 0xF3A48C)):
        p.line(q, 1.8, c, 0.9, False)
        for x, y in q:
            p.disc(x, y, 3.6, None, 0xFFF3CF)
    p.disc(384, 190, 20, None, 0xF6E3A8), p.disc(376, 196, 18, None, 0x1F3158)
    p.disc(74, 142, 2.6, None, 0xFFF3CF), p.disc(100, 142, 2.6, None, 0xFFF3CF)
    for a, b, c, d in ((0, 0, 420, 9), (0, 223, 420, 232), (0, 0, 9, 232), (411, 0, 420, 232)):
        p.rect(a, b, c, d, 0xE9CF96)
    # Masks.
    p = P["cat"] = s.page(422, 0, 130, 110, 0xD9A23E)
    p.fill(0xE0A13A), p.disc(65, 30, 28, 18, 0xFFF0D2)
    for k in (-1, 1):
        p.poly([(65 + k * 24, 84), (65 + k * 54, 108), (65 + k * 58, 62)], 0xD9583F)
        p.blob([(65 + k * 10, 54), (65 + k * 26, 68), (65 + k * 46, 64), (65 + k * 32, 48)], 0x1B1420), p.line([(65 + k * 8, 52), (65 + k * 26, 72), (65 + k * 50, 67)], 3, 0xFFF0D2)
        for j in range(3):
            p.line([(65 + k * 24, 30 - j * 6), (65 + k * 60, 36 - j * 11)], 1.8, 0x7A3E22)
        p.line([(65 + k * 7, 98), (65 + k * 5, 76)], 5, 0xB9622A)
    p.line([(65, 100), (65, 76)], 5, 0xB9622A), p.poly([(56, 42), (74, 42), (65, 32)], 0xD9583F), p.line([(52, 24), (65, 18), (78, 24)], 2.4, 0x7A3E22)
    p = P["mouse"] = s.page(554, 0, 130, 110, 0xB7A9A0)
    for k in (-1, 1):
        p.disc(65 + k * 40, 84, 25, 25, 0xE7A396)
        p.blob([(65 + k * 9, 50), (65 + k * 22, 62), (65 + k * 38, 57), (65 + k * 24, 44)], 0x1B1420), p.line([(65 + k * 8, 50), (65 + k * 22, 66), (65 + k * 42, 60)], 2.6, 0xFFF0D2)
    p.disc(65, 28, 10, 8, 0xD9583F), p.line([(65, 20), (65, 13)], 2, 0x5A4038)
    p = P["moon"] = s.page(686, 0, 110, 110, 0xF0E3B8)
    p.brush(0.05), p.blob([(28, 62), (42, 72), (56, 66), (44, 58)], 0x22365A), p.blob([(62, 66), (74, 72), (88, 62), (74, 58)], 0x22365A)
    p.line([(56, 60), (50, 40), (60, 38)], 2.6, 0xB98F5E), p.line([(38, 28), (56, 20), (76, 30)], 3.6, 0xD9583F), p.disc(30, 40, 9, 7, 0xE7A396, 0.7), p.disc(82, 40, 9, 7, 0xE7A396, 0.7)
    p.poly([(46, 104), (55, 84), (64, 104)], 0xD9A23E)
    # The mirror, with the room and its lanterns in it, and the invitation.
    p = P["mirror"] = s.page(798, 0, 130, 170, 0x7F95C6)
    p.rect(0, 0, 130, 60, 0x55699E), p.brush(0.05), p.rect(84, 58, 122, 128, 0x3D66C4), p.rect(101, 58, 104, 128, 0xDDE4F2), p.rect(84, 92, 122, 95, 0xDDE4F2)
    p.rect(8, 40, 74, 62, 0x34507E), p.rect(8, 62, 13, 140, 0x34507E), p.rect(69, 62, 74, 140, 0x34507E), p.rect(4, 138, 78, 145, 0x22365A), p.rect(14, 60, 68, 66, 0xEFEAE0)
    for i, (x, y) in enumerate(((14, 158), (38, 152), (64, 150), (90, 152), (116, 158))):
        p.disc(x, y, 7, 8, (0xFFC46A, 0xF2794A)[i % 2])
    p.poly([(20, 0), (44, 0), (110, 170), (90, 170)], 0xFFFFFF, 0.16), p.poly([(56, 0), (64, 0), (126, 160), (120, 162)], 0xFFFFFF, 0.14)
    p = P["card"] = s.page(930, 0, 90, 120, 0xFBF3DF)
    for a, b, c, d in ((5, 5, 85, 7), (5, 113, 85, 115), (5, 5, 7, 115), (83, 5, 85, 115)):
        p.rect(a, b, c, d, 0xD9A23E)
    p.disc(45, 84, 17, None, 0xD9A23E), p.disc(52, 89, 15, None, 0xFBF3DF)
    p.text(16, 40, 13, "BALL", 0xD9583F, 2.4), p.text(20, 20, 9, "AT 8", 0x22365A, 1.6)
    # A picture over the screen: the house by night, one window still lit.
    p = P["night"] = s.page(422, 112, 260, 140, 0x2B4478)
    p.brush(0.07), p.disc(206, 104, 17, None, 0xF6E3A8)
    p.blob([(-10, 30), (60, 46), (150, 34), (270, 52), (270, -10), (-10, -10)], 0x1B2A4A)
    for x, w, h in ((40, 34, 42), (84, 50, 58), (146, 30, 36)):
        p.rect(x, 30, x + w, 30 + h, 0x3A5486), p.poly([(x - 6, 30 + h), (x + w / 2, 30 + h + 26), (x + w + 6, 30 + h)], 0x8C4036)
    for x, y, c in ((92, 62, 0xFFC46A), (114, 62, 0x24365E), (92, 40, 0x24365E), (114, 40, 0x24365E), (50, 44, 0x24365E), (155, 42, 0x24365E)):
        p.rect(x, y, x + 12, y + 14, c)
    for i in range(22):
        p.disc(p.rng.uniform(4, 256), p.rng.uniform(100, 136), 1.4, None, 0xF3E3B4)
    p.brush(0.04, 5, 2)
    # A drawing for whoever is very small.
    p = P["dance"] = s.page(684, 172, 112, 82, 0xFBF6EA)
    for x, c, d in ((38, 0xD9583F, 1), (72, 0x4F74B8, -1)):
        p.poly([(x - 12, 14), (x + 12, 14), (x + 3, 42), (x - 3, 42)], c), p.disc(x, 50, 8, None, 0x9C8B80), p.disc(x - 7, 59, 5.5, None, 0xC9A79A), p.disc(x + 7, 59, 5.5, None, 0xC9A79A)
        p.disc(x - 3, 51, 1.2, None, 0x222222), p.disc(x + 3, 51, 1.2, None, 0x222222), p.line([(x + d * 4, 36), (x + d * 17, 40)], 2.6, 0x9C8B80), p.line([(x, 14), (x - d * 14, 8), (x - d * 20, 16)], 1.8, 0xC47C70)
    for i in range(16):
        p.disc(p.rng.uniform(6, 106), p.rng.uniform(4, 78), 1.8, None, (0xD9583F, 0x7FB4D6, 0x8B6BB1, 0x86A874)[i % 4])
    return P


CAT = [(65, 4), (30, 14), (8, 40), (6, 62), (10, 106), (40, 92), (65, 96), (90, 92), (120, 106), (124, 62), (122, 40), (100, 14)]
MOUSE = [(65, 8), (38, 24), (20, 46), (16, 60), (2, 78), (8, 100), (28, 109), (46, 100), (55, 78), (65, 80), (75, 78), (84, 100), (102, 109), (122, 100), (128, 78), (114, 60), (110, 46), (92, 24)]


def gown(m):
    """The ball gown over the middle leaf of the screen: thin, on the face of the wood."""
    x, z = 1.02, 0.842
    n = 9 if m.low else 25
    k = np.linspace(-1, 1, n)
    rows = [(1.515, 0.17, -0.02), (1.518, 0.17, 0.004), (1.47, 0.175, 0.010), (1.36, 0.16, 0.012), (1.24, 0.125, 0.012), (1.19, 0.12, 0.013), (1.02, 0.22, 0.014), (0.74, 0.33, 0.015), (0.46, 0.42, 0.016), (0.40, 0.435, 0.016), (0.34, 0.445, 0.016)]
    P = np.array([np.stack([x + w * k + 0.05 * (1.2 - y) * (y < 1.2), y + 0.012 * np.sin(k * 11) * (y < 0.5), z + d + 0.010 * np.sin(k * 13 + 0.6 * i) * min(1, i / 6)], -1) for i, (y, w, d) in enumerate(rows)])
    for a, b, tint in ((0, 4, CORAL), (4, 5, GOLD), (5, 8, CORAL), (8, 9, WARM), (9, 10, GOLD)):
        m.grid("linen", P[a:b + 1], (0, 0.15, 1), None, tint)
    for s in (-1, 1):  # sleeves of lace
        m.tube("linen", [(x + s * 0.13, 1.475, z + 0.012), (x + s * 0.20, 1.43, z + 0.014), (x + s * 0.225, 1.33, z + 0.014), (x + s * 0.235, 1.25, z + 0.014)], [0.040, 0.062, 0.066, 0.040], 8, (0, 0, 1), WARM, flat=0.22)
    t = np.linspace(0, 1, 7 if m.low else 22)  # a feather boa along the top
    m.tube("linen", np.stack([0.50 + 0.42 * t, 1.522 - 0.55 * np.maximum(0, 0.35 - t) - 0.0 * t, 0.853 + 0.004 * np.sin(t * 30)], -1), 0.017 + 0.007 * np.sin(np.arange(len(t)) * 2.4), 6, (0, 1, 0.3), 0xF2B8A6)


def bedroom(low):
    m = Mesh(low)
    p = PAGES
    r = np.random.default_rng(23)
    gown(m)
    # Lanterns on a string from wall to wall.
    a, b = np.array([WEST, 2.56, 2.45]), np.array([4.60, 2.575, 3.25])  # over every jump
    at = line(m, a, b, 0.035, 0.004, CREAM, 18)
    for i in range(9):
        t = (i + 0.7) / 9.4
        c = a + (b - a) * t
        y = at(t)
        size = (0.078, 0.064, 0.074)[i % 3]
        prof = [(math.sin(q) * size * (1.0, 1.25, 0.85)[i % 3], math.cos(q) * size) for q in np.linspace(-1.25, 1.25, 8)]
        y0 = y - 0.02 - prof[-1][0]
        lit(m, (c[0], y0, c[2]), prof, GLOW[(0, 1, 2)[i % 3]], 18, 0.0)
        for e in (prof[0], prof[-1]):
            m.lathe("paint", (c[0], y0 + e[0] - 0.005, c[2]), [(0, 0), (0, e[1] + 0.003), (0.010, e[1] + 0.003), (0.010, 0)], 9, 1, DARK)
        m.box("paint", (c[0], (y + y0 + prof[-1][0]) / 2, c[2]), (0.004, y - y0 - prof[-1][0], 0.004), 0, 1, DARK, "-y+y")
    # The north wall: the sky and the masks.
    with wall(m, "n", 3.62, 1.62, 0.010, 0, NORTH):
        picture(m, p["sky"], 1.66, 0.92, 0.004)
        for s in (-1, 1):
            m.tube("brass", [(-0.88, s * 0.46, 0.008), (0.88, s * 0.46, 0.008)], 0.013, 8, (0, 0, 1), caps=True)
        for i in range(12):
            m.box("linen", (-0.77 + i * 0.14, -0.51, 0.008), (0.05, 0.08, 0.006), 0, 1, (GOLD, WARM)[i % 2], "-z")
    for page, x, y, w, h, shape, tint, a_ in (("cat", 5.05, 1.78, 0.44, 0.37, CAT, CORAL, 0.06), ("mouse", 5.70, 1.52, 0.42, 0.355, MOUSE, SKY, -0.05), ("moon", 6.30, 1.80, 0.38, 0.38, None, GOLD, 0.0)):
        with wall(m, "n", x, y, 0.012, a_, NORTH):
            if shape is None:
                q = np.linspace(0, TAU, 12 if low else 24, endpoint=False)
                shape = np.stack([55 + 53 * np.cos(q), 55 + 53 * np.sin(q)], -1)
            cutout(m, p[page], w, h, shape, 0, 0.055)
            for s in (-1, 1):  # ribbons
                q = np.linspace(0, 1, 4 if low else 10)
                X = s * (w * 0.46 + 0.03 * np.sin(q * 7 + s))
                P = np.stack([np.stack([X + d, h * 0.05 - q * 0.42, 0.006 + 0.008 * np.sin(q * 9 + d * 40)], -1) for d in (-0.014, 0.014)], 1)
                m.grid("linen", P, (0, 0, 1), None, tint)
    with wall(m, "n", 3.35, 0.50, 0.013, 0.05, NORTH):
        picture(m, p["dance"], 0.34, 0.25, 0, 0.012)
        for s in (-1, 1):
            m.box("paint", (s * 0.15, 0.115, 0.002), (0.05, 0.02, 0.0015), 0, 0, CORAL, "-z", roll=s * 0.7)
    # Over the screen, and a candle by the bed.
    with wall(m, "s", 1.35, 1.98, 0.010, 0, SOUTH):
        frame(m, p["night"], 1.02, 0.58, GOLD, 0.045, key="brass")
    for x in (2.52,):
        with wall(m, "s", x, 1.30, 0.010, 0, SOUTH):
            m.lathe("brass", (0, 0, 0), [(0, 0.05), (0.008, 0.05), (0.014, 0.03), (0.016, 0)], 14, 2)
            m.tube("brass", [(0, 0, 0.01), (0, -0.05, 0.035), (0, -0.03, 0.062), (0, 0.02, 0.066)], 0.008, 7, (1, 0, 0))
            m.lathe("brass", (0, 0.02, 0.066), [(0, 0.008), (0.006, 0.032), (0.010, 0.028), (0.010, 0)], 12, 1)
            m.lathe("linen", (0, 0.03, 0.066), [(0, 0.016), (0.10, 0.015), (0.104, 0.010), (0.104, 0)], 9, 1, WHITE)
            lit(m, (0, 0.134, 0.066), [(0, 0.002), (0.012, 0.011), (0.026, 0.009), (0.046, 0.001)], GLOW[3], 8)
    # The dressing table: mirror, invitation, pearls, and what stands along the wall.
    with wall(m, "e", 2.62, 1.44, 0.008, 0, EAST):
        oval(m, p["mirror"], 0.76, 1.00, GOLD, 0.05, 0.04, "brass", 36)
        for i in range(11):
            q = -0.35 + (PI + 0.70) * i / 10
            c = (0.405 * math.cos(q), 0.525 * math.sin(q), 0.030)
            lit(m, c, [(-0.020, 0.004), (-0.012, 0.018), (0, 0.022), (0.012, 0.018), (0.020, 0.004)], GLOW[3], 8)
        with m.at((-0.27, -0.30, 0.044), roll=-0.16):
            picture(m, p["card"], 0.165, 0.22)
        q = np.linspace(0, 1, 12)
        beads(m, np.stack([0.30 + 0.09 * np.sin(q * PI) + 0.05 * q, 0.36 - 0.42 * np.sin(q * PI) ** 0.8 - 0.10 * q, 0.050 + 0 * q], -1), 0.0095, WHITE)
    # A little shelf beside it, off the table where mice walk.
    x, top = EAST - 0.057, 1.36
    m.box("paint", (x + 0.002, top - 0.010, 3.36), (0.108, 0.020, 0.62), 0.005, 2, GOLD, "+x")
    for z in () if low else (3.14, 3.58):
        m.box("brass", (x + 0.018, top - 0.050, z), (0.07, 0.06, 0.014), 0.003, 1, None, "+x+y")
    for z, h, tint in ((3.12, 0.075, VIOLET), (3.55, 0.06, 0x4E9A8C)):  # scent, with a puff
        m.lathe("paint", (x, top, z), [(0, 0), (0, 0.022), (h * 0.35, 0.034), (h * 0.7, 0.026), (h, 0.009)], 12, 1, tint)
        m.lathe("brass", (x, top + h, z), [(0, 0.011), (0.014, 0.011), (0.016, 0)], 8, 1)
        m.tube("brass", [(x, top + 0.0075 + h, z), (x - 0.004, top + 0.0075 + h, z + 0.045)], 0.003, 5, (0, 1, 0))
        m.lathe("linen", (x - 0.004, top + 0.0075 + h, z + 0.043), [(0, 0.006), (0.012, 0.017), (0.028, 0.017), (0.038, 0.004)], 8, 2, CORAL)
    m.box("paint", (x, top + 0.0245, 3.33), (0.095, 0.05, 0.17), 0.006, 2, 0x8C4036)  # the box, left open
    if not low:
        m.box("brass", (x - 0.0485, top + 0.0265, 3.33), (0.004, 0.022, 0.02), 0.001, 1)
    with m.at((x + 0.046, top + 0.0515, 3.33), roll=0.25):
        m.box("paint", (0, 0.047, 0), (0.012, 0.095, 0.17), 0.004, 2, 0x8C4036)
    q = np.linspace(0, 1, 10)
    beads(m, np.stack([x - 0.02 - 0.022 * np.sin(q * PI), top + 0.0515 + 0.006 * np.sin(q * 9) - 0.044 * (np.clip(q, 0.72, 1) - 0.72) / 0.28, 3.26 + 0.16 * q], -1), 0.007, 0xF2B8A6)
    # On the wardrobe: boxes for hats, and the hat.
    for z, rad, h, a_, b_ in ((3.05, 0.20, 0.20, CORAL, WARM), (3.52, 0.17, 0.16, 0x4F74B8, WHITE)):
        n = 8 if low else 16
        for i in range(n):
            q = np.linspace(TAU * i / n, TAU * (i + 1) / n, 2)
            P = np.stack([np.stack([0.33 + rad * np.cos(q), np.full(2, y), z + rad * np.sin(q)], -1) for y in (2.202, 2.202 + h)])
            m.grid("paint", P, P - [0.33, 0, z] - [0, 2.3, 0] * np.array([0, 1, 0]), None, a_ if i % 2 else b_, None)
        m.lathe("paint", (0.33, 2.202 + h - 0.045, z), [(0, rad + 0.001), (0, rad + 0.010), (0.045, rad + 0.010), (0.050, rad), (0.050, 0)], n, 1, a_)
        m.box("linen", (0.33, 2.202 + h + 0.0065, z), (rad * 1.7, 0.002, 0.03), 0, 0, GOLD, "-y")
    m.lathe("wool", (0.33, 2.202, 4.02), [(0, 0.21), (0.008, 0.215), (0.014, 0.205), (0.012, 0.135), (0.10, 0.125), (0.19, 0.135), (0.20, 0.125), (0.20, 0)], 18, 1, NAVY)
    m.lathe("linen", (0.33, 2.202, 4.02), [(0.016, 0.1355), (0.055, 0.1315)], 18, 1, CORAL)
    m.tube("linen", [(0.42, 2.24, 3.94), (0.47, 2.36, 3.88), (0.44, 2.45, 3.78), (0.36, 2.48, 3.70)], [0.012, 0.034, 0.030, 0.004], 7, (1, 0.3, 0), WARM, flat=0.3)
    # A scarf shut in the wardrobe's door.
    q = np.linspace(0, 1, 5 if low else 14)
    edges = np.linspace(0, 1, 9)
    for i, (e0, e1) in enumerate(zip(edges, edges[1:])):
        k = np.linspace(e0, e1, 2 if low else 3)
        P = np.stack([np.stack([0.660 + 0.006 * np.sin(k * 12 + s * 60), 1.30 - 0.78 * k, 3.215 + s + 0.012 * np.sin(k * 8)], -1) for s in (-0.055, 0.0, 0.055)], 1)
        m.grid("linen", P, (1, 0, 0), None, (CORAL, WARM)[i % 2])
    # Confetti and streamers, thin as paint, from the door to the bed.
    way = curve([(2.1, 5.75), (1.75, 4.3), (1.9, 3.1), (2.5, 2.35), (2.75, 1.7)], 12)
    tints = (CORAL, WHITE, SKY, VIOLET, 0x86A874)
    for i in range(16 if low else 150):
        c = way[r.integers(len(way))] + r.normal(0, 0.26, 2)
        if not (0.75 < c[0] < 2.92 and 0.95 < c[1] < 5.85):
            continue
        d = r.uniform(0, PI)
        e = np.array([math.cos(d), math.sin(d)]) * r.uniform(0.014, 0.024)
        f = np.array([-e[1], e[0]]) * r.uniform(0.6, 1.0)
        P = np.array([[*(c + u * e + v * f), 0] for u, v in ((-1, -1), (1, -1), (1, 1), (-1, 1))])[:, [0, 2, 1]] + [0, 0.004 + 0.0001 * (i % 20), 0]
        m.add("paint", P, [(0, 1, 2, 3)], P[:, [0, 2]], (0, 1, 0), tints[i % 5], (0, 1, 0), shift=False)
    for i, (x, z, a_, tint) in enumerate(((1.55, 4.6, 0.4, CORAL), (2.45, 3.6, 2.0, WHITE), (1.45, 2.7, -0.5, SKY))):
        q = np.linspace(0, 1, 10 if low else 30)
        c = np.stack([x + math.cos(a_) * (q - 0.5) * 0.6 - math.sin(a_) * 0.06 * np.sin(q * 17), z + math.sin(a_) * (q - 0.5) * 0.6 + math.cos(a_) * 0.06 * np.sin(q * 17)], -1)
        g = np.gradient(c, axis=0)
        g = g / np.linalg.norm(g, axis=1, keepdims=True)
        side = np.stack([-g[:, 1], g[:, 0]], -1) * 0.011
        P = np.stack([np.stack([(c + s * side)[:, 0], np.full(len(q), 0.0065 + 0.0002 * i), (c + s * side)[:, 1]], -1) for s in (-1, 1)], 1)
        m.grid("paint", P, (0, 1, 0), None, tint, (0, 1, 0))
    return m


PAGES = pages()

if __name__ == "__main__":
    export("bedroom", bedroom, sheet, shine=0.9, merge=("paint", "wool", "brass"))
