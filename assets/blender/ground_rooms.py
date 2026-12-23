"""The shells of the living room, the kitchen and the hall (assets/HOUSE.md): the rooms of the flat in the house.

    blender -b --factory-startup --python-exit-code 1 -P assets/blender/ground_rooms.py -- [walls-living ...]

Colours, heights and places are those of the flat (assets/src/rooms.ts, furnish.py). Its trim stands out of
the wall by up to 6 cm, which the collision of the house does not allow: here a rail stands out 1 cm and
panels, windows, pictures and the entrance door are sunk into the wall instead.
"""
import math
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import shell  # noqa: E402
from kit import MATERIALS  # noqa: E402

PI = math.pi
OAK, WALNUT, CREAM, INK, BRASS, SEA, CORAL, GOLD, LEAF, SLATE, MILK, CLAY, SKY, PLASTER = (
    0xCE9053, 0x844931, 0xFFE7BB, 0x292435, 0xF1B34F, 0x23817F, 0xCC503B, 0xFFB62B, 0x72A64B, 0x375377, 0xFFF4E0, 0xC46A42, 0x95D6EF, 0xF1D9AE)
NAVY = 0x3E63A6  # the front door, lighter than in the flat: the lamp of the hall is ochre
HOLE = 0xF2CC8E  # the light frame of every way for mice
ORIGIN = {"living": (4, 0, 3), "kitchen": (11, 0, 3), "hall": (7, 0, 8)}
WINDOW = {"living": -0.85, "kitchen": -0.08}  # the middle of the south window
LAMPS = {"living": [(0, 0)], "kitchen": [(-0.3, 1.5)], "hall": [(1.4, 0), (-3.6, 0)]}
PICTURES = {("living", "-z"): (-2.68, 1.51, 2.65), ("living", "+x"): (-0.526, 0.526), ("kitchen", "-z"): (0.91,)}
BANDS = (0.176, 0.80, 0.89, 2.43)  # where a wall is cut in bands, most of them inside its rails
FACE = 0.0095  # as far as a wall may stand out
WARM = np.array([1.0, 0.78, 0.48])
DAY = np.array([1.0, 0.94, 0.82])


# ---- light

def make(name):
    at = lambda *p: np.add(p, ORIGIN[name])
    lights = [dict(at=[at(x + dx, 2.42, z + dz) for dx in (-0.12, 0.12) for dz in (-0.12, 0.12)], color=WARM * 0.32) for x, z in LAMPS[name]]
    # What the floor throws back at the ceiling.
    half = {"living": (3, 2), "kitchen": (2, 2), "hall": (6, 1)}[name]
    lights.append(dict(at=[at(x, 0.9, z) for x in np.arange(-half[0], half[0] + 0.1, 2) for z in np.arange(-half[1], half[1] + 0.1, 2)], color=np.array([1.0, 0.95, 0.88]) * 0.30 * (half[0] + 1) * (half[1] + 1), normal=(0, 1, 0)))
    if name in WINDOW:
        spots = [(WINDOW[name] + x, y) for x in (-0.72, 0, 0.72) for y in (1.3, 1.95)]
        lights += [dict(at=[at(x, y, -2.45) for x, y in spots], color=DAY * 0.62, normal=(0, 0, -1)),  # the view is as bright as day
                   dict(at=[at(x, y, -2.9) for x, y in spots], color=DAY * 0.7, normal=(0, 0, 1))]
    else:
        lights.append(dict(at=[at(x, 2.0, -1.72) for x in (-1.28, 0.65)], color=WARM * 0.22))  # the lamps beside the mirror
    return shell.Room(name, mood=(1.02, 1.0, 0.97), lights=lights)


def wear(P, N):
    """A little dust above the floor, and paint that is not quite even."""
    x, y, z = P.T
    side = np.abs(N[:, 1]) < 0.5
    drift = 0.022 * np.sin(1.7 * x + 1.1 * y) * np.sin(1.3 * z - 1.9 * y + 0.7)
    return np.clip(1 - 0.10 * np.exp(-np.maximum(y, 0) / 0.12) * side + drift, 0.4, 1.1)[:, None]


