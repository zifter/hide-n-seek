"""The shell of the stair hall (assets/HOUSE.md): panelling, warm stripes and a window like a setting sun.

    blender -b --factory-startup --python-exit-code 1 -P assets/blender/stair_hall_room.py -- [floor-stairs ...]
"""
import math
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import shell  # noqa: E402
from kit import linear, unit  # noqa: E402

PI = math.pi
ORIGIN = np.array([9.5, 0, 12.5])
UP = 2.88  # the gallery
WOOD, FIELD, DEEP, TREAD = 0x74452B, 0x88543A, 0x4E2C1B, 0x9A6236
STRIPES = 0xE6AB82, 0xEDBD96
CREAM, CREAM_LOW = 0xF3E6CE, 0xE2CFAF
RUNNER, BORDER = 0xB4412F, 0xE9C887
HIGH = 0.92  # panelling
GLASS = (-1.5, 3.50, 1.5, 5.05)  # the window in the wall over the stairs
SUNSET = linear(0xFFB265)


def rgb(h, k=1.0):
    return tuple(linear(h) * k)


# ---- free pieces

def prism(m, key, poly, h0, h1, tint, axis=2, at=0.0, sign=1, along=None):
    """A flat piece on a wall: a convex outline (u, v), its back at h0 and its face at h1 in front of `at`."""
    q = np.asarray(poly, float)
    u_axis, v_axis = {0: (2, 1), 2: (0, 1)}[axis]
    out = np.zeros(3)
    out[axis] = sign

    def p(uv, h):
        P = np.zeros((len(uv), 3))
        P[:, u_axis], P[:, v_axis], P[:, axis] = uv[:, 0], uv[:, 1], at + sign * h
        return P

    way = unit(np.asarray(along if along is not None else (1, 0), float))
    tex = lambda uv: np.stack([uv @ way, uv @ np.array([-way[1], way[0]])], -1)
    n = len(q)
    m.add(key, p(q, h1), [(0, i, i + 1) for i in range(1, n - 1)], tex(q), out, tint, out, shift=False)
    if h1 - h0 < 1e-6:
        return
    mid = q.mean(0)
    for i in range(n):
        e = q[[i, (i + 1) % n]]
        d = np.zeros(3)
        side = np.array([e[1, 1] - e[0, 1], e[0, 0] - e[1, 0]])
        side = side * (1 if side @ (e.mean(0) - mid) > 0 else -1)
        d[u_axis], d[v_axis] = unit(side)
        t = tex(e)
        m.add(key, np.concatenate([p(e, h0), p(e, h1)]), [(0, 1, 3, 2)], np.concatenate([t, t + [0, h1 - h0]]), d, tint, d, shift=False)


def nose(x):
    """The line over the front edges of the steps."""
    X, Y = [-3.2], [0.0]
    for x0, x1, top in steps():
        X.append(x0)
        Y.append(top)
    return float(np.interp(x, X, Y))


def steps():
    """(x0, x1, top) of each step in the frame of the room."""
    out, x = [], -3.0
    for i in range(24):
        w = 0.5 if i % 5 == 4 and i < 20 else 0.2
        out.append((x, x + w, 0.12 * (i + 1)))
        x = round(x + w, 3)
    return out


# ---- the room

def make():
    at = lambda *p: np.array(p) + ORIGIN
    u0, v0, u1, v1 = GLASS
    xs, ys = np.linspace(u0 + 0.35, u1 - 0.35, 4), (v0 + 0.35, v1 - 0.35)
    lights = [
        # Evening light through the glass, the glow of the glass itself, a lamp under the gallery.
        dict(at=[at(x, y, 2.35) for x in xs for y in ys], color=SUNSET * 6.5, normal=(0, 0, -1)),
        dict(at=[at(x, y, 1.75) for x in xs for y in ys], color=SUNSET * 1.7, normal=(0, 0, 1)),
        dict(at=[at(0.9, 2.2, -1.9), at(-3.2, 2.2, -1.9), at(3.8, 2.2, 0.4)], color=SUNSET * 0.9),
    ]
    return shell.Room("stairs", mood=(1.04, 0.90, 0.80), lights=lights)


