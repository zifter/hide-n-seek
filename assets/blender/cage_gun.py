"""The cage for caught mice and the cat's net gun.

    blender -b --factory-startup --python-exit-code 1 -P assets/blender/cage_gun.py -- [mouse-cage netgun gun-net net-cover]

The cage is a birdcage with cat's ears, cushions and little flags. Origin on the floor in its middle, the door faces +z.
`door` stands at its hinge and opens outwards by a turn about y; `lock` is a brass fish that turns about its middle.
The gun is a wind-up toy that blows out a net: origin where the paw holds it, the net flies to +z. `net_1` and `net_2`
are the packed nets on its back. The flying net has its origin in the middle of its rim, the net over a mouse on the floor.
Everything is nooks/paint. Numbers the game needs too are in src/client/scene/cage-pose.ts and net-gun.ts.
"""
import math
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit  # noqa: E402
from gadgets import BLUE, BRASS, CORAL, CREAM, DEEP, INK, SUN, TEAL, flat  # noqa: E402
from life_shapes import oval, plate  # noqa: E402
from shell import prism  # noqa: E402

PI, TAU = math.pi, 2 * math.pi

# ---- the cage

WALL, FLOOR, RAIL, HALF = 0.45, 0.10, 0.77, math.radians(30)
DOOR_H = 0.62
HINGE = (WALL * math.sin(HALF), FLOOR, WALL * math.cos(HALF))
# On the post, so that the door passes it when it is upright.
LATCH = HALF + 0.035
LOCK = (-0.474 * math.sin(LATCH), 0.42, 0.474 * math.cos(LATCH))
# Six cushions in a ring, and a round shelf over them for three more: src/client/scene/cage-pose.ts.
RING, CUSHION, SHELF = 0.30, 0.045, 0.60


def around(r, y, a):
    """A place on a circle; 0 is the door, at +z."""
    return np.stack(np.broadcast_arrays(r * np.sin(a), y, r * np.cos(a)), -1).astype(float)


def hoop(m, r, y, h, w, tint, start=0.0, sweep=TAU, sides=40):
    """A flat wooden hoop round the cage."""
    closed = [(-h / 2, r), (-h / 2, r + w / 2), (h / 2, r + w / 2), (h / 2, r - w / 2), (-h / 2, r - w / 2), (-h / 2, r)]
    m.lathe("paint", (0, y, 0), closed, sides, 1, tint, 30, start, sweep)


def dome(t):
    """From the rail (0) up to the crown (1)."""
    a = t * math.radians(76)
    return WALL * np.cos(a), RAIL + 0.47 * np.sin(a)


