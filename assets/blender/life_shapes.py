"""Things people leave about, for the art-only dressing of the rooms (house/life-<room>): bottles, bunches, clothes, pictures.

Every function draws at the origin of the current place: hanging things hang down from y = 0, standing things
stand on it, and things on a wall look along +z from the plane z = 0.
"""
import contextlib
import math
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from joinery import leaves, pillow, rings  # noqa: E402
import kit  # noqa: E402
from kit import unit  # noqa: E402

PI, TAU = math.pi, 2 * math.pi
YAW = {"s": 0.0, "n": PI, "w": PI / 2, "e": -PI / 2}
CORK, STRING, TWIG = 0xB98A55, 0xD8C29A, 0x7A5A34


class Room(kit.Mesh):
    """The things of one room in two materials: every material of a room is a draw call in each view of it."""

    def __init__(self, low, cloth="canvas", soft=("canvas", "linen", "wool")):
        super().__init__(low)
        self.cloth, self.soft = cloth, soft
        self.wall = None

    def add(self, key, points, faces, uv, out, tint=None, normals=None, shift=True):
        to = self.cloth if key in self.soft else "paint"
        if tint is None and to != key:  # the colour of the material itself
            c = np.array(kit.MATERIALS[key]["color"])
            s = np.round(255 * np.where(c <= 0.0031308, 12.92 * c, 1.055 * c ** (1 / 2.4) - 0.055)).astype(int)
            tint = int(s[0]) << 16 | int(s[1]) << 8 | int(s[2])
        super().add(to, points, faces, uv, out, tint, normals, shift)
        if self.wall:
            axis, face, sign, depth = self.wall
            p, n, uv, colour, f = self.parts[to][-1]
            d = (p[:, axis] - face) * sign
            if depth:  # everything flatter
                p, n = p.copy(), n.copy()
                p[:, axis] = face + sign * d * depth
                n[:, axis] /= depth
                n = unit(n)
            else:  # the back half is in the wall
                f = f[(d[f] > 0.006).any(1)]
                p = p.copy()
                p[:, axis] = face + sign * np.maximum(d, 0.003)
                f = f[np.linalg.norm(np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]]), axis=1) > 1e-7]
                f = f[(p[f][:, :, 1] > p[:, 1].min() + 0.002).any(1)]  # nor what stands on the board
            self.parts[to][-1] = (p, n, uv, colour, f)

    @contextlib.contextmanager
    def close_to(self, side, face, depth=None):
        """Things on a wall that nobody shall run into, no more than 12 cm deep: flattened to a part of their
        depth, or without one standing half in the wall."""
        self.wall = ("xyz".index("z" if side in "sn" else "x"), face, 1 if side in "sw" else -1, depth)
        yield
        self.wall = None


def on_wall(m, side, along, y, face, off=0.0):
    """A place on a wall, +z into the room. along: x on a south or north wall, z on a west or east wall."""
    s = {"s": 1, "n": -1, "w": 1, "e": -1}[side]
    at = (along, y, face + s * off) if side in "sn" else (face + s * off, y, along)
    return m.at(at, yaw=YAW[side])


def plate(m, key, poly, z, tint):
    """A flat outline (convex, x and y) seen from +z only."""
    q = np.asarray(poly, float)
    P = np.concatenate([q, np.full((len(q), 1), z)], 1)
    m.add(key, P, [(0, i, i + 1) for i in range(1, len(q) - 1)], q, (0, 0, 1), tint, (0, 0, 1))


def rect(x0, y0, x1, y1):
    return [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]


def oval(x, y, a, b=None, n=14, turn=0.0, start=0.0, sweep=TAU):
    t = start + np.arange(n + (sweep < TAU)) * sweep / n
    p = np.stack([np.cos(t) * a, np.sin(t) * (b or a)], -1)
    c, s = math.cos(turn), math.sin(turn)
    return p @ np.array([[c, s], [-s, c]]) + (x, y)


def on_floor(m, key, poly, h, tint):
    """A flat drawing on a floor or a table, outline in x and z."""
    q = np.asarray(poly, float)
    P = np.stack([q[:, 0], np.full(len(q), h), q[:, 1]], -1)
    m.add(key, P, [(0, i, i + 1) for i in range(1, len(q) - 1)], q, (0, 1, 0), tint, (0, 1, 0))