def wear(P, N):
    x, y, z = P.T
    side = np.abs(N[:, 1]) < 0.5
    foot = 0.16 * np.exp(-np.maximum(y, 0) / 0.18) * side
    drift = 0.035 * np.sin(1.7 * x + 1.1 * y) * np.sin(1.3 * z - 1.9 * y + 0.7)
    return np.clip(1 - foot + drift, 0.4, 1.1)[:, None]


def gaps(a, b, taken):
    """What is left of a..b between the taken stretches."""
    out = []
    for p, q in sorted(taken) + [(b, b)]:
        if p - a > 0.12:
            out.append((a, min(p, b)))
        a = max(a, q)
    return out


def panelling(s, a, b, foot, taken=()):
    """Skirting, sunk panels and a rail on a wall between u = a and b, standing on `foot`."""
    for p, q in gaps(a, b, taken):
        # Reach past the ends of the wall, where a side must not slope.
        x0, x1 = p - (1 if p <= s.box[0] + 1e-3 else 0), q + (1 if q >= s.box[2] - 1e-3 else 0)
        s.paint((x0, foot - 0.3, x1, foot + HIGH), "walnut", WOOD, 0.004, 0.004)
        n = max(1, round((q - p) / 0.75))
        w = (q - p) / n
        if w > 0.24:
            for i in range(n):
                s.paint((p + w * i + 0.065, foot + 0.20, p + w * (i + 1) - 0.065, foot + HIGH - 0.10), "walnut", FIELD, -0.012, 0.016, "v", (0.37 * i, 0.21 * i))
        s.paint((x0, foot - 0.3, x1, foot + 0.12), "walnut", DEEP, 0.0095, 0.006)
        s.paint((x0, foot + HIGH - 0.04, x1, foot + HIGH), "walnut", DEEP, 0.0095, 0.008)


def stripes(s):
    s.paint(None, "paint", STRIPES[0], cell=1.6)
    n = max(2, round((s.box[2] - s.box[0]) / 0.375))
    w = (s.box[2] - s.box[0]) / n
    for i in range(1, n, 2):
        s.paint((s.box[0] + w * i, -9, s.box[0] + w * (i + 1), 9), "paint", STRIPES[1], None, shift=(0.13 * i, 0))


def sunset(m, z):
    """A half sun and its rays in leaded glass, facing -z."""
    u0, v0, u1, v1 = GLASS
    c = np.array([(u0 + u1) / 2, v0])
    n = 14
    a = np.linspace(0, PI, n + 1)
    ray = np.stack([np.cos(a), np.sin(a)], -1)
    edge = np.array([min(((u1 - c[0]) / abs(r[0])) if abs(r[0]) > 1e-9 else 9, ((v1 - v0) / r[1]) if r[1] > 1e-9 else 9) for r in ray])
    glass = lambda poly, tint: prism(m, "enamel", poly, 0, 0, tint, 2, z, -1)
    warm = (0xFFD36A, 0xFFB347), (0xFF9A4A, 0xF77F4F), (0xE8687A, 0xC95C8E)
    r0, r1 = 0.42, 0.95
    for i in range(n):
        p, q = ray[i], ray[i + 1]
        glass([c, c + p * r0, c + q * r0], 0xFFF0B0)
        glass([c + p * r0, c + p * r1, c + q * r1, c + q * r0], warm[0][i % 2] if 2 < i < n - 3 else warm[1][i % 2])
        outer = [c + p * r1, c + p * edge[i]]
        for corner in ((u1, v1), (u0, v1)):
            k = math.atan2(corner[1] - c[1], corner[0] - c[0])
            if a[i] + 1e-6 < k < a[i + 1] - 1e-6:
                outer.append(np.array(corner))
        glass([*outer, c + q * edge[i + 1], c + q * r1], warm[1][i % 2] if 3 < i < n - 4 else warm[2][i % 2])
    # The lead between the panes.
    def bar(p, q, w=0.009):
        d = unit(q - p)
        side = np.array([-d[1], d[0]]) * w
        prism(m, "iron", [p - side, q - side, q + side, p + side], 0, 0.012, 0x4A3A34, 2, z, -1, d)
    for i in range(1, n):
        bar(c + ray[i] * r0, c + ray[i] * (edge[i] - 0.002))
    for r in (r0, r1):
        for i in range(n):
            bar(c + ray[i] * r, c + ray[i + 1] * r, 0.011)


