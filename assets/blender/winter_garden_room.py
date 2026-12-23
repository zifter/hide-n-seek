"""The shell of the winter garden (assets/HOUSE.md): white iron, two storeys of glass, sage tiles.

    blender -b --factory-startup --python-exit-code 1 -P assets/blender/winter_garden_room.py -- [floor-garden ...]
"""
import math
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import shell  # noqa: E402
from kit import linear  # noqa: E402
from shell import gaps, prism  # noqa: E402

PI = math.pi
ORIGIN = np.array([-2.25, 0, 5])
UP = shell.STOREY
IRON, WHITE, SAGE, FIELD, GREEN = 0xE6EDE2, 0xF1F1E8, 0x8DB08B, 0xA6C4A0, 0x3C6B56
WALL = 0xDCE9D3
# What one sees through the glass: hedges below, sky above.
HEDGE, LEAVES, SKY, HIGH_SKY = (0x9CCF96, 0xACD9A0, 0x8FC48F), (0xD2EFD0, 0xDDF3DA, 0xC8EACF), (0xB4DFF6, 0xA6D8F4, 0xC3E6F8), (0x8CCBF2, 0x9CD3F5, 0x7FC3EF)
ROWS = (0.98, 1.73, HEDGE), (1.77, 2.29, LEAVES), (3.02, 3.80, SKY), (3.86, 4.61, SKY), (4.65, 5.17, HIGH_SKY)
SOUTH = ((-2.03, -1.52), (-1.47, -0.63), (-0.58, -0.07), (0.07, 0.58), (0.63, 1.47), (1.52, 2.03)), ((-0.98, -0.47), (-0.42, 0.42), (0.47, 0.98))
DADO = 0.90
DAY = linear(0xE9F6F2)


def make():
    at = lambda *p: np.array(p) + ORIGIN
    west = [(z, y) for z in (-4, -2.4, -0.8, 0.8, 2.2) for y in (1.6, 4.1)]
    lights = [
        dict(at=[at(-2.1, y, z) for z, y in west], color=DAY * 5.5, normal=(1, 0, 0)),
        dict(at=[at(x, y, -4.85) for x in (-1.2, 1.2) for y in (1.6, 4.4)], color=DAY * 3.0, normal=(0, 0, 1)),
        # The glass itself is brighter than the room.
        dict(at=[at(-1.2, y, z) for z, y in west], color=DAY * 15.0, normal=(-1, 0, 0)),
        dict(at=[at(x, y, -4.0) for x in (-1.2, 0, 1.2) for y in (1.6, 4.4)], color=DAY * 1.9, normal=(0, 0, -1)),
        dict(at=[at(x, y, 4.0) for x in (-1.2, 1.2) for y in (1.6, 4.4)], color=DAY * 3.0, normal=(0, 0, 1)),
        dict(at=[at(x, 4.75, z) for x in (-1.1, 1.1) for z in (-3.7, -1.2, 1.2, 3.7)], color=DAY * 7.0, normal=(0, 1, 0)),
    ]
    return shell.Room("garden", mood=(1.0, 1.03, 1.01), lights=lights)


def wear(P, N):
    x, y, z = P.T
    side = np.abs(N[:, 1]) < 0.5
    foot = 0.14 * np.exp(-np.maximum(y, 0) / 0.16) * side
    return np.clip(1 - foot + 0.03 * np.sin(1.6 * x + 0.9 * z) * np.sin(1.2 * z - 1.5 * y), 0.4, 1.1)[:, None]


def dado(s, a, b, foot, taken=()):
    """Sage panels below the glass."""
    for p, q in gaps(a, b, taken):
        x0, x1 = p - (1 if p <= s.box[0] + 1e-3 else 0), q + (1 if q >= s.box[2] - 1e-3 else 0)
        s.paint((x0, foot - 0.3, x1, foot + DADO), "paint", SAGE, 0.004, 0.004)
        n = max(1, round((q - p) / 0.85))
        w = (q - p) / n
        if w > 0.24:
            for i in range(n):
                s.paint((p + w * i + 0.06, foot + 0.19, p + w * (i + 1) - 0.06, foot + DADO - 0.10), "paint", FIELD, -0.012, 0.014, "v", (0.37 * i, 0.21 * i))
        s.paint((x0, foot - 0.3, x1, foot + 0.12), "paint", GREEN, 0.0095, 0.006)
        s.paint((x0, foot + DADO - 0.04, x1, foot + DADO), "paint", IRON, 0.0095, 0.008)


def panes(s, columns, rows, seed):
    rng = np.random.default_rng(seed)
    for lo, hi, tints in rows:
        if s.box[1] < lo and hi < s.box[3]:
            for a, b in columns:
                s.paint((a, lo, b, hi), "enamel", tints[rng.integers(3)], -0.045, 0.01, shift=tuple(rng.random(2)), cell=3)


