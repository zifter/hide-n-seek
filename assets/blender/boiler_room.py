"""The shell of the boiler room (assets/HOUSE.md): brick, oak and the light of the fire.

    blender -b --factory-startup --python-exit-code 1 -P assets/blender/boiler_room.py -- [floor-boiler ...]
"""
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import shell  # noqa: E402

BOILER = np.array([-1.3, 0, -1.0])  # in the frame of the room
FIRE = np.array([1.0, 0.36, 0.09])
OAK, OAK_DARK, OAK_PALE = (0.40, 0.32, 0.27), (0.26, 0.21, 0.18), (0.86, 0.74, 0.62)


def near(P, at, r):
    return np.exp(-((P[:, [0, 2]] - np.asarray(at)[[0, 2]]) ** 2).sum(1) / r**2)[:, None]


WELL = (3.0, 2.45)  # the corner of the wall that stands free beside the stairs: x, z


def wear(P, N):
    """Damp rises from the floor, soot hangs over the boiler, and no wall is one even colour."""
    x, y, z = P.T
    damp = 0.30 * np.exp(-np.maximum(y, 0) / 0.22) * (np.abs(N[:, 1]) < 0.5)
    drift = 0.07 * np.sin(1.9 * x + 1.3 * y + 0.6) * np.sin(1.4 * z - 2.1 * y + 1.1)
    soot = 0.45 * near(P, BOILER, 1.5)[:, 0] * np.clip((y - 1.6) / 0.9, 0, 1)
    return np.clip(1 - damp - soot + drift, 0.3, 1.2)[:, None]


def make():
    at = lambda *p: np.array(p) + [14, -2.88, 4.5]
    b = BOILER
    front = [at(b[0] + dx, y, b[2] - 0.80) for dx in (-0.25, 0.25) for y in (0.75, 1.1)]
    lights = [dict(at=front, color=FIRE * 4.2, normal=(0, 0, -1))]
    for way in ((1, 0, 0), (-1, 0, 0), (0, 0, 1)):
        w = np.array(way)
        side = np.array([w[2], 0, w[0]])
        lights.append(dict(at=[at(*(b + w * 0.80 + side * s + [0, y, 0])) for s in (-0.25, 0.25) for y in (0.7, 1.1)], color=FIRE * 2.8, normal=way))
    # Embers fall on the floor under the grate and shine out between the legs.
    lights.append(dict(at=[at(b[0] + dx, 0.40, b[2] + dz) for dx in (-0.3, 0.3) for dz in (-0.3, 0.3)], color=FIRE * 0.55))
    return shell.Room("boiler", mood=(0.66, 0.62, 0.64), lights=lights)


def floor(room):
    p = room.piece("house/floor-boiler")
    p.wear = lambda P, N: 1 + 0.10 * np.sin(1.3 * P[:, :1] + 0.4) * np.sin(1.7 * P[:, 2:] + 1.0) - 0.25 * near(P, BOILER + [0, 0, -1.0], 0.7)
    s, = p.of("floor")
    x, z = BOILER[0], BOILER[2]
    hearth = (x - 1.05, z - 1.35, x + 1.05, z + 1.05)
    clay = [(0.34, 0.25, 0.25), (0.40, 0.29, 0.28), (0.30, 0.23, 0.24), (0.37, 0.29, 0.29), (0.36, 0.24, 0.22)]
    s.tiles(shell.subtract(s.mask, [hearth]), shell.rows(s.box, 0.4, 0.4, bond=0), "stone", clay, depth=0.007, bevel=0.009, tilt=0.004, seed=3, joint=(0.16, 0.13, 0.12))
    # Slate under the boiler, against sparks.
    s.tiles([hearth], shell.rows(hearth, 0.8, 0.7, seed=2), "stone", [(0.12, 0.13, 0.16), (0.15, 0.155, 0.185), (0.10, 0.115, 0.145)], depth=0.006, bevel=0.012, seed=5, joint=(0.06, 0.06, 0.06))
    return p