def blob(x, z, a, b, seed, n=13, turn=0.0, rough=0.16):
    """The outline of something spilled: an oval that is never quite round, still convex enough for a fan."""
    r = np.random.default_rng(seed)
    t = np.arange(n) * TAU / n
    k = 1 + rough * (np.sin(2 * t + r.uniform(0, TAU)) + 0.6 * np.sin(3 * t + r.uniform(0, TAU))) * 0.6
    c, s = math.cos(turn), math.sin(turn)
    return np.stack([np.cos(t) * a * k, np.sin(t) * b * k], -1) @ np.array([[c, s], [-s, c]]) + (x, z)


# ---- the pantry

def bottle(m, h, r, tint, cork=CORK, label=None):
    """A tall bottle, far too slim for a mouse to be."""
    if m.low:
        m.lathe("enamel", (0, 0, 0), [(0, r), (h, r * 0.35)], 10, 1, tint)
        return
    m.lathe("enamel", (0, 0, 0), [(0, r), (h * 0.56, r), (h * 0.7, r * 0.42), (h * 0.95, r * 0.36)], 7, 1, tint)
    m.lathe("oak", (0, 0, 0), [(h * 0.95, r * 0.46), (h * 1.04, 0)], 5, 1, cork)
    if label is not None:
        m.lathe("paint", (0, 0, 0), [(h * 0.16, r * 1.02), (h * 0.44, r * 1.02)], 7, 1, label)


def preserve(m, h, r, tint, cap):
    """A small glass of jam under a cloth cap."""
    m.lathe("enamel", (0, 0, 0), [(0, r * 0.94), (h * 0.74, r)] if m.low else [(0, r * 0.94), (h * 0.76, r)], 7, 1, tint)
    m.lathe("paint", (0, 0, 0), [(h * 0.72, r * 1.2), (h, 0)] if m.low else [(h * 0.70, r * 1.22), (h * 0.82, r * 0.95), (h, 0)], 7, 1, cap, 60)


def crock(m, h, r, tint, band):
    if m.low:
        m.lathe("enamel", (0, 0, 0), [(0, r * 0.9), (h * 0.9, r), (h, 0)], 10, 1, tint)
        return
    m.lathe("enamel", (0, 0, 0), [(0, r * 0.84), (h * 0.15, r * 0.97), (h * 0.65, r), (h * 0.9, r * 0.8)], 9, 1, tint)
    m.lathe("paint", (0, 0, 0), [(h * 0.42, r * 1.015), (h * 0.55, r * 1.02)], 9, 1, band)
    m.lathe("enamel", (0, 0, 0), [(h * 0.9, r * 0.9), (h * 0.98, r * 0.8), (h * 1.03, r * 0.18), (h * 1.12, 0)], 9, 1, band)


def dish(m, r, rim, field, motif=None):
    """A plate leaning with its back to the wall."""
    m.lathe("enamel", (0, r, 0.012), [(0.012, r * 0.97), (0.018, r), (0.010, r * 0.68)], 13, 2, rim, 50)
    m.lathe("enamel", (0, r, 0.012), [(0.0101, r * 0.68), (0.006, 0)], 13, 2, field, 50)
    if motif is not None and not m.low:
        for i in range(6):
            a = TAU * i / 6
            plate(m, "paint", oval(0.82 * r * math.cos(a), r + 0.82 * r * math.sin(a), r * 0.10, n=4), 0.0305, motif)
        plate(m, "paint", oval(0, r, r * 0.3, r * 0.2, 8, 0.6), 0.0205, motif)


def basket(m, r, h, tint=0xBD8C52, handle=False):
    if m.low:
        m.lathe("canvas", (0, 0, 0), [(0, r * 0.76), (h, r), (h * 0.7, 0)], 10, 1, tint)
        return
    m.lathe("canvas", (0, 0, 0), [(0, 0), (0, r * 0.76), (h * 0.85, r * 0.95), (h * 0.88, r * 1.03), (h, r), (h * 0.7, r * 0.86), (h * 0.7, 0)], 11, 1, tint)
    if handle:
        t = np.linspace(0, PI, 5 if m.low else 10)
        m.tube("canvas", np.stack([np.cos(t) * r * 0.98, h * 0.92 + np.sin(t) * h * 0.95, 0 * t], -1), 0.009, 6, (0, 0, 1), 0xA9763E)