def trellis(m, x, z0, z1, y0, y1):
    """Laths on the wall of the house, and ivy that climbs on them."""
    n, k = round((z1 - z0) / 0.3), round((y1 - y0) / 0.3)
    for i in range(n + 1):
        z = z0 + (z1 - z0) * i / n
        prism(m, "oak", [(z - 0.011, y0), (z + 0.011, y0), (z + 0.011, y1), (z - 0.011, y1)], 0, 0.005, 0xD9B98A, 0, x, -1, (0, 1))
    for i in range(k + 1):
        y = y0 + (y1 - y0) * i / k
        prism(m, "oak", [(z0 - 0.04, y - 0.011), (z1 + 0.04, y - 0.011), (z1 + 0.04, y + 0.011), (z0 - 0.04, y + 0.011)], 0.005, 0.0085, 0xE3C598, 0, x, -1)
    rng = np.random.default_rng(int(z0 * 10) + 90)
    for v in range(3):
        z, y, way = z0 + (z1 - z0) * (v + 0.5) / 3, y0, rng.uniform(-0.2, 0.2)
        while y < y1 - 0.1 - 0.2 * v:
            y += rng.uniform(0.05, 0.085)
            way = np.clip(way + rng.uniform(-0.25, 0.25), -0.6, 0.6)
            z = np.clip(z + way * 0.07, z0, z1)
            for side in (-1, 1):
                a = PI / 2 + side * rng.uniform(0.6, 1.3)
                r = rng.uniform(0.075, 0.125)
                d, e = np.array([math.cos(a), math.sin(a)]), np.array([-math.sin(a), math.cos(a)])
                c = np.array([z, y]) + d * 0.01
                h = 0.0087 + rng.uniform(0, 0.0008)
                prism(m, "paint", [c, c + d * r * 0.45 - e * r * 0.42, c + d * r * 1.15, c + d * r * 0.45 + e * r * 0.42], h, h, (0x4F8A4A, 0x6BA35A, 0x3F7746)[rng.integers(3)], 0, x, -1)


def walls(room):
    p = room.piece("house/walls-garden")
    p.wear = wear
    # In the doorway of the gallery the floor lies over the wall.
    p.surfaces = [s for s in p.surfaces if s.kind != "sill" or abs(s.at - UP) > 0.01]
    for whole in p.of("wall"):
        a, bottom, b, top = whole.box
        ways = whole.ways()
        house = whole.name == "-x"
        cuts = [DADO, UP, UP + DADO] if house else [DADO, 2.35, 2.95]
        for s in p.split(whole, cuts, "paint", GREEN):
            lo, hi = s.box[1], s.box[3]
            s.paint(None, "paint", WALL if house else IRON, cell=3)
            low = lo < DADO - 0.1
            if low:
                dado(s, a, b, 0, [(o[0] - 0.09, o[2] + 0.09) for o in ways if o[1] < 1])
            if house:
                if UP - 0.1 < lo < UP + 0.1:
                    dado(s, 3.0, b, UP, [(o[0] - 0.09, o[2] + 0.09) for o in ways if o[1] > 1])
                if lo > DADO - 0.01 and hi < UP + 0.01:
                    # A white band where the gallery would run on.
                    s.paint((-9, 2.62, 9, 2.86), "paint", IRON, 0.006, 0.006)
                for o in ways:
                    if lo < o[3] + 0.09 and hi > o[1]:
                        s.frame(o, 0.09, "paint", IRON, 0.0095)
                for o in whole.holes():
                    if low:
                        s.paint((o[0] - 0.055, -9, o[2] + 0.055, o[3] + 0.055), "paint", SAGE, 0, 0.004)
                        s.frame(o, 0.05, "oak", 0xE3C598, 0.0095)
            elif not low:
                if whole.name == "+x":
                    n = 12
                    columns = [(a + (b - a) * i / n + 0.03, a + (b - a) * (i + 1) / n - 0.03) for i in range(n)]
                elif whole.name == "+z":
                    columns = SOUTH[0] if hi < 2.5 else SOUTH[1]
                else:
                    n = 5
                    columns = [(a + (b - a) * i / n + 0.03, a + (b - a) * (i + 1) / n - 0.03) for i in range(n)]
                rows = [r for r in ROWS if whole.name != "+z" or r[0] != 3.02]
                if whole.name == "+z" and hi > 5:
                    # Beside the upper window the wall is boarded.
                    for u, v in ((a, -1.08), (1.08, b)):
                        s.paint((u, 3.02, v, 5.2), "paint", WALL, -0.006, 0.006)
                panes(s, columns, rows, 90 + round(whole.at * 10))
                if lo > 2.2 and hi < 3.0:
                    s.paint((-9, 2.42, 9, 2.88), "paint", SAGE, 0.004, 0.006)
            if hi > 5.3:
                s.paint((-9, 5.38, 9, 9), "paint", GREEN, 0.0095, 0.008)
        if house:
            trellis(p.extra, whole.at, -3.1, -0.9, DADO + 0.03, 2.55)
            trellis(p.extra, whole.at, -4.7, 2.7, UP + 0.02, 5.2)
    for s in p.of("reveal", "head", "sill"):
        s.paint(None, "paint", IRON, grain="v" if s.kind == "reveal" else "u")
    for s in p.of("ceiling"):
        # A roof of glass between white beams.
        a, b, c, d = s.box
        s.paint(None, "paint", IRON, cell=3)
        rng = np.random.default_rng(3)
        nx, nz, w = 4, 9, 0.04
        for i in range(nx):
            for j in range(nz):
                s.paint((a + (c - a) * i / nx + w, b + (d - b) * j / nz + w, a + (c - a) * (i + 1) / nx - w, b + (d - b) * (j + 1) / nz - w), "enamel", HIGH_SKY[rng.integers(3)], -0.07, 0.012, shift=tuple(rng.random(2)), cell=3)
    return p


