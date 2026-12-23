"""The shell of the attic (assets/HOUSE.md): grey boards, cream plaster and sun through the roof windows.

    blender -b --factory-startup --python-exit-code 1 -P assets/blender/attic.py -- [floor-attic ...]
"""
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import shell  # noqa: E402
from materials import noise  # noqa: E402
from static_mesh import webp  # noqa: E402

ORIGIN = np.array([9, 5.76, 6.5])
SUN = np.array([1.0, 0.80, 0.52])
WAY = (-0.30, 0.74, -0.60)  # to the sun
BEAM, BEAM_DARK = (0.36, 0.40, 0.50), (0.24, 0.27, 0.35)  # oak gone grey
BOARDS = [np.array(c) for c in ((0.52, 0.62, 0.80), (0.46, 0.54, 0.70), (0.58, 0.68, 0.86), (0.42, 0.51, 0.68))]
PLASTER = (0.80, 0.70, 0.55)
RAIL = [(0.20, 0.33, 0.33), (0.22, 0.36, 0.355), (0.185, 0.31, 0.315)]  # old green paint around the stairs
PALE = (0.86, 0.74, 0.62)  # the light wood that marks a way for mice

# The collision is a stair of boxes under the roof. Boards run behind their inner corners, purlins stand in the outer ones.
LOW, HIGH = (1.1, -2.6), (2.5, -1.3)
BAY = 0.9
PANES = [(x - 0.36, 0.86, x + 0.36, 1.50) for x in (-6.75, -2.25, 4.05, 4.95)]


def sky():
    """What the roof windows show: a late afternoon haze."""
    n = 64
    y = np.linspace(0, 1, n)[:, None]
    c = (1 - y)[..., None] * np.array([0.72, 0.83, 0.92]) + y[..., None] * np.array([1.0, 0.86, 0.62])
    cloud = np.clip(noise(n, n, 18, 9, 3) * 0.5 + 0.5, 0, 1)[..., None] * 0.10
    return webp(np.clip(c + cloud, 0, 1) * 255, 80)


shell.MATERIALS["sky"] = {"size": [0.72, 0.64], "color": [0, 0, 0], "metallic": 0, "roughness": 1}


def roof():
    return shell.Slope(-9, 9, LOW, HIGH)


def wear(P, N):
    x, y, z = P.T
    drift = 0.07 * np.sin(1.3 * x + 0.9 * y + 0.4) * np.sin(1.6 * z - 1.9 * y + 1.0)
    dust = 0.14 * np.exp(-np.maximum(y, 0) / 0.25) * (np.abs(N[:, 1]) < 0.5)
    return np.clip(1 - dust + drift, 0.5, 1.12)[:, None]


def make():
    s = roof()
    up, right = s.along[1], s.along[0]
    through = [(s.point(a, b, 0.0) + ORIGIN, right * (c - a), up * (d - b)) for a, b, c, d in PANES]
    # The windows also light what is around them, softly.
    soft = [dict(at=[s.point(a + (c - a) * i, b + (d - b) * j, 0.06) + ORIGIN for i in (0.25, 0.75) for j in (0.3, 0.7)], color=SUN * 0.55, normal=tuple(s.normal)) for a, b, c, d in PANES]
    return shell.Room("attic", mood=(0.86, 0.79, 0.68), lights=[dict(sun=WAY, through=through, color=SUN * 2.4), *soft])


def floor(room):
    p = room.piece("house/floor-attic")
    p.wear = lambda P, N: 1 + 0.08 * np.sin(0.8 * P[:, :1] + 0.9) * np.sin(1.4 * P[:, 2:] + 0.3)
    for s in p.of("wall", "reveal"):  # the edges of the openings
        s.paint(None, "oak", BEAM)
    s, = p.of("floor")
    s.tiles(s.mask, shell.rows(s.box, 0.25, 3.0, bond=0.37, jitter=0.5, seed=8), "oak", [q * [1.22, 1.16, 1.1] for q in BOARDS], depth=0.005, bevel=0.006, tilt=0.003, seed=4, joint=(0.12, 0.13, 0.16))
    return p