def fruit(m, at, r, tint, stalk=False):
    m.lathe("enamel", at, [(-r * 0.7, r * 0.7), (r * 0.1, r), (r * 0.8, 0)], 6, 1, tint, 80)
    if stalk and not m.low:
        m.lathe("oak", at, [(r * 0.7, r * 0.08), (r * 1.25, r * 0.06)], 4, 1, TWIG)


def heap(m, y, spread, r, tints, n, seed):
    """Fruit in a basket or a bowl."""
    if m.low:
        m.lathe("enamel", (0, y - r, 0), [(r, spread + r), (r * 2.8, spread * 0.4), (r * 2.9, 0)], 10, 1, tints[0], 80)
        return
    rng = np.random.default_rng(seed)
    for i in range(n):
        a, q = i * 2.4, spread * math.sqrt((i + 0.3) / n)
        fruit(m, (q * math.cos(a), y + r * 0.6 * (1 - q / spread) + rng.uniform(0, r * 0.2), q * math.sin(a)), r, tints[i % len(tints)])


def bunch(m, h, spread, tint, tips=None, seed=1, n=26):
    """Herbs tied at the top and drying upside down."""
    rng = np.random.default_rng(seed)
    if not m.low:
        m.lathe("canvas", (0, 0, 0), [(-0.10, 0.022), (-0.03, 0.020), (0.05, 0.003)], 5, 1, STRING)
    for i in range(3 if m.low else n):
        a = i * 2.4 + rng.uniform(-0.3, 0.3)
        out = spread * math.sqrt((i + 0.5) / n)
        way = np.array([math.cos(a) * out, -h * rng.uniform(0.72, 1.0), math.sin(a) * out])
        first = np.array([0, -0.07, 0]) + way * 0.10
        body = np.array([math.cos(a), 0.25, math.sin(a)])
        size = np.linalg.norm(way) * (0.9 if m.low else 0.82)
        leaves(m, "paint", first, way, size, tint[i % len(tint)], body, 0.5, 0.9 if m.low else 0.42)
        if tips is not None and not m.low and i % 2:
            end = first + unit(way) * size * 0.72
            leaves(m, "paint", end, way + np.array([0, -0.05, 0]), size * 0.42, tips, body, 0.6, 0.6)


def braid(m, h, r, tints, seed=1, n=11):
    """Onions or garlic plaited on a string."""
    rng = np.random.default_rng(seed)
    m.tube("canvas", [(0, 0.03, 0), (0, -h, 0)], 0.009, 3, (0, 0, 1), STRING)
    if m.low:
        m.lathe("enamel", (0, 0, 0), [(-h, r), (-h * 0.8, r * 1.8), (-0.05, r)], 10, 1, tints[0])
        return
    for i in range(n):
        k = n
        a, y = i * 2.2, -0.06 - (h - 0.06) * i / k
        q = r * (0.75 if i < k - 1 else 0)
        m.lathe("enamel", (q * math.cos(a), y, q * math.sin(a)), [(-r, 0), (-r * 0.3, r), (r * 0.5, r * 0.8), (r * 1.5, 0)], 6, 1, tints[int(rng.integers(len(tints)))], 80)


def pan(m, r, depth, key="copper", tint=None, long=0.0):
    """A pan hung up by its handle, its bottom to the room."""
    if m.low:
        m.lathe(key, (0, -long - r, 0), [(0, r), (depth, r * 0.85), (depth, 0)], 12, 2, tint)
        return
    m.lathe(key, (0, -long - r, 0), [(0, r), (depth * 0.85, r * 0.93), (depth, r * 0.82), (depth, 0)], 15, 2, tint, 40)
    if long:
        m.box("copper", (0, -long * 0.5 - 0.005, depth * 0.35), (0.022, long + 0.03, 0.009), 0, 1, 0x5A4A42)


