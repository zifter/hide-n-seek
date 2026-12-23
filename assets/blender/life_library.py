"""The library while somebody plans a voyage (house/life-library).

    blender -b --factory-startup --python-exit-code 1 -P assets/blender/life_library.py

Over the desk hangs a map of the globe's own world. A red ring marks an island, on the map and on the globe, and
threads lead from the map to pictures pinned beside it. A model ship sails under the ceiling, the sheets that did
not turn out well lie on the floor, and pictures of the sea hang along the dark wall.
"""
import math
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit  # noqa: E402
from kit import Mesh  # noqa: E402
from library import ISLAND, LANDS, coast, lands  # noqa: E402
from life import CREAM, DARK, PI, TAU, WOOD, export, flat_page, frame, lying, oval, picture, roll, wall  # noqa: E402
from prints import Sheet, crayon, curve, portrait, shade  # noqa: E402

RED, TEAL, NAVY, MUSTARD, GREEN, PAPER = 0xC8402C, 0x2F8580, 0x2F4468, 0xE0A13A, 0x3E6B4C, 0xF0E2BE
WEST, NORTH, SOUTH, EAST = 0.05, 2.80, 0.05, 6.95
MAP_W, MAP_H, LON0 = 1.80, 1.12, 2.2  # the longitude at the map's left edge

sheet = Sheet(1024, 512, 0xE9DDC4)


def on_map(lat, lon):
    """Where a place is on the map, 0..1 from the left and from below."""
    return ((lon - LON0) % TAU) / TAU, (lat + 1.3) / 2.6


def world(p):
    w, h = p.w, p.h
    p.fill(0xD3E6D8)
    p.brush(0.05)
    for i in range(1, 12):
        p.line([(w * i / 12, 0), (w * i / 12, h)], 0.7, 0x9CBDB4, 0.7, False)
    for i in range(1, 7):
        p.line([(0, h * i / 7), (w, h * i / 7)], 0.7, 0x9CBDB4, 0.7, False)
    for i, (lat, lon, size) in enumerate(lands()):
        if abs(lat) > 1.2:
            continue
        P = coast(i, 60)
        la, lo = np.arcsin(P[:, 1]), np.arctan2(P[:, 2], P[:, 0])
        lo = lon + (lo - lon + PI) % TAU - PI
        for k in (-1, 0, 1):
            q = np.stack([(lo - LON0 + k * TAU) / TAU * w, (la + 1.3) / 2.6 * h], -1)
            if q[:, 0].max() < 0 or q[:, 0].min() > w:
                continue
            p.line(np.concatenate([q, q[:1]]), 9, 0xF2F4E2, 0.8, False)
            p.poly(q, shade(LANDS[i % 5], 1.18)), p.line(np.concatenate([q, q[:1]]), 2, 0x6A4A2C, 1, False)
            c = q.mean(0)
            for a, b in ((-14, 5), (0, 10), (13, 3)):  # hills
                p.line([(c[0] + a - 7, c[1] + b - 5), (c[0] + a, c[1] + b + 5), (c[0] + a + 7, c[1] + b - 5)], 1.6, 0x6A4A2C, 0.9, False)
    ix, iy = on_map(*ISLAND)
    ix, iy = ix * w, iy * h
    p.disc(ix, iy, 7, 5, 0xC9A45C), p.disc(ix - 2, iy + 5, 4, 3, 0x5C8A4C)
    a = np.linspace(0.3, TAU + 0.6, 30)
    p.line(np.stack([ix + np.cos(a) * (20 + a * 0.4), iy + np.sin(a) * (18 + a * 0.4)], -1), 4, RED)
    route = curve([(w * 0.07, h * 0.42), (w * 0.2, h * 0.24), (w * 0.38, h * 0.22), (w * 0.5, h * 0.33), (ix - 24, iy - 6)], 12)
    for i in range(0, len(route) - 2, 3):
        p.line(route[i:i + 2], 3.4, RED, 1, False)
    # A compass rose, a whale and a ship to fill the seas.
    cx, cy = w * 0.90, h * 0.16
    for k in range(8):
        r = 26 if k % 2 == 0 else 13
        d, e = np.array([math.sin(k * PI / 4), math.cos(k * PI / 4)]), np.array([math.cos(k * PI / 4), -math.sin(k * PI / 4)])
        p.poly([(cx, cy), (cx + d[0] * r * 0.3 + e[0] * 4, cy + d[1] * r * 0.3 + e[1] * 4), (cx + d[0] * r, cy + d[1] * r)], 0x7A3E22)
        p.poly([(cx, cy), (cx + d[0] * r * 0.3 - e[0] * 4, cy + d[1] * r * 0.3 - e[1] * 4), (cx + d[0] * r, cy + d[1] * r)], CREAM)
    whale(p, w * 0.30, h * 0.10, 17, 0x3F6F80)
    p.poly([(w * 0.19, h * 0.30), (w * 0.235, h * 0.30), (w * 0.228, h * 0.27), (w * 0.197, h * 0.27)], 0x7A3E22), p.poly([(w * 0.213, h * 0.31), (w * 0.213, h * 0.38), (w * 0.236, h * 0.31)], CREAM)
    for i in (1, 2, 3):  # it has been folded
        p.line([(w * i / 4, 0), (w * i / 4, h)], 2.2, 0xFFF6DC, 0.35, False)
    p.line([(0, h / 2), (w, h / 2)], 2.2, 0xFFF6DC, 0.35, False)
    for a, b, c, d in ((0, 0, w, 7), (0, h - 7, w, h), (0, 0, 7, h), (w - 7, 0, w, h)):
        p.rect(a, b, c, d, 0xEAD9AE)
    for a, b, c, d in ((9, 9, w - 9, 9), (9, h - 9, w - 9, h - 9), (9, 9, 9, h - 9), (w - 9, 9, w - 9, h - 9)):
        p.line([(a, b), (c, d)], 1.6, 0x7A3E22, 1, False)