def framed(s, seed):
    """Posts and rails with plaster between them."""
    a, b, c, d = s.box
    rng = np.random.default_rng(seed)
    s.paint(None, "paint", PLASTER)
    # Beside the stairs the wall ends in the air: there the beams slope back to it, or one would see behind them.
    foot = b if b < -0.01 else b - 1
    n = max(1, round((c - a) / (2 * BAY)))
    for i in range(n + 1):
        u = a + (c - a) * i / n
        s.paint((u - 0.075, foot, u + 0.075, d + 1), "oak", np.array(BEAM) * rng.uniform(0.85, 1.15), 0.009, 0.006, "v", tuple(rng.random(2)))
    for y, h in ((0.0, 0.13), (1.18, 0.12), (2.38, 0.2)):
        s.paint((a - 1, y or foot, c + 1, y + h), "oak", np.array(BEAM) * rng.uniform(0.85, 1.15), 0.009, 0.006, "u", tuple(rng.random(2)))


def walls(room):
    p = room.piece("house/walls-attic")
    p.wear = wear
    # The stair of boxes above the knee wall gives way to the slope.
    p.surfaces = [s for s in p.surfaces if not ((s.kind in ("head", "ceiling") and 1 < s.at < 2.4) or (s.kind in ("wall", "reveal") and s.name == "+z" and s.at > -2.5))]
    for i, s in enumerate(p.surfaces):
        a, b, c, d = s.box
        if s.kind in ("head", "ceiling") and s.at < 1:  # over the way under the eaves
            s.tiles(s.mask, shell.rows(s.box, 0.225, 3.2, jitter=0.4, seed=i), "oak", [q * 0.62 for q in BOARDS], depth=0.004, bevel=0.005, seed=i)
        elif s.kind == "ceiling":
            ceiling(s)
        elif s.name == "+z" and s.at < -3:  # its back
            s.tiles(s.mask, shell.rows(s.box, 0.22, 3.2, jitter=0.4, seed=i), "oak", [q * 0.75 for q in BOARDS], depth=0.004, bevel=0.005, seed=i)
        elif s.name == "+z":  # the knee wall, with a light board over the opening
            s.tiles([(a, b + 0.085, c, d)], shell.rows((a, b + 0.085, c, d), 0.25, 9, along="v"), "oak", BOARDS, depth=0.005, bevel=0.006, grain="v", seed=i)
            s.paint((a, b, c, b + 0.085), "oak", PALE, 0.006, 0.005)
        else:
            if s.name[1] == "x":  # the gable goes on behind the purlins, up to the slope
                s.mask += [(-2.6, 1.1, -2.0, 1.75), (-2.0, 1.75, -1.3, 2.5)]
            framed(s, i)
    slope = roof()
    slope.at = 0.0
    slats(slope)
    p.surfaces.append(slope)
    purlins(p.extra)
    return p


def ceiling(s):
    a, b, c, d = s.box
    rng = np.random.default_rng(5)
    s.paint(None, "oak", BOARDS[1], -0.06, bevel=0.004, cell=3)  # the client draws a plain ceiling at 2.57
    n = round((d - b) / 0.32)
    for i in range(n):
        s.paint((a - 1, b + (d - b) * i / n, c + 1, b + (d - b) * (i + 1) / n), "oak", BOARDS[rng.integers(4)] * 0.85, None, 0, "u", tuple(rng.random(2) * 3), cell=3)
    rafters(s, rng, 2 * BAY)
    s.paint((a - 1, d - 0.09, c + 1, d + 1), "oak", BEAM_DARK, 0, 0.004)
    s.paint((a - 1, b - 1, c + 1, b + 0.09), "oak", BEAM_DARK, 0, 0.004)


def rafters(s, rng, apart=BAY):
    a, b, c, d = s.box
    for i in range(round((c - a) / apart) + 1):
        u = a + apart * i
        s.paint((u - 0.05, b - 1, u + 0.05, d + 1), "oak", np.array(BEAM_DARK) * rng.uniform(0.85, 1.2), 0, 0.005, "v", tuple(rng.random(2) * 3), cell=3)