def sack(m, w, h, d, tint, band=None, seed=2):
    """A filled sack, tied at the neck."""
    if m.low:
        m.lathe("canvas", (0, 0, 0), [(0, w * 0.42), (h * 0.45, w * 0.5), (h * 0.85, w * 0.1), (h, w * 0.2)], 10, 1, tint, 80, squash=(d / w, 1))
        return
    pillow(m, "canvas", (0, h * 0.42, 0), (w / 2, h * 0.42, d / 2), tint, 0.55, (5, 4), seed=seed, ripple=0.03)
    m.lathe("canvas", (0, h * 0.78, 0), [(0, w * 0.2), (h * 0.06, w * 0.1), (h * 0.21, w * 0.2), (h * 0.19, 0)], 8, 1, tint)
    if band is not None:
        m.lathe("paint", (0, h * 0.78, 0), [(h * 0.045, w * 0.115), (h * 0.085, w * 0.12)], 8, 1, band)


# ---- the hall

def coat(m, w, h, d, tint, key="wool", lining=None, sleeve=None, buttons=None, collar=None, flare=1.25, seed=1, folds=5, pocket=None):
    """A coat on a hook, seen from the front: shoulders fall from the loop, the hem spreads in folds."""
    rng = np.random.default_rng(seed)
    nx, ny = (8, 4) if m.low else (22, 9)
    a, t = np.meshgrid(np.linspace(0, PI, nx + 1), np.linspace(0, 1, ny + 1))
    fall = np.clip(t / 0.16, 0, 1) ** 0.55
    half = w / 2 * (0.16 + 0.84 * fall) * (1 + (flare - 1) * t)
    deep = d * (0.45 + 0.4 * fall) * (0.8 + 0.2 * t)
    ph = rng.uniform(0, TAU)
    ripple = 1 + 0.12 * t * np.sin(a * folds * 2 + ph) * np.sin(a)
    X, Z = np.cos(a) * half, np.sin(a) ** 0.8 * deep * ripple
    Y = -h * t + 0.012 * np.sin(a * folds + ph) * t
    P = np.stack([X, Y, Z], -1)
    m.grid(key, P, np.stack([np.cos(a), 0 * a + 0.1, np.sin(a) + 0.05], -1), None, tint)
    tw = sleeve or w * 0.17
    for s in (-1, 1):  # sleeves
        path = np.array([(s * w * 0.40, -h * 0.13, d * 0.36), (s * w * 0.54, -h * 0.26, d * 0.42), (s * w * 0.59, -h * 0.45, d * 0.45), (s * w * 0.57, -h * 0.66, d * 0.52)])
        m.tube(key, path, [tw * 0.42, tw * 0.52, tw * 0.48, tw * 0.44], 9, (0, 0, 1), tint, caps=True, flat=0.75)
        if lining is not None and not m.low:
            end = path[-1]
            m.lathe(key, (end[0], end[1] - 0.004, end[2]), [(0, tw * 0.47), (0.045, tw * 0.485)], 9, 1, lining, squash=(0.78, 1))
    # Collar and the edge where it closes.
    c = collar if collar is not None else tint
    for s in (-1, 1):
        m.add(key, [(0, -0.03, d * 0.62), (s * w * 0.17, -0.005, d * 0.5), (s * w * 0.2, -h * 0.12, d * 0.9), (s * 0.004, -h * 0.16, d * 0.96)], [(0, 1, 2, 3)],
              [(0, 0), (0.1, 0), (0.1, 0.1), (0, 0.1)], (0, 0.3, 1), c)
    if m.low:
        return
    if buttons is not None:
        for i in range(4):
            v = 0.24 + 0.15 * i
            z = d * 0.85 * (0.8 + 0.2 * v) * (1 + 0.12 * v * math.sin(PI * folds + ph))
            m.lathe("brass", (0.02, -h * v, z - 0.003), [(0, 0.014), (0.007, 0.012), (0.009, 0)], 8, 2, buttons)
    if pocket is not None:
        for s in (-1, 1):
            v = 0.62
            z = d * 0.85 * (0.8 + 0.2 * v) * 0.98
            m.box(key, (s * w * 0.27, -h * v, z), (w * 0.23, 0.028, 0.03), 0.004, 0, pocket, "-z", yaw=s * 0.5)