def whale(p, x, y, s, colour):
    p.blob([(x - 2.2 * s, y + 0.1 * s), (x - 1.2 * s, y + 0.75 * s), (x + 0.4 * s, y + 0.8 * s), (x + 1.7 * s, y + 0.3 * s), (x + 2.5 * s, y + 0.9 * s), (x + 2.3 * s, y + 0.2 * s), (x + 1.4 * s, y - 0.35 * s), (x - 0.4 * s, y - 0.65 * s), (x - 1.8 * s, y - 0.5 * s)], colour)
    p.poly([(x + 2.2 * s, y + 0.5 * s), (x + 3.1 * s, y + 1.3 * s), (x + 2.5 * s, y + 0.75 * s), (x + 2.2 * s, y + 1.5 * s)], colour)
    p.blob([(x - 2.0 * s, y - 0.25 * s), (x - 0.8 * s, y - 0.12 * s), (x + 0.6 * s, y - 0.28 * s), (x - 0.4 * s, y - 0.62 * s), (x - 1.7 * s, y - 0.48 * s)], 0xE6E2D2)
    p.disc(x - 1.35 * s, y + 0.12 * s, 0.09 * s, None, 0x1C1C22)
    for k in (-0.25, 0.05, 0.35):
        p.line([(x - 0.9 * s, y + 0.85 * s), (x - (0.9 - k) * s, y + 1.35 * s), (x - (0.9 - 2.4 * k) * s, y + 1.45 * s)], 0.10 * s, 0xE8F4F2)


