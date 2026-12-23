"""The shell of the pantry (assets/HOUSE.md): honey boards, clay tiles and one amber bulb.

    blender -b --factory-startup --python-exit-code 1 -P assets/blender/pantry_room.py -- [floor-pantry ...]
"""
import math
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import shell  # noqa: E402
from kit import linear  # noqa: E402
from shell import gaps, prism  # noqa: E402

ORIGIN = np.array([16, 0, 5])
HONEY = [0xC08A4C, 0xB67E42, 0xCB975A, 0xAD763C]
POST, DARK, PLASTER, PLASTER_LOW = 0x9C6432, 0x6E4323, 0xF2DDB0, 0xE7C98F
CLAY = [0xB67A54, 0xAB704B, 0xC1875F, 0xA26744, 0xB98059]
BULB = np.array([-0.35, 2.17, 0.1])  # between the two racks
AMBER = linear(0xFFBE74)
DADO = 1.05


def make():
    b = ORIGIN + BULB
    ring = [b + np.array([math.cos(a) * 0.1, -0.03, math.sin(a) * 0.1]) for a in np.arange(5) * 2 * math.pi / 5]
    lights = [
        dict(at=ring, color=AMBER * 7.5),
        # The bulb itself, lit from all round.
        dict(at=[b + np.array(d) * 0.35 for d in ((1, -0.4, 0), (-1, -0.4, 0), (0, -0.4, 1), (0, -0.4, -1))], color=AMBER * 1.6),
    ]
    return shell.Room("pantry", mood=(0.75, 0.73, 0.69), lights=lights)


def wear(P, N):
    x, y, z = P.T
    foot = 0.2 * np.exp(-np.maximum(y, 0) / 0.16) * (np.abs(N[:, 1]) < 0.5)
    return np.clip(1 - foot + 0.04 * np.sin(1.5 * x + 1.2 * z) * np.sin(1.3 * y + 0.7 * z), 0.4, 1.1)[:, None]


def boards(s, a, b, taken, seed, foot=-9):
    """Upright boards of uneven tone, a skirting and a shelf rail with pegs above them."""
    rng = np.random.default_rng(seed)
    for p, q in gaps(a, b, taken):
        n = max(1, round((q - p) / 0.17))
        w = (q - p) / n
        x0, x1 = p - (1 if p <= s.box[0] + 1e-3 else 0), q + (1 if q >= s.box[2] - 1e-3 else 0)
        s.paint((x0, 0, x1, DADO), "oak", DARK, 0, cell=3)
        for i in range(n):
            s.paint((p + w * i + 0.004, foot, p + w * (i + 1) - 0.004, DADO), "oak", HONEY[rng.integers(4)], 0.005, 0.004, "v", tuple(rng.random(2) * 3), cell=3)
        s.paint((x0, foot, x1, 0.13), "oak", POST, 0.0095, 0.006, cell=3)


def walls(room):
    p = room.piece("house/walls-pantry")
    p.wear = wear
    for whole in p.of("wall"):
        a, _, b, top = whole.box
        ways = whole.ways()
        cut = [(o[0] - 0.09, o[2] + 0.09) for o in ways]
        for s in p.split(whole, [0, DADO], "oak", DARK):
            if s.box[3] < 0.01:  # beside the stairs down
                s.paint(None, "oak", DARK)
                continue
            s.paint(None, "paint", PLASTER, cell=3)
            if s.box[1] < 0.5:
                # Beside the stairs down the skirting ends in the air: there it slopes back to the wall.
                boards(s, a, b, cut, round(whole.at * 10) + 60, 0 if whole.box[1] < -0.01 else -9)
            else:
                for u, v in gaps(a, b, cut):
                    s.paint((u if u > a + 1e-3 else -9, DADO, v if v < b - 1e-3 else 9, DADO + 0.07), "oak", POST, 0.0095, 0.007)
                s.paint((-9, 2.48, 9, 9), "oak", POST, 0.0095, 0.008)
                # Posts of the timber frame.
                n = max(1, round((b - a) / 1.7))
                for i in range(1, n):
                    u = a + (b - a) * i / n
                    if not any(o[0] - 0.2 < u < o[2] + 0.2 for o in ways):
                        s.paint((u - 0.05, DADO + 0.05, u + 0.05, 2.5), "oak", POST, 0.007, 0.006, "v")
            for o in ways:
                s.frame(o, 0.09, "oak", POST, 0.0095)
    for s in p.of("reveal", "head"):
        s.paint(None, "oak", POST, grain="v" if s.kind == "reveal" else "u")
    for s in p.of("ceiling"):
        # Joists with plaster between them.
        a, b, c, d = s.box
        s.paint(None, "paint", PLASTER_LOW, -0.10, 0.003, cell=3)
        n = 9
        for i in range(1, n):
            z = b + (d - b) * i / n
            s.paint((a - 1, z - 0.06, c + 1, z + 0.06), "oak", HONEY[i % 4], 0, 0.004, "u", (0.37 * i, 0.61 * i), cell=3)
        s.rim(0.08, "oak", POST, 0, 0.004)
        x, z = BULB[0], BULB[2]
        s.paint((x - 0.09, z - 0.62, x + 0.09, z + 0.62), "oak", POST, 0, 0.004, "v")
    lamp(p.extra)
    # Inside the laundry chute, where the room itself does not look.
    prism(p.extra, "oak", [(-4.95, 0), (-4.51, 0), (-4.51, 2.6), (-4.95, 2.6)], 0, 0, HONEY[0], 0, -1.95, 1, (0, 1))
    shaft(p.extra, 2.6, 2.74)
    return p