# ---- walls

class Tile(shell.Surface):
    """A part of a wall. All parts of a wall share one chart, so no seam shows in the light."""

    def build(self, wear):
        parts = super().build(wear)
        for q in parts:
            q["chart"] = self.whole
        return parts


class Wall:
    """One wall cut in tiles, so that the lines of a door or a picture do not run on through all of it."""

    def __init__(self, p, s, cuts=()):
        """cuts: where to divide it from side to side, in plain plaster."""
        self.piece, self.s, self.box, self.normal = p, s, s.box, s.normal
        a, b, c, d = s.box
        v = [b, *[h for h in BANDS if b < h < d], d]
        u = [a, *sorted({round(q, 4) for q in cuts if a + 0.02 < q < c - 0.02}), c]
        self.tiles = []
        for lo, hi in zip(v, v[1:]):
            for l, r in zip(u, u[1:]) if lo < BANDS[-1] else [(a, c)]:
                mask = shell.clip(s.mask, [(l, lo, r, hi)])
                if mask:
                    self.tiles.append(Tile(s.axis, s.sign, s.at, mask, s.kind))
                    self.tiles[-1].whole = self
        k = next(i for i, q in enumerate(p.surfaces) if q is s)
        p.surfaces[k:k + 1] = self.tiles
        # Ends that stand free, seen from the side: the step of the hall's north wall.
        self.free = [p.name == "walls-hall" and s.name == "-z" and abs(e + 2) < 1e-3 and s.at < 1.96 for e in (a, c)]

    def sample(self, u, v):
        """As a chart: see shell.Surface."""
        P, ok = self.s.point(u, v, 0.0), np.zeros(len(u), bool)
        for t in self.tiles:
            q, on = t.sample(u, v)
            on &= shell.inside([tuple(np.add(t.box, (-1e-6, -1e-6, 1e-6, 1e-6)))], u, v)
            P[on], ok = q[on], ok | on
        return P, ok

    def paint(self, rect, key, tint=None, h=0.0, bevel=0.004, grain="u", **more):
        for t in self.tiles:
            if rect is None or shell.overlap(rect, t.box):
                t.paint(rect, key, tint, h, bevel, grain, **{"cell": 3, **more})

    def band(self, y0, y1, key, tint, h, bevel=0.004):
        """A rail along the whole wall. In a corner it runs into the next wall."""
        a, _, c, _ = self.box
        self.paint((a - (0 if self.free[0] else 1), y0, c + (0 if self.free[1] else 1), y1), key, tint, h, bevel)

    def spot(self, u, v, h):
        P = np.zeros(3)
        P[self.s.u_axis], P[self.s.v_axis], P[self.s.axis] = u, v, self.s.at + self.s.sign * h
        return P

    def plate(self, rect, key, tint, h, uv=None):
        """The front of something flat that lies on the wall."""
        u0, v0, u1, v1 = rect
        q = [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]
        self.piece.extra.add(key, [self.spot(u, v, h) for u, v in q], [[0, 1, 2, 3]], q if uv is None else uv, self.s.normal, tint, self.s.normal, shift=uv is None)

    def poly(self, points, key, tint, h):
        self.piece.extra.add(key, [self.spot(u, v, h) for u, v in points], [[0, i, i + 1] for i in range(1, len(points) - 1)], points, self.s.normal, tint, self.s.normal)

    def turned(self, u, v, profile, key, tint, sides=22, h=0.0):
        """A round thing on the wall: [(how far out, radius), ...]."""
        axis, sign = self.s.axis, self.s.sign
        # The lathe rises along its axis; a wall that faces the other way mirrors it.
        with self.piece.extra.at(self.spot(u, v, h), yaw=PI if sign < 0 else 0.0):
            self.piece.extra.lathe(key, (0, 0, 0), profile, sides, axis, tint)

    def disc(self, u, v, r, key, tint, h, sides=28):
        a = np.arange(sides) * 2 * PI / sides
        self.poly([(u + r * math.cos(t), v + r * math.sin(t)) for t in a], key, tint, h)