def pages():
    s, P = sheet, {}
    P["map"] = s.page(0, 0, 482, 300)
    world(P["map"])
    p = P["whale"] = s.page(484, 0, 280, 174, 0x24546A)
    for k in range(9):
        p.rect(0, k * 14, 280, k * 14 + 14, shade(0x2F6E86, 0.72 + 0.05 * k))
    p.rect(0, 126, 280, 174, 0xF0C98C), p.disc(214, 134, 17, None, 0xF8E7B4)
    p.brush(0.06)
    for x in range(-10, 290, 24):
        p.blob([(x, 126), (x + 12, 134), (x + 24, 126), (x + 12, 121)], 0x2F6E86)
    whale(p, 128, 74, 38, 0x7FA6B0)
    p.brush(0.04, 6, 2)
    p = P["light"] = s.page(766, 0, 124, 160, 0x86B9CC)
    p.brush(0.05)
    p.poly([(78, 118), (124, 140), (124, 96)], 0xFFF0B0, 0.7)
    p.blob([(-10, 30), (30, 52), (90, 48), (140, 26), (140, -10), (-10, -10)], 0x6D7F63), p.rect(0, 0, 124, 18, 0x2F6E86)
    p.poly([(48, 44), (78, 44), (72, 108), (54, 108)], 0xF4EEDD)
    for y in (54, 74, 94):
        p.poly([(49, y), (77, y), (76, y + 9), (50, y + 9)], RED)
    p.rect(51, 108, 75, 112, 0x6E4527), p.rect(55, 112, 71, 126, 0xFFE59A), p.poly([(51, 126), (75, 126), (63, 139)], RED)
    p.brush(0.04, 5, 2)
    p = P["captain"] = s.page(892, 0, 124, 160)
    portrait(p, 0x35605C, NAVY, 1, 0xE8E2D4, "short", 1.0, CREAM)
    p.blob([(36, 76), (62, 84), (88, 76), (84, 50), (62, 40), (40, 50)], 0xEDE7DA), p.line([(52, 70), (62, 66), (72, 70)], 3, 0x9E3F33)
    p.rect(30, 112, 94, 124, 0x22304C), p.blob([(28, 122), (36, 144), (62, 150), (88, 144), (96, 122)], CREAM), p.disc(62, 120, 6, None, 0xE8C25A)
    p.brush(0.03, 5, 2)
    p = P["moths"] = s.page(484, 176, 150, 116, 0xF1E8D2)
    for x, y, a, b, k in ((38, 80, 0xD9833F, 0x7A3E22, 1.0), (110, 80, 0x4F8FB5, 0x24405C, 0.95), (38, 32, 0x86A874, 0x3E5B34, 0.85), (110, 32, 0xC8523D, 0x5A2A20, 0.9)):
        for d in (-1, 1):
            p.blob([(x, y + 4 * k), (x + d * 12 * k, y + 20 * k), (x + d * 28 * k, y + 20 * k), (x + d * 24 * k, y + 3 * k), (x + d * 6 * k, y - 1 * k)], a)
            p.blob([(x, y), (x + d * 18 * k, y - 1 * k), (x + d * 19 * k, y - 15 * k), (x + d * 8 * k, y - 17 * k)], shade(a, 1.15))
            p.disc(x + d * 19 * k, y + 13 * k, 3.6 * k, None, b), p.disc(x + d * 13 * k, y - 9 * k, 2.8 * k, None, b)
            p.line([(x, y + 10 * k), (x + d * 6 * k, y + 22 * k)], 1.1, 0x3A2A20)
        p.disc(x, y, 2.6 * k, 13 * k, 0x3A2A20)
        p.rect(x - 14, y - 26, x + 14, y - 22, 0xFFFFFF), p.line([(x - 10, y - 24), (x + 9, y - 24)], 0.8, 0x7A6A54)
    p = P["palm"] = s.page(636, 176, 128, 100, 0xF3C98A)
    p.rect(0, 0, 128, 40, 0x3F8FA0), p.brush(0.05), p.disc(96, 72, 12, None, 0xF6EBC2)
    p.blob([(20, 34), (50, 48), (88, 44), (106, 32), (60, 24)], 0xE6CB8C), p.line([(58, 42), (62, 62), (56, 82)], 4, 0x7A5235)
    for a in (-2.6, -2.0, 0.2, 0.9, 1.6, 2.7):
        p.line([(56, 82), (56 + 15 * math.cos(a), 86 + 9 * math.sin(a)), (56 + 27 * math.cos(a), 78 + 12 * math.sin(a))], 5, 0x3E7A4C)
    p.brush(0.04, 5, 2)
    # Cards pinned beside the map.
    for i, (sky, sea) in enumerate(((0xF0C98C, 0x2F6E86), (0xA9D2DE, 0x4E8A57), (0xE98A6D, 0x35506E))):
        p = P[f"card{i}"] = s.page(766 + i * 86, 162, 84, 62, 0xFBF6EA)
        p.rect(5, 5, 79, 57, sky), p.rect(5, 5, 79, 25, sea)
        if i == 0:
            p.poly([(24, 22), (62, 22), (56, 14), (30, 14)], 0x7A3E22), p.poly([(42, 24), (42, 52), (60, 26)], CREAM), p.poly([(39, 24), (39, 46), (26, 26)], RED)
        elif i == 1:
            p.poly([(12, 25), (32, 50), (52, 25)], 0x8C8F86), p.poly([(25, 41), (32, 50), (39, 41)], 0xFFFFFF), p.poly([(36, 25), (58, 44), (77, 25)], 0x74796F)
        else:
            p.disc(42, 26, 17, None, 0xF8D873), p.rect(5, 5, 79, 25, sea), p.line([(28, 18), (56, 18)], 2, 0xF8D873), p.line([(34, 12), (50, 12)], 2, 0xF8D873)
    # The open notebook, a letter, and the sheets on the floor.
    p = P["notes"] = s.page(766, 226, 150, 104, 0xF7EFDA)
    p.rect(73, 0, 77, 104, 0xCDBB98)
    for y in range(20, 92, 9):
        p.line([(10, y), (10 + p.rng.uniform(34, 56), y)], 1.2, 0x5A5148, 0.8, False)
    a = np.linspace(0, TAU, 24)
    p.line(np.stack([112 + 20 * np.cos(a), 62 + 16 * np.sin(a)], -1), 2.2, RED), p.disc(112, 62, 7, 5, 0xB98A4C)
    for y in (16, 24, 32):
        p.line([(86, y), (140, y)], 1.2, 0x5A5148, 0.8, False)
    for i in range(3):
        p = P[f"sheet{i}"] = s.page(484 + i * 94, 294, 92, 124, (0xF7F0DC, 0xF2E8CE, 0xF8F3E4)[i])
        if i == 0:  # a ship seen from the side, crossed out
            p.line([(14, 50), (24, 34), (66, 34), (80, 52), (14, 50)], 2.4, 0x2F4468), p.line([(44, 50), (44, 104)], 2.4, 0x2F4468)
            p.line([(47, 98), (74, 62), (47, 58)], 2, 0x2F4468), p.line([(41, 92), (20, 60), (41, 58)], 2, 0x2F4468)
            p.line([(10, 22), (84, 112)], 3, RED), p.line([(10, 110), (84, 20)], 3, RED)
        elif i == 1:  # sums
            for r, t in enumerate(("12 X 7", "84 DAYS", "36", "5 CATS", "0 CHEESE")):
                p.text(12, 100 - r * 19, 10, t, 0x5A5148, 1.6)
            p.line([(10, 18), (76, 18)], 2, RED)
        else:  # the stars
            pts = [(18, 92), (34, 100), (50, 88), (66, 94), (70, 70), (52, 64)]
            p.line(pts, 1.2, 0x7F8FA8, 1, False)
            for x, y in pts + [(24, 40), (44, 28), (68, 36)]:
                p.disc(x, y, 3.4, None, 0x2F4468)
            p.line([(24, 40), (44, 28), (68, 36)], 1.2, 0x7F8FA8, 1, False)
    # Low on the wall: what a mouse would sail for, drawn by a small hand.
    p = P["mouse"] = s.page(0, 302, 160, 116, 0xFBF6EA)
    crayon(p, [(0, 22), (30, 30), (60, 20), (90, 30), (120, 20), (160, 28)], 0x3C7EA0, 5), crayon(p, [(0, 10), (50, 16), (110, 8), (160, 14)], 0x3C7EA0, 5)
    crayon(p, [(36, 44), (46, 28), (106, 28), (118, 46), (36, 44)], 0x8A5A34, 5), crayon(p, [(76, 46), (76, 102)], 0x8A5A34, 4)
    p.poly([(80, 98), (80, 54), (116, 58)], 0xE98A6D, 0.9)
    p.disc(58, 54, 10, 9, 0x9C8B80), p.disc(50, 64, 6, None, 0xC9A79A), p.disc(65, 65, 6, None, 0xC9A79A), p.disc(55, 55, 1.6, None, 0x222222), p.disc(62, 55, 1.6, None, 0x222222)
    p = P["boat"] = s.page(162, 302, 160, 116, 0xF4F0E2)
    a = np.linspace(0, TAU, 14)
    crayon(p, np.stack([84 + 58 * np.cos(a), 56 + 36 * np.sin(a)], -1), 0x3C7EA0, 6)
    whale(p, 78, 52, 15, 0x5C86B5), crayon(p, [(128, 96), (140, 108), (150, 94)], 0xE0A13A, 4)
    p = P["globes"] = s.page(324, 302, 158, 116, 0xFDF8EC)
    crayon(p, np.stack([56 + 34 * np.cos(a), 62 + 34 * np.sin(a)], -1), 0x2F8580, 5)
    p.disc(46, 72, 13, 9, 0x86A874, 0.9), p.disc(68, 50, 11, 8, 0x86A874, 0.9), crayon(p, [(56, 28), (56, 14), (40, 10), (74, 10)], 0x8A5A34, 5)
    crayon(p, [(104, 20), (112, 60), (134, 78)], RED, 3), crayon(p, [(126, 84), (142, 88), (138, 72)], RED, 3)
    return P


