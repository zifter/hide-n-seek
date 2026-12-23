"""The shells of the upper floor (assets/HOUSE.md): landing, bedroom, nursery, bathroom and library.

    blender -b --factory-startup --python-exit-code 1 -P assets/blender/upper_floor_rooms.py -- [walls-nursery ...]

Every room has its own colours and light; the way its walls, floor and ceiling are put together is shared.
"""
import math
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import shell  # noqa: E402
from kit import linear, unit  # noqa: E402
from pantry_room import lamp, shaft  # noqa: E402
from shell import gaps, prism  # noqa: E402

PI = math.pi
HOLE = 0xF2CC8E  # the light frame of everything a mouse can use
DAY_SKY = ((0xB4DFF6, 0xC3E6F8, 0xA6D8F4), (0x8CCBF2, 0x9CD3F5, 0x7FC3EF))
NIGHT_SKY = ((0x5C7FC4, 0x5578BC, 0x6488CC), (0x3E5FA8, 0x4567B0, 0x385699))
ROWS = (0.98, 1.73), (1.77, 2.29)

STYLE = {
    "landing": dict(
        at=(12.5, 2.88, 8), mood=(1.03, 1.0, 0.94), wall=(0xE9D5AE, 0xEEDDBB), low=("panels", 0xD9BD8E, 0xE6CFA5, 0.9), trim=0xB98F5C, base=0xA67C4C,
        floor=("oak", [0xC99A62, 0xBF8F57, 0xD3A66E, 0xB9884F]), top=(0xF4E8CF, 0xDCC29A), plain=("-z 2.0", "+z 0.9"), windows=None),
    "bedroom": dict(
        at=(3.5, 2.88, 3), mood=(0.98, 0.97, 1.0), wall=(0x94A2C4, 0x9DABCB), low=("panels", 0x6B7DA8, 0x7C8DB5, 0.95), trim=0xD9DDEB, base=0x34497F,
        floor=("oak", [0x9A7F72, 0x8F7468, 0xA5897B, 0x866C61]), top=(0x6678A6, 0xD5D9E4), windows=((0.82, 1.33), (1.38, 2.22), (2.27, 2.78)), sky=NIGHT_SKY, drape=(0xE8E3D4, 0xD5CFC0)),
    "nursery": dict(
        at=(10, 2.88, 3), mood=(1.05, 1.03, 0.96), wall=(0xF8D568, 0xFCE39A), low=("boards", 0xF6EFDD, 0xEDE3CB, 0.85), trim=0xDD5B45, base=0x5AA0CC,
        floor=("oak", [0xD9A866, 0xCF9C58, 0xE2B476, 0xC9944F]), top=(0xFBF3DD, 0x9CD0EC), windows=((-0.08, 0.43), (0.48, 1.32), (1.37, 1.88)), sky=DAY_SKY, drape=(0xE97B5F, 0xF6EFDD)),
    "bathroom": dict(
        at=(15.5, 2.88, 3), mood=(0.98, 1.07, 1.14), wall=(0xD5E9F0, 0xD5E9F0), low=("tiles", 0xF2F6F4, 0xE3F0F3, 1.2), trim=0x5E9DB8, base=0x5E9DB8,
        floor=("stone", None), top=(0xF6FAFA, 0xC4DFE8), windows=((-0.98, -0.47), (-0.42, 0.42), (0.47, 0.98)), sky=DAY_SKY, drape=None),
    "library": dict(
        at=(3.5, 2.88, 8), mood=(0.98, 0.95, 0.88), wall=(0x7C9683, 0x859E8B), low=("panels", 0x74452B, 0x88543A, 1.25), trim=0x5C3520, base=0x4E2C1B, wood="walnut",
        floor=("walnut", [0x8A5530, 0x7C4A28, 0x96603A, 0x734322]), top=(0x7E9484, 0x74452B), plain=("-z 2.0", "+z 0.9"), windows=None),
}