def panelled(w, doors, holes):
    """Skirting, teal panels between oak strips, chair rail, plaster and cornice; then the ways through."""
    a, _, c, _ = w.box
    w.paint(None, "plaster", PLASTER)
    w.band(0, 0.196, "walnut", WALNUT, 0.006)
    ends = [a] + [q for o in sorted(doors) for q in (o[0] - 0.13, o[2] + 0.13)] + [c]
    for p, q in zip(ends[::2], ends[1::2]):
        if q - p < 0.1:
            continue
        w.paint((p, 0.192, q, 0.787), "paint", SEA, -0.009)
        n = max(1, round((q - p) / 0.58))
        for i in range(1, n):
            u = p + (q - p) * i / n
            w.paint((u - 0.0135, 0.192, u + 0.0135, 0.787), "oak", OAK, 0.0, 0.003, "v", shift=(0.31 * i, 0.17 * i))
    w.band(-1, 0.156, "walnut", WALNUT, 0.0075)
    w.band(0.156, 0.196, "oak", OAK, FACE)
    w.band(0.783, 0.856, "paint", CREAM, FACE)
    w.band(0.856, 0.880, "brass", BRASS, 0.005, 0.003)
    w.band(2.441, 2.560, "paint", CREAM, 0.005)
    w.band(2.560, 9, "oak", OAK, FACE)
    # Edges of different parts share their lines where they can: every line costs triangles.
    for o in doors:
        x0, _, x1, top = o
        w.paint((x0 - 0.13, -1, x1 + 0.13, top + 0.144), "paint", CREAM, 0.0065, grain="v")
        w.paint((x0 - 0.185, top + 0.140, x1 + 0.185, top + 0.184), "oak", OAK, FACE)
        w.paint((x0 - 0.056, top + 0.028, x1 + 0.056, top + 0.056), "oak", OAK, FACE)
        for s, e in ((-1, x0), (1, x1)):
            k = lambda lo, hi, s=s, e=e: sorted((e + s * lo, e + s * hi))
            u = k(0.028, 0.056)
            w.paint((u[0], 0.254, u[1], top + 0.052), "oak", OAK, FACE, grain="v")
            u = k(0, 0.134)
            w.paint((u[0], -1, u[1], 0.258), "walnut", WALNUT, FACE, grain="v")
        # The frame turns back to the wall at the opening, where the reveal begins.
        w.paint((x0 - 0.004, -1, x1 + 0.004, top + 0.004), "paint", CREAM, 0, grain="v")
        w.paint((x0 - 0.004, -1, x1 + 0.004, 0.258), "walnut", WALNUT, None, grain="v")
    for o in holes:
        w.paint((o[0] - 0.05, -1, o[2] + 0.05, o[3] + 0.05), "paint", HOLE, FACE)
        w.paint((o[0] - 0.004, -1, o[2] + 0.004, o[3] + 0.004), "paint", HOLE, 0)


def reveals(p):
    """The thickness of the wall in its ways."""
    for s in p.of("reveal", "head"):
        mouse = s.box[3] < 0.5 if s.kind == "reveal" else s.at < 0.5
        if s.kind == "reveal" and s.box[3] > 2.3:  # the step in the hall's north wall
            s.paint(None, "plaster", PLASTER)
            for y0, y1, key, tint in ((-1, 0.156, "walnut", WALNUT), (0.156, 0.196, "oak", OAK), (0.196, 0.783, "paint", SEA), (0.783, 0.856, "paint", CREAM),
                                      (0.856, 0.880, "brass", BRASS), (2.441, 2.560, "paint", CREAM), (2.560, 9, "oak", OAK)):
                s.paint((-9, y0, 9, y1), key, tint)
            continue
        s.paint(None, "paint", HOLE if mouse else CREAM, grain="v" if s.kind == "reveal" else "u")
        if s.kind == "reveal" and not mouse:
            s.paint((-9, -9, 9, 0.258), "walnut", WALNUT, grain="v")