def cage(low):
    m = kit.Mesh(low)
    ring = 28 if low else 40  # the low one has half
    o = (0, 0, 0)
    # The drum it stands on, the floor and a rug.
    m.lathe("paint", o, [(0, 0.482), (0.022, 0.485), (0.022, 0.498), (0.072, 0.498)], ring, 1, TEAL, 40)
    m.lathe("paint", o, [(0.072, 0.498), (0.094, 0.492), (FLOOR, 0.480), (FLOOR, 0.42)], ring, 1, CREAM, 50)
    m.lathe("paint", o, [(FLOOR, 0.42), (FLOOR, 0)], ring, 1, SUN)
    # Cushions, and the shelf on its post.
    for i in range(6):
        x, _, z = around(RING, 0, (i + 0.5) * TAU / 6)
        puff = [(0, 0.100), (CUSHION * 0.6, 0.112), (CUSHION, 0.090), (CUSHION, 0)] if low else [(0, 0.098), (0.022, 0.114), (0.038, 0.102), (CUSHION, 0.075), (CUSHION, 0)]
        m.lathe("paint", (x, FLOOR, z), puff, 10 if low else 16, 1, (CORAL, BLUE, TEAL)[i % 3], 70)
    m.lathe("paint", o, [(FLOOR, 0.060), (0.13, 0.034), (SHELF - 0.05, 0.034), (SHELF - 0.02, 0.10)], 10 if low else 14, 1, CREAM, 50)
    m.lathe("paint", o, [(SHELF - 0.028, 0), (SHELF - 0.028, 0.262), (SHELF - 0.012, 0.268), (SHELF - 0.004, 0.262), (SHELF, 0.235), (SHELF, 0)], 16 if low else 28, 1, CORAL, 40)
    # Bars. Every other one ends at the hoop in the dome.
    n = 22
    gap = (TAU - 2 * HALF) / n
    for i in range(n + 1):
        a = HALF + gap * i
        post = i in (0, n)
        t = np.linspace(0, 1 if i % 2 == 0 else 0.62, 3 if low and i % 2 == 0 else 2 if low else 7 if i % 2 == 0 else 5)
        q, y = dome(t)
        path = np.concatenate([around(WALL, FLOOR, a)[None], around(q, y, a)])
        m.tube("paint", path, 0.016 if post else 0.0085, 8 if post and not low else 5, around(1, 0, a), CORAL if post else CREAM)
    for k in range(1, 4):  # over the door
        a = -HALF + k * HALF / 2
        q, y = dome(np.linspace(0, 1 if k == 2 else 0.62, 2 if low else 6))
        m.tube("paint", around(q, y, a), 0.0085, 5, around(1, 0, a), CREAM)
    open_ = dict(start=HALF, sweep=TAU - 2 * HALF)
    if not low:
        hoop(m, WALL, FLOOR + 0.012, 0.024, 0.030, TEAL, sides=ring, **open_)
    hoop(m, WALL, RAIL, 0.044, 0.038, TEAL, sides=ring)
    q, y = dome(0.62)
    hoop(m, q, float(y), 0.022, 0.024, BRASS, sides=ring - 8)
    # The crown: a cap with a cat's ears.
    top = 1.205
    m.lathe("paint", (0, top, 0), [(0, 0), (0, 0.105)], 18 if low else 24, 1, CORAL)  # for those who look up
    m.lathe("paint", (0, top, 0), [(0, 0.105), (0, 0.142), (0.022, 0.147), (0.036, 0.136)], 18 if low else 24, 1, BRASS, 40)
    m.lathe("paint", (0, top + 0.034, 0), [(0, 0.136), (0.042, 0.126), (0.078, 0.092), (0.098, 0.046), (0.102, 0)], 18 if low else 24, 1, TEAL, 60)
    for s in (-1, 1):
        with m.at((s * 0.083, top + 0.066, 0), roll=-s * 0.22):
            ear = np.array([(-0.080, 0), (0.080, 0), (s * 0.026, 0.165)])
            prism(m, "paint", ear, -0.022, 0.022, TEAL)
            for turn in (0, PI):
                with m.at(yaw=turn):
                    q = ear * (1 if turn == 0 else -1, 1)
                    if turn:
                        plate(m, "paint", q, 0.022, TEAL)
                    plate(m, "paint", (q - q.mean(0)) * 0.55 + q.mean(0) - (0, 0.008), 0.0245, CORAL)
    # Little flags under the rail.
    k = 11
    for i in range(0, k):
        a = HALF + (i + 0.5) * (TAU - 2 * HALF) / k
        for face in (0, PI):
            with m.at(tuple(around(WALL + 0.021, RAIL - 0.021, a)), yaw=a + face):
                plate(m, "paint", [(-0.046, 0), (0.046, 0), (0, -0.080)], 0.0010, (SUN, CORAL, BLUE)[i % 3])
    return m


