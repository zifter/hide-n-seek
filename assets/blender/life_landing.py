"""The upper landing on washing day: the beds are being changed (house/life-landing).

    blender -b --factory-startup --python-exit-code 1 -P assets/blender/life_landing.py

Washing on two lines under the ceiling, the family's quilt at the end of the passage, dressing gowns over the
bench, and on the long wall the children of the house, year by year, round the board they are measured at.
Low on the panels hang the drawings of the smallest one, where a mouse sees them.
"""
import math
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import Mesh  # noqa: E402
from life import CREAM, DARK, PI, WOOD, cloth, export, folded, frame, line, oval, peg, picture, tape, wall  # noqa: E402
from prints import Sheet, crayon, portrait, scribble  # noqa: E402

TEAL, CORAL, MUSTARD, NAVY, SAGE, SKY, ROSE, WHITE = 0x2F8580, 0xD9583F, 0xE0A13A, 0x2F4468, 0x86A874, 0x7FB4D6, 0xE7A396, 0xF7F2E6
SOUTH, LONG, NORTH, WEST, EAST = 0.05, 2.80, 3.95, 0.05, 11.0  # the faces of the walls

sheet = Sheet(1024, 512, 0xE9DDC4)


def paint():
    s = sheet
    P = {}
    w, h = 124, 156
    kids = [  # wall, shirt, skin, hair, style, age: three children, some of them twice
        (0x3F938C, CREAM, 1, 0x3B2519, "curls", 0.9), (0xE9B64C, 0x3C6E9C, 0, 0xB5562B, "braids", 0.75), (0xE98A6D, WHITE, 0, 0xB5562B, "baby", 0.0),
        (0x5C86B5, 0xE0A13A, 1, 0x3B2519, "short", 0.4), (0xC8523D, 0x35605C, 0, 0xE0B25C, "short", 1.0), (0x8DB07C, 0xD9583F, 0, 0xE0B25C, "short", 0.35),
        (0x7A5C93, 0xF2DFA8, 0, 0xB5562B, "bun", 0.35), (0x2F5B72, 0xD9583F, 1, 0x3B2519, "curls", 0.2)]
    for i, k in enumerate(kids):
        p = s.page((i % 4) * w, (i // 4) * h, w, h)
        portrait(p, *k, glasses=i == 4)
        P[f"kid{i}"] = p
    # The cat of the house, who also sat for a portrait.
    p = P["cat"] = s.page(0, 2 * h, w, h, 0xD7B98A)
    p.disc(62, 84, 54, 66, 0xE6CFA4, 0.7)
    p.brush(0.05)
    p.blob([(18, -8), (26, 40), (44, 60), (80, 60), (98, 40), (106, -8)], 0xE08A3C)
    p.poly([(28, 84), (31, 130), (56, 110)], 0xE08A3C), p.poly([(96, 84), (93, 130), (68, 110)], 0xE08A3C)
    p.poly([(34, 96), (36, 119), (50, 108)], 0xF0B9A0), p.poly([(90, 96), (88, 119), (74, 108)], 0xF0B9A0)
    p.disc(62, 82, 37, 33, 0xE8964A)
    for a in (-1, 0, 1):
        p.line([(62 + a * 9, 113), (62 + a * 7, 98)], 4, 0xB9622A)
    p.disc(62, 68, 17, 12, 0xF7E6CB)
    for k in (-1, 1):
        p.disc(62 + k * 15, 86, 6, 7.5, 0xF3DC72), p.disc(62 + k * 15, 86, 2.2, 6.5, 0x2B211C)
        p.line([(62 + k * 4, 67), (62 + k * 9, 62), (62 + k * 13, 64)], 2, 0x7A3E22)
        for j in (0, 6):
            p.line([(62 + k * 16, 71 - j), (62 + k * 40, 75 - j * 1.6)], 1.2, 0xFFF6E2)
    p.poly([(57, 76), (67, 76), (62, 70)], 0xC25A4C)
    p.rect(36, 44, 88, 51, 0x2F8580), p.disc(62, 43, 6, None, 0xE8C25A)
    p.brush(0.03, 5, 2)
    # The house, painted by somebody of the family.
    p = P["house"] = s.page(w, 2 * h, 200, 150, 0x8CC4DE)
    p.brush(0.05)
    p.disc(160, 122, 14, None, 0xFFF0B8)
    p.blob([(-10, 40), (40, 66), (110, 54), (210, 72), (210, -10), (-10, -10)], 0x7FA765)
    p.blob([(-10, 20), (70, 40), (210, 30), (210, -10), (-10, -10)], 0x9CBF74)
    p.rect(62, 34, 142, 92, 0xF3E3C0), p.poly([(52, 90), (102, 134), (152, 90)], 0xC2523D)
    p.rect(122, 104, 132, 132, 0xA8643F), p.rect(94, 34, 110, 62, 0x2F8580)
    for x, y in ((72, 44), (120, 44), (72, 70), (96, 70), (120, 70)):
        p.rect(x, y, x + 13, y + 15, 0xFFD98A), p.line([(x + 6.5, y), (x + 6.5, y + 15)], 1.6, 0x9A6A44)
    p.disc(28, 74, 21, 26, 0x4E8A57), p.rect(25, 28, 31, 54, 0x7A5235), p.disc(176, 66, 15, 20, 0x5E9A5C), p.rect(174, 28, 179, 50, 0x7A5235)
    p.brush(0.04, 5, 2)
    # Embroidery: a sprig, a mouse with a moon, a letter.
    for i, tint in enumerate((0xF3EAD6, 0xDCE9EA, 0xF6DFD2)):
        p = P[f"hoop{i}"] = s.page(w + 200 + i * 100, 2 * h, 100, 100, tint)
        for k in range(0, 100, 4):
            p.line([(0, k), (100, k)], 0.6, 0xC9BB9C, 0.4), p.line([(k, 0), (k, 100)], 0.6, 0xC9BB9C, 0.4)
        if i == 0:
            p.line([(50, 14), (48, 46), (54, 82)], 3, 0x4E8A57)
            for a, b, c, d in ((48, 34, 28, 48), (49, 44, 72, 56), (50, 56, 30, 72), (53, 66, 72, 80)):
                p.line([(a, b), (c, d)], 2.4, 0x4E8A57)
                for t in range(6):
                    p.disc(c + 6 * math.cos(t * PI / 3), d + 6 * math.sin(t * PI / 3), 3.6, None, (0x8B6BB1, 0xD9583F)[(a + b) % 2])
                p.disc(c, d, 3, None, 0xF1C24B)
        elif i == 1:
            p.disc(66, 70, 15, None, 0xE8B94A), p.disc(72, 74, 13, None, tint)
            p.disc(42, 34, 20, 13, 0x8A7466), p.disc(62, 42, 10, 9, 0x8A7466), p.disc(57, 53, 6.5, None, 0xB88D7F), p.disc(66, 52, 5.5, None, 0xB88D7F)
            p.disc(65, 43, 1.7, None, 0x201814), p.line([(23, 32), (12, 40), (16, 56), (28, 62)], 2.2, 0xC47C70)
            for a in range(8):
                p.line([(12 + a * 11, 14), (17 + a * 11, 19), (22 + a * 11, 14)], 1.8, 0x2F8580)
        else:
            for a in range(12):
                c, d = 50 + 36 * math.cos(a * PI / 6), 50 + 36 * math.sin(a * PI / 6)
                p.disc(c, d, 5, None, (0xD9583F, 0x2F8580, 0xE0A13A)[a % 3])
            p.text(36, 34, 34, "N", 0x2F4468, 5)
    # Drawings with crayons.
    paper = [0xFBF6EA, 0xF4F0E2, 0xFDF8EC]
    p = P["draw0"] = s.page(w + 200, 2 * h + 100, 124, 88, paper[0])  # the family: tall, middle, small, and a mouse
    for x, t, c in ((22, 62, 0x3C6E9C), (50, 50, 0xD9583F), (76, 36, 0x4E8A57)):
        scribble(p, x - 8, 14, x + 8, 14 + t * 0.45, c, 3.4, 6)
        crayon(p, [(x - 5, 4), (x - 5, 14)], 0x4A3A30, 2.4), crayon(p, [(x + 5, 4), (x + 5, 14)], 0x4A3A30, 2.4)
        a = np.linspace(0, 2 * PI, 12)
        crayon(p, np.stack([x + np.cos(a) * 8, 14 + t * 0.45 + 10 + np.sin(a) * 8], -1), 0x9A5A34, 2.6)
        p.disc(x - 3, 25 + t * 0.45, 1.2, None, 0x222222), p.disc(x + 3, 25 + t * 0.45, 1.2, None, 0x222222)
    p.disc(104, 12, 9, 6, 0x9C8B80), p.disc(112, 19, 4.5, None, 0xC9A79A), p.disc(105, 21, 4.5, None, 0xC9A79A), crayon(p, [(95, 11), (88, 18), (84, 10)], 0xC47C70, 1.8)
    scribble(p, 96, 62, 116, 80, 0xF0B83C, 3, 6)
    p = P["draw1"] = s.page(w + 324, 2 * h + 100, 124, 88, paper[1])  # the washing in the wind
    crayon(p, [(4, 66), (60, 58), (120, 68)], 0x4A3A30, 2)
    for x, c in ((16, 0x3C6E9C), (44, 0xD9583F), (74, 0x2F8580), (100, 0x8B6BB1)):
        scribble(p, x, 30, x + 16, 59, c, 3.4, 7)
    crayon(p, [(0, 8), (30, 14), (70, 6), (124, 12)], 0x4E8A57, 5), crayon(p, [(0, 3), (124, 5)], 0x6FA45B, 5)
    p = P["draw2"] = s.page(496, 0, 150, 106, paper[2])  # the cat, enormous
    p.disc(70, 38, 42, 25, 0xE08A3C, 0.9), p.disc(112, 62, 21, 19, 0xE8964A, 0.95)
    p.poly([(96, 72), (98, 94), (110, 80)], 0xE08A3C), p.poly([(116, 80), (128, 94), (130, 72)], 0xE08A3C)
    scribble(p, 36, 20, 104, 56, 0xC76F28, 2.6, 9)
    p.disc(106, 65, 2.4, None, 0x222222), p.disc(119, 65, 2.4, None, 0x222222), crayon(p, [(104, 54), (112, 50), (121, 55)], 0x7A2E22, 2.2)
    crayon(p, [(28, 42), (10, 60), (16, 84)], 0xC76F28, 5)
    for x in (44, 60, 88, 102):
        crayon(p, [(x, 22), (x, 6)], 0xC76F28, 5)
    p.disc(26, 10, 5, 3.4, 0x8C7C74), p.disc(31, 14, 2.6, None, 0xB88D7F)
    # The board they are measured at, 0.2 x 1.8 m.
    p = P["chart"] = s.page(968, 0, 56, 504, 0xF3E6C6)
    p.brush(0.03)
    scale = 504 / 1.8
    y0 = 0.06
    for c in range(10, 186, 2):
        y = (c / 100 - y0) * scale
        if 0 < y < 504:
            p.line([(0, y), (15 if c % 10 == 0 else 6, y)], 1.6 if c % 10 == 0 else 0.8, 0x7A4A2C, 1, False)
        if c % 20 == 0 and 8 < y < 490:
            p.text(16, y - 4, 7, str(c), 0x7A4A2C, 1.3)
    marks = [(0.36, 0x8C6A5C, "M"), (0.62, 0xD9583F, "A 1"), (0.86, 0xD9583F, "A 3"), (0.98, 0x3C6E9C, "B 4"), (1.10, 0xD9583F, "A 5"), (1.24, 0x3C6E9C, "B 7"), (1.33, 0x4E8A57, "C 8"), (1.47, 0x3C6E9C, "B 10"), (1.58, 0x4E8A57, "C 12")]
    for y, c, name in marks:
        y = (y - y0) * scale
        p.line([(30, y), (55, y)], 2, c, 1, False), p.text(34, y + 3, 8, name, c, 1.4)
    p.disc(40, (0.30 - y0) * scale, 6, 4, 0x8C6A5C), p.disc(45, (0.30 - y0) * scale + 5, 2.6, None, 0xB88D7F)
    # Flowers under glass.
    for i, (a, b) in enumerate(((0x8B6BB1, 0xEFE8D8), (0xD9583F, 0xE6EDE2))):
        p = P[f"flower{i}"] = s.page(496 + i * 104, 110, 100, 130, b)
        for k in range(5):
            x = 50 + (k - 2) * 13
            p.line([(50, 12), (50 + (k - 2) * 5, 50), (x, 84 - abs(k - 2) * 8)], 2, 0x5B8A4C)
            for j in range(5):
                p.disc(x + (j % 2 - 0.5) * 4, 78 - abs(k - 2) * 8 + j * 6, 4.6, 3.8, a, 0.95)
        p.poly([(38, 26), (62, 26), (50, 18)], 0xC9A15A)
        p.brush(0.03, 6, 2)
    return P


PAGES = paint()


def quilt(m, w=2.08, h=1.56):
    """A patchwork quilt hung by its upper edge, its middle a star; facing +z, its centre at the origin."""
    n, k = 8, 6
    s = w / n
    star = [".ab.", "acca", "bccb", ".ba."]
    tint = [NAVY, TEAL, CORAL, MUSTARD, CREAM, SAGE, ROSE, SKY]
    for i in range(n):
        for j in range(k):
            x, y = -w / 2 + i * s, -h / 2 + j * s
            c = np.array([(x, y, 0), (x + s, y, 0), (x + s, y + s, 0), (x, y + s, 0)], float)
            inner = 2 <= i < 6 and 1 <= j < 5
            if inner:
                a, b = i - 2, j - 1
                left, low = a < 2, b < 2
                if a in (1, 2) and b in (1, 2):
                    two, slant = (MUSTARD, 0xF0C264), left == low
                elif a in (0, 3) and b in (0, 3):
                    two, slant = (NAVY, NAVY), True
                else:
                    two, slant = (CORAL, NAVY), left != low
                    if a in (1, 2):
                        two = two if not low else (NAVY, CORAL)
                        two = two[::-1]
            else:
                q = (i * 5 + j * 3) % 7
                two, slant = (tint[(q + 1) % 8], CREAM if (i + j) % 2 else tint[(q + 4) % 8]), (i + j) % 2 == 0
            halves = ((c[[0, 1, 3]], two[0]), (c[[1, 2, 3]], two[1])) if slant else ((c[[0, 1, 2]], two[0]), (c[[0, 2, 3]], two[1]))
            for t, colour in halves:
                if m.low:
                    m.add("linen", t, [(0, 1, 2)], t[:, :2], (0, 0, 1), colour, (0, 0, 1), shift=False)
                    continue
                mid = t.mean(0) + [0, 0, 0.022]
                m.add("linen", np.concatenate([t, [mid]]), [(0, 1, 3), (1, 2, 3), (2, 0, 3)], np.concatenate([t, [mid]])[:, :2], (0, 0, 1), colour, None, shift=False)
    b = 0.05
    for sx, sy, cx, cy in ((w + 2 * b, b, 0, h / 2 + b / 2), (w + 2 * b, b, 0, -h / 2 - b / 2), (b, h, w / 2 + b / 2, 0), (b, h, -w / 2 - b / 2, 0)):
        m.box("linen", (cx, cy, 0.0), (sx, sy, 0.024), 0.008, None, CORAL, "-z")


def shirt(m, x, top, w, tint, seed, long=0.36, trim=WHITE):
    s = w * 0.27
    a, b = w / 2, w / 2 - s
    cloth(m, "linen", [(x - a, top - 0.05, top - 0.17), (x - b, top, top - 0.20), (x - b, top, top - long), (x - 0.06, top + 0.004, top - long),
                       (x, top - 0.03, top - long), (x + 0.06, top + 0.004, top - long), (x + b, top, top - long), (x + b, top, top - 0.20), (x + a, top - 0.05, top - 0.17)],
          tint, folds=2.2, depth=0.012, bands=[(0.90, 1.0, trim)], seed=seed, rows=5, fine=1)
    for k in (-1, 1):
        peg(m, x + k * b * 0.8, top + 0.004)


def sheet_on(m, cord, x, w, long, tint, bands, seed, folds=3.0):
    n = 5
    cols = [(x - w / 2 + w * i / n, cord(x - w / 2 + w * i / n) + 0.004, cord(x - w / 2 + w * i / n) - long) for i in range(n + 1)]
    cloth(m, "linen", cols, tint, folds=folds, depth=0.016, bands=bands, seed=seed, rows=6, fine=2)
    for k in (-0.42, 0, 0.42) if w > 0.6 else (-0.38, 0.38):
        peg(m, x + k * w, cord(x + k * w) + 0.004)


def washing(m, x, things, seed):
    """A line across the passage at x; things: [(kind, share of the way, ...)]."""
    wide = LONG - SOUTH
    with m.at((x, 0, (SOUTH + LONG) / 2), yaw=PI / 2):
        at = line(m, (-wide / 2, 2.50, 0), (wide / 2, 2.50, 0), 0.07)
        cord = lambda q: at(q / wide + 0.5)
        for k in (-1, 1):
            m.lathe("brass", (k * wide / 2, 2.50, 0), [(-0.002, 0.018), (0.004, 0.018), (0.010, 0.008), (0.022, 0.006), (0.024, 0)] if k < 0 else [(-0.024, 0), (-0.022, 0.006), (-0.010, 0.008), (-0.004, 0.018), (0.002, 0.018)], 10, 0)
        for i, (kind, q, *more) in enumerate(things):
            if kind == "shirt":
                shirt(m, q, cord(q), *more, seed + i)
            else:
                sheet_on(m, cord, q, *more, seed + i)


def gown(m, x, w, top, end, tint, trim, seed):
    """A dressing gown on its peg: it hangs from the collar, narrow at the shoulders and in deep folds below."""
    n = 9 if m.low else 25
    k = np.linspace(-1, 1, n)
    ys = [top, top - 0.05, top - 0.12, top - 0.26, top - 0.36, top - 0.40, top - 0.52, end + 0.04, end]
    half = [0.05, 0.10, 0.145, 0.15, 0.135, 0.14, 0.17, w * 0.47, w * 0.48]
    deep = [0.012, 0.02, 0.028, 0.03, 0.024, 0.026, 0.034, 0.040, 0.040]
    if m.low:
        ys, half, deep = ys[::2], half[::2], deep[::2]
    P = []
    for i, (y, a, d) in enumerate(zip(ys, half, deep)):
        fold = 0.35 * np.sin(k * 9 + seed) + 0.25 * np.sin(k * 17 + 2 * seed)
        share = min(1, i / 5) if not m.low else min(1, i / 3)
        round_ = np.sqrt(np.maximum(0, 1 - k**2))
        P.append(np.stack([x + a * k, np.full(n, y) - (0.05 * np.abs(k) if i == 0 else 0), 0.012 + d * round_ * (1.35 + share * fold)], -1))
    P = np.array(P)
    m.grid("wool", P[:-1], (0, 0, 1), None, tint)
    m.grid("wool", P[-2:], (0, 0, 1), None, trim)
    for s in (-1, 1):  # the sleeves hang straight down, their ends turned up
        arm = [(x + s * 0.10, top - 0.07, 0.034), (x + s * 0.165, top - 0.15, 0.040), (x + s * 0.195, top - 0.30, 0.044), (x + s * 0.200, top - 0.44, 0.046)]
        m.tube("wool", arm, [0.034, 0.042, 0.044, 0.048], 9, (0, 0, 1), tint, flat=0.7)
        m.tube("wool", [arm[-1], (x + s * 0.201, top - 0.50, 0.046)], [0.052, 0.054], 9, (0, 0, 1), trim, flat=0.7, caps=True)
        m.tube("wool", [(x + s * 0.02, top + 0.005, 0.034), (x + s * 0.052, top - 0.10, 0.056), (x + s * 0.035, top - 0.24, 0.060), (x + s * 0.004, top - 0.36, 0.058)], 0.013, 6, (0, 0, 1), trim, flat=0.6)
    m.tube("wool", [(x - 0.136, top - 0.37, 0.020), (x - 0.08, top - 0.375, 0.052), (x, top - 0.38, 0.062), (x + 0.08, top - 0.375, 0.052), (x + 0.136, top - 0.37, 0.020)], 0.016, 6, (0, 0, 1), trim, flat=0.6)
    for s, long in () if m.low else ((-1, 0.20), (1, 0.26)):
        m.tube("wool", [(x + 0.01 * s, top - 0.385, 0.068), (x + 0.03 * s, top - 0.385 - long * 0.5, 0.074), (x + 0.028 * s, top - 0.385 - long, 0.072)], 0.010, 5, (0, 0, 1), trim, flat=0.6)


def basket(m, x, y, z):
    """Wicker with a heap of washing, on top of the cupboard."""
    prof = [(0, 0.15), (0.004, 0.165), (0.05, 0.176), (0.10, 0.186), (0.15, 0.194), (0.20, 0.200), (0.215, 0.206), (0.228, 0.198), (0.215, 0.188), (0.16, 0.180)]
    if m.low:
        prof = [prof[0], prof[6], prof[8]]
    for i, (a, b) in enumerate(zip(prof, prof[1:])):
        m.lathe("linen", (x, y, z), [a, b], 20, 1, (0xC08A4E, 0xA87440)[i % 2] if i < 6 else 0x8F5E34, squash=(1.0, 1.42))
    r = np.random.default_rng(4)
    for i, tint in enumerate((SKY, WHITE, ROSE, WHITE, 0xF1D79A)):
        a = i * 2.3
        n = (5, 4) if m.low else (12, 7)
        u, v = np.meshgrid(np.linspace(0, 2 * PI, n[0]), np.linspace(-PI / 2, PI / 2, n[1]))
        rough = 1 + (0 if m.low else 1) * 0.12 * np.sin(3 * u + i) * np.cos(v)
        c = np.array([x + math.cos(a) * 0.13 * (i > 0), y + 0.26 + 0.03 * (i == 0), z + math.sin(a) * 0.07 * (i > 0)])
        P = np.stack([np.cos(u) * np.cos(v) * 0.12 * rough, np.sin(v) * (0.075 + 0.02 * r.random()) * rough, np.sin(u) * np.cos(v) * 0.09 * rough], -1)
        P[:, -1] = P[:, 0]
        m.grid("linen", P + c, P, None, tint)
    with m.at((x + 0.05, 0, z + 0.214)):  # one hangs over the rim
        cloth(m, "linen", [(-0.13, y + 0.250, y + 0.10), (0, y + 0.255, y + 0.03), (0.12, y + 0.245, y + 0.09)], WHITE, folds=1.4, depth=0.010, bands=[(0.76, 0.88, SKY)], seed=8, both=False)


def landing(low):
    m = Mesh(low)
    p = PAGES
    # The children on the long wall.
    for page, x, y, w, h, tint, roll in (("kid0", 6.02, 1.52, 0.42, 0.52, DARK, 0), ("kid1", 6.60, 1.86, 0.38, 0.47, TEAL, 0), ("kid3", 7.20, 1.60, 0.48, 0.60, WOOD, 0.012),
                                         ("kid4", 8.42, 1.68, 0.46, 0.58, 0xC8523D, 0), ("kid5", 9.00, 1.98, 0.34, 0.42, WOOD, -0.02), ("kid7", 9.56, 1.62, 0.48, 0.60, TEAL, 0), ("cat", 10.10, 1.90, 0.36, 0.45, DARK, 0.03)):
        with wall(m, "n", x, y, 0.004, roll, LONG):
            frame(m, p[page], w, h, tint, 0.034)
    for page, x, y, w, h, tint in (("kid2", 6.60, 1.36, 0.32, 0.40, WOOD), ("kid6", 9.02, 1.44, 0.34, 0.43, DARK)):
        with wall(m, "n", x, y, 0.004, 0, LONG):
            oval(m, p[page], w, h, tint)
    # The board, with a peg for each child.
    with wall(m, "n", 7.80, 0.96, 0.012, 0, LONG):
        m.box("paint", (0, 0, 0.007), (0.224, 1.824, 0.014), 0.004, 1, WOOD, "-z")
        picture(m, p["chart"], 0.2, 1.8, 0.0148)
        for y, tint in ((1.33, SAGE), (1.10, CORAL), (1.47, 0x3C6E9C), (0.36, 0x8C6A5C)):
            m.box("paint", (0.126, y - 0.96, 0.012), (0.06, 0.022, 0.022), 0.004, 0, tint, "-z")
    # Drawings low on the panels, at the height of a mouse.
    for page, x, y, w, h, roll in (("draw0", 6.35, 0.46, 0.34, 0.24, 0.05), ("draw2", 7.02, 0.50, 0.38, 0.27, -0.04), ("draw1", 8.55, 0.46, 0.34, 0.24, -0.06)):
        with wall(m, "n", x, y, 0.013, roll, LONG):
            picture(m, p[page], w, h, 0, 0.014)
            for k in (-1, 1):
                tape(m, k * (w / 2 - 0.01), h / 2 - 0.008, 0.001, k * 0.7, (CORAL, SKY)[k > 0])
    # The quilt at the end of the passage.
    with wall(m, "e", 1.45, 1.50, 0.016, 0, EAST):
        quilt(m)
        m.tube("paint", [(-1.18, 0.86, 0.012), (1.18, 0.86, 0.012)], 0.014, 8, (0, 0, 1), DARK)
        for k in (-1, 1):
            m.lathe("brass", (k * 1.18, 0.86, 0.012), [(-0.03, 0.004), (-0.02, 0.022), (0, 0.026), (0.02, 0.022), (0.03, 0.004)], 10, 0)
        for i in range(9):
            m.box("linen", (-1.0 + i * 0.25, 0.848, 0.013), (0.05, 0.06, 0.036), 0.004, 1, MUSTARD if i % 2 else NAVY, "-z")
    # Dressing gowns over the bench.
    with wall(m, "s", 6.90, 0, 0.006, 0, SOUTH):
        m.box("paint", (0, 1.66, 0.012), (1.40, 0.10, 0.024), 0.006, 0, WOOD, "-z")
        for i in range(5):
            x = -0.56 + i * 0.28
            m.tube("brass", [(x, 1.655, 0.022), (x, 1.645, 0.06), (x, 1.665, 0.078)], 0.006, 6, (0, 1, 0), caps=True)
        for x, w, top, low_, tint, trim, seed in ((0.42, 0.46, 1.63, 0.80, CORAL, WHITE, 1), (-0.14, 0.38, 1.63, 0.98, 0x3C6E9C, 0xF1D79A, 2)):
            gown(m, x, w, top, low_, tint, trim, seed)
        cloth(m, "linen", [(-0.62, 1.60, 0.98), (-0.56, 1.655, 0.98), (-0.50, 1.60, 0.98)], WHITE, z=0.066, folds=1.6, depth=0.012, rows=8, seed=5, both=False, bands=[(0.70, 0.76, SKY), (0.80, 0.86, SKY), (0.90, 0.96, SKY)])
    # Needlework over the chest, flowers, and the house itself.
    for page, x, y, d, tint in (("hoop0", 1.55, 1.62, 0.46, 0xC99A62), ("hoop1", 1.10, 1.92, 0.36, 0xC99A62), ("hoop2", 1.05, 1.42, 0.30, 0xC99A62)):
        with wall(m, "s", x, y, 0.004, 0, SOUTH):
            oval(m, p[page], d, d, tint, 0.018, 0.022)
            m.box("brass", (0, d / 2 + 0.006, 0.012), (0.016, 0.026, 0.014), 0.003, 1)
    for page, side, face, x, y, w, h, tint in (("flower0", "s", SOUTH, 10.15, 1.62, 0.36, 0.46, DARK), ("flower1", "n", NORTH, 4.75, 1.62, 0.44, 0.56, DARK), ("house", "w", WEST, 3.70, 1.62, 0.38, 0.30, WOOD)):
        with wall(m, side, x, y, 0.004, 0, face):
            frame(m, p[page], w, h, tint, 0.04)
    # Washing under the ceiling.
    washing(m, 2.35, [("sheet", -0.86, 0.74, 0.40, WHITE, [(0.72, 0.80, TEAL), (0.86, 0.90, TEAL)]), ("shirt", -0.18, 0.44, CORAL), ("sheet", 0.32, 0.36, 0.38, SKY, [(0.80, 1.0, WHITE)]), ("sheet", 0.90, 0.62, 0.39, 0xF1D79A, [(0.0, 0.16, WHITE), (0.84, 1.0, WHITE)])], 10)
    washing(m, 3.40, [("shirt", -1.02, 0.42, TEAL), ("sheet", -0.38, 0.62, 0.39, ROSE, [(0.80, 0.88, WHITE)]), ("shirt", 0.24, 0.40, MUSTARD), ("sheet", 0.88, 0.70, 0.40, WHITE, [(0.10, 0.20, SKY), (0.30, 0.40, SKY), (0.50, 0.60, SKY), (0.70, 0.80, SKY), (0.90, 1.0, SKY)])], 30)
    # On top of the cupboard.
    basket(m, 4.05, 2.002, 0.31)
    folded(m, 4.72, 2.002, 0.31, 0.50, 0.36, [(0.075, TEAL), (0.07, CREAM), (0.065, CORAL), (0.06, 0xF1D79A)], seed=3)
    return m


if __name__ == "__main__":
    export("landing", landing, sheet, merge=("paint", "wool", "brass"))