def ceiling(p, name):
    for s in p.of("ceiling"):
        s.paint(None, "plaster", MILK, -0.022, cell=3)
        s.rim(0.135, "paint", CREAM, -0.006, 0.006)
        s.rim(0.075, "paint", MILK, 0.0085, 0.006)
        for q in s.regions:
            q["cell"] = 3
    for x, z in LAMPS[name]:
        # A flush lamp: walnut, cream and brass rings around opal glass.
        with p.extra.at((x, 2.622, z), pitch=PI):
            turn = lambda key, tint, *rows: p.extra.lathe(key, (0, 0, 0), rows, 32, 1, tint)
            turn("walnut", WALNUT, (0, 0.327), (0.016, 0.324), (0.018, 0.308))
            turn("paint", CREAM, (0.014, 0.310), (0.020, 0.262), (0.022, 0.247))
            turn("brass", BRASS, (0.016, 0.250), (0.026, 0.243), (0.026, 0.224))
            turn("paint", MILK, (0.018, 0.226), (0.024, 0.205), (0.029, 0.13), (0.031, 0))


def window(w, x):
    """The flat's window: a paper town behind white bars, between coral curtains."""
    r = lambda a, b, c, d: (x + a, b, x + c, d)
    w.paint(r(-1.344, 0.900, 1.344, 2.390), "paint", MILK, 0.006, 0.005)
    for a, c in ((-0.98, -0.47), (-0.42, 0.42), (0.47, 0.98)):
        for b, d in ((0.98, 1.725), (1.767, 2.29)):
            w.paint(r(a, b, c, d), "paint", MILK, -0.080, 0.006)
            w.paint(r(a + 0.006, b + 0.006, c - 0.006, d - 0.006), "plaster", SKY, None)
    for i in range(11):
        h, u = 0.14 + 0.095 * ((i * 7) % 4), x - 1.11 + i * 0.224
        w.plate((u - 0.1055, 0.95, u + 0.1055, 0.99 + h), "plaster", SEA if i % 2 else SLATE, -0.073)
        for j in (0, 1):
            v = u - 0.055 + j * 0.087
            w.plate((v - 0.024, 0.99 + h - 0.1085, v + 0.024, 0.99 + h - 0.0475), "paint", CREAM, -0.070)
    w.disc(x + 0.63, 1.935, 0.187, "plaster", GOLD, -0.076)
    w.paint(r(-1.475, 0.8775, 1.475, 0.9465), "oak", OAK, FACE)
    for s in (-1, 1):
        # Five folds to a curtain, from the sill to the pole, in front of a recess of the same colour.
        a, c = sorted((x + s * 0.955, x + s * 1.485))
        w.paint((a, 0.9465, c, 2.40), "paint", CORAL, -0.020, 0.001)
        u = np.linspace(a, c, 31)
        t = PI * ((u - a) / (c - a) * 5 - 0.5)
        h = 0.0095 - 0.026 * np.abs(np.sin(t)) ** 1.5
        dh = np.gradient(h, u)
        P = [[w.spot(q, y, k) for q, k in zip(u, h)] for y in (0.94, 2.39)]
        n = [[-d, 0, 1] for d in dh]  # the window wall faces +z
        w.piece.extra.grid("paint", P, w.s.normal, np.stack(np.broadcast_arrays(np.array([[0.94], [2.39]]), u[None]), -1), CORAL, [n, n])
    w.paint(r(-1.576, 2.380, 1.576, 2.425), "brass", BRASS, FACE, 0.006)


def landscape(w, u):
    """A green hill under a yellow sun."""
    r = lambda half, v0, v1: (u - half, v0, u + half, v1)
    w.paint(r(0.4325, 1.105, 2.035), "walnut", WALNUT, FACE, 0.005, "v")
    w.paint(r(0.3865, 1.1545, 1.9855), "paint", CREAM, 0.002, 0.004)
    w.paint(r(0.3235, 1.2145, 1.9255), "plaster", SKY, -0.010, 0.004)
    w.paint(r(0.3195, 1.2185, 1.4985), "plaster", LEAF, None)
    w.paint(r(0.3195, 1.2185, 1.3655), "plaster", SEA, None)
    w.disc(u + 0.11, 1.717, 0.112, "plaster", GOLD, -0.0075, 20)