def ship(m):
    """A model ship, bow at +x, its keel at y 0; 0.92 long and 0.5 high."""
    n, k = (5, 4) if m.low else (13, 7)
    t = np.linspace(0, 1, n)
    x = -0.36 + 0.78 * t
    half = 0.105 * np.sin(np.clip(t * 0.86 + 0.16, 0, 1) * PI) ** 0.55
    half[-1] = 0.004
    keel = 0.045 * t**5
    rail = 0.125 + 0.055 * (2 * t - 0.95) ** 2 + 0.018 * (t < 0.24)
    v = np.linspace(0, 1, k)
    for s in (-1, 1):
        P = np.array([[(a, lo + (hi - lo) * q, s * w * (1 - (1 - q) ** 2.3)) for q in v] for a, w, lo, hi in zip(x, half, keel, rail)])
        tints = [0x5A3420, 0x7A4A2C, 0x7A4A2C, CREAM]
        cut = np.unique(np.linspace(0, k - 1, 3 if m.low else 5).astype(int))
        for i, (a, b) in enumerate(zip(cut, cut[1:])):
            m.grid("paint", P[:, a:b + 1], (0, -0.2, s), None, tints[-1] if b == k - 1 else tints[i % 3], None)
        m.tube("paint", P[:, -1] + [0, 0.004, 0], 0.007, 5, (0, 1, 0), RED)
    m.grid("paint", np.stack([np.stack([x, rail - 0.028, -half * 0.96], -1), np.stack([x, rail - 0.028, half * 0.96], -1)]), (0, 1, 0), None, 0xC9975C)
    m.add("paint", np.array([(x[0], keel[0], 0), (x[0], rail[0], half[0]), (x[0], rail[0], -half[0])]), [(0, 1, 2)], [(0, 0), (0.1, 0.1), (0.1, -0.1)], (-1, 0, 0), 0x7A4A2C, (-1, 0, 0))
    m.tube("paint", [(0.38, 0.165, 0), (0.56, 0.225, 0)], 0.007, 5, (0, 0, 1), WOOD, caps=True)
    for i, (mx, top, sails) in enumerate(((-0.22, 0.42, ((0.17, 0.28, 0.115), (0.295, 0.385, 0.09))), (0.02, 0.50, ((0.165, 0.30, 0.145), (0.315, 0.40, 0.115), (0.41, 0.47, 0.08))), (0.24, 0.44, ((0.18, 0.29, 0.12), (0.305, 0.40, 0.09))))):
        m.tube("paint", [(mx, 0.09, 0), (mx, top, 0)], 0.007, 6, (0, 0, 1), WOOD, caps=True)
        for lo, hi, w in sails:
            m.tube("paint", [(mx + 0.012, hi, -w - 0.01), (mx + 0.012, hi, w + 0.01)], 0.0045, 5, (1, 0, 0), WOOD)
            q, r = np.linspace(-1, 1, 3 if m.low else 7), np.linspace(0, 1, 2 if m.low else 5)
            for sign in (1, -1):
                P = np.array([[(mx + 0.014 + 0.045 * (1 - a * a * 0.6) * math.sin(b * PI * 0.62) + 0.001 * sign, hi + (lo - hi) * b, a * w * (1 + 0.08 * b)) for a in q] for b in r])
                m.grid("linen", P, (sign, 0, 0), None, 0xF7F0DC, None)
        for sign in (1, -1):
            P = np.array([(mx, top, sign * 0.001), (mx, top - 0.03, sign * 0.001), (mx - 0.075, top - 0.016, sign * 0.001)])
            m.add("paint", P, [(0, 1, 2)], P[:, :2], (0, 0, sign), RED, (0, 0, sign), shift=False)
    for sign in (1, -1):
        P = np.array([(0.25, 0.42, sign * 0.001), (0.55, 0.222, sign * 0.001), (0.30, 0.20, sign * 0.001)])
        m.add("linen", P, [(0, 1, 2)], P[:, :2], (0, 0, sign), 0xF7F0DC, (0, 0, sign), shift=False)