def scarf(m, w, left, right, tints, d=0.03, key="wool", bands=9):
    """A long striped scarf over a hook, both ends hanging, with a fringe."""
    for s, length in ((-1, left), (1, right)):
        n = max(2, round(length / (left + right) * bands * 2))
        for i in range(n):
            y0, y1 = -length * i / n, -length * (i + 1) / n
            x0, x1 = [s * w * (0.16 + 0.44 * min(1, k * 3)) for k in (i / n, (i + 1) / n)]
            z0, z1 = [d * (1 - 0.35 * k) + (0.006 if s > 0 else 0) for k in (i / n, (i + 1) / n)]
            h = w * 0.5
            q = np.array([[(x0 - h, y0, z0 - 0.012), (x0 - h * 0.4, y0, z0 + 0.004), (x0 + h * 0.4, y0, z0), (x0 + h, y0, z0 - 0.012)],
                          [(x1 - h, y1, z1 - 0.012), (x1 - h * 0.4, y1, z1 + 0.004), (x1 + h * 0.4, y1, z1), (x1 + h, y1, z1 - 0.012)]])
            m.grid(key, q[:, ::3] if m.low else q, (0, 0, 1), None, tints[i % len(tints)])
        if not m.low:
            for k in range(5):
                x = x1 + h * (k / 2 - 1) * 0.85
                m.box(key, (x, y1 - 0.024, z1 - 0.005), (0.008, 0.05, 0.004), 0, 1, tints[0], "+y-z")


def hat(m, r, h, tint, band, brim=1.0, key="wool"):
    """A hat lying or hanging: crown along +y."""
    if m.low:
        m.lathe(key, (0, 0, 0), [(-0.006, r * brim), (0.012, r * 0.62), (h * 0.9, r * 0.46), (h, 0)], 14, 1, tint, 50)
        return
    m.lathe(key, (0, 0, 0), [(0.0, r * 0.5), (-0.012, r * brim), (0.0, r * brim * 1.01), (0.012, r * 0.62), (h * 0.55, r * 0.56), (h * 0.9, r * 0.46), (h, r * 0.2), (h * 0.97, 0)], 18, 1, tint, 50)
    if band is not None:
        m.lathe("linen", (0, 0, 0), [(0.014, r * 0.635), (h * 0.3, r * 0.605)], 18, 1, band)


def umbrella(m, h, tint, tip="brass", key="linen"):
    """A rolled umbrella hanging from its crook."""
    if not m.low:
        t = np.linspace(0, PI * 1.15, 8)
        m.tube("oak", np.concatenate([[(0, -0.14, 0)], np.stack([np.cos(t) * 0.032 - 0.032, np.sin(t) * 0.032 - 0.04, 0 * t], -1)]), 0.0095, 6, (0, 0, 1), 0x6E4323)
    m.lathe(key, (0, 0, 0), [(-h * 0.93, 0.008), (-h * 0.86, 0.017), (-h * 0.45, 0.044), (-h * 0.26, 0.036), (-h * 0.2, 0.024), (-h * 0.13, 0.034), (-h * 0.12, 0.012)], 9, 1, tint, 40, squash=(1, 1))
    m.lathe(tip, (0, 0, 0), [(-h, 0.004), (-h * 0.93, 0.007)], 5, 1)


def picture(m, w, h, frame, mat, scene, wide=0.028, deep=0.022):
    """A framed picture, its scene built from flat paper shapes: scene(put, w, h) with put(outline, tint)."""
    x, y = w / 2, h / 2
    if m.low:
        plate(m, "oak", rect(-x, -y, x, y), 0.002, frame)
    else:
        rings(m, "oak", -x, x, -y, y, [(0, 0), (0, deep * 0.8), (wide * 0.25, deep), (wide, deep * 0.55), (wide, 0.003)], frame, 0, fill=False)
    x, y = x - wide, y - wide
    plate(m, "paint", rect(-x, -y, x, y), 0.004, mat)
    layer = [0.004]

    def put(poly, tint, detail=False):
        if m.low and detail:
            return
        layer[0] += 0.0017
        q = np.asarray(poly, float) * (2, 2) * ((x - 0.022), (y - 0.022)) - ((x - 0.022), (y - 0.022))
        plate(m, "paint", q, layer[0], tint)

    scene(put)