def stair_panels(m, z):
    """The panelling that climbs with the stairs on the wall behind them."""
    X = [-3.2] + [x for x0, x1, top in steps() if abs(x1 - x0 - 0.5) < 1e-6 for x in (x0, x1)] + [2.8, 3.0]
    for a, b in zip(X[:-1], X[1:]):
        ya, yb = nose(a), nose(b)
        band = lambda lo, hi, u=a, v=b: [(u, np.interp(u, (a, b), (ya, yb)) + lo), (v, np.interp(v, (a, b), (ya, yb)) + lo), (v, np.interp(v, (a, b), (ya, yb)) + hi), (u, np.interp(u, (a, b), (ya, yb)) + hi)]
        way = (b - a, yb - ya)
        strip = lambda key, lo, hi, h0, h1, tint, u=a, v=b: prism(m, key, band(lo, hi, u, v), h0, h1, tint, 2, z, -1, way)
        if a < -3:
            prism(m, "walnut", [(a, 0), (b, 0), (b, yb + HIGH), (a, ya + HIGH)], 0, 0.004, WOOD, 2, z, -1, way)
        else:
            strip("walnut", -0.14, HIGH, 0, 0.004, WOOD)
            # Under the steps, over the way down to the cellar, plain boards.
            prism(m, "oak", [(a, 0), (b, 0), (b, yb - 0.14), (a, ya - 0.14)], 0, 0.004, 0x7D5535, 2, z, -1, (0, 1))
        strip("walnut", HIGH - 0.04, HIGH, 0.004, 0.0095, DEEP)
        strip("walnut", 0.06, 0.12, 0.004, 0.0085, DEEP)
        if b - a > 0.3:
            strip("walnut", 0.20, HIGH - 0.10, 0.004, 0.0085, DEEP, a + 0.065, b - 0.065)
            strip("walnut", 0.212, HIGH - 0.112, 0.0085, 0.0095, FIELD, a + 0.077, b - 0.077)


def split(p, s, heights):
    """Cut a wall into bands, so that the lines of the panels do not run on through the wallpaper."""
    v = [s.box[1], *[h for h in heights if s.box[1] + 0.01 < h < s.box[3] - 0.01], s.box[3]]
    bands = [shell.Surface(s.axis, s.sign, s.at, shell.clip(s.mask, [(-99, lo, 99, hi)]), s.kind) for lo, hi in zip(v, v[1:])]
    k = next(i for i, q in enumerate(p.surfaces) if q is s)
    p.surfaces[k:k + 1] = bands
    for h in v[1:-1]:  # wood behind the joint of two bands
        for r in shell.clip(s.mask, [(-99, h - 0.03, 99, h + 0.03)]):
            prism(p.extra, "walnut", [(r[0], r[1]), (r[2], r[1]), (r[2], r[3]), (r[0], r[3])], 0, 0, DEEP, s.axis, s.at - s.sign * 0.03, s.sign)
    return bands