def floor(room):
    p = room.piece("house/floor-garden")
    p.wear = lambda P, N: 1 + 0.05 * np.sin(1.3 * P[:, :1] + 0.4) * np.sin(1.1 * P[:, 2:] + 1.0)
    for s in p.surfaces:
        if s.kind == "floor":
            a, b, c, d = s.box
            nx, nz = 8, 18
            w, h = (c - a) / nx, (d - b) / nz
            light, dark = [0xE2DCC8, 0xD9D2BC, 0xE8E3D2], [0x9DB694, 0x92AD8B, 0xA8BF9E]

            def tint(r, rng):
                i, j = round((r[0] - a) / w), round((r[1] - b) / h)
                return (light if (i + j) % 2 else dark)[rng.integers(3)]
            s.tiles(s.mask, shell.rows(s.box, h, w, bond=0), "stone", tint, depth=0.004, bevel=0.007, seed=3, joint=(0.42, 0.45, 0.38), grime=0.75)
        elif s.kind == "sill":
            s.tiles(s.mask, shell.rows(s.box, 0.17, 1.6, jitter=0.5, seed=4), "oak", [0xC99F68, 0xBF935B, 0xD3AC77], depth=0.003, bevel=0.004, seed=5, joint=(0.2, 0.17, 0.12), grime=0.7)
        elif s.kind == "head":
            s.paint(None, "paint", WHITE)
            for i in range(1, 5):
                x = s.box[0] + (s.box[2] - s.box[0]) * i / 5
                s.paint((x - 0.03, -9, x + 0.03, 9), "paint", GREEN, None, grain="v")
        else:
            s.paint(None, "paint", GREEN)
            s.paint((-9, 2.70, 9, 2.725), "brass", None, 0.004, 0.003)
            s.paint((-9, 2.835, 9, UP), "paint", IRON, 0.009, 0.006)
    return p


def stairs(room):
    """Iron steps between two green strings."""
    p = room.piece("house/stairs-iron")
    p.surfaces = [s for s in p.surfaces if s.kind != "head" or s.at > 0.01]  # the first step stands on the floor
    for s in p.surfaces:
        if s.kind == "floor":
            s.paint(None, "paint", GREEN, grain="u")
            deep = s.box[3] - s.box[1]
            n = round(deep / 0.05)
            for i in range(n):  # ribs against slipping
                v = s.box[1] + deep * (i + 0.5) / n
                s.paint((-0.42, v - 0.010, 0.42, v + 0.010), "iron", 0x5E6B66, None)
            s.paint((-9, s.box[1], 9, s.box[1] + 0.018), "brass", None, None)
        elif s.name == "-z" and s.box[3] - s.box[1] < 0.2:
            s.paint(None, "paint", IRON)
            s.paint((-0.42, s.box[1] + 0.03, 0.42, s.box[3] - 0.03), "paint", SAGE, None)
        else:
            s.paint(None, "paint", GREEN)
    return p


def rail(room):
    """Iron bars with rings; mice slip under the lower rail."""
    p = room.piece("house/rail-garden")
    p.surfaces = []
    m = p.extra
    a, b, z = -1.25, 2.2, 3.025
    mid, size = (a + 0.01 + b) / 2, b - a - 0.01  # the rails end inside the post
    m.box("oak", (mid, 3.81, z), (size, 0.04, 0.056), 0.012, 0, 0xC99F68)
    for y in (3.315, 3.70):
        m.box("paint", (mid, y, z), (size, 0.026, 0.03), 0.004, 0, GREEN)
    size, n = b - a, 29
    for i in range(1, n):
        x = a + size * i / n
        m.lathe("paint", (x, 3.325, z), [(0, 0.0085), (0.366, 0.0085)], 5, 1, GREEN)
    t = np.linspace(0, 2 * PI, 10, endpoint=False)
    for i in range(n):
        x = a + size * (i + 0.5) / n
        m.tube("paint", np.stack([x + np.cos(t) * 0.038, 3.752 + np.sin(t) * 0.038, 0 * t + z], -1), 0.0055, 4, (0, 0, 1), GREEN, closed=True)
    m.box("paint", (a + 0.0245, 3.36, z), (0.049, 0.96, 0.049), 0.005, 1, GREEN, "-y")
    return p


PIECES = {"floor-garden": floor, "walls-garden": walls, "stairs-iron": stairs, "rail-garden": rail}

if __name__ == "__main__":
    asked = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    for name in asked or PIECES:
        room = make()
        room.export(PIECES[name](room), **({} if name.startswith(("walls", "floor")) else {"density": 40}))