def make(name):
    style = STYLE[name]
    at = lambda *p: np.array(p) + style["at"]
    lights = []
    if style["windows"]:
        w = style["windows"]
        xs = np.linspace(w[0][0] + 0.2, w[-1][1] - 0.2, 3)
        c, k = (linear(0xBFD3FF), 0.75) if name == "bedroom" else (linear(0xFFF0C8) if name == "nursery" else linear(0xEAF7FF), 1.0)
        lights = [dict(at=[at(x, y, -2.85) for x in xs for y in (1.3, 2.0)], color=c * 4.2 * k, normal=(0, 0, 1)),
                  dict(at=[at(x, y, -2.2) for x in xs for y in (1.3, 2.0)], color=c * 1.1, normal=(0, 0, -1))]
    if name == "bedroom":
        lights.append(dict(at=[at(-0.8, 0.85, -2.6), at(1.8, 0.85, -2.6)], color=linear(0xFFC58A) * 0.35))
    if name == "library":
        b = at(*LAMP)
        lights = [dict(at=[b + np.array([math.cos(a) * 0.1, -0.03, math.sin(a) * 0.1]) for a in np.arange(5) * 2 * PI / 5], color=linear(0xE4F0A8) * 5.0),
                  dict(at=[b + np.array(d) * 0.35 for d in ((1, -0.4, 0), (-1, -0.4, 0), (0, -0.4, 1), (0, -0.4, -1))], color=linear(0xF0F4C0) * 1.5)]
    if name == "landing":
        lights = [dict(at=[at(x, 2.2, -0.4) for x in (-3.8, 0.0, 3.8)], color=linear(0xFFE2B0) * 1.5)]
    return shell.Room(name, mood=style["mood"], lights=lights)


LAMP = np.array([-1.3, 2.17, -0.35])
FLUE = (-3.45, 2.5, -3.01, 2.95)  # x0, z0, x1, z1 of the way through the chimney
SOOT = 0x5B4A47


def wear(P, N):
    x, y, z = P.T
    foot = 0.15 * np.exp(-np.maximum(y, 0) / 0.16) * (np.abs(N[:, 1]) < 0.5)
    return np.clip(1 - foot + 0.03 * np.sin(1.5 * x + 1.2 * z) * np.sin(1.3 * y + 0.7 * z), 0.4, 1.1)[:, None]


# ---- walls

def ends(s):
    """How far trims reach along a wall: into the corners of the room, but closed at its free ends."""
    if s.axis == 2 and abs(s.at - 0.8) < 1e-3:  # the wall beside the attic stairs
        return s.box[0::2]
    # The corner in the wall over the attic stairs, and the edge of the way through the chimney.
    free = 1.5 if s.name == "-z" and abs(s.at - 1.95) < 1e-3 else FLUE[1] if s.name == "+x" and abs(s.at - FLUE[0]) < 1e-3 else 99
    return tuple(u if abs(u - free) < 1e-3 else u + d for u, d in ((s.box[0], -1), (s.box[2], 1)))


def low_wall(s, style, taken, holes, seed):
    kind, tint, field, top = style["low"]
    key = style.get("wood", "paint")
    rng = np.random.default_rng(seed)
    if kind == "tiles":
        s.paint(None, "enamel", tint)
        stretch = gaps(s.box[0], s.box[2], taken)
        area = shell.subtract([(a, 0.12, b, top - 0.06) for a, b in stretch], [(o[0] - 0.055, -9, o[2] + 0.055, o[3] + 0.055) for o in holes])
        if area:
            s.tiles(area, shell.rows((s.box[0], 0.12, s.box[2], top - 0.06), 0.204, 0.30, bond=0.5), "enamel", [tint, field, tint, 0xEAF3F2], depth=0.003, bevel=0.005, seed=seed, joint=(0.50, 0.58, 0.60), grime=0.85)
    else:
        s.paint(None, key, tint)
    for p, q in gaps(s.box[0], s.box[2], taken):
        x0, x1 = ends(s)[0] if p <= s.box[0] + 1e-3 else p, ends(s)[1] if q >= s.box[2] - 1e-3 else q
        if kind == "panels":
            n = max(1, round((q - p) / 0.8))
            w = (q - p) / n
            if w > 0.24:
                for i in range(n):
                    s.paint((p + w * i + 0.06, 0.20, p + w * (i + 1) - 0.06, top - 0.10), key, field, -0.012, 0.014, "v", (0.37 * i, 0.21 * i))
        elif kind == "boards":
            n = max(1, round((q - p) / 0.2))
            w = (q - p) / n
            for i in range(n):
                s.paint((p + w * i + 0.004, -9, p + w * (i + 1) - 0.004, top), "paint", (tint, field)[i % 2], 0.004, 0.004, "v", tuple(rng.random(2) * 3), cell=3)
        s.paint((x0, -9, x1, 0.12), key, style["base"], 0.0095, 0.006)
        s.paint((x0, top - 0.045, x1, top), key, style["trim"], 0.0095, 0.008)