def slats(s):
    a, b, c, d = s.box
    rng = np.random.default_rng(9)
    s.paint(None, "oak", BOARDS[1], -0.09, bevel=0, cell=3)
    n = round(d / 0.39)
    for i in range(n):
        s.paint((a - 1, d * i / n, c + 1, d * (i + 1) / n), "oak", BOARDS[rng.integers(4)] * 0.85, None, 0, "u", tuple(rng.random(2) * 3), cell=3)
    rafters(s, rng)
    for q in PANES:
        # A copper frame, bars and the pane behind them.
        s.paint((q[0] - 0.035, q[1] - 0.06, q[2] + 0.035, q[3] + 0.06), "copper", None, -0.025, 0.004)
        s.paint(q, "sky", None, -0.07, 0.006, shift=(-q[0], -q[1]))
        u, v = (q[0] + q[2]) / 2, (q[1] + q[3]) / 2
        s.paint((u - 0.014, q[1], u + 0.014, q[3]), "copper", None, -0.04, 0.004, "v")
        s.paint((q[0], v - 0.014, q[2], v + 0.014), "copper", None, -0.04, 0.004)


def purlins(m):
    """Beams under the rafters where the collision has its corners, with struts up to the roof."""
    beam(m, (0, 1.10, LOW[1] - 0.06), (18, 0.16, 0.13), BEAM)  # closes the knee wall under the rafters
    beam(m, (0, 2.47, HIGH[1] - 0.065), (18, 0.17, 0.13), BEAM_DARK)  # and the ceiling above them
    h, rail = 0.20, 0.32
    for y, z in ((1.1, -2.0), (1.75, -1.3)):
        beam(m, (0, y + h / 2, z - 0.08), (18, h, 0.16), BEAM)
        beam(m, (0, y + rail + 0.04, z - 0.05), (18, 0.08, 0.06), BEAM)
        for i in range(1, 20, 2):
            x = -9 + BAY * i
            top = HIGH[0] + (z - 0.115 - HIGH[1]) * (HIGH[0] - LOW[0]) / (HIGH[1] - LOW[1])
            beam(m, (x, (y + h + top) / 2, z - 0.115), (0.09, top - y - h, 0.07), BEAM_DARK, "-y+y", 0)


def beam(m, at, size, tint, skip="", bevel=0.008):
    before = {k: len(v) for k, v in m.parts.items()}
    m.box("oak", at, size, bevel=bevel, skip=skip + ("-x+x" if size[0] > 10 else ""))
    q = m.parts["oak"]
    for i in range(before.get("oak", 0), len(q)):
        P, N, uv, col, F = q[i]
        q[i] = (P, N, uv, np.broadcast_to(np.array(tint), P.shape), F)


def rail(name):
    def build(room):
        p = room.piece(name)
        for i, s in enumerate(p.surfaces):
            a, b, c, d = s.box
            if s.kind == "wall":
                s.tiles([(a, b, c, max(b, d - 0.09))], shell.rows((a, b, c, d - 0.09), 0.16, 9, along="v"), "paint", RAIL, depth=0.004, bevel=0.005, grain="v", seed=i)
                s.paint(None, "oak", BEAM)
                s.paint((a - 1, d - 0.09, c + 1, d), "oak", BEAM, 0.008, 0.005)
            else:
                s.paint(None, "oak", np.array(BEAM) * 1.25, grain="u" if c - a > d - b else "v")
        return p
    return build


def chimney(room):
    p = room.piece("house/chimney-attic")
    for s in p.surfaces:
        if s.kind == "floor":
            s.paint(None, "stone", (0.42, 0.43, 0.46))
            continue
        s.paint(None, "brick", (0.72, 0.70, 0.70))
        # A stone slab on top and a board over the mouth; their edges stand free, so they slope back to the brick.
        if s.kind in ("wall", "reveal") and s.box[3] > 0.99:
            s.paint((s.box[0], 0.93, s.box[2], 1.0), "stone", (0.42, 0.43, 0.46), 0.009, 0.004)
        if s.kind == "wall" and s.box[1] > 0.4:
            s.paint((s.box[0], s.box[1], s.box[2], s.box[1] + 0.06), "oak", PALE, 0.006, 0.005)
    return p


PIECES = {"floor-attic": floor, "walls-attic": walls, "rail-attic-e": rail("house/rail-attic-e"), "rail-attic-w": rail("house/rail-attic-w"), "chimney-attic": chimney}

if __name__ == "__main__":
    asked = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    for name in asked or PIECES:
        room = make()
        how = {"floor-attic": {"step": 0.05}, "walls-attic": {"glow": {"sky": {"image": sky(), "strength": 1.3}}}}
        room.export(PIECES[name](room), **how.get(name, {"size": 512, "density": 40}))