def harbour(w, u, s):
    """One of the pair above the television: a stepped sail on dark water."""
    r = lambda half, v0, v1: (u - half, v0, u + half, v1)
    w.paint(r(0.459, 1.366, 2.246), "walnut", WALNUT, FACE, 0.005, "v")
    w.paint(r(0.416, 1.411, 2.201), "paint", CREAM, 0.002, 0.004)
    w.paint(r(0.370, 1.462, 2.150), "plaster", SKY, -0.012, 0.004)
    w.paint(r(0.366, 1.466, 1.630), "plaster", SEA, None)
    w.paint(r(0.366, 1.466, 1.557), "plaster", SLATE, None)
    w.disc(u + s * 0.17, 1.935, 0.104, "plaster", GOLD if s == 1 else CORAL, -0.0095, 20)
    for i in range(5):
        c, half, y = u - s * 0.023 * i, 0.1405 - 0.023 * i, 1.697 + 0.052 * i
        w.plate((c - half, y - 0.026, c + half, y + 0.026), "paint", MILK, -0.0070)
    w.plate((u - 0.1885, 1.615, u + 0.1885, 1.667), "paint", CORAL, -0.0045)


def clock(w, u, v=1.76):
    w.turned(u, v, [(0, 0.325), (0.0095, 0.318), (0.0095, 0.292), (0.004, 0.287)], "walnut", WALNUT, 40)
    w.turned(u, v, [(0.003, 0.290), (0.0075, 0.284), (0.0075, 0.272), (0.004, 0.268)], "brass", BRASS, 40)
    w.disc(u, v, 0.270, "paint", CREAM, 0.0045, 40)
    # u runs to the right of someone who looks at a wall that faces north.
    turn = lambda angle, r0, r1, half, h: w.poly([(u + side * math.cos(angle) + r * math.sin(angle), v - side * math.sin(angle) + r * math.cos(angle))
                                                  for side, r in ((-half, r0), (half, r0), (half, r1), (-half, r1))], "paint", INK, h)
    for i in range(12):
        turn(-i * PI / 6, 0.198, 0.246, 0.007 if i % 3 else 0.011, 0.0060)
    turn(0.86, -0.03, 0.115, 0.0115, 0.0075)
    turn(-0.76, -0.035, 0.195, 0.0075, 0.0088)
    w.disc(u, v, 0.017, "brass", BRASS, 0.0095, 12)


def entrance(w, u):
    """The front door of the flat, shut for good: navy leaf, teal panels, a brass mail slot."""
    r = lambda c, half, v0, v1: (u + c - half, v0, u + c + half, v1)
    w.paint(r(0, 0.7925, -1, 2.274), "walnut", WALNUT, FACE, 0.005, "v")
    w.paint(r(0, 0.68, 0.012, 2.158), "walnut", WALNUT, -0.042, 0.010, "v")
    w.paint(r(0, 0.67, 0.022, 2.148), "paint", NAVY, None, grain="v")
    for s in (-1, 1):
        for y in (0.498, 1.58):
            w.paint(r(s * 0.315, 0.2555, y - 0.395, y + 0.395), "paint", SEA, -0.026, 0.008)
            w.paint(r(s * 0.315, 0.2235, y - 0.36, y + 0.36), "paint", NAVY, -0.036, 0.008, "v")
    # The slot lies on the rail between the panels and laps over them.
    m = w.piece.extra
    box = lambda c, v, size, h, key, tint, bevel: m.box(key, w.spot(u + c, v, h - size[2] / 2), size, bevel, 0, tint, "+z")
    box(0, 0.94, (0.497, 0.105, 0.030), -0.012, "brass", BRASS, 0.008)
    w.plate((u - 0.205, 0.920, u + 0.205, 0.960), "paint", INK, -0.0112)
    # u and x are the same here; the handle sits on the side of the shoe rack's neighbour, as in the flat.
    w.turned(u + 0.565, 1.06, [(0, 0.044), (0.005, 0.041), (0.007, 0.022), (0.017, 0.019), (0.022, 0.034), (0.032, 0.041), (0.042, 0.034), (0.048, 0.016), (0.050, 0)], "brass", BRASS, 14, -0.042)
    w.turned(u, 1.645, [(0, 0.036), (0.008, 0.033), (0.010, 0.020)], "brass", BRASS, 14, -0.042)
    w.disc(u, 1.645, 0.022, "paint", INK, -0.0345, 14)