def window(s, m, style):
    w = style["windows"]
    a, b = w[0][0], w[-1][1]
    if style["drape"]:
        for side in (-1, 1):
            u = a - 0.47 if side < 0 else b + 0.09
            for i in range(5):
                lo = u + 0.076 * i
                if lo > s.box[0] and lo + 0.076 < s.box[2]:
                    s.paint((lo, 0.99, lo + 0.076, 2.40), "linen", style["drape"][i % 2], 0.007, 0.012, "v")
        s.paint((a - 0.55, 2.39, b + 0.55, 2.42), "brass", None, 0.0095, 0.006)
    s.paint((a - 0.07, 0.955, b + 0.07, 2.36), "paint", 0xF4F2E8, 0.006, 0.006)
    rng = np.random.default_rng(5)
    for (lo, hi), tints in zip(ROWS, style["sky"]):
        for p, q in w:
            s.paint((p, lo, q, hi), "enamel", tints[rng.integers(3)], -0.045, 0.01, shift=tuple(rng.random(2)), cell=3)


def star(m, x, y, r, axis, at, sign, h=0.004):
    a = np.arange(10) * PI / 5 + PI / 2
    q = np.stack([x + np.cos(a) * r * np.where(np.arange(10) % 2, 0.45, 1), y + np.sin(a) * r * np.where(np.arange(10) % 2, 0.45, 1)], -1)
    for i in range(0, 10, 2):  # five kites, for a convex outline each
        prism(m, "brass", [(x, y), q[i - 1], q[i], q[i + 1]], h, h, None, axis, at, sign)


def walls(name):
    style = STYLE[name]

    def build(room):
        p = room.piece("house/walls-" + name)
        p.wear = wear
        top = style["low"][3]
        for k, whole in enumerate(p.of("wall")):
            a, bottom, b, high = whole.box
            tag = f"{whole.name} {whole.at:.1f}"
            axis, m = whole.axis, p.extra
            if bottom > 2:  # the edge of the ceiling over the attic stairs
                whole.paint(None, style.get("wood", "paint"), style["trim"])
                continue
            plain = tag in style.get("plain", ())
            ways, holes = whole.ways(), whole.holes()
            cut = [(o[0] - 0.09, o[2] + 0.09) for o in ways]
            for s in [whole] if plain else p.split(whole, [top], style.get("wood", "paint"), style["base"]):
                if not plain and s.box[1] < 0.1:
                    low_wall(s, style, cut, holes, 40 + k)
                else:
                    s.paint(None, "paint", style["wall"][0], cell=3)
                    n = max(2, round((b - a) / 0.36))
                    if style["wall"][0] != style["wall"][1]:
                        for i in range(1, n, 2):
                            s.paint((a + (b - a) * i / n, -9, a + (b - a) * (i + 1) / n, 9), "paint", style["wall"][1], None, shift=(0.13 * i, 0), cell=3)
                    if whole.name == "+z" and style["windows"] and whole.at < -2.9:
                        window(s, m, style)
                    if high > 2.55 and not plain:
                        s.paint((ends(s)[0], 2.51, ends(s)[1], 9), style.get("wood", "paint"), style["trim"], 0.0095, 0.008)
                for o in ways:
                    if s.box[1] < o[3] + 0.09:
                        s.frame(o, 0.09, style.get("wood", "paint"), style["trim"], 0.0095)
                for o in holes:
                    if s.box[1] < 0.1:
                        s.paint((o[0] - 0.055, -9, o[2] + 0.055, o[3] + 0.055), style.get("wood", "paint"), style["low"][1], 0, 0.004)
                        s.frame(o, 0.05, "paint", HOLE, 0.0095)
            if not plain:
                blocked = [(o[0] - 0.1, o[2] + 0.1) for o in ways]
                if whole.name == "+z" and style["windows"] and whole.at < -2.9:
                    blocked = [(style["windows"][0][0] - 0.6, style["windows"][-1][1] + 0.6)]
                pictures(name, m, whole, [g for g in gaps(a + 0.1, b - 0.1, sorted(blocked)) if g[1] - g[0] > 0.3])
        for s in p.of("reveal", "head", "sill"):
            s.paint(None, style.get("wood", "paint"), style["trim"], grain="v" if s.kind == "reveal" else "u")
        for s in p.of("ceiling"):
            ceiling(s, style)
            s.rim(0.06, style.get("wood", "paint"), style["top"][1], 0.0, 0.02)  # flush with the walls, over the stairs too
            if name == "bedroom":
                rng, sky = np.random.default_rng(8), []
                for _ in range(26):
                    x, z = rng.uniform(s.box[0] + 0.3, s.box[2] - 0.3), rng.uniform(s.box[1] + 0.3, s.box[3] - 0.3)
                    if all(abs(x - c) > 0.12 for c in np.linspace(s.box[0], s.box[2], 4)) and all(abs(z - c) > 0.12 for c in np.linspace(s.box[1], s.box[3], 4)):
                        r = rng.uniform(0.03, 0.07)
                        if clear(sky, x, z, r):
                            flat_star(p.extra, x, s.at + 0.05 - 0.002, z, r)
        if name == "bedroom":  # the wall in the mouth of the chimney
            x0, z0, x1, z1 = FLUE
            prism(p.extra, "brick", [(z0, 0), (z1, 0), (z1, 2.6), (z0, 2.6)], 0, 0, SOOT, 0, x0, 1)
            prism(p.extra, "brick", [(x0, 0), (x1, 0), (x1, 2.6), (x0, 2.6)], 0, 0, SOOT, 2, z1, -1)
            shaft(p.extra, 2.6, 2.74, FLUE, "brick", SOOT)
        if name in ("landing", "library"):  # over the attic stairs one looks down on the trim, and on the wall where the one above stands back
            # On the landing 2 mm lower than the closed stairs, which stand there in some variants.
            x0, x1, y, z = (-0.1, 1.5, 2.598, 1.95) if name == "landing" else (1.5, 2.9, 2.74, 2.0)
            P = np.array([(x0, y, 1.9405), (x1, y, 1.9405), (x1, y, z), (x0, y, z)])
            p.extra.add(style.get("wood", "paint"), P, [[0, 1, 2, 3]], P[:, [0, 2]], (0, 1, 0), style["trim"], (0, 1, 0))
        if name == "library":
            lamp(p.extra, LAMP, 0x2F7A50, 2.65)  # up to the sunk field of the ceiling
        return p
    return build