def fish(m, tint, thick):
    """Lies along x, its nose at -x."""
    body = [(0.062 * math.cos(t), 0.031 * math.sin(t)) for t in np.linspace(0, TAU, 9 if m.low else 16, endpoint=False)]
    prism(m, "paint", body, -thick, thick, tint)
    tail = [(0.050, 0), (0.102, 0.038), (0.102, -0.038)]
    prism(m, "paint", tail, -thick * 0.8, thick * 0.8, tint)
    with m.at(yaw=PI):  # seen through the cage
        plate(m, "paint", [(-x, y) for x, y in body], thick, tint)
        plate(m, "paint", [(-x, y) for x, y in tail], thick * 0.8, tint)
    plate(m, "paint", oval(-0.034, 0.009, 0.0075, n=6 if m.low else 10), thick + 0.0008, INK)
    if not m.low:
        for x in (-0.010, 0.022):
            plate(m, "paint", [(x - 0.003, -0.022), (x + 0.003, -0.022), (x + 0.010, 0), (x + 0.003, 0.022), (x - 0.003, 0.022), (x + 0.004, 0)], thick + 0.0008, CORAL)


def door(low):
    """Modelled round its hinge: it follows the wall of the cage to -x."""
    m = kit.Mesh(low)
    edge = HALF - 0.078  # clear of the posts
    top, foot = DOOR_H - 0.015, 0.016
    with m.at((-HINGE[0], 0, -HINGE[2])):
        for s in (-1, 1):
            m.tube("paint", around(WALL, np.array([foot, top]), s * edge), 0.0135, 8, around(1, 0, s * edge), CORAL, caps=not low)
        a = np.linspace(-edge, edge, 5 if low else 9)
        for y, r in ((foot + 0.010, 0.0125), (top - 0.010, 0.0135)):
            m.tube("paint", around(WALL, y, a), r, 6, around(1, 0, a), CORAL)
        for k in range(1, 4):
            b = -edge + k * 2 * edge / 4
            m.tube("paint", around(WALL, np.array([foot, top]), b), 0.0085, 5, around(1, 0, b), CREAM)
        for y in (0.12, 0.50):  # hinges
            m.lathe("paint", tuple(around(WALL + 0.004, y, edge + 0.039)), [(-0.028, 0), (-0.028, 0.020), (0.028, 0.020), (0.028, 0)], 10, 1, BRASS)
        # A sign with a mouse's round ears, on both sides.
        for face in (0, PI):
            with m.at((0, 0.44, WALL), yaw=face):
                n = 7 if low else 16
                for s in (-1, 1):
                    plate(m, "paint", oval(s * 0.044, 0.044, 0.031, n=n), 0.0145, TEAL)
                    plate(m, "paint", oval(s * 0.044, 0.044, 0.017, n=n), 0.0155, CORAL)
                plate(m, "paint", oval(0, 0, 0.060, 0.054, n=n), 0.0168, SUN)
                for s in (-1, 1):
                    plate(m, "paint", oval(s * 0.020, 0.009, 0.0075, n=6), 0.0178, INK)
                plate(m, "paint", oval(0, -0.014, 0.0095, 0.0075, n=6), 0.0178, CORAL)
    return m


def lock(low):
    m = kit.Mesh(low)
    with m.at(yaw=-LATCH):
        fish(m, BRASS, 0.009)
        m.lathe("paint", (0, 0, 0), [(-0.024, 0.011), (0.013, 0.011), (0.016, 0.008), (0.016, 0)], 10, 2, DEEP, 40)
    return m


# ---- the net gun

BARREL = 0.06  # the middle of the barrel over the paw


def ball(m, at, r, tint, sides=14, rows=6):
    t = np.linspace(-PI / 2, PI / 2, 4 if m.low else rows)
    m.lathe("paint", at, [(r * math.sin(a), max(0.0, r * math.cos(a)) if abs(a) < PI / 2 - 1e-6 else 0) for a in t], sides, 1, tint, 80)