def mirror(w):
    """The round mirror of the hall between two half-moon lamps."""
    u, v = -0.32, 1.58
    w.turned(u, v, [(0, 0.509), (0.0065, 0.503), (0.0065, 0.480)], "walnut", WALNUT, 36)
    w.turned(u, v, [(0.004, 0.483), (0.0095, 0.474), (0.0095, 0.458), (0.005, 0.450)], "brass", BRASS, 36)
    w.disc(u, v, 0.454, "enamel", SKY, 0.0055, 36)
    for c, h in ((-0.22, 0.48), (-0.122, 0.38)):  # the glint
        s, half = math.sin(0.52), 0.0195
        k = math.cos(0.52)
        w.poly([(u + c + a * k + b * s, v + 0.037 - a * s + b * k) for a, b in ((-half, -h / 2), (half, -h / 2), (half, h / 2), (-half, h / 2))], "paint", MILK, 0.0068)
    for x in (-1.28, 0.65):
        w.turned(x, 2.1, [(0, 0.158), (0.004, 0.153), (0.004, 0.134)], "walnut", WALNUT, 20)
        w.turned(x, 2.1, [(0.002, 0.137), (0.0065, 0.131), (0.0065, 0.114)], "brass", BRASS, 20)
        w.turned(x, 2.1, [(0.004, 0.117), (0.0085, 0.100), (0.0095, 0.05), (0.0095, 0)], "paint", MILK, 20)
        w.plate((x - 0.1145, 2.013, x + 0.1145, 2.039), "brass", BRASS, 0.0105)


def splash(w):
    """Glazed tiles between counter and cabinets, set back to make room for a rail with pans."""
    back = -0.036
    w.paint((-3.0, 0.90, 1.0, 1.50), "paint", CREAM, back, 0.004)
    size = 0.375 / 0.2  # five tiles to a metre here
    q = (-2.996, 0.904, 0.996, 1.496)
    w.plate(q, "tile", None, back + 0.0015, [(u * size, (v - 0.9) * size) for u, v in ((q[0], q[1]), (q[2], q[1]), (q[2], q[3]), (q[0], q[3]))])
    m = w.piece.extra
    ends = [w.spot(z, 1.372, 0.0) for z in (-2.385, -1.055)]
    m.tube("brass", ends, 0.008, 10, w.s.normal, BRASS, caps=True)
    for z in (-2.33, -1.11):
        m.tube("brass", [w.spot(z, 1.372, back), w.spot(z, 1.372, 0.0)], 0.007, 8, (0, 1, 0), BRASS)
    for i in range(4):
        z = -2.08 + 0.246 * i
        m.box("walnut", w.spot(z, 1.29, -0.008), (0.014, 0.19, 0.024), 0.005, 1, WALNUT)
        w.turned(z, 1.132, [(0, 0.070), (0.004, 0.078), (0.028, 0.082), (0.030, 0.079), (0.026, 0.074), (0.010, 0.068), (0.008, 0)], "brass", CLAY if i % 2 else BRASS, 16, back + 0.004)