def on_shelves(m):
    """What came to lie on and between the books: its back at the middle of a case's depth, facing +z."""
    tops = {0.25: 1, 0.62: -1, 0.99: 1, 1.36: -1, 1.73: 1}
    r = np.random.default_rng(11)
    for case, x0 in enumerate((3.48, 5.42)):
        with m.at((x0, 0, 0.76)):
            for i, (y, side) in enumerate(tops.items()):
                x = side * 0.43
                kind = (i + case * 2) % 5
                if kind == 0:  # rolled charts
                    for j in range(3):
                        roll(m, (x - 0.24 + 0.02 * j, y + 0.028 + (0.045 if j == 2 else 0), 0.10 + (0.06 * j if j < 2 else 0.03)), (x + 0.20 - 0.03 * j, y + 0.028 + (0.045 if j == 2 else 0), 0.12 + (0.06 * j if j < 2 else 0.03)), 0.027, PAPER, (RED, TEAL, NAVY)[j])
                elif kind == 1:  # papers that slide out
                    for j in range(5):
                        m.box("paint", (x + r.uniform(-0.03, 0.03), y + 0.006 + 0.007 * j, 0.085 + 0.012 * (j % 3)), (0.32, 0.003, 0.20), 0, 0, (0xFBF6EA, 0xE9DDC4)[j % 2], "-y", yaw=r.uniform(-0.16, 0.16))
                elif kind == 2:  # a small boat of paper
                    for s in (-1, 1):
                        P = np.array([(x - 0.12, y + 0.075, 0.12), (x + 0.12, y + 0.075, 0.12), (x + 0.06, y + 0.002, 0.12 + s * 0.022), (x - 0.06, y + 0.002, 0.12 + s * 0.022)])
                        m.add("paint", P, [(0, 1, 2, 3)], P[:, :2], (0, 0, s), 0xF4EBD6, None, shift=False)
                        P = np.array([(x - 0.055, y + 0.035, 0.12 + s * 0.012), (x + 0.055, y + 0.035, 0.12 + s * 0.012), (x, y + 0.108, 0.12)])
                        m.add("paint", P, [(0, 1, 2)], P[:, :2], (0, 0, s), 0xE98A6D, None, shift=False)
                elif kind == 3:  # a brass telescope
                    c = [(x - 0.20, 0.024), (x - 0.04, 0.024), (x - 0.04, 0.030), (x + 0.10, 0.030), (x + 0.10, 0.036), (x + 0.22, 0.038)]
                    m.lathe("brass", (0, y + 0.039, 0.13), [(a, b) for a, b in c], 12, 0)
                    m.lathe("paint", (0, y + 0.039, 0.13), [(x - 0.034, 0.0315), (x + 0.09, 0.0315)], 12, 0, RED)
                    m.lathe("paint", (0, y + 0.039, 0.13), [(x + 0.219, 0.037), (x + 0.2195, 0)], 12, 0, 0x24303C)
                    m.lathe("paint", (0, y + 0.039, 0.13), [(x - 0.2, 0), (x - 0.1995, 0.024)], 12, 0, 0x24303C)
                else:  # one book across the others
                    lying(m, x - 0.15, x + 0.13, y + 0.001, y + 0.05, -0.04, 0.17, (TEAL, 0x7C3B2E)[case])
                # A tall one leans in the gap beside the stack, ribbons hang from the row.
                gap = side * 0.785
                with m.at((gap, y - 0.19, 0.06), roll=side * -0.16):
                    m.box("paint", (0, 0.125, 0), (0.034, 0.25, 0.20), 0.003, 1, (0x5E3557, GREEN, 0x8A6A35, 0x3A5476, 0x9E3F33)[(i + case) % 5])
                    m.box("brass", (0, 0.20, 0.0), (0.0355, 0.008, 0.2015), 0, 0)
                for j in range(2):
                    bx = -side * (0.18 + 0.23 * j + 0.05 * (i % 2))
                    m.box("linen", (bx, y - 0.04 + 0.03 * j, 0.2145), (0.014, 0.10, 0.002), 0, 1, (RED, MUSTARD, TEAL)[(i + j) % 3], "-z")


