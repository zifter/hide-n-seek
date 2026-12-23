"""The shell of the cellar vault (assets/HOUSE.md): blue-grey stone under shallow brick arches.

    blender -b --factory-startup --python-exit-code 1 -P assets/blender/vault.py -- [floor-vault ...]
"""
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import shell  # noqa: E402

DAY = np.array([0.72, 0.88, 1.0])
FIRE = np.array([1.0, 0.36, 0.09])
OAK, OAK_PALE = (0.40, 0.32, 0.27), (0.86, 0.74, 0.62)
BLOCKS = [(0.39, 0.42, 0.50), (0.48, 0.46, 0.46), (0.33, 0.38, 0.50), (0.29, 0.31, 0.38), (0.43, 0.45, 0.52), (0.52, 0.48, 0.45)]
FLAGS = [(0.29, 0.32, 0.40), (0.34, 0.35, 0.39), (0.25, 0.28, 0.36), (0.31, 0.34, 0.40), (0.37, 0.36, 0.38)]
DRESSED = (0.60, 0.62, 0.70)  # ribs and edges, cut and rubbed smooth
MORTAR = (0.42, 0.43, 0.46)
COURSES = (0.38, 0.26, 0.34, 0.24, 0.32, 0.22, 0.30, 0.28, 0.26)  # heights of the courses, the same all around
BRICK = (0.62, 0.60, 0.66)


def wear(P, N):
    """Damp from the floor and in slow patches; the corners by the ceiling are sooted by old lamps."""
    x, y, z = P.T
    wall = np.abs(N[:, 1]) < 0.5
    damp = wall * 0.34 * np.exp(-np.maximum(y, 0) / (0.30 + 0.12 * np.sin(2.3 * x + 1.9 * z)))
    drift = 0.08 * np.sin(1.7 * x + 1.1 * y + 0.4) * np.sin(1.3 * z - 1.8 * y + 0.9)
    return np.clip(1 - damp + drift, 0.4, 1.15)[:, None]


def masonry(s, seed):
    """Rough blocks in courses of different heights, around the wooden frames."""
    a, _, c, _ = s.box
    y, stones = 0, []
    for i, h in enumerate(COURSES):
        stones += shell.rows((a, y, c, y + h), h, h * 1.5, jitter=0.9, seed=seed * 31 + i)
        y += h
    top = shell.rows((a, y, c, 2.74), 0.14, 0.7, jitter=0.5, seed=seed)  # beside the stairs the wall goes on to the next storey
    around = [(o[0] - w, o[1] - 1, o[2] + w, o[3] + w) for w, of in ((0.11, s.doors()), (0.06, s.holes())) for o in of]
    s.tiles(shell.subtract(s.mask, around), stones + top, "stone", BLOCKS, depth=0.010, bevel=0.016, seed=seed, joint=MORTAR, grime=0.3)


def make():
    # Daylight falls down the stairs, and the boiler glows through the doorway and the mouse hole.
    stairs = [(x, 0.1, z) for x in np.arange(6.8, 12.4, 0.45) for z in (14.1, 14.4)]
    door = [(x, y, 7.05) for x in (10.5, 11.1) for y in (-2.4, -1.5)]
    return shell.Room("vault", mood=(0.52, 0.60, 0.74), lights=[
        dict(at=stairs, color=DAY * 9, normal=(0, -1, 0)),
        dict(at=door, color=FIRE * 4.5, normal=(0, 0, 1)),
        dict(at=[(13.26, -2.68, 7.08)], color=FIRE * 0.5, normal=(0, 0, 1)),
    ])


