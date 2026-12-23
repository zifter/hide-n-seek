"""The stair hall on the evening of a house concert (house/life-stairs).

    blender -b --factory-startup --python-exit-code 1 -P assets/blender/life_stairs.py

Somebody was practising: the music stands open on the piano and the sheets that fell lie on the floor. The whole
family of fiddles hangs beside it, the poster is up on the back of the clock, a banner and flags are out, and the
musicians of the family climb the wall with the stairs.
"""
import math
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import Mesh  # noqa: E402
from life import CREAM, DARK, PI, TAU, WOOD, export, flat_page, frame, oval, picture, tape, wall  # noqa: E402
from prints import Sheet, crayon, curve, portrait, scribble, shade  # noqa: E402

RED, TEAL, NAVY, MUSTARD, ROSE, GOLD, INK = 0xC8402C, 0x2F8580, 0x27385A, 0xE0A13A, 0xE7A396, 0xD9A441, 0x2B2430
WEST, EAST, SOUTH, NORTH = 0.05, 8.95, 0.05, 5.0  # the faces of the walls
CLOCK = 2.4  # its back
UP = 2.88  # the floor of the gallery

sheet = Sheet(1024, 1024, 0xE9DDC4)
MOON = 0xF7E3A6


def note(p, x, y, s, colour, pair=False):
    """A note, or two of them under one beam."""
    for i in range(1 + pair):
        a = x + 1.5 * s * i
        p.disc(a, y + 0.12 * s * i, 0.36 * s, 0.27 * s, colour, 1, 0.35)
        p.line([(a + 0.30 * s, y + 0.1 * s), (a + 0.30 * s, y + 1.75 * s + 0.12 * s * i)], 0.13 * s, colour, 1, False)
    if pair:
        p.line([(x + 0.30 * s, y + 1.68 * s), (x + 1.80 * s, y + 1.80 * s)], 0.30 * s, colour, 1, False)
    else:
        p.line([(x + 0.30 * s, y + 1.75 * s), (x + 0.62 * s, y + 1.35 * s), (x + 0.60 * s, y + 0.95 * s)], 0.15 * s, colour)


def star(p, x, y, r, colour):
    a = np.arange(10) * PI / 5 + PI / 2
    q = np.where(np.arange(10) % 2, 0.45, 1.0) * r
    p.poly(np.stack([x + np.cos(a) * q, y + np.sin(a) * q], -1), colour)


def crescent(p, x, y, r, colour, back):
    p.disc(x, y, r, None, colour)
    p.disc(x + r * 0.46, y + r * 0.16, r * 0.80, None, back)
    p.line([(x - r * 0.72, y + r * 0.10), (x - r * 0.62, y + r * 0.04), (x - r * 0.52, y + r * 0.10)], r * 0.06, INK)
    p.line([(x - r * 0.62, y - r * 0.36), (x - r * 0.48, y - r * 0.42), (x - r * 0.38, y - r * 0.34)], r * 0.06, 0x9E3F33)
    p.disc(x - r * 0.72, y - r * 0.16, r * 0.10, None, 0xE98B74, 0.6)


# ---- fiddles: half an outline from below, 1 is the length of the body

HALF = [[(0, 0), (0.17, 0.012), (0.285, 0.09), (0.30, 0.20), (0.265, 0.31), (0.262, 0.355)], [(0.262, 0.355), (0.195, 0.42), (0.175, 0.50), (0.185, 0.58), (0.228, 0.64)],
        [(0.228, 0.64), (0.232, 0.70), (0.25, 0.79), (0.225, 0.90), (0.12, 0.98), (0, 1.0)]]
LONG_W = 0.66  # width of the page to the length of the body


def outline(per=7):
    right = np.concatenate([np.array(s if per < 3 else curve(s, per))[:-1] for s in HALF] + [[(0.0, 1.0)]])
    left = right[1:-1][::-1] * [-1, 1]
    return np.concatenate([right, left])


def cello(p):
    """The belly of a fiddle, painted."""
    w, h = p.w, p.h
    p.fill(0xA9521F)
    q = outline() * [h, h] + [w / 2, 0]
    p.poly(q, 0xC56A28)
    c = np.array([w / 2, h * 0.5])
    p.poly(c + (q - c) * 0.80, 0xD98336, 0.55)
    p.poly(c + (q - c) * 0.52, 0xE59A4A, 0.45)
    p.brush(0.07, 11, 4)
    inner = c + (q - c) * 0.945
    p.line(np.concatenate([inner, inner[:1]]), 2.2, 0x4A2312, 0.9, False)
    for s in (-1, 1):
        x = w / 2 + s * h * 0.105
        p.line([(x - s * 0.030 * h, 0.545 * h), (x - s * 0.014 * h, 0.575 * h), (x + s * 0.004 * h, 0.54 * h), (x + s * 0.004 * h, 0.46 * h), (x + s * 0.022 * h, 0.425 * h), (x + s * 0.042 * h, 0.455 * h)], 4.6, 0x2A1410)
        for a, b in ((-0.026, 0.548), (0.038, 0.452)):
            p.disc(x + s * a * h, b * h, 4.6, None, 0x2A1410)