def walls(room):
    p = room.piece("house/walls-stairs")
    p.wear = wear
    for whole in p.of("wall"):
        a, bottom, b, top = whole.box
        low, high, outer = bottom < 1, top > 5, whole.name == "-z"
        doors = [o for o in whole.openings if o[3] - o[1] > 1.5]
        cut = lambda foot: [(o[0] - 0.1, o[2] + 0.1) for o in doors if abs(o[1] - foot) < 0.1]
        for s in split(p, whole, [HIGH, GLASS[1] - 0.12, GLASS[3] + 0.12] if outer else [HIGH, UP, UP + HIGH]):
            here = lambda foot: s.box[1] < foot + HIGH - 0.1 and s.box[3] > foot + 0.1
            stripes(s)
            if outer:  # the wall over the stairs
                if bottom < 0:
                    s.paint((-9, -9, 9, 0), "stone", 0xA08F7C, None)
                if here(0):
                    panelling(s, a, -3.2, 0)
                    panelling(s, 3.0, b, 0)
                if here(UP):
                    panelling(s, 3.0, b, UP)
                u0, v0, u1, v1 = GLASS
                if s.box[1] < v0 < s.box[3]:
                    s.paint((u0 - 0.09, v0 - 0.09, u1 + 0.09, v1 + 0.09), "walnut", WOOD, 0.0095, 0.008)
                    s.paint((u0 - 0.02, v0 - 0.02, u1 + 0.02, v1 + 0.02), "brass", None, 0.0095, 0.002)
                    s.paint((u0, v0, u1, v1), "walnut", DEEP, -0.06, 0.002)
            else:
                if low and here(0):
                    panelling(s, a, b, 0, cut(0))
                if high and here(UP):
                    # Upstairs only where one walks: the +x wall is open to the hall in front of the gallery.
                    panelling(s, a, -1.0 if s.name == "+x" else b, UP, cut(UP))
            if s.box[3] > 5.37:
                s.paint((-9, 5.36, 9, 9), "walnut", WOOD, 0.0095, 0.01)
            for o in doors:
                if s.box[1] < o[3] + 0.1 and s.box[3] > o[1]:
                    s.frame(o, 0.1, "walnut", WOOD, 0.0095)
            for o in [] if outer else whole.holes():
                if s.box[1] < 0.5:
                    s.frame(o, 0.05, "paint", 0xF2CC8E, 0.0095)
        if outer:
            sunset(p.extra, whole.at + 0.055)
            stair_panels(p.extra, whole.at)
    for s in p.of("reveal", "head", "sill"):
        s.paint(None, "walnut", WOOD, grain="v" if s.kind == "reveal" else "u")
    for s in p.of("ceiling"):
        a, b, c, d = s.box
        s.paint(None, "walnut", WOOD, 0)
        nx, nz, w = 6, 3, 0.08
        for i in range(nx):
            for j in range(nz):
                x0, x1, z0, z1 = a + (c - a) * i / nx + w, a + (c - a) * (i + 1) / nx - w, b + (d - b) * j / nz + w, b + (d - b) * (j + 1) / nz - w
                s.paint((x0, z0, x1, z1), "paint", CREAM, -0.09, 0.025)
    return p


def floor(room):
    p = room.piece("house/floor-stairs")
    honey = [0xB0703C, 0xA3652F, 0xBD7D47, 0x98602F]
    for s in p.surfaces:
        if s.kind == "floor":
            # Basket weave: squares of four boards, turned by a quarter from one to the next.
            a, b, c, d = s.box
            q = 0.6
            nx, nz = round((c - a) / q), round((d - b) / q)
            w, h = (c - a) / nx, (d - b) / nz
            for turn in (0, 1):
                area = [(a + w * i, b + h * j, a + w * (i + 1), b + h * (j + 1)) for i in range(nx) for j in range(nz) if (i + j) % 2 == turn]
                boards = [r for o in area for r in ([(o[0], o[1] + h * k / 4, o[2], o[1] + h * (k + 1) / 4) for k in range(4)] if turn else [(o[0] + w * k / 4, o[1], o[0] + w * (k + 1) / 4, o[3]) for k in range(4)])]
                s.tiles(area, boards, "oak", honey, depth=0.003, bevel=0.004, grain="u" if turn else "v", seed=2 + turn, joint=(0.12, 0.09, 0.07), grime=0.7)
        elif s.kind == "sill":
            s.tiles(s.mask, shell.rows(s.box, 0.15, 1.7, jitter=0.5, seed=4), "oak", honey, depth=0.003, bevel=0.004, seed=5, joint=(0.12, 0.09, 0.07), grime=0.7)
        elif s.kind == "head":
            s.paint(None, "paint", CREAM_LOW)
            s.rim(0.12, "walnut", WOOD)
        elif s.box[1] > 1:
            # The edge of the gallery: a walnut board with a line of brass.
            s.paint(None, "walnut", WOOD)
            s.paint((-9, 2.70, 9, 2.725), "brass", None, 0.004, 0.003)
            s.paint((-9, 2.835, 9, UP), "walnut", DEEP, 0.009, 0.006)
        else:
            s.paint(None, "walnut", WOOD)
    return p