def floor(room):
    p = room.piece("house/floor-vault")
    p.wear = lambda P, N: 1 + 0.10 * np.sin(1.1 * P[:, :1] + 0.9) * np.sin(1.5 * P[:, 2:] + 0.3)
    s, = p.of("floor")
    s.tiles(s.mask, shell.rows(s.box, 0.62, 0.85, jitter=0.5, seed=6), "stone", FLAGS, depth=0.008, bevel=0.012, tilt=0.005, seed=4, joint=(0.12, 0.13, 0.16))
    # The joints run on under the foot of the walls: a face below that foot closes them.
    for a, b, c, d in s.mask:
        for k, at, sign, out in ((2, b, 1, (a, b - 0.01, c, b)), (2, d, -1, (a, d, c, d + 0.01)), (0, a, 1, (a - 0.01, b, a, d)), (0, c, -1, (c, b, c + 0.01, d))):
            for q in shell.subtract([out], s.mask):
                u, v = (q[0], q[2]) if k == 2 else (q[1], q[3])
                shell.prism(p.extra, "stone", [(u, -0.06), (v, -0.06), (v, 0), (u, 0)], 0, 0, 0x24262B, k, at, sign)
    return p


def walls(room):
    p = room.piece("house/walls-vault")
    p.wear = wear
    for i, s in enumerate(p.of("wall")):
        a, b, c, d = s.box
        if d < 0.5:  # the mouse duct, lined with boards
            s.tiles(s.mask, shell.rows(s.box, 0.105, 1.3, jitter=0.3, seed=i), "oak", [np.array(OAK_PALE) * k for k in (0.62, 0.72, 0.82)], depth=0.003, bevel=0.004, seed=i)
            continue
        if b > 2.5:  # the edge of the ceiling around the stairs
            s.paint(None, "stone", np.array(DRESSED) * 0.55)
            continue
        masonry(s, 20 + i)
        for o in s.doors():
            s.frame(o, 0.11, "oak", OAK)
        for o in s.holes():
            s.frame(o, 0.06, "oak", OAK_PALE)
    for s in p.of("reveal", "head"):
        s.paint(None, "oak", OAK, grain="v" if s.kind == "reveal" else "u")
    for s in p.of("ceiling"):
        if s.box[2] - s.box[0] < 1:
            s.paint(None, "oak", OAK)
        else:
            arches(s)
    return p


def arches(s, rib=0.10, rise=0.125):
    """Brick arches between stone ribs. The ribs are the ceiling that the collision knows."""
    a, b, c, d = s.box
    n = round((c - a) / 1.5)
    X = np.linspace(a, c, n + 1)
    for x0, x1 in zip(X, X[1:]):
        l, r = x0 + rib, x1 - rib
        mid, half = (l + r) / 2, (r - l) / 2
        curve = lambda u, v, mid=mid, half=half: -rise * np.clip(1 - ((u - mid) / half) ** 2, 0, 1)
        s.paint((l, b - 1, r, d + 1), "brick", BRICK, curve, 0, "v", lines=(np.linspace(l, r, 13), ()))
    for x in X:
        s.paint((x - rib, b - 1, x + rib, d + 1), "stone", DRESSED, 0, 0, "v", (x, 0.3))
    s.rim(0.12, "stone", DRESSED, 0, 0.004)


def stairs(room):
    p = room.piece("house/stairs-cellar")
    p.wear = lambda P, N: np.where(np.abs(N[:, 1:2]) > 0.5, 1 + 0.18 * np.exp(-((P[:, 2:] / 0.4) ** 2)), 0.94)  # trodden pale in the middle
    for i, s in enumerate(p.surfaces):
        a, b, c, d = s.box
        if s.kind == "floor":
            s.paint(None, "stone", np.array(DRESSED) * 0.80, grain="v", shift=(s.at * 3.1, s.at * 1.7))
        elif d - b < 0.2:
            s.paint(None, "stone", BLOCKS[i % 5], shift=(s.at, s.at * 2.3))
            s.paint((a - 1, d - 0.04, c + 1, d), "stone", np.array(DRESSED) * 0.95, 0.009, shift=(s.at, 0))
        else:
            s.tiles(s.mask, shell.rows((a, 0, c, 2.88), 0.36, 0.5, jitter=0.8, seed=i), "stone", BLOCKS, depth=0.008, bevel=0.012, seed=i, joint=MORTAR, grime=0.3)
    return p


PIECES = {"floor-vault": floor, "walls-vault": walls, "stairs-cellar": stairs}

if __name__ == "__main__":
    asked = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    for name in asked or PIECES:
        room = make()
        room.export(PIECES[name](room), **({"size": 512, "density": 40} if name == "stairs-cellar" else {}))