def walls(name):
    def build(room):
        p = room.piece("house/walls-" + name)
        p.wear = wear
        for s in p.of("wall"):
            if s.box[1] > 2.5:  # the edge of the ceiling around the chimney
                s.paint(None, "brick")
                continue
            ways = [o for o in s.openings if o[1] < 0.02]
            doors, holes = [o for o in ways if o[3] > 1], [o for o in ways if o[3] < 1]
            things = [(o[0] - 0.2, o[2] + 0.2) for o in doors] + [(o[0] - 0.07, o[2] + 0.07) for o in holes]
            things += [(x - 0.46, x + 0.46) for x in PICTURES.get((name, s.name), ())]
            if s.name == "+z" and name in WINDOW:
                x = WINDOW[name]
                fold = [x + k * q for k in (-1, 1) for q in (0.955, 1.485)]
                things += [(x - 1.6, x + 1.6), (fold[0], fold[1]), (fold[2], fold[3])]
            if name == "hall" and s.at > 1.99:
                things.append((-4.7, -3.06))
            if name == "living":
                things.append((-3.485, 9) if s.name == "-z" else (2.475, 9))
            w = Wall(p, s, [q for t in things for q in t])
            panelled(w, doors, holes)
            if s.name == "+z" and name in WINDOW:
                window(w, WINDOW[name])
                if name == "living":
                    clock(w, 2.4)
            if name == "living" and s.name in ("+x", "-z"):  # behind the chimney breast, where mice climb
                w.paint((2.475, -1, 9, 9) if s.name == "+x" else (-9, -1, -3.485, 9), "brick")
            for i, x in enumerate(PICTURES.get((name, s.name), ())):
                if s.name == "+x":
                    harbour(w, x, 2 * i - 1)
                else:
                    landscape(w, x)
            if name == "kitchen" and s.name == "-x":
                splash(w)
            if name == "hall" and s.name == "+z":
                mirror(w)
            if name == "hall" and s.name == "-z" and s.at > 1.99:
                entrance(w, -3.88)
        reveals(p)
        ceiling(p, name)
        if os.environ.get("STATS"):
            n = lambda q: sum(len(x["F"]) for x in q.build(wear))
            print("STAT", name, "extra", p.extra.triangles(), {k: sum(len(x[4]) for x in v) for k, v in p.extra.parts.items()}, sorted([(n(q), q.kind, q.name, tuple(np.round(q.box, 2))) for q in p.surfaces], reverse=True)[:12])
        return p
    return build


# ---- floors

class Rug(shell.Surface):
    """A rug from the flat: its pattern fits its size, with a fringe at both ends. Flat enough to walk over."""

    def __init__(self, x, z, w, d, fringe=(-1, 1), turned=False):
        self.size, self.mid, self.fringe, self.turned = (w, d), (x, z), fringe, turned
        lo = [x - w / 2, z - d / 2, x + w / 2, z + d / 2]
        k = 1 if turned else 0
        for s in fringe:
            lo[k + (2 if s > 0 else 0)] += s * 0.067
        super().__init__(1, 1, 0.004, [tuple(lo)], "rug")
        self.regions = [None]

    def sample(self, u, v):
        return self.point(u, v, 0.0), np.ones(np.shape(u), bool)

    def _quads(self, parts, key, tint, P, uv, F, wear):
        P, uv, F = np.array(P, float), np.array(uv, float), np.array(F)
        a = P[F]
        flip = np.cross(a[:, 2] - a[:, 0], a[:, 3] - a[:, 1])[:, 1] < 0
        F[flip] = F[flip][:, ::-1]
        N = np.tile([0.0, 1.0, 0.0], (len(P), 1))
        col = np.broadcast_to(shell.factor(key, tint), P.shape) * wear(P, N)
        parts.append(dict(key=key, P=P, N=N, uv=uv, col=np.clip(col, 0, 1), F=np.concatenate([F[:, [0, 1, 2]], F[:, [0, 2, 3]]]), chart=self, uv1=P[:, [0, 2]]))

    def build(self, wear):
        parts, (w, d), (x, z) = [], self.size, self.mid
        e = 0.006  # the edge rolls down to the floor
        c = [(-1, -1), (1, -1), (1, 1), (-1, 1)]
        flat = [(a * (w / 2 - e), b * (d / 2 - e)) for a, b in c] + [(a * w / 2, b * d / 2) for a, b in c]
        U, V = MATERIALS["rug"]["size"]
        uv = [((b / d + 0.5) * U, (0.5 - a / w) * V) if self.turned else ((a / w + 0.5) * U, (b / d + 0.5) * V) for a, b in flat]
        self._quads(parts, "rug", None, [(x + a, 0.004 if i < 4 else 0.0005, z + b) for i, (a, b) in enumerate(flat)], uv,
                    [[0, 1, 2, 3], [4, 5, 1, 0], [5, 6, 2, 1], [6, 7, 3, 2], [7, 4, 0, 3]], wear)
        P, F = [], []
        long, wide = (d, w) if self.turned else (w, d)
        for s in self.fringe:
            for i in range(32):
                m, h = wide * ((i + 0.5) / 32 - 0.5), wide / 106
                for a, b in ((0, -h), (0.067, -h), (0.067, h), (0, h)):
                    along, across = s * (long / 2 + a), m + b
                    P.append((x + (across if self.turned else along), 0.0025, z + (along if self.turned else across)))
                F.append(np.arange(4) + len(P) - 4)
        if F:
            self._quads(parts, "paint", CREAM, P, [(p[0], p[2]) for p in P], F, wear)
        return parts