def stairs(room):
    p = room.piece("house/stairs-main")
    for s in p.surfaces:
        riser = s.kind in ("wall", "reveal") and s.name == "-x" and s.box[3] - s.box[1] < 0.2
        if s.kind == "floor" or riser:
            # A red runner with light borders over the wood.
            k = (lambda lo, hi: (s.box[0], lo, 9, hi)) if s.kind == "floor" else (lambda lo, hi: (lo, -9, hi, s.box[3]))  # flat at the edge of the step
            s.paint(None, "walnut" if s.kind == "floor" else "paint", TREAD if s.kind == "floor" else CREAM, grain="v" if s.kind == "floor" else "u", shift=(s.at * 3.1, s.at * 1.7))
            s.paint(k(-0.46, 0.46), "wool", BORDER, 0.005, 0.004)
            s.paint(k(-0.41, 0.41), "wool", RUNNER, None)
        elif s.name == "-z" and s.box[2] - s.box[0] > 1:
            s.paint(None, "walnut", WOOD)
            # Panels under the slope, and a rail along the steps.
            m, z = p.extra, s.at
            for i in range(7):
                a, b = -2.2 + i * 0.65 + 0.05, -2.2 + (i + 1) * 0.65 - 0.05
                if b > 1.62:
                    continue
                y = lambda x: nose(x) - 0.36
                if y(a) < 0.32:
                    continue
                way = (b - a, y(b) - y(a))
                prism(m, "walnut", [(a, 0.16), (b, 0.16), (b, y(b)), (a, y(a))], 0, 0.006, DEEP, 2, z, -1, (0, 1))
                prism(m, "walnut", [(a + 0.02, 0.18), (b - 0.02, 0.18), (b - 0.02, y(b) - 0.022), (a + 0.02, y(a) - 0.022)], 0.006, 0.0095, FIELD, 2, z, -1, (0, 1))
            # The mouse hole has a light oak frame like every way a mouse can use.
            for r in ((1.65, 0, 1.70, 0.47), (2.20, 0, 2.25, 0.47), (1.70, 0.42, 2.20, 0.47)):
                prism(m, "oak", [(r[0], r[1]), (r[2], r[1]), (r[2], r[3]), (r[0], r[3])], 0, 0.0095, 0xE0AE70, 2, z, -1, (0, 1) if r[3] - r[1] > 0.2 else (1, 0))
        else:
            s.paint(None, "walnut", DEEP if s.kind == "head" else WOOD)
    return p


def rail(room):
    """Balusters between two rails; mice slip under the lower one."""
    p = room.piece("house/rail-stairs")
    p.surfaces = []
    m = p.extra
    for a, b in ((-4.45, -0.5), (-0.08, 3.0)):
        spindles(m, (a, b), None, -1.025, a > -4)
    spindles(m, None, (-1.0, 1.1), 3.025, True)
    return p


def spindles(m, xs, zs, at, post):
    lo, hi = xs or zs
    n = round((hi - lo) / 0.125)
    mid, size = (lo + hi) / 2, hi - lo
    place = (lambda t: (t, 0, at)) if xs else (lambda t: (at, 0, t))
    long = lambda w, h: (size, h, w) if xs else (w, h, size)
    y = lambda q: np.array(place(mid)) + [0, q, 0]
    m.box("walnut", y(3.80), long(0.056, 0.06), 0.012, 0 if xs else 2, WOOD)
    m.box("walnut", y(3.32), long(0.046, 0.04), 0.006, 0 if xs else 2, WOOD)
    for i in range(1, n):
        t = lo + size * i / n
        prof = [(0, 0.011), (0.10, 0.019), (0.17, 0.011), (0.43, 0.012)]
        m.lathe("paint", np.array(place(t)) + [0, 3.34, 0], prof, 6, 1, CREAM, 80, grain_up=True)
    ends = [hi] if lo < -4 else [lo, hi]
    for t in ends:
        c = t + (0.0245 if t == lo else -0.0245)
        m.box("walnut", np.array(place(c)) + [0, 3.36, 0], (0.049, 0.96, 0.049), 0.005, 1, WOOD, "-y")


def cellar_shut(room):
    p = room.piece("house/cellar-shut")
    for s in p.surfaces:
        if s.kind == "wall":
            stripes(s)
            for o in s.openings:
                s.frame(o, 0.1, "walnut", WOOD, 0.0095)
        else:
            s.paint(None, "walnut", WOOD, grain="v" if s.kind == "reveal" else "u")
    return p


PIECES = {"floor-stairs": floor, "walls-stairs": walls, "stairs-main": stairs, "rail-stairs": rail, "cellar-shut": cellar_shut}

if __name__ == "__main__":
    asked = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    for name in asked or PIECES:
        room = make()
        room.export(PIECES[name](room), **({} if name.startswith(("walls", "floor")) else {"density": 40} if name in ("stairs-main", "rail-stairs") else {"size": 512, "density": 40}))