def gun(low):
    m = kit.Mesh(low)
    n = 14 if low else 28
    at = (0, BARREL, 0)
    # The horn, striped like a sweet.
    z = np.array([0.050, 0.095, 0.140, 0.185, 0.225, 0.262])
    r = np.array([0.036, 0.034, 0.036, 0.043, 0.054, 0.070])
    for i in range(5):
        m.lathe("paint", at, [(z[i], r[i]), (z[i + 1], r[i + 1])], n, 2, (CREAM, CORAL)[i % 2])
    m.lathe("paint", at, [(0.258, 0.070), (0.262, 0.079), (0.274, 0.081), (0.280, 0.075), (0.274, 0.066)], n, 2, SUN, 50)
    # Inside: turned to the front.
    a = np.linspace(0, TAU, (n // 2 if low else n) + 1)
    for (z0, r0), (z1, r1), tint in (((0.274, 0.066), (0.200, 0.040), DEEP), ((0.200, 0.040), (0.200, 0.0), INK)):
        P = np.stack([np.stack([q * np.cos(a), BARREL + q * np.sin(a), 0 * a + w], -1) for w, q in ((z0, r0), (z1, r1))])
        out = np.stack([-np.cos(a), -np.sin(a), 0 * a + 0.8], -1)
        m.grid("paint", P, np.stack([out, out]), None, tint)
    # The box with its spring, and the key that winds it up.
    m.lathe("paint", at, [(-0.100, 0), (-0.100, 0.034), (-0.090, 0.046), (0.040, 0.046), (0.050, 0.038), (0.050, 0.030)], n, 2, TEAL, 40)
    for w in (-0.072, 0.024):
        m.lathe("paint", at, [(w - 0.007, 0.046), (w - 0.005, 0.0495), (w + 0.005, 0.0495), (w + 0.007, 0.046)], n, 2, BRASS, 30)
    m.lathe("paint", at, [(-0.133, 0), (-0.133, 0.009), (-0.098, 0.009)], 8, 2, BRASS)
    for s in (-1, 1):
        t = np.linspace(0, TAU, 7 if low else 13)[:-1]
        m.tube("paint", np.stack([s * (0.027 + 0.021 * np.cos(t)), BARREL + 0.021 * np.sin(t), 0 * t - 0.126], -1), 0.0065, 5, (0, 0, 1), BRASS, closed=True)
    # The grip, with a fat loop for the paw.
    with m.at((0, 0.018, -0.012), pitch=0.16):
        m.lathe("paint", (0, 0, 0), [(-0.112, 0), (-0.112, 0.022), (-0.100, 0.029), (-0.050, 0.023), (0.0, 0.025)], 8 if low else 14, 1, CORAL, 50, squash=(1.25, 0.85))
    t = np.linspace(0, PI, 4 if low else 8)
    m.tube("paint", np.stack([0 * t, 0.014 - 0.040 * np.sin(t), 0.052 - 0.036 * np.cos(t)], -1), 0.0065, 6, (1, 0, 0), BRASS)
    # Cups for the packed nets.
    for w in PACKED:
        m.lathe("paint", (0, BARREL + 0.040, w), [(0, 0.018), (0.010, 0.022), (0.016, 0.034), (0.013, 0.030), (0.012, 0)], 10 if low else 16, 1, SUN, 50)
    return m


PACKED = (-0.050, 0.024)
PACKED_R = 0.034


def packed(low):
    """A net rolled into a ball."""
    m = kit.Mesh(low)
    ball(m, (0, 0, 0), PACKED_R - 0.003, CREAM, 8 if low else 18)
    for i, (yaw, roll) in enumerate(((0.2, 0.3), (1.3, 1.2), (2.4, -0.9), (0.8, -0.35))[: 1 if low else 3]):
        with m.at(yaw=yaw, roll=roll):
            t = np.linspace(0, TAU, 7 if low else 15)[:-1]
            m.tube("paint", np.stack([PACKED_R * np.cos(t), 0 * t, PACKED_R * np.sin(t)], -1), 0.0042, 5, (0, 1, 0), (TEAL, CORAL)[i % 2], closed=True)
    return m


# ---- nets

CORD = 0.0062


def cords(m, place, out, rows, n, up):
    """Two families of cords that cross in diamonds. place(k, angle) gives a point, k from the middle (0) to the rim (1)."""
    sides, step = 5 if m.low else 3, TAU / n / 2  # kit makes three of the five
    for s in (-1, 1):
        for i in range(n):
            a = i * TAU / n + s * step * np.arange(rows + 1)
            way, up_ = np.array([place(j / rows, v) for j, v in enumerate(a)]), np.array([out(v) for v in a])
            first = 1 if s > 0 and np.allclose(place(0, 0), place(0, 1)) else 0  # the first piece is that of the other family
            m.tube("paint", way[first:], CORD, sides, up_[first:], CREAM)
    a = np.arange(2 * n) * TAU / (2 * n)
    m.tube("paint", np.array([place(1, v) for v in a]), CORD * 1.35, sides, up, SUN, closed=True)


def weights(m, spots, r):
    for i, p in enumerate(spots):
        n = 5 if m.low else 8
        if m.low and i % 2:
            continue  # half of them do from far away
        prof = [(-r, 0), (0, r), (r, 0)] if m.low else [(-r, 0), (-r * 0.6, r * 0.8), (0, r), (r * 0.6, r * 0.8), (r, 0)]
        m.lathe("paint", tuple(p), prof, n, 1, (CORAL, TEAL)[i % 2], 80)


def flying(low):
    m = kit.Mesh(low)
    R, deep = 0.35, 0.20

    def place(k, a):
        return np.array([R * k * math.cos(a), R * k * math.sin(a), -deep * (1 - k ** 2.2)])

    cords(m, place, lambda a: (0, 0, -1), 2 if low else 5, 8 if low else 12, (0, 0, 1))
    weights(m, [place(1, i * TAU / 8) + [0, 0, 0.022] for i in range(8)], 0.024)
    return m


# A mouse from the back of its ears down to the floor: angle 0 is +x, its front is +z.
COVER_K = np.array([0, 0.16, 0.32, 0.50, 0.68, 0.84, 1])
COVER_R = np.array([0.02, 0.095, 0.165, 0.200, 0.215, 0.255, 0.325])
COVER_Y = np.array([0.436, 0.448, 0.395, 0.275, 0.140, 0.032, 0.009])


def cover(low):
    m = kit.Mesh(low)

    def place(k, a):
        r, y = np.interp(k, COVER_K, COVER_R), np.interp(k, COVER_K, COVER_Y)
        r *= 1 + 0.10 * k ** 2 * math.cos(8 * a) + 0.05 * k * math.sin(3 * a + 1)  # folds, deeper to the hem
        y -= 0.030 * math.exp(-((k - 0.12) / 0.12) ** 2) * math.sin(a) ** 2  # it sags between the ears
        return np.array([r * math.cos(a), y, r * math.sin(a)])

    # On corners of the rim, of which the low one has 14 (every other weight is left out there).
    rim = [k * TAU / 14 for k in (0, 0, 4, 4, 7, 7, 11, 11)] if low else [i * TAU / 8 for i in range(8)]
    cords(m, place, lambda a: (math.cos(a), 0.6, math.sin(a)), 3 if low else 7, 7 if low else 8, (0, 1, 0))
    weights(m, [place(1, a) * [1.05, 0, 1.05] + [0, 0.022, 0] for a in rim], 0.022)
    return m


MODELS = {
    "mouse-cage": lambda: kit.export("furniture/mouse-cage", {"base": cage, "door": door, "lock": lock}, reach=0.16, darkest=0.55, snap=True, pivots={"door": HINGE, "lock": LOCK}),
    "netgun": lambda: kit.export("furniture/netgun", {"body": gun, "net_1": packed, "net_2": packed}, reach=0.05, ground=False, darkest=0.55, snap=True,
                                 pivots={"net_1": (0, BARREL + 0.080, PACKED[0]), "net_2": (0, BARREL + 0.080, PACKED[1])}),
    "gun-net": lambda: kit.export("prop/gun-net", {"net": flying}, reach=0.03, ground=False, darkest=0.8, snap=True),
    "net-cover": lambda: kit.export("prop/net-cover", {"net": cover}, reach=0.03, darkest=0.8, snap=True),
}

if __name__ == "__main__":
    asked = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    for name in asked or MODELS:
        MODELS[name]()