def clear(sky, x, y, r):
    """Whether a star here touches none of those before it, which it then joins."""
    ok = all(math.hypot(x - a, y - b) > r + c + 0.005 for a, b, c in sky)
    if ok:
        sky.append((x, y, r))
    return ok


def flat_star(m, x, y, z, r):
    a = np.arange(10) * PI / 5
    k = np.where(np.arange(10) % 2, 0.45, 1) * r
    P = np.concatenate([[[x, y, z]], np.stack([x + np.cos(a) * k, np.full(10, y), z + np.sin(a) * k], -1)])
    m.add("brass", P, [(0, i + 1, (i + 1) % 10 + 1) for i in range(10)], P[:, [0, 2]], (0, -1, 0), None, (0, -1, 0))


def pictures(name, m, s, free):
    """What tells the rooms apart at a glance: bunting in the nursery, stars in the bedroom."""
    rng = np.random.default_rng(round(abs(s.at) * 10) + len(s.name) + (s.sign > 0))
    if name == "nursery":
        flags = (0xE0523F, 0x4F9BD0, 0x62AE62, 0xF7F0DE, 0xE98B3C)
        a, b = s.box[0] + 0.06, s.box[2] - 0.06
        n = round((b - a) / 0.24)
        sag = lambda t: 2.44 - 0.10 * math.sin(PI * (t * 3 % 1))
        for i in range(n):
            t0, t1 = i / n, (i + 1) / n
            u0, u1, y0, y1 = a + (b - a) * t0, a + (b - a) * t1, sag(t0 + 1e-6), sag(t1 - 1e-6)
            g = 0.016
            prism(m, "linen", [(u0 + g, y0), (u1 - g, y1), ((u0 + u1) / 2, (y0 + y1) / 2 - 0.17)], 0, 0.0065, flags[i % 5], s.axis, s.at, s.sign)
            prism(m, "canvas", [(u0, y0 - 0.006), (u1, y1 - 0.006), (u1, y1 + 0.006), (u0, y0 + 0.006)], 0, 0.009, 0xE7D9B8, s.axis, s.at, s.sign)
    if name == "bedroom":
        sky = []
        for a, b in free:
            for _ in range(round((b - a) * 3)):
                x, y, r = rng.uniform(a, b), rng.uniform(1.15, 2.42), rng.uniform(0.022, 0.05)
                if clear(sky, x, y, r):
                    star(m, x, y, r, s.axis, s.at, s.sign)