def envelope(m, w, h, tint, stamp, z=0.0, flap=True, stripes=None):
    """A letter flat on z, its face towards +z."""
    m.box("paint", (0, 0, z + 0.0015), (w, h, 0.003), 0, 0, tint, "-z")
    if m.low:
        return
    if flap:
        plate(m, "paint", [(-w / 2 + 0.002, h / 2 - 0.002), (0, -h * 0.05), (w / 2 - 0.002, h / 2 - 0.002)][::-1], z + 0.0046, stamp)
        plate(m, "paint", [(-w / 2 + 0.008, h / 2 - 0.002), (0, 0.0), (w / 2 - 0.008, h / 2 - 0.002)][::-1], z + 0.0062, tint)
    else:
        plate(m, "paint", rect(w * 0.26, h * 0.1, w * 0.44, h * 0.4), z + 0.0046, stamp)
        for i in range(3):
            plate(m, "paint", rect(-w * 0.3, -h * 0.05 - i * h * 0.12, w * (0.12 - 0.05 * i), -h * 0.01 - i * h * 0.12), z + 0.0046, 0x5C6470)
    if stripes:
        for i in range(8):
            u = -w / 2 + w * (i + 0.2) / 8
            for s in (-1, 1):
                plate(m, "paint", rect(u, s * h * 0.46 - h * 0.03, u + w * 0.06, s * h * 0.46 + h * 0.03), z + 0.0046, stripes[i % 2])


# ---- living room and kitchen

def strip(m, key, path, width, h, tint):
    """A flat band along a path in x and z on the floor: a thread, a scrape. width: a number or one per point."""
    p = np.asarray(path, float)
    d = unit(np.gradient(p, axis=0))
    side = np.stack([-d[:, 1], d[:, 0]], -1) * (np.broadcast_to(np.asarray(width, float), len(p))[:, None] / 2)
    P = np.stack([np.stack([q[:, 0], np.full(len(p), h), q[:, 1]], -1) for q in (p - side, p + side)], 1)
    m.grid(key, P, (0, 1, 0), None, tint, (0, 1, 0))


def skein(m, tint, h=0.34, w=0.085, seed=0):
    """A hank of dyed wool hung over a cord."""
    rng = np.random.default_rng(seed)
    n = 7 if m.low else 12
    t = np.arange(n) * TAU / n
    lean = rng.uniform(-0.012, 0.012)
    path = np.stack([np.sin(t) * w / 2 * (1.0 + 0.35 * np.cos(t)) + lean * (1 - np.cos(t)), 0.012 - h / 2 + np.cos(t) * h / 2, 0.008 * np.sin(2 * t)], -1)
    m.tube("wool", path, 0.031 + 0.010 * (1 - np.cos(t)) / 2, 6, (0, 0, 1), tint, closed=True)


def drape(m, key, path, z0, z1, stripes, fringe=None):
    """A cloth laid along a path in x and y (what it lies on to the left of it), as wide as z0..z1: stripes is a list of (from, to, tint) along it, 0..1."""
    p = np.asarray(path, float)
    run = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
    run /= run[-1]
    at = lambda t: np.array([np.interp(t, run, p[:, 0]), np.interp(t, run, p[:, 1])])
    d = unit(np.diff(p, axis=0))
    for a, b, tint in stripes:
        ts = np.unique(np.r_[a, [t for t in run if a < t < b], b])
        for u, v in zip(ts, ts[1:]):
            k = int(np.clip(np.searchsorted(run, (u + v) / 2) - 1, 0, len(d) - 1))
            n = np.array([d[k][1], -d[k][0], 0])
            q0, q1 = at(u), at(v)
            P = np.array([[(q0[0], q0[1], z0), (q0[0], q0[1], z1)], [(q1[0], q1[1], z0), (q1[0], q1[1], z1)]])
            m.grid(key, P, n, None, tint, n)