def walls(room):
    p = room.piece("house/walls-boiler")
    p.wear = wear
    for s in p.of("wall"):
        s.paint(None, "brick", (0.58, 0.56, 0.60), cell=0.9)
        # An oak rail under the joists. Around the stairs it slopes back to the wall wherever it ends in the air:
        # on top, under the edge of the ceiling and at the corner of the wall, or one would see behind it.
        a, b, c, d = s.box
        rails = [(a - 1, max(2.46, b), c + 1, d + (d < 2.7))]
        if s.name == "+x" and abs(s.at - WELL[0]) < 1e-3:  # the edge of the ceiling, then the wall beside the stairs
            rails = [(WELL[1], 2.46, c + 1, d), (a - 1, 2.6, WELL[1] + 0.1, d)]
        elif s.name == "-z" and abs(s.at - WELL[1]) < 1e-3:
            rails = [(a - 1, 2.46, WELL[0], d + 1)]
        for r in rails:
            s.paint(r, "oak", OAK_DARK, 0.009, cell=2)
        for o in s.doors():
            s.frame(o, 0.11, "oak", OAK)
        for o in s.holes():
            s.frame(o, 0.06, "oak", OAK_PALE)
    for s in p.of("reveal"):
        s.paint(None, "oak", OAK, grain="v")
    for s in p.of("head"):
        s.paint(None, "oak", OAK)
    rng = np.random.default_rng(4)
    for s in p.of("ceiling"):
        if s.box[2] - s.box[0] < 1:
            s.paint(None, "oak", OAK_DARK)
            continue
        # Boards above, joists below them; the joists are the ceiling that the collision knows.
        a, b, c, d = s.box
        s.paint(None, "oak", OAK_DARK, -0.12, bevel=0.004, cell=2)
        n = round((c - a) / 0.30)
        for i in range(n):
            s.paint((a + (c - a) * i / n, b - 1, a + (c - a) * (i + 1) / n, d + 1), "oak", np.array(OAK) * rng.uniform(0.75, 1.15), None, 0, "v", tuple(rng.random(2) * 3), cell=2)
        m = round((d - b) / 0.70)
        for i in range(1, m):
            z = b + (d - b) * i / m
            s.paint((a - 1, z - 0.07, c + 1, z + 0.07), "oak", np.array(OAK_DARK) * rng.uniform(0.9, 1.15), 0, 0.004, "u", tuple(rng.random(2) * 3))
        s.rim(0.09, "oak", OAK_DARK, 0, 0.004)
        # Brick where the flue goes through.
        x, z = BOILER[0], BOILER[2]
        s.paint((x - 0.42, z - 0.42, x + 0.42, z + 0.42), "brick", (0.5, 0.48, 0.5), 0, 0.004)
    lining(p.extra)
    return p


def lining(m):
    """The laundry falls through the ceiling: the sides of that hole, which only the chute sees."""
    x0, x1, z0, z1, y0, y1 = 0.05, 0.49, -4.45, -4.01, 2.6, 2.74
    for a, b, out in (((x0, z0), (x0, z1), (1, 0, 0)), ((x1, z0), (x1, z1), (-1, 0, 0)), ((x0, z0), (x1, z0), (0, 0, 1)), ((x0, z1), (x1, z1), (0, 0, -1))):
        P = [(a[0], y0, a[1]), (b[0], y0, b[1]), (b[0], y1, b[1]), (a[0], y1, a[1])]
        m.add("oak", P, [[0, 1, 2, 3]], [(y0, 0), (y0, 0.44), (y1, 0.44), (y1, 0)], out)
        p, n, uv, col, f = m.parts["oak"][-1]
        m.parts["oak"][-1] = (p, n, uv, np.broadcast_to(np.array(OAK), p.shape), f)


def chute(room):
    p = room.piece("house/chute-boiler")
    for i, s in enumerate(p.surfaces):
        if s.kind == "wall":
            s.tiles(s.mask, shell.rows(s.box, 0.135, 9, along="v"), "oak", [np.array(OAK) * k for k in (0.95, 1.1, 1.25)], depth=0.004, bevel=0.004, grain="v", seed=i)
        else:
            s.paint(None, "oak", OAK_PALE)
    return p


def stairs(room, name="house/stairs-pantry"):
    p = room.piece(name)
    for s in p.surfaces:
        if s.kind == "floor":
            s.paint(None, "oak", np.array(OAK) * 1.35, grain="u" if s.box[2] - s.box[0] > s.box[3] - s.box[1] else "v", shift=(s.at * 3.1, s.at * 1.7))
        elif s.box[3] - s.box[1] < 0.2:
            s.paint(None, "oak", OAK_DARK, shift=(s.at, s.at * 2.3))
            # The edge of the tread above stands out a little.
            s.paint((s.box[0] - 1, s.box[3] - 0.035, s.box[2] + 1, s.box[3]), "oak", np.array(OAK) * 1.2, 0.009)
        else:
            s.paint(None, "brick", (0.58, 0.56, 0.60))
    return p


PIECES = {"floor-boiler": floor, "walls-boiler": walls, "chute-boiler": chute, "stairs-pantry": stairs}

if __name__ == "__main__":
    asked = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    for name in asked or PIECES:
        room = make()
        room.export(PIECES[name](room), **({"size": 512, "density": 40} if name.startswith(("chute", "stairs")) else {}))