def ancestor(p, i):
    """A musician of the family."""
    w, h = p.w, p.h
    looks = [  # wall, clothes, skin, hair, style, age
        (0x2F5B52, INK, 0, 0xEDE7DA, "short", 1.0), (0x7A3140, 0xE7C27A, 1, 0x3B2519, "bun", 1.0), (0x3C5C86, 0x7C3B2E, 2, 0x2B1B14, "curls", 1.0), (0x8A6A35, 0x35605C, 0, 0xB5562B, "braids", 0.8),
        (0x5E3557, 0xD9583F, 3, 0x221814, "short", 1.0), (0x4E6B45, CREAM, 0, 0xB9B2A6, "bun", 1.0), (0x9A4A2E, NAVY, 1, 0x3B2519, "short", 0.7), (0x35505E, 0x9E3F33, 0, 0xE0B25C, "long", 0.9)]
    portrait(p, *looks[i], glasses=i in (0, 5))
    cx, cy = w * 0.5, h * 0.58
    r = w * 0.24
    if i == 0:  # the great-grandfather conducts
        p.blob([(cx - r * 0.9, cy - r * 0.35), (cx - r * 0.3, cy - r * 0.42), (cx, cy - r * 0.34), (cx + r * 0.3, cy - r * 0.42), (cx + r * 0.9, cy - r * 0.35), (cx + r * 0.62, cy - r * 1.35), (cx, cy - r * 1.75), (cx - r * 0.62, cy - r * 1.35)], 0xEDE7DA)
        p.line([(cx - r * 0.25, cy - r * 0.72), (cx, cy - r * 0.80), (cx + r * 0.25, cy - r * 0.72)], r * 0.09, 0x9E3F33)
        p.line([(w * 0.70, h * 0.10), (w * 0.95, h * 0.52)], 3, 0xF6EFDD, 1, False)
    elif i == 1:  # a singer, with feathers in the hair
        for k in (-0.5, 0, 0.5):
            p.line([(cx + r * 0.2, cy + r * 1.3), (cx + r * (0.5 + k), cy + r * 1.75)], r * 0.22, (0x2F8580, 0xE98A6D, 0xF2DFA8)[int(k * 2 + 1)])
        for k in range(7):
            a = PI + 0.5 + k * (PI - 1) / 6
            p.disc(cx + math.cos(a) * r * 0.82, cy - r * 1.05 + math.sin(a) * r * 0.45, r * 0.10, None, 0xFBF6EA)
    elif i == 2:  # trumpet
        p.line([(w * 0.12, h * 0.16), (w * 0.66, h * 0.22)], 5, GOLD, 1, False), p.poly([(w * 0.62, h * 0.18), (w * 0.62, h * 0.26), (w * 0.86, h * 0.34), (w * 0.88, h * 0.13)], 0xE8BE5C)
        for k in range(3):
            p.line([(w * (0.30 + 0.09 * k), h * 0.16), (w * (0.30 + 0.09 * k), h * 0.25)], 4, 0xF0D080, 1, False)
    elif i in (3, 6):  # a fiddle under the chin
        q = outline(3) * h * 0.42 @ np.array([[0.35, 0.94], [-0.94, 0.35]]) + [w * 0.96, h * 0.06]
        p.poly(q, 0xB05A26), p.line([(w * 0.60, h * 0.21), (w * 0.22, h * 0.36)], 5, 0x3A2018, 1, False), p.line([(w * 0.58, h * 0.02), (w * 0.86, h * 0.34)], 2.4, 0xF2DFA8, 1, False)
    elif i == 4:  # a moustache and a flute
        for s in (-1, 1):
            p.blob([(cx, cy - r * 0.34), (cx + s * r * 0.4, cy - r * 0.30), (cx + s * r * 0.72, cy - r * 0.12), (cx + s * r * 0.45, cy - r * 0.48), (cx, cy - r * 0.44)], 0x221814)
        p.line([(w * 0.08, h * 0.12), (w * 0.92, h * 0.24)], 5.5, 0xD8D4C8, 1, False)
        for k in range(6):
            p.disc(w * (0.36 + 0.08 * k), h * (0.160 + 0.0114 * k), 1.7, None, 0x4A4A52)
    elif i == 5:
        note(p, w * 0.15, h * 0.72, 11, 0xE8D9A8), p.blob([(cx - r * 1.2, h * 0.12), (cx, h * 0.24), (cx + r * 1.2, h * 0.12), (cx, h * 0.04)], 0x9E3F33)
    else:
        star(p, w * 0.17, h * 0.84, 10, 0xE8D9A8), star(p, w * 0.85, h * 0.72, 7, 0xE8D9A8)
    p.brush(0.04, 5, 2)