def suitcase(m, x, y, z, w, h, d, tint):
    m.box("paint", (x, y + h / 2, z), (w, h, d), 0.018, 0, tint)
    for k in (-0.3, 0.3):
        m.box("paint", (x + k * w, y + h / 2, z), (0.035, h + 0.006, d + 0.006), 0.004, 1, DARK)
        m.box("brass", (x + k * w, y + h * 0.62, z + d / 2 + 0.004), (0.045, 0.034, 0.006), 0.002, 0, None, "-z")
    m.box("paint", (x, y + h * 0.62, z), (w + 0.004, 0.008, d + 0.004), 0, 0, DARK)
    m.tube("paint", [(x - 0.07, y + h * 0.66, z + d / 2 + 0.004), (x - 0.06, y + h * 0.80, z + d / 2 + 0.022), (x + 0.06, y + h * 0.80, z + d / 2 + 0.022), (x + 0.07, y + h * 0.66, z + d / 2 + 0.004)], 0.009, 6, (0, 0, 1), DARK)
    for k, a, c in ((-0.14, 0.2, MUSTARD), (0.15, -0.15, TEAL), (0.42, 0.1, RED)):
        with m.at((x + k * w, y + h * 0.32, z + d / 2 + 0.0008), roll=a):
            m.box("paint", (0, 0, 0), (0.085, 0.055, 0.0014), 0, 0, c, "-z")
            m.box("paint", (0, 0.004, 0.0011), (0.06, 0.014, 0.0010), 0, 0, CREAM, "-z")