def boards(width, rows, first=0):
    """The flat's boards, a third of a metre wide, with staggered joints. Rows go on from the living room into the hall."""
    out = []
    for i in range(first, first + rows):
        x, z = 0.0, (i - first) / 3
        while x < width - 1e-6:
            n = min(width - x, 1 + i % 3 if x == 0 else 3)
            out.append((x - width / 2, z - rows / 6, x + n - width / 2, z + 1 / 3 - rows / 6))
            x += n
    return out


RUGS = {
    "living": [dict(x=-0.69, z=-0.75, w=4.2, d=2.92)],
    "kitchen": [dict(x=1.69, z=0.22, w=0.72, d=1.68, turned=True)],
    "hall": [dict(x=-0.1 + 2.65 * (i - 1.5), z=-0.12, w=2.65, d=1.47, fringe=((-1,) if i == 0 else (1,) if i == 3 else ())) for i in range(4)],
}


def floor(name):
    def build(room):
        p = room.piece("house/floor-" + name)
        for s in p.of("floor"):
            if name == "kitchen":
                s.paint(None, "tile")
            else:
                tints = [0xCE9053, 0xC68A4E, 0xD5985B, 0xC98C50]
                s.tiles(s.mask, boards(8, 18) if name == "living" else boards(14, 12, 18), "oak", tints, depth=0.004, bevel=0.007, seed=3, joint=(0.16, 0.10, 0.06), grime=0.45)
        p.surfaces += [Rug(**r) for r in RUGS[name]]
        return p
    return build


def chimney(room):
    """The breast in the corner: the brick of the house, with a light board over the way for mice."""
    p = room.piece("house/chimney-living")
    for s in p.surfaces:
        s.paint(None, "brick")
        if s.kind == "floor":
            continue
        if s.kind in ("wall", "reveal") and s.box[3] > 2.5:
            a, b, c, _ = s.box
            s.paint((a - 1, 2.441, c + 1, 2.560), "paint", CREAM, 0.004, 0.004)
            s.paint((a - 1, 2.560, c + 1, 9), "oak", OAK, 0.0085, 0.004)
            if b > 0.4:
                s.paint((a - 1, b - 1, c + 1, b + 0.075), "oak", HOLE, 0.0085, 0.004)
            elif s.kind == "wall":
                s.paint((a - 1, -1, c + 1, 0.156), "walnut", WALNUT, 0.0085, 0.004)
        elif s.kind == "head":
            s.paint(None, "oak", HOLE)
    return p


PIECES = {f"{kind}-{room}": build(room) for room in ORIGIN for kind, build in (("floor", floor), ("walls", walls))} | {"chimney-living": chimney}

if __name__ == "__main__":
    asked = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    for name in asked or PIECES:
        room = make(name.split("-")[1])
        room.export(PIECES[name](room), **({"size": 512, "density": 40} if name.startswith("chimney") else {}))