def ceiling(s, style):
    a, b, c, d = s.box
    field, beam = style["top"]
    key = style.get("wood", "paint")
    s.paint(None, key, beam, cell=3)
    nx, nz, w = max(2, round((c - a) / 2.3)), max(2, round((d - b) / 2.0)), 0.06
    for i in range(nx):
        for j in range(nz):
            s.paint((a + (c - a) * i / nx + w, b + (d - b) * j / nz + w, a + (c - a) * (i + 1) / nx - w, b + (d - b) * (j + 1) / nz - w), "paint", field, -0.05, 0.02, cell=3)


# ---- floors

def floor(name):
    style = STYLE[name]

    def build(room):
        p = room.piece("house/floor-" + name)
        p.wear = lambda P, N: 1 + 0.06 * np.sin(1.3 * P[:, :1] + 0.4) * np.sin(1.7 * P[:, 2:] + 1.0)
        key, tints = style["floor"]
        for s in p.surfaces:
            if s.kind != "floor":
                s.paint(None, "paint" if key == "stone" else key, style["trim"])
            elif name == "bathroom":
                a, b, c, d = s.box
                w, h = (c - a) / 12, (d - b) / 15
                light, blue = [0xEEF3F1, 0xE4ECEB, 0xF4F7F5], [0x93BFD0, 0x88B5C8, 0x9FC8D7]
                pick = lambda r, rng: (light if (round((r[0] - a) / w - 0.3) + round((r[1] - b) / h - 0.3)) % 2 else blue)[rng.integers(3)]
                s.tiles(s.mask, shell.rows(s.box, h, w, bond=0), "stone", pick, depth=0.004, bevel=0.006, seed=3, joint=(0.42, 0.48, 0.50), grime=0.8)
            else:
                rug = {"landing": (-4.9, -0.62, 5.0, 0.38), "nursery": (-1.9, -0.9, 0.9, 1.5), "bedroom": (-1.7, 0.2, 2.5, 1.9), "library": (-2.6, -1.25, 0.5, 0.45)}[name]
                s.tiles(shell.subtract(s.mask, [rug]), shell.rows(s.box, 0.16, 1.7, jitter=0.5, seed=4), key, tints, depth=0.003, bevel=0.004, seed=5, joint=(0.13, 0.10, 0.08), grime=0.7)
                carpet(s, name, rug)
        if name == "bedroom":
            shaft(p.extra, -0.14, 0, FLUE, "brick", SOOT)
        return p
    return build


def carpet(s, name, r):
    """A woven rug let into the boards, so that nobody trips over an edge."""
    edge, inner, line = {"landing": (0xB9835A, 0xDDBE8E, 0xF0DFBE), "nursery": (0x4F93C2, 0x86BFDD, 0xF7E9B8), "bedroom": (0x55648F, 0x8493B8, 0xE4E2DC), "library": (0x5A2B22, 0x8E3F32, 0xD0A65C)}[name]
    a, b, c, d = r
    s.paint(None, "wool", edge, cell=3)
    s.paint((a + 0.10, b + 0.10, c - 0.10, d - 0.10), "wool", line, None)
    s.paint((a + 0.13, b + 0.13, c - 0.13, d - 0.13), "wool", inner, None)
    if name == "landing":  # cross bands count the metres of the crossing
        for i in range(1, 9):
            x = a + (c - a) * i / 9
            s.paint((x - 0.05, b + 0.13, x + 0.05, d - 0.13), "wool", edge, None)
    if name in ("library", "bedroom"):
        s.paint((a + 0.35, b + 0.35, c - 0.35, d - 0.35), "wool", line, None)
        s.paint((a + 0.37, b + 0.37, c - 0.37, d - 0.37), "wool", edge, None)
    if name == "nursery":
        for i in range(4):
            for j in range(3):
                x, z = a + 0.22 + i * 0.62, b + 0.22 + j * 0.68
                s.paint((x, z, x + 0.5, z + 0.56), "wool", (0xF2C14E, 0xE9785C, 0x7FBF86, 0xF7E9B8)[(i + 2 * j) % 4], None)