def staves(p, title, seed=0):
    """A page of printed music."""
    w, h = p.w, p.h
    r = np.random.default_rng(seed)
    p.fill(0xFAF4E3)
    top = h - 14
    if title:
        p.text(w * 0.5 - 4.0 * len(title), h - 20, 9, title, INK, 1.6)
        top = h - 32
    n = int(top // 28)
    for j in range(n):
        y = top - 28 * j - 14
        for k in range(5):
            p.line([(8, y + 3.6 * k), (w - 8, y + 3.6 * k)], 0.8, 0x6A6058, 0.9, False)
        x = 16
        while x < w - 16:
            q = int(r.integers(0, 6))
            p.disc(x, y + 1.8 * q + 1, 2.9, 2.2, INK), p.line([(x + 2.4, y + 1.8 * q + 1), (x + 2.4, y + 1.8 * q + 13)], 1.2, INK, 1, False)
            if r.random() < 0.45 and x < w - 28:
                p.disc(x + 9, y + 1.8 * q + 2.5, 2.9, 2.2, INK), p.line([(x + 11.4, y + 1.8 * q + 2), (x + 11.4, y + 1.8 * q + 14)], 1.2, INK, 1, False)
                p.line([(x + 2.4, y + 1.8 * q + 13), (x + 11.4, y + 1.8 * q + 14)], 2.4, INK, 1, False)
                x += 9
            x += 11


def cat_with_cello(p, x, y, s, fur=0xE08A3C):
    """A cat on a stool that plays; s is about a third of its height."""
    p.blob([(x + 0.9 * s, y + 0.2 * s), (x + 1.7 * s, y + 0.1 * s), (x + 1.9 * s, y + 0.9 * s), (x + 1.6 * s, y + 1.3 * s), (x + 1.55 * s, y + 0.8 * s), (x + 1.3 * s, y + 0.45 * s), (x + 0.8 * s, y + 0.55 * s)], shade(fur, 0.85))
    p.blob([(x - 0.8 * s, y), (x - 0.75 * s, y + 1.2 * s), (x - 0.35 * s, y + 1.75 * s), (x + 0.45 * s, y + 1.75 * s), (x + 0.95 * s, y + 0.9 * s), (x + 0.95 * s, y)], INK)
    p.poly([(x - 0.18 * s, y + 1.75 * s), (x + 0.28 * s, y + 1.75 * s), (x + 0.05 * s, y + 0.9 * s)], CREAM)
    p.disc(x, y + 2.25 * s, 0.72 * s, 0.62 * s, fur)
    for k in (-1, 1):
        p.poly([(x + k * 0.62 * s, y + 2.4 * s), (x + k * 0.62 * s, y + 3.12 * s), (x + k * 0.12 * s, y + 2.78 * s)], fur)
        p.poly([(x + k * 0.54 * s, y + 2.6 * s), (x + k * 0.54 * s, y + 2.95 * s), (x + k * 0.26 * s, y + 2.77 * s)], 0xF0B9A0)
        p.line([(x + k * 0.16 * s, y + 2.32 * s), (x + k * 0.30 * s, y + 2.24 * s), (x + k * 0.44 * s, y + 2.32 * s)], 0.07 * s, INK)
        for d in (0.05, 0.18):
            p.line([(x + k * 0.35 * s, y + (2.02 + d) * s), (x + k * 1.05 * s, y + (1.94 + 1.7 * d) * s)], 0.035 * s, CREAM)
        p.poly([(x, y + 1.68 * s), (x + k * 0.36 * s, y + 1.86 * s), (x + k * 0.36 * s, y + 1.50 * s)], RED)
    p.disc(x, y + 2.02 * s, 0.30 * s, 0.22 * s, 0xF7E6CC), p.poly([(x - 0.09 * s, y + 2.16 * s), (x + 0.09 * s, y + 2.16 * s), (x, y + 2.05 * s)], 0xB0503F)
    p.poly(outline(5) * 1.75 * s + [x - 0.15 * s, y - 0.55 * s], 0xB95F28)
    p.line([(x - 0.15 * s, y + 0.2 * s), (x - 0.15 * s, y + 2.0 * s)], 0.14 * s, 0x3A2018, 1, False)
    p.line([(x - 1.35 * s, y + 0.10 * s), (x + 0.95 * s, y + 0.52 * s)], 0.07 * s, CREAM, 1, False)
    p.disc(x + 0.88 * s, y + 0.52 * s, 0.22 * s, None, fur), p.disc(x - 0.22 * s, y + 1.52 * s, 0.20 * s, None, fur)


def pages():
    s, P = sheet, {}
    for i in range(8):
        P[f"kin{i}"] = s.page(128 * i, 0, 126, 160)
        ancestor(P[f"kin{i}"], i)
    # The banner of the wall beside the stairs.
    p = P["banner"] = s.page(0, 162, 330, 500, 0x2A6A6B)
    p.brush(0.05, 9, 3)
    for y in (0, 474):
        p.rect(0, y, 330, y + 26, RED)
        for x in range(0, 331, 33):
            p.poly([(x - 14, y + 13), (x, y + 23), (x + 14, y + 13), (x, y + 3)], 0xF2C86A)
    crescent(p, 150, 316, 106, MOON, 0x2A6A6B)
    note(p, 196, 296, 34, CREAM, True), note(p, 54, 80, 30, 0xF2A65A), note(p, 238, 172, 28, 0xE98A6D)
    for x, y, r, c in ((46, 436, 15, MOON), (292, 440, 19, 0xF2A65A), (40, 210, 13, CREAM), (290, 90, 15, MOON), (212, 432, 11, CREAM), (150, 176, 12, MOON), (306, 262, 10, MOON)):
        star(p, x, y, r, c)
    cat_with_cello(p, 146, 62, 38)
    p.brush(0.04, 4, 2)
    # The poster on the back of the clock.
    p = P["poster"] = s.page(332, 162, 236, 330, 0xF6E7C0)
    p.rect(9, 9, 227, 321, NAVY), p.rect(14, 14, 222, 316, 0xF6E7C0), p.rect(18, 74, 218, 232, 0x2F5B72)
    crescent(p, 180, 196, 25, MOON, 0x2F5B72)
    for x, y, r in ((40, 214, 7), (72, 222, 5), (132, 218, 6), (204, 150, 6), (34, 168, 5)):
        star(p, x, y, r, MOON)
    p.blob([(18, 74), (18, 92), (118, 104), (218, 92), (218, 74)], RED)
    cat_with_cello(p, 112, 98, 30)
    note(p, 42, 118, 14, CREAM), note(p, 174, 120, 13, 0xF2A65A, True)
    p.text(39, 278, 24, "HOUSE", RED, 5), p.text(28, 244, 24, "CONCERT", NAVY, 5)
    p.text(33, 46, 17, "TONIGHT", RED, 3.6), p.text(163, 46, 17, "AT 8", RED, 3.6), p.text(30, 24, 11, "ALL MAY COME", NAVY, 2.2)
    p.brush(0.03, 5, 2)
    # A moonlit lake over the sofa.
    p = P["lake"] = s.page(570, 162, 330, 200, 0x2B4A6E)
    for k in range(10):
        p.rect(0, 80 + 12 * k, 330, 92 + 12 * k, shade(0x5C86A8, 1.25 - 0.075 * k))
    p.disc(236, 152, 23, None, 0xFBEFC4), p.disc(236, 152, 36, None, 0xFBEFC4, 0.2)
    p.blob([(-10, 78), (40, 122), (96, 92), (150, 130), (214, 88), (272, 112), (340, 80)], 0x35506E)
    p.rect(0, 0, 330, 82, 0x2F5570)
    for k in range(9):
        p.rect(236 - 30 + 2 * k, 70 - 8 * k, 236 + 30 - 3 * k, 73 - 8 * k, 0xFBEFC4, 0.75)
    p.brush(0.05, 9, 2)
    p.blob([(52, 38), (150, 38), (138, 14), (66, 14)], 0x7C3B2E), p.line([(48, 39), (154, 39)], 4, 0xD9A441)
    cat_with_cello(p, 100, 36, 21), p.disc(142, 68, 9, 11, 0xFFB45A), p.disc(142, 68, 18, None, 0xFFB45A, 0.25), p.line([(142, 38), (142, 88)], 2.4, DARK)
    for x in (12, 26, 300, 316, 288):
        p.line([(x, 0), (x + 3, 52)], 2, 0x3E6B4C), p.disc(x + 3, 54, 3.4, 9, 0x6E4527)
    p.brush(0.04, 5, 2)
    # Fiddles.
    P["fiddle"] = s.page(902, 162, 120, 182)
    cello(P["fiddle"])
    # Music.
    for i, title in enumerate(("WALTZ", "", "MOON SONG", "")):
        P[f"music{i}"] = s.page(570 + 100 * i, 364, 98, 130)
        staves(P[f"music{i}"], title, i)
    # The programme, in chalk.
    p = P["programme"] = s.page(332, 494, 160, 200, 0x2C3B38)
    p.brush(0.10, 13, 3)
    p.text(24, 170, 14, "TONIGHT", 0xF2DFA8, 2.6)
    for i, t in enumerate(("1 WALTZ", "2 A SONG", "3 CELLO", "4 CAKE")):
        p.text(18, 136 - 27 * i, 14.5, t, (0xF4F0E2, 0xE9B0A0, 0xF4F0E2, 0xA9D2DE)[i], 2.2)
    p.line([(14, 160), (146, 162)], 2, 0xF4F0E2), note(p, 120, 16, 12, 0xE9B0A0, True), note(p, 24, 16, 11, 0xA9D2DE)
    # The cat's supper, in oils.
    p = P["fish"] = s.page(494, 496, 230, 150, 0x7A3140)
    p.rect(0, 0, 230, 54, 0xB98A4C), p.brush(0.07)
    p.disc(112, 64, 92, 34, 0xF4EEDD), p.disc(112, 66, 76, 26, 0xD9E4E4)
    p.blob([(46, 66), (76, 88), (124, 90), (160, 70), (124, 50), (76, 50)], 0x5C86A8), p.poly([(154, 70), (188, 92), (180, 70), (188, 48)], 0x4A6E90)
    p.blob([(52, 62), (80, 58), (126, 56), (150, 68), (124, 50), (76, 50)], 0xE6E2D2)
    p.disc(66, 72, 5, None, 0xFFFFFF), p.disc(66, 72, 2.6, None, INK)
    for x in (92, 106, 120, 134):
        p.line([(x, 80), (x + 5, 70), (x, 61)], 1.6, 0x35506E)
    p.disc(190, 106, 20, 18, 0xD9583F), p.line([(190, 122), (196, 134)], 3, 0x3E6B4C), p.disc(34, 112, 15, 13, 0x86A874)
    p.brush(0.05, 5, 2)
    # Drawn by a small hand, for a mouse to see.
    p = P["band"] = s.page(494, 648, 170, 120, 0xFBF6EA)
    for x, c, k in ((34, 0xD9583F, 1.0), (84, 0x3C7EA0, 1.2), (134, 0x86A874, 0.9)):
        crayon(p, [(x, 62 * k), (x - 12, 14), (x + 12, 14), (x, 62 * k)], c, 4), scribble(p, x - 8, 16, x + 8, 40, c, 3, 6)
        p.disc(x, 72 * k, 12, 11, 0xF3CBA4), p.disc(x - 4, 74 * k, 1.6, None, INK), p.disc(x + 4, 74 * k, 1.6, None, INK), crayon(p, [(x - 5, 67 * k), (x, 64 * k), (x + 5, 67 * k)], 0xB0403A, 2)
        crayon(p, [(x - 22, 34), (x, 46), (x + 22, 38)], c, 3.4)
    note(p, 56, 92, 9, 0x5E3557), note(p, 112, 96, 9, 0x5E3557), crayon(p, [(4, 9), (60, 12), (166, 8)], 0x8A5A34, 5)
    p = P["piano"] = s.page(666, 648, 150, 120, 0xF4F0E2)
    crayon(p, [(26, 22), (26, 96), (122, 96), (122, 22)], 0x8A3A2A, 6), scribble(p, 32, 62, 116, 90, 0xC8402C, 4, 7)
    p.rect(20, 40, 128, 56, 0xFFFFFF), crayon(p, [(20, 40), (128, 40), (128, 56), (20, 56), (20, 40)], INK, 2.4, False)
    for k in range(8):
        p.line([(32 + 12 * k, 40), (32 + 12 * k, 56)], 1.6 if k % 3 else 5, INK, 1, False)
    note(p, 64, 98, 7, 0x2F8580), note(p, 134, 82, 8, 0x2F8580)
    return P


# ---- things

def body(m, page, H, deep, dark):
    """The body of a fiddle of length H, its lower end at the origin, its back on the wall."""
    q = outline(2 if m.low else 5 if H > 0.6 else 3)
    n = len(q)
    c = np.array([0, 0.5])
    u0, v0, u1, v1 = page.uv
    k = np.arange(n + 1) % n
    # In a wall's frame +x is on the viewer's left.
    ring = lambda s, z: np.concatenate([(c + (q[k] - c) * s) * H * [-1, 1], np.full((n + 1, 1), z)], 1)
    rib = np.stack([ring(0.985, 0.0), ring(0.985, deep)])
    m.grid("paint", rib, rib[0] - [0, H / 2, 0], None, dark)
    rows = [(1.0, deep - 0.004), (1.0, deep), (0.80, deep + 0.012 * H), (0.40, deep + 0.022 * H), (0.0, deep + 0.024 * H)][1 if m.low else 0:]
    P = np.array([ring(*r) for r in rows])
    s = np.array([r[0] for r in rows])[:, None, None]
    t = (c + (q[k][None] - c) * s)
    uv = np.stack([u0 + (u1 - u0) * (0.5 + t[..., 0] / LONG_W), v1 - (v1 - v0) * t[..., 1]], -1)
    m.grid("prints", P, (0, 0, 1), uv, None, None, shift=False)


def fiddle(m, page, H, deep, dark=0x7A3416, spike=False):
    """A fiddle that hangs on the wall: 1.7 H from the lower end of the body to the scroll."""
    body(m, page, H, deep, dark)
    z = deep + 0.024 * H
    w = 0.030 * H
    neck = 1.56 * H
    m.box("paint", (0, 1.24 * H, deep * 0.72), (w * 1.1, 0.60 * H, deep * 0.5), 0.004, 1, dark)
    P = np.array([[(s * w * k, y, z + 0.006 + lift) for s in (1, -1)] for y, k, lift in ((0.66 * H, 1.15, 0.010 * H), (neck, 0.72, 0.0))])
    m.grid("paint", P, (0, 0, 1), None, 0x241812)
    for s in (1, -1):
        m.grid("paint", np.stack([P[:, 0 if s > 0 else 1], P[:, 0 if s > 0 else 1] * [1, 1, 0] + [0, 0, deep * 0.9]], 1), (s, 0, 0), None, 0x241812)
    # The scroll and its pegs.
    m.box("paint", (0, 1.61 * H, deep * 0.75), (w * 1.5, 0.14 * H, 0.055 * H), 0.004, 1, dark)
    with m.at((0, 1.70 * H, deep * 0.75)):
        m.lathe("paint", (0, 0, 0), [(-w * 1.05, 0), (-w * 1.05, 0.020 * H), (-w * 0.5, 0.042 * H), (w * 0.5, 0.042 * H), (w * 1.05, 0.020 * H), (w * 1.05, 0)], 14, 0, shade(dark, 1.25))
    for i, y in enumerate(() if m.low else (1.56, 1.60, 1.64, 1.67)):
        s = 1 if i % 2 else -1
        m.tube("paint", [(s * w * 0.6, y * H, deep * 0.75), (s * w * 2.4, y * H, deep * 0.75)], 0.0085 * H, 6, (0, 0, 1), 0x241812, caps=True)
    # Bridge, tailpiece and strings.
    m.box("paint", (0, 0.47 * H, z + 0.008), (0.115 * H, 0.030 * H, 0.016), 0.002, 0, 0xE3B878, "-z")
    P = np.array([[(s * k * H, y * H, z + 0.010) for s in (1, -1)] for y, k in ((0.36, 0.040), (0.12, 0.018))])
    m.grid("paint", P, (0, 0, 1), None, 0x241812)
    if not m.low:
        for s in (-0.75, -0.25, 0.25, 0.75):
            m.tube("paint", [(s * w * 1.3, 0.35 * H, z + 0.012), (s * w * 1.55, 0.47 * H, z + 0.018), (s * w * 0.8, neck, z + 0.009)], max(0.0011, 0.0016 * H), 4, (0, 0, 1), 0xF3E7C8)
    if spike:
        m.tube("paint", [(0, 0.01, deep * 0.5), (0, -0.09 * H, deep * 0.5)], 0.009, 6, (0, 0, 1), 0x4A4A52, caps=True)


def bow(m, length):
    """A bow, its stick along x."""
    if m.low:
        return
    s = np.linspace(-0.5, 0.5, 9)
    m.tube("paint", np.stack([s * length, 0.018 * length + 0.012 * length * (4 * s * s), 0 * s + 0.012], -1), 0.0055, 6, (0, 0, 1), 0x7A3416, caps=True)
    m.box("paint", (0, 0.006 * length - 0.004, 0.012), (length * 0.97, 0.007, 0.002), 0, 0, 0xF6EFDD, "-z")
    m.box("paint", (-0.44 * length, 0.012, 0.012), (0.05, 0.034, 0.014), 0.003, 0, 0x241812, "-z")


def trumpet(m, L):
    """A trumpet with its bell on the viewer's left, 14 cm deep in life, 7 here."""
    m.lathe("paint", (0, 0, 0.052), [(L * 0.50, 0.056), (L * 0.49, 0.060), (L * 0.46, 0.048), (L * 0.40, 0.034), (L * 0.28, 0.019), (-L * 0.02, 0.013)][::-1], 16, 0, GOLD)
    m.lathe("paint", (0, 0, 0.052), [(L * 0.46, 0), (L * 0.497, 0.054)], 14, 0, 0x7A5320)
    m.tube("paint", [(-L * 0.50, 0, 0.052), (-L * 0.02, 0, 0.052)], 0.012, 8, (0, 0, 1), 0xE8BE5C)
    m.lathe("paint", (0, 0, 0.052), [(-L * 0.53, 0.012), (-L * 0.515, 0.016), (-L * 0.49, 0.008)], 10, 0, 0xF0D080)
    t = np.linspace(-PI / 2, PI / 2, 2 if m.low else 7)
    for s in (1, -1):
        m.tube("paint", np.stack([s * (L * 0.22 + np.cos(t) * 0.045), -0.045 + np.sin(t) * 0.045, 0 * t + 0.052], -1), 0.013, 8, (0, 0, 1), 0xE8BE5C)
    m.tube("paint", [(-L * 0.22, -0.09, 0.052), (L * 0.22, -0.09, 0.052)], 0.013, 8, (0, 1, 0), 0xE8BE5C)
    for k in (-1, 0, 1):
        m.lathe("paint", (k * 0.034, -0.10, 0.052), [(0, 0.014), (0.13, 0.014), (0.13, 0.005), (0.158, 0.005), (0.158, 0.012), (0.164, 0.012), (0.164, 0)], 10, 1, 0xF0D080 if k else 0xE8BE5C)
    m.tube("paint", [(0.10, 0.012, 0.05), (0.10, 0.03, 0.004)], 0.0037, 5, (0, 0, 1), DARK)


def bunting(m, a, b, sag, n, tints, z=0.012, size=0.17):
    """Flags on a string along a wall, in its frame."""
    a, b = np.array(a, float), np.array(b, float)
    t = np.linspace(0, 1, (4 if m.low else 2 * n) + 1)
    at = lambda s: a + (b - a) * np.asarray(s)[..., None] - np.array([0, 4 * sag]) * (np.asarray(s) * (1 - np.asarray(s)))[..., None]
    m.tube("linen", np.concatenate([at(t), np.full((len(t), 1), z)], 1), 0.0035, 4, (0, 0, 1), CREAM)
    for i in range(n):
        s = (i + 0.5) / n
        x, y = at(np.array(s))
        d = (b - a) / np.linalg.norm(b - a) * size * 0.42
        rows = np.linspace(0, 1, 2 if m.low else 4)
        q = np.array([[(x + d[0] * e * (1 - k) + 1e-4 * e, y - size * k + d[1] * e * (1 - k), z + 0.004 + 0.012 * k * (1 + 0.5 * math.sin(i * 2.4))) for e in (-1, 1)] for k in rows])
        m.grid("linen", q, (0, 0, 1), None, tints[i % len(tints)], None, False)


def banner(m, page, w, h):
    """A cloth on a pole, its upper edge at the origin, which hangs free of the wall."""
    n, r = (4, 5) if m.low else (17, 11)
    x, t = np.linspace(0, 1, n), np.linspace(0, 1, r)
    u0, v0, u1, v1 = page.uv
    X, T = np.meshgrid(x, t)
    Z = 0.028 + 0.013 * (0.3 + 0.7 * T) * np.sin(X * TAU * 2.6 + 0.6)
    # The lower edge is cut in five scallops.
    low = np.abs(np.sin(x * PI * 4)) * 0.10
    Y = -(h + low[None]) * T
    m.grid("prints", np.stack([w / 2 - X * w, Y, Z], -1), (0, 0, 1), np.stack([u0 + (u1 - u0) * X, v0 + (v1 - v0) * T], -1), None, None, shift=False)
    m.tube("paint", [(-w / 2 - 0.12, 0.01, 0.032), (w / 2 + 0.12, 0.01, 0.032)], 0.018, 8, (0, 0, 1), DARK, caps=True)
    for s in (-1, 1):
        m.lathe("paint", (s * (w / 2 + 0.12), 0.01, 0.032), [(-0.04, 0.004), (-0.03, 0.028), (0, 0.036), (0.03, 0.028), (0.04, 0.004)], 10, 0, GOLD)
    m.tube("linen", [(-w * 0.4, 0.02, 0.032), (0, 0.30, 0.012), (w * 0.4, 0.02, 0.032)], 0.007, 5, (0, 0, 1), RED)
    m.lathe("paint", (0, 0.30, 0), [(0, 0.012), (0.03, 0.012), (0.034, 0.024), (0.044, 0)], 10, 2, GOLD)
    for i in range(0 if m.low else 5):  # tassels
        m.lathe("linen", (w / 2 - w * i / 4, -h - 0.10, 0.03), [(0, 0.020), (0.055, 0.016), (0.07, 0.009), (0.085, 0.014), (0.10, 0.006)], 7, 1, 0xF2C86A)


def top_hat(m):
    """On a peg, its crown to the room."""
    m.lathe("paint", (0, 0, 0.012), [(0, 0.150), (0.006, 0.150), (0.008, 0.092), (0.10, 0.098), (0.105, 0.09), (0.105, 0)], 20, 2, INK, squash=(1, 0.88))
    m.lathe("paint", (0, 0, 0.012), [(0.010, 0.094), (0.034, 0.0955)], 20, 2, RED, squash=(1, 0.88))


def open_music(m):
    """The music on the piano, its spine at the origin; the last leaf is half turned."""
    w, h = 0.215, 0.285
    n = 3 if m.low else 9
    t = np.linspace(0, 1, n)
    belly = lambda k: 0.004 + 0.018 * np.sin(np.clip(k, 0, 1) * PI * 0.92) ** 0.8
    for s, name in ((1, "music0"), (-1, "music1")):  # +x: the viewer's left
        u0, v0, u1, v1 = PAGES[name].uv
        P = np.array([[(s * w * k, y, belly(k) + 0.010 * (y < h / 2)) for k in t] for y in (h, 0)])
        uv = np.array([[(u1 - (u1 - u0) * k if s > 0 else u0 + (u1 - u0) * k, v) for k in t] for v in (v0, v1)])
        m.grid("prints", P, (0, 0, 1), uv, None, None, shift=False)
    P = np.array([[(-w * 0.86 * math.sin(k * 0.9), y, 0.007 + 0.040 * math.sin(k * PI * 0.62)) for k in t] for y in (h - 0.002, 0.012)])
    u0, v0, u1, v1 = PAGES["music3"].uv
    uv = np.array([[(u0 + (u1 - u0) * k, v) for k in t] for v in (v0, v1)])
    m.grid("prints", P, (0.2, 0, 1), uv, None, None, shift=False)


def runner(m, x, z0, z1, y, w, drop, tint, edge):
    """A strip of cloth over a piece of furniture along z, down both of its sides."""
    e = 0.0065
    m.box("linen", (x, y + 0.002, (z0 + z1) / 2), (w, 0.004, z1 - z0 + 2 * e), 0, 2, tint, "-y-z+z")
    for s, z in ((-1, z0 - e), (1, z1 + e)):
        q = np.array([[(x + k * w / 2, a, z) for k in (-1, 1)] for a in (y + 0.002, y - drop)])
        m.grid("linen", q, (0, 0, s), None, tint, None, False)
        q = np.array([[(x + k * w / 2, a, z + s * 0.002) for k in (-1, 1)] for a in (y - drop + 0.05, y - drop - 0.035)])
        m.grid("linen", q, (0, 0, s), None, edge, None, False)
    for s in (-1, 1):
        m.box("linen", (x + s * (w / 2 - 0.02), y + 0.0047, (z0 + z1) / 2), (0.014, 0.0014, z1 - z0), 0, 2, edge, "-y")


FLAGS = (RED, CREAM, TEAL, MUSTARD, ROSE)


def stairs(low):
    m = Mesh(low)
    p = PAGES
    # The family of fiddles beside the piano, from the great one to the smallest.
    for z, y, H, deep, dark in ((3.18, 1.13, 1.12, 0.052, 0x5E2A14), (2.26, 1.34, 0.70, 0.050, 0x7A3416), (1.62, 1.42, 0.42, 0.045, 0x8A3E1A), (1.17, 1.50, 0.29, 0.035, 0x9A4A20)):
        with wall(m, "w", z, y, 0.012, 0, WEST):
            fiddle(m, p["fiddle"], H, deep, dark, H > 0.6)
    with wall(m, "w", 0.72, 1.86, 0.012, 1.25, WEST):
        bow(m, 0.62)
    with wall(m, "w", 0.52, 1.86, 0.012, 1.42, WEST):
        bow(m, 0.62)
    with wall(m, "w", 4.24, 1.60, 0.0, 0.12, WEST):
        trumpet(m, 0.72)
    with wall(m, "w", 4.24, 2.12, 0.0, -0.10, WEST):
        trumpet(m, 0.54)
    # On the piano.
    with wall(m, "w", 1.60, 0.703, 0.004, 0, 0.372):
        open_music(m)
    runner(m, 0.20, 0.90, 2.30, 1.1505, 0.21, 0.22, 0x24605E, 0xE6B450)
    flat_page(m, p["music2"], 0.21, 1.98, 0.20, 0.265, PI / 2 + 0.3, 1.1568)
    flat_page(m, p["music1"], 0.20, 1.80, 0.20, 0.265, PI / 2 - 0.25, 1.1585)
    # Sheets that fell.
    for i, (name, x, z, a) in enumerate((("music2", 1.02, 0.62, 2.0), ("music3", 1.72, 1.02, 0.7), ("music1", 1.44, 2.42, -0.6), ("music0", 2.20, 1.90, 2.9), ("music3", 1.58, 2.62, 0.3))):
        flat_page(m, p[name], x, z, 0.24, 0.315, a, 0.0045 + 0.001 * (i % 3))
    # The poster faces everybody who comes in.
    with wall(m, "n", 4.55, 1.34, 0.0075, 0.02, CLOCK):
        picture(m, p["poster"], 0.80, 1.12)
        for x, y, a in ((-0.38, 0.54, 0.7), (0.38, 0.54, -0.7), (-0.38, -0.54, -0.7), (0.38, -0.54, 0.7)):
            tape(m, x, y, 0.0006, a, 0xF2E3B6, 0.13, 0.035)
    with wall(m, "n", 4.44, 0.46, 0.0075, -0.05, CLOCK):
        picture(m, p["band"], 0.40, 0.282)
        tape(m, 0, 0.135, 0.0006, 0.1, ROSE, 0.08, 0.025)
    # The banner and the flags.
    with wall(m, "n", 0.98, 3.62, 0.0, 0, NORTH):
        banner(m, p["banner"], 1.46, 2.21)
    with wall(m, "w", 3.25, 3.95, 0.0, 0, WEST):
        bunting(m, (-1.70, 0.18), (1.72, 0.18), 0.36, 11, FLAGS, size=0.24)
    with wall(m, "s", 1.55, 2.38, 0.0, 0, SOUTH):
        bunting(m, (-1.30, 0.02), (1.42, 0.02), 0.20, 9, FLAGS, size=0.21)
    with wall(m, "e", 1.75, 2.38, 0.0, 0, EAST):
        bunting(m, (-1.60, 0.02), (1.60, 0.02), 0.22, 9, FLAGS, size=0.22)
    # The musicians climb with the stairs.
    for i, x, y, w, h, tint, round_, a in ((0, 2.42, 2.36, 0.60, 0.76, GOLD, False, 0), (1, 3.05, 2.46, 0.44, 0.58, DARK, True, 0), (2, 3.62, 2.72, 0.50, 0.64, RED, False, 0.02), (4, 4.22, 2.86, 0.46, 0.60, GOLD, True, 0),
                                           (3, 5.55, 3.24, 0.36, 0.46, TEAL, False, 0), (5, 6.62, 4.02, 0.66, 0.84, GOLD, False, 0), (6, 7.32, 4.26, 0.46, 0.60, DARK, True, 0), (7, 8.02, 4.46, 0.60, 0.76, RED, False, -0.02)):
        with wall(m, "n", x, y, 0.010, a, NORTH):
            (oval if round_ else frame)(m, p[f"kin{i}"], w, h, tint, 0.030 if round_ else 0.045, 0.034, **({"sides": 20} if round_ else {}))
    # Beside the way in: the programme, the conductor's hat and stick.
    with wall(m, "s", 1.90, 1.60, 0.006, 0.015, SOUTH):
        frame(m, p["programme"], 0.68, 0.85, WOOD, 0.04)
    with wall(m, "s", 1.00, 1.72, 0.0, 0.12, SOUTH):
        top_hat(m)
    with wall(m, "s", 1.02, 1.42, 0.010, 0.35, SOUTH):
        m.tube("paint", [(-0.24, 0, 0.006), (0.16, 0, 0.006)], (0.003, 0.0055), 6, (0, 0, 1), CREAM, caps=True)
        m.lathe("paint", (0, 0, 0.012), [(0.15, 0.004), (0.17, 0.012), (0.21, 0.010), (0.225, 0)], 8, 0, 0x7A3416)
    with wall(m, "s", 6.35, 1.66, 0.006, 0, SOUTH):
        frame(m, p["kin1"], 0.46, 0.58, DARK, 0.036)
    # The cat's corner, over the basket.
    with wall(m, "e", 1.36, 1.56, 0.008, -0.015, EAST):
        frame(m, p["fish"], 1.34, 0.90, GOLD, 0.06, 0.034)
    for j, (z, y) in enumerate(((2.15, 0.52), (2.36, 0.40))):  # and where it sharpens its claws
        for k in range(0 if low else 4):
            with wall(m, "e", z + 0.028 * k, y + 0.012 * (k % 3), 0.0105, 0.05 * (1 + k % 2), EAST):
                m.box("paint", (0, 0, 0), (0.007, 0.26 - 0.03 * (k % 3), 0.0012), 0, 1, 0xC08F63, "-z")
    with wall(m, "e", 0.55, 0.46, 0.012, 0.04, EAST):
        picture(m, p["piano"], 0.34, 0.272)
    with wall(m, "e", 2.85, 1.62, 0.010, 0.03, EAST):
        picture(m, p["poster"], 0.58, 0.81)
        tape(m, -0.26, 0.38, 0.0008, 0.7, 0xF2E3B6, 0.12, 0.03), tape(m, 0.26, 0.38, 0.0008, -0.7, 0xF2E3B6, 0.12, 0.03)
    # Over the sofa of the gallery, and along its wall.
    with wall(m, "e", 2.60, UP + 1.62, 0.008, 0, EAST):
        frame(m, p["lake"], 1.50, 0.94, GOLD, 0.06, 0.036)
    for page, x, y, w, h, tint in (("kin3", 6.62, 1.55, 0.44, 0.56, TEAL), ("kin7", 7.25, 1.62, 0.44, 0.56, DARK), ("kin4", 7.88, 1.55, 0.44, 0.56, RED), ("kin5", 1.0, 1.58, 0.52, 0.66, GOLD)):
        with wall(m, "s", x, UP + y, 0.008, 0, SOUTH):
            frame(m, p[page], w, h, tint, 0.036)
    return m


PAGES = pages()

if __name__ == "__main__":
    export("stairs", stairs, sheet)