def armillary(m, x, y, z, r):
    """Rings of brass round a small sun."""
    m.lathe("paint", (x, y, z), [(0, 0.085), (0.012, 0.09), (0.024, 0.08), (0.034, 0.03), (0.07, 0.016), (0.10, 0.02)], 16, 1, DARK)
    c = np.array([x, y + 0.10 + r, z])
    a = np.linspace(0, TAU, 14 if m.low else 32, endpoint=False)
    for tilt, spin, q in ((0, 0, 1.0), (1.2, 0.4, 0.94), (1.2, 2.2, 0.88), (0.5, 1.2, 0.82)):
        ring = np.stack([np.cos(a), np.sin(a), 0 * a], -1)
        ring = kit.turn(kit.turn(ring, tilt, 0), spin, 1)
        m.tube("brass", c + ring * r * q, 0.0075, 5, ring, closed=True)
    m.lathe("brass", c, [(-0.05, 0.0), (-0.035, 0.036), (0, 0.05), (0.035, 0.036), (0.05, 0)], 12, 1)


def library(low):
    m = Mesh(low)
    p = PAGES
    # The map over the desk, with its cards and threads.
    mz, my = 1.57, 1.64
    with wall(m, "w", mz, my, 0.010, 0, WEST):
        picture(m, p["map"], MAP_W, MAP_H, 0.004)
        for s in (-1, 1):
            m.tube("paint", [(-MAP_W / 2 - 0.05, s * MAP_H / 2, 0.010), (MAP_W / 2 + 0.05, s * MAP_H / 2, 0.010)], 0.016, 8, (0, 0, 1), DARK, caps=True)
            for k in (-1, 1):
                m.lathe("brass", (k * (MAP_W / 2 + 0.05), s * MAP_H / 2, 0.010), [(-0.02, 0.006), (-0.012, 0.021), (0.012, 0.021), (0.02, 0.006)], 10, 0)
        m.tube("linen", [(-0.5, MAP_H / 2, 0.012), (0, MAP_H / 2 + 0.12, 0.008), (0.5, MAP_H / 2, 0.012)], 0.004, 5, (0, 0, 1), CREAM)
        u, v = on_map(*ISLAND)
        goal = np.array([MAP_W / 2 - u * MAP_W, (v - 0.5) * MAP_H, 0.022])
        spots = [goal, np.array([MAP_W / 2 - 0.28 * MAP_W, -0.29 * MAP_H, 0.022]), np.array([MAP_W / 2 - 0.09 * MAP_W, -0.06 * MAP_H, 0.022])]
        for i, (y, a) in enumerate(((0.36, 0.05), (0.0, -0.07), (-0.36, 0.04))):
            at = np.array([MAP_W / 2 + 0.26, y, 0.006])
            with m.at(at, roll=a):
                picture(m, p[f"card{i}"], 0.27, 0.20)
            end = at + [0, 0.085, 0.016]
            m.tube("linen", [end, (end + spots[i]) / 2 - [0, 0.012, -0.002], spots[i]], 0.0035, 4, (0, 0, 1), RED)
            for q in (end, spots[i]):
                m.lathe("paint", (q[0], q[1], q[2] - 0.012), [(0, 0.004), (0.008, 0.006), (0.012, 0.013), (0.020, 0.013), (0.024, 0.006), (0.024, 0)], 8, 2, RED)
        # A brass lamp leans over it.
        for k in (-1, 1):
            m.tube("brass", [(k * 0.16, MAP_H / 2 + 0.07, 0.0), (k * 0.16, MAP_H / 2 + 0.13, 0.08), (k * 0.16, MAP_H / 2 + 0.10, 0.15)], 0.007, 6, (1, 0, 0))
        a = np.linspace(-0.2, PI + 0.2, 4 if low else 9)
        P = np.array([[(x, MAP_H / 2 + 0.075 + 0.045 * math.sin(b), 0.15 + 0.045 * math.cos(b)) for x in (-0.30, 0.30)] for b in a])
        c = np.array([0, MAP_H / 2 + 0.075, 0.15])
        m.grid("paint", P, (P - c) * [0, 1, 1], None, GREEN)
        m.grid("paint", (P - c) * [1, 0.93, 0.93] + c, (c - P) * [0, 1, 1], None, 0xFFF3C4)
    # On the desk: the notebook and a pen; no thicker than a leaf where mice land.
    flat_page(m, p["notes"], 0.52, 1.18, 0.36, 0.25, PI / 2, 0.7745)
    m.tube("linen", [(0.38, 0.7755, 0.98), (0.46, 0.7755, 0.94), (0.56, 0.7755, 0.92)], [0.010, 0.013, 0.002], 4, (0, 1, 0), 0xF3E9D6, flat=0.25)
    # Sheets on the floor.
    flat_page(m, p["sheet0"], 1.66, 0.62, 0.24, 0.32, 2.2, 0.005)
    flat_page(m, p["sheet1"], 2.25, 2.35, 0.24, 0.32, 0.5, 0.005)
    flat_page(m, p["sheet2"], 1.85, 1.02, 0.24, 0.32, -0.6, 0.0065)
    flat_page(m, p["sheet0"], 4.55, 2.10, 0.24, 0.32, -1.1, 0.005)
    # The dark wall.
    for page, x, y, w, h, tint, a in (("whale", 5.30, 1.62, 1.06, 0.70, WOOD, 0), ("light", 4.42, 1.66, 0.46, 0.58, RED, 0), ("moths", 3.02, 1.66, 0.56, 0.45, DARK, 0), ("palm", 2.30, 1.62, 0.54, 0.44, TEAL, 0.025)):
        with wall(m, "n", x, y, 0.010, a, NORTH):
            frame(m, p[page], w, h, tint, 0.036)
    with wall(m, "n", 3.76, 1.72, 0.010, 0, NORTH):
        oval(m, p["captain"], 0.46, 0.58, WOOD, 0.028)
    with wall(m, "e", 0.76, 1.66, 0.010, 0, EAST):
        frame(m, p["light"], 0.46, 0.58, DARK, 0.036)
    for page, x, y, a in (("mouse", 4.86, 0.52, 0.04), ("globes", 3.95, 0.48, -0.05), ("boat", 2.55, 0.52, 0.03)):
        with wall(m, "n", x, y, 0.013, a, NORTH):
            picture(m, p[page], 0.38, 0.276, 0, 0.012)
            for k in (-1, 1):
                m.lathe("paint", (k * 0.17, 0.122, 0), [(0, 0.004), (0.006, 0.010), (0.012, 0.010), (0.014, 0)], 7, 2, (RED, TEAL)[k > 0])
    on_shelves(m)
    # On top of the cases.
    suitcase(m, 3.16, 1.902, 0.74, 0.62, 0.25, 0.32, 0x8C4A32)
    for j in range(4):
        roll(m, (3.64, 1.935 + 0.058 * (j == 3), 0.62 + 0.072 * (j if j < 3 else 1.0)), (4.22, 1.935 + 0.058 * (j == 3), 0.66 + 0.072 * (j if j < 3 else 1.0)), 0.033, PAPER, (RED, TEAL, NAVY, MUSTARD)[j])
    for j, (w, tint) in enumerate(((0.44, 0x3A5476), (0.40, 0x7C3B2E), (0.42, GREEN))):
        lying(m, 5.72 - w / 2, 5.72 + w / 2, 1.902 + 0.062 * j, 1.902 + 0.062 * j + 0.060, 0.60, 0.92, tint)
    armillary(m, 5.02, 1.902, 0.76, 0.18)
    # The ship under the ceiling.
    with m.at((1.50, 2.03, 1.98), yaw=-0.45):
        ship(m)
        for x in (-0.24, 0.30):
            m.tube("linen", [(x, 0.13, 0), (x, 0.56, 0)], 0.002, 4, (1, 0, 0), CREAM)
    return m


PAGES = pages()

if __name__ == "__main__":
    export("library", library, sheet)