# ---- pieces that stand in the rooms

def attic_stairs(name):
    piece, style = {"landing": "stairs-attic-e", "library": "stairs-attic-w"}[name], STYLE[name]
    key = style["floor"][0]

    def build(room):
        p = room.piece("house/" + piece)
        for s in p.surfaces:
            if s.kind == "floor":
                s.paint(None, key, style["floor"][1][2], grain="v", shift=(s.at * 3.1, s.at * 1.7))
            elif s.axis == 0 and s.box[3] - s.box[1] < 0.2:
                s.paint(None, "paint", 0xF1E6CE if name == "landing" else 0xD9C79C)
                s.paint((-9, s.box[3] - 0.03, 9, s.box[3]), key, style["base"], None)
            else:
                s.paint(None, style.get("wood", "paint"), style["trim"] if s.kind == "wall" else style["base"])
        return p
    return build


def attic_shut(name):
    style = STYLE[name]

    def build(room):
        p = room.piece("house/attic-shut-" + name)
        # One post stands inside the wall of the room, which shows there itself.
        p.surfaces = [s for s in p.surfaces if not (s.kind == "reveal" and s.name == "-z" and s.at > 1.5)]
        for s in p.surfaces:
            if s.kind == "wall":
                s.paint(None, "paint", style["wall"][0])
                for o in s.openings:
                    if o[3] > 1.5:
                        s.frame(o, 0.05, style.get("wood", "paint"), style["trim"], 0.0095)
            else:
                s.paint(None, style.get("wood", "paint"), style["trim"], grain="v" if s.kind == "reveal" else "u")
        return p
    return build


def chimney(room):
    """Whitewashed brick; its mouth is a way for mice."""
    p = room.piece("house/chimney-bedroom")
    for s in p.surfaces:
        inside = (s.name == "+z" and s.at > 2.4 and s.at < 2.6) or (s.name == "-x" and s.at < -3.0)
        s.paint(None, "brick", SOOT if inside else (0.95, 1.0, 1.0))
        if s.name == "-z" and s.kind == "wall":
            for r in ((-3.01, -9, -2.965, 0.42), (-9, 0.42, -2.965, 0.47)):
                s.paint(r, "paint", HOLE, 0.0095, 0.005)
    return p


def chute(room):
    """The laundry chute: a boarded box with a flap over its mouth."""
    p = room.piece("house/chute-bathroom")
    for i, s in enumerate(p.surfaces):
        inside = (s.axis == 0 and (abs(s.at + 1.01) < 0.01 or abs(s.at + 1.45) < 0.01)) or (s.name == "-z" and s.at > -2.6)
        s.paint(None, "paint", 0x8DB3C2 if inside else 0xF2F6F4, grain="v" if s.kind != "floor" else "u")
        if s.kind == "floor":
            s.paint((s.box[0] - 1, s.box[1] - 1, s.box[2] + 1, s.box[3] + 1), "oak", 0xC99A62)
        elif s.name == "+z" and s.kind == "wall":
            for r in ((-1.50, -9, -1.45, 0.42), (-1.01, -9, -0.96, 0.42), (-1.50, 0.42, -0.96, 0.47)):
                s.paint(r, "paint", HOLE, 0.0095, 0.005)
            s.paint((-1.42, 0.55, -1.04, 0.90), "paint", 0x5E9DB8, 0.008, 0.008)
    return p


PIECES = {
    **{f"{part}-{name}": (name, build(name)) for name in STYLE for part, build in (("floor", floor), ("walls", walls))},
    "stairs-attic-e": ("landing", attic_stairs("landing")), "stairs-attic-w": ("library", attic_stairs("library")),
    "attic-shut-landing": ("landing", attic_shut("landing")), "attic-shut-library": ("library", attic_shut("library")),
    "chimney-bedroom": ("bedroom", chimney), "chute-bathroom": ("bathroom", chute),
}

if __name__ == "__main__":
    asked = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    for name in asked or PIECES:
        where, build = PIECES[name]
        room = make(where)
        room.export(build(room), **({} if name.startswith(("walls", "floor")) else {"size": 512, "density": 40}))