def shaft(m, y0, y1, hole=(-1.95, -4.95, -1.51, -4.51), key="oak", tint=HONEY[1]):
    """The laundry falls through floor and ceiling: the lining of the slab between y0 and y1, seen from inside."""
    x0, z0, x1, z1 = hole
    side = lambda a, b: [(a, y0), (b, y0), (b, y1), (a, y1)]
    for axis, at, sign, q in ((0, x0, 1, side(z0, z1)), (0, x1, -1, side(z0, z1)), (2, z0, 1, side(x0, x1)), (2, z1, -1, side(x0, x1))):
        prism(m, key, q, 0, 0, tint, axis, at, sign, (0, 1))


def lamp(m, at=BULB, shade=0x3F7358, top=2.6):
    """One bulb under a small enamel shade, out of reach, on a ceiling at `top`."""
    x, y, z = at
    m.lathe("brass", (x, top, z), [(-0.03, 0.0), (-0.028, 0.035), (-0.006, 0.05), (0, 0.05)], 14, 1)
    m.lathe("iron", (x, y + 0.13, z), [(0, 0.005), (top - 0.03 - y - 0.13 + 0.005, 0.005)], 6, 1)
    m.lathe("enamel", (x, y, z), [(0.0, 0.17), (0.004, 0.172), (0.05, 0.12), (0.09, 0.05), (0.13, 0.03), (0.135, 0.0)], 22, 1, shade, 60)
    # Its inside, seen from below.
    a = np.linspace(0, 2 * math.pi, 23)
    P = np.stack([np.stack([x + np.cos(a) * r, np.full(23, y + h), z + np.sin(a) * r], -1) for r, h in ((0.17, 0.0), (0.118, 0.046), (0.012, 0.082))])
    mid = np.array([x, y - 0.1, z])
    m.grid("enamel", P, mid - P, None, 0xFFF3D0, mid - P)
    m.lathe("enamel", (x, y - 0.045, z), [(0, 0), (0.004, 0.018), (0.02, 0.036), (0.045, 0.043), (0.07, 0.034), (0.10, 0.018), (0.125, 0.016)], 14, 1, 0xFFE6A6, 80)


def floor(room):
    p = room.piece("house/floor-pantry")
    p.wear = lambda P, N: 1 + 0.07 * np.sin(1.3 * P[:, :1] + 0.4) * np.sin(1.7 * P[:, 2:] + 1.0)
    for s in p.surfaces:
        if s.kind == "floor":
            s.tiles(s.mask, shell.rows(s.box, 0.25, 0.5, bond=0.5), "stone", CLAY, depth=0.005, bevel=0.008, tilt=0.003, seed=3, joint=(0.42, 0.33, 0.24), grime=0.7)
        else:
            s.paint(None, "oak", POST)
            s.paint((-9, -0.05, 9, 0), "oak", HONEY[2], 0.008, 0.005)
    shaft(p.extra, -0.14, 0)
    return p


def chute(room):
    """The boarded shaft of the laundry chute."""
    p = room.piece("house/chute-pantry")
    p.surfaces = [s for s in p.surfaces if s.kind not in ("head", "floor")]  # against the floor and the ceiling
    for i, s in enumerate(p.surfaces):
        if s.kind == "wall":
            s.tiles(s.mask, shell.rows(s.box, 0.135, 9, along="v"), "oak", HONEY, depth=0.004, bevel=0.004, grain="v", seed=i)
        else:
            s.paint(None, "oak", POST, grain="v" if s.kind == "reveal" else "u")
    return p


def rail(room):
    """A plank railing round the stairs; mice slip under it."""
    p = room.piece("house/rail-pantry")
    p.surfaces = []
    m = p.extra
    runs = (lambda t, y: np.array([0.975, y, t]), -2.0, 3.9, 2, (-1.9755, 3.8755)), (lambda t, y: np.array([t, y, -2.0245]), 1.0, 2.0, 0, ())
    for place, a, b, axis, posts in runs:
        a0, b0 = (a + 0.01, b - 0.01) if posts else (a - 0.006, b)
        long = lambda w, h: (b0 - a0, h, w) if axis == 0 else (w, h, b0 - a0)
        mid = (a0 + b0) / 2
        lean = np.zeros(3) if posts else np.array([0, 0, 0.0105])  # up to the post at the corner
        m.box("oak", place(mid, 0.925), long(0.056, 0.05), 0.01, axis, POST)
        for i, (lo, hi) in enumerate(((0.425, 0.565), (0.595, 0.735), (0.765, 0.885))):
            m.box("oak", place(mid, (lo + hi) / 2) + lean, long(0.024, hi - lo), 0.006, axis, HONEY[i])
        for t in posts:
            m.box("oak", place(t, 0.476), (0.049, 0.952, 0.049), 0.006, 1, POST, "-y")
        k = 3 if posts else 1
        for i in range(1, k + 1):  # battens behind the planks
            t = a + (b - a) * i / (k + 1)
            m.box("oak", place(t, 0.66), (0.044, 0.476, 0.044), 0.005, 1, POST)
    return p


PIECES = {"floor-pantry": floor, "walls-pantry": walls, "chute-pantry": chute, "rail-pantry": rail}

if __name__ == "__main__":
    asked = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    for name in asked or PIECES:
        room = make()
        room.export(PIECES[name](room), **({} if name.startswith(("walls", "floor")) else {"size": 512, "density": 40}))
