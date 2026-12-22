"""Furniture and props of the boiler room and the cellar, to the sizes in assets/HOUSE.md.

    blender -b --factory-startup --python-exit-code 1 -P assets/blender/cellar.py -- [name ...]
"""
import os
import sys
from math import cos, pi, sin

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit  # noqa: E402
from house_kit import UP, Piece, bend, ripple, smooth, turn, unit  # noqa: E402
from materials import noise, srgb  # noqa: E402
from static_mesh import webp  # noqa: E402

ENAMEL_RED = (0.66, 0.080, 0.022)
SOOT = (0.55, 0.52, 0.5)
NAIL = (0.13, 0.13, 0.16)  # iron heads on oak, too small for a material of their own
COPPER = (1.0, 0.52, 0.42)  # brass turned reddish, for parts too small for their own material


kit.MATERIALS["fire"] = {"size": [1, 1], "color": [0, 0, 0], "metallic": 0, "roughness": 1}
EMBERS = 0.27  # the lower part of the fire texture


def fire():
    """What glows in the boiler: flames above, a bed of embers below that repeats sideways."""
    n = 256
    y, x = np.mgrid[0:n, 0:n] / n
    up = np.clip((1 - EMBERS - y) / (1 - EMBERS), 0, 1)
    warp = 0.05 * noise(n, n, 26, 12, 3) * (0.3 + up)
    tongues = sum(a * np.abs(np.sin(pi * (k * (x + warp) + p))) ** 0.8 for a, k, p in ((0.42, 3, 0.1), (0.30, 5, 0.45), (0.22, 8, 0.2)))
    high = (0.30 + 0.62 * tongues) * (0.72 + 0.5 * np.sin(pi * x))
    heat = np.clip(1.10 - (up / high) ** 1.15, 0, 1) * (0.86 + 0.10 * noise(n, n, 14, 5, 4))
    heat = 0.10 + 0.14 * (1 - up) + 0.84 * smooth(heat, 0.0, 1.05)
    lumps = noise(n, n, 7, 9, 5) + 0.5 * noise(n, n, 3, 3, 6)
    coals = 0.34 + 0.46 * smooth(lumps, -0.9, 1.7)
    m = smooth(y, 1 - EMBERS - 0.03, 1 - EMBERS)
    heat = np.clip(heat * (1 - m) + coals * m, 0, 1)
    stops = np.array([0, 0.22, 0.45, 0.68, 0.86, 1.0])
    ramp = np.array([srgb(c) for c in (0x160402, 0x6B1405, 0xD0400C, 0xFA8420, 0xFFC45A, 0xFFEBB4)])
    return webp(np.stack([np.interp(heat, stops, ramp[:, c]) for c in range(3)], -1) * 255 + 0.5, 82)


def rounded(h, r, k=5, hy=None, mids=0):
    """Rounded rectangle, half sizes h and hy: closed loop (n+1, 2) and its outward normals."""
    hy = h if hy is None else hy
    P, N = [], []
    for i, (sx, sy) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
        for a in np.linspace(i * pi / 2, (i + 1) * pi / 2, k + 1):
            N.append((cos(a), sin(a)))
            P.append((sx * (h - r) + r * cos(a), sy * (hy - r) + r * sin(a)))
        if mids:
            q = ((-1, 1), (-1, -1), (1, -1), (1, 1))[i]
            e = np.array([q[0] * (h - r) + r * N[-1][0], q[1] * (hy - r) + r * N[-1][1]])
            s = np.array(P[-1])
            for f in np.linspace(0, 1, mids + 2)[1:-1]:
                P.append(tuple(s + (e - s) * f))
                N.append(N[-1])
    P.append(P[0])
    N.append(N[0])
    return np.array(P), np.array(N)


def hoop(m, mat, plan, rows, tint=1.0):
    """Moulding around a plan: rows of (offset outwards, z)."""
    P, N = plan
    rows = np.asarray(rows, float)
    Q = np.concatenate([P[:, None] + N[:, None] * rows[None, :, :1], np.broadcast_to(rows[None, :, 1:], (len(P), len(rows), 1))], -1)
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    d = np.gradient(rows, axis=0)
    o = np.concatenate([N[:, None] * d[None, :, 1:], np.broadcast_to(-d[None, :, :1], (len(P), len(rows), 1))], -1)
    ln = np.r_[0, np.cumsum(np.hypot(*np.diff(rows, axis=0).T))]
    m.grid(mat, Q, s[:, None], ln[None], o, tint, (True, False))


def arch(w, h, rise, k=10):
    """Outline with a segmental arch, counter-clockwise from the lower right corner; open loop."""
    r = (w * w / 4 + rise * rise) / (2 * rise)
    a = np.arcsin(w / 2 / r)
    t = np.linspace(a, -a, k + 1)
    top = np.stack([r * np.sin(t), h - r + r * np.cos(t)], -1)
    return np.vstack([[w / 2, 0], top, [-w / 2, 0]])


def inset(loop, d):
    """Moves a convex outline inwards."""
    a, b, c = np.roll(loop, 1, 0), loop, np.roll(loop, -1, 0)
    n1, n2 = (np.stack([-(q - p)[:, 1], (q - p)[:, 0]], -1) for p, q in ((a, b), (b, c)))
    n1, n2 = unit(n1), unit(n2)
    m = unit(n1 + n2)
    return b + m * (d / np.maximum((m * n1).sum(-1), 0.3))[:, None]


def relief(m, mat, loop, rows, tint=1.0, uv=1.0, centre=None):
    """Concentric steps of an outline on the local XZ plane: rows of (inset, out)."""
    rings = [np.vstack([q, q[:1]]) for q in (inset(loop, d) for d, _ in rows)]
    P = np.stack([np.stack([-q[:, 0], 0 * q[:, 0] + y, q[:, 1]], -1) for q, (_, y) in zip(rings, rows)], 1)
    if centre is not None:
        q = rings[-1]
        c = np.array([-(q[:, 0].min() + q[:, 0].max()) / 2, centre, (q[:, 1].min() + q[:, 1].max()) / 2])
        P = np.concatenate([P, np.broadcast_to(c, (len(P), 1, 3))], 1)
    m.grid(mat, P, P[..., 0] * uv, P[..., 2] * uv, (0, 1, 0), tint, (True, False))


# ---------------------------------------------------------------- boiler room

def boiler(m):
    """The burning stove: a cast-iron body with enamel panels, a sunburst fire door, embers below."""
    k, mids = m.pick(4, 2), m.pick(1, 0)
    iron, dark = "iron", (0.8, 0.78, 0.78)
    plan = rounded(0.69, 0.10, k, mids=mids)
    # Foot plate, waist and cornice are one casting.
    hoop(m, iron, plan, m.pick([(-0.10, 0.424), (0.035, 0.424), (0.048, 0.436), (0.048, 0.474), (0.036, 0.490), (0.014, 0.505), (0.004, 0.525)],
                               [(-0.10, 0.424), (0.048, 0.424), (0.048, 0.480), (0.004, 0.525)]), dark)
    hoop(m, iron, plan, m.pick([(0.004, 0.525), (0.010, 0.70), (0.013, 0.95), (0.010, 1.20), (0.004, 1.375)],
                               [(0.004, 0.525), (0.012, 0.95), (0.004, 1.375)]))
    hoop(m, iron, plan, m.pick([(0.004, 1.375), (0.018, 1.386), (0.022, 1.402), (0.042, 1.414), (0.050, 1.428), (0.050, 1.446), (0.040, 1.460), (0.006, 1.468), (-0.02, 1.474)],
                               [(0.004, 1.375), (0.050, 1.42), (0.050, 1.446), (-0.02, 1.474)]), dark)
    # The dome closes from the rounded square to the round flue collar.
    P, N = plan
    f = np.linspace(0, 1, m.pick(6, 4))
    ang = np.arctan2(P[:, 1], P[:, 0])
    rim = np.stack([np.cos(ang), np.sin(ang)], -1) * 0.245
    base = P + N * -0.02
    w = f[None, :, None]
    Q = base[:, None] * (1 - w) + rim[:, None] * w
    z = 1.474 + 0.176 * np.sin(f * pi / 2) ** 0.85
    Q = np.concatenate([Q, np.broadcast_to(z[None, :, None], (len(P), len(f), 1))], -1)
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    m.grid("enamel", Q, s[:, None], f[None] * 0.5, (0, 0, 1), ENAMEL_RED, (True, False))
    # Ribs over the dome's corners, ending under the collar.
    if not m.low:
        for sx in (1, -1):
            for sy in (1, -1):
                d = np.array([sx, sy, 0]) / 2**0.5
                g = np.linspace(0, 1, 6)
                r0 = np.linalg.norm([0.59 + 0.08 * 0.7071] * 2)
                path = np.outer(r0 * (1 - g) + 0.245 * g, d) + UP * (1.478 + 0.176 * np.sin(g * pi / 2) ** 0.85)[:, None]
                m.tube(iron, path, 0.020, 6, tint=dark)
    collar = [(0.262, 1.640), (0.262, 1.676), (0.250, 1.690), (0.200, 1.694)]
    m.lathe("brass", collar, 24, low_n=10, tint=COPPER)
    m.rivets("iron", [(0.262 * cos(a), 0.262 * sin(a), 1.659) for a in np.arange(8) * pi / 4 + 0.39],
             [(cos(a), sin(a), 0) for a in np.arange(8) * pi / 4 + 0.39], 0.011)
    # Flue: sheet iron with lapped joints, a damper key and a ceiling plate.
    fr = 0.172
    for z0, z1 in m.pick([(1.690, 1.985), (1.975, 2.285), (2.275, 2.575)], [(1.69, 2.575)]):
        m.lathe(iron, [(fr, z0), (fr, z1)] if m.low else [(fr, z0), (fr, z1 - 0.03), (fr + 0.007, z1 - 0.026), (fr + 0.007, z1)], 24, low_n=10, tint=SOOT)
        m.lathe(iron, [(fr + 0.007, z1), (fr - 0.004, z1 + 0.001)], 24, low_n=10, tint=SOOT)
    m.lathe("brass", [(0.198, 2.597), (0.198, 2.582), (0.178, 2.560), (0.171, 2.545)], 24, low_n=10, out=-1, tint=COPPER)
    if not m.low:
        m.tube("brass", [(0.165, 0, 2.13), (0.19, 0, 2.13)], 0.010, 8)
        for a in (0.4, 0.4 + pi):
            m.ball("brass", (0.192, 0.011 * cos(a), 2.13 + 0.011 * sin(a)), 0.011, 8, 4)
    # Legs: a cabriole with a ball foot, inside the posts that bodies collide with.
    for sx in (1, -1):
        for sy in (1, -1):
            zs = np.array(m.pick([0.455, 0.43, 0.38, 0.31, 0.23, 0.15, 0.09, 0.066], [0.455, 0.43, 0.15, 0.05]))
            c = np.interp(zs, [0.05, 0.15, 0.31, 0.43, 0.455], [0.665, 0.655, 0.674, 0.680, 0.62])
            r = np.interp(zs, [0.05, 0.09, 0.15, 0.23, 0.31, 0.38, 0.455], [0.050, 0.036, 0.038, 0.050, 0.062, 0.065, 0.066])
            m.tube(iron, np.stack([c * sx, c * sy, zs], -1), r, 8, 5, dark)
            m.lathe(iron, m.pick([(0.052, 0.0), (0.066, 0.012), (0.072, 0.034), (0.062, 0.058), (0.036, 0.075)], [(0.066, 0), (0.07, 0.034), (0.036, 0.075)]),
                    12, (0.666 * sx, 0.666 * sy, 0), low_n=6, tint=dark)
    # Embers under the grate: light for whoever hides below.
    t = np.linspace(0, 2 * pi, m.pick(20, 8) + 1)
    P = np.stack([np.stack([r * np.cos(t), r * np.sin(t), 0 * t + 0.432], -1) for r in (0.0, 0.475)], 1)
    m.grid("fire", P, 0.5 + P[..., 0] * 1.05, 1 - EMBERS / 2 + P[..., 1] * 0.25, (0, 0, -1), shift=False)
    # The bottom plate, from the square body to the round grate.
    t = np.linspace(0, 2 * pi, m.pick(40, 8) + 1)
    ring = np.stack([np.cos(t), np.sin(t)], -1)
    square = ring * 0.59 / np.abs(ring).max(-1, keepdims=True)
    P = np.stack([np.c_[square, 0 * t + 0.424], np.c_[ring * 0.47, 0 * t + 0.424], np.c_[ring * 0.455, 0 * t + 0.440]], 1)
    m.grid(iron, P, P[..., 0], P[..., 1], (0, 0, -1), dark)
    for i in range(m.pick(9, 0)):
        x = (i - 4) * 0.1
        y = (0.468**2 - x * x) ** 0.5
        m.bar(iron, (x, -y, 0.432), (x, y, 0.432), 0.03, 0.011, (0, 0, -1), SOOT)
    if m.low:
        for x in (-0.3, -0.1, 0.1, 0.3):
            m.bar(iron, (x, -0.42, 0.432), (x, 0.42, 0.432), 0.06, 0.011, (0, 0, -1), SOOT)
    # Three enamel panels, and embers behind a row of slots under each. The fire door faces -Y.
    for q in (0, 1, 3):
        R = turn("z", q * pi / 2)
        m.place((0, 0, 0), R)
        side(m, 0.704)
    m.place((0, 0, 0), turn("z", pi))
    front(m, 0.704)
    m.place()


def slots(m, y, z, n, pitch, w, h):
    """Glowing slots between iron bars."""
    wide = n * pitch
    P = np.array([[(-wide / 2, y - 0.004, z - h / 2), (-wide / 2, y - 0.004, z + h / 2)], [(wide / 2, y - 0.004, z - h / 2), (wide / 2, y - 0.004, z + h / 2)]])
    m.grid("fire", P, 0.5 + P[..., 0], [[1 - 0.03, 1 - EMBERS + 0.05]], (0, 1, 0), shift=False)
    if m.low:
        return
    for i in range(n + 1):
        x = (i - n / 2) * pitch
        m.bar("iron", (x, y - 0.006, z - h / 2 - 0.004), (x, y - 0.006, z + h / 2 + 0.004), pitch - w, 0.018, (0, 1, 0), SOOT)


def side(m, y):
    y = y + 0.012
    k = m.pick(10, 4)
    o = arch(0.90, 0.60, 0.13, k)
    m.place(m.rot @ np.array([0, y, 0.705]), m.rot)
    if m.low:
        relief(m, "iron", o, [(0, -0.02), (0.0, 0.012), (0.035, 0.012), (0.045, 0.004)], (0.8, 0.78, 0.78))
        relief(m, "enamel", o, [(0.045, 0.004)], ENAMEL_RED, centre=0.012)
    else:
        relief(m, "iron", o, [(0, -0.012), (0.004, 0.017), (0.022, 0.021), (0.036, 0.002)], (0.8, 0.78, 0.78))
        relief(m, "enamel", o, [(0.036, 0.002), (0.050, 0.010), (0.078, 0.012), (0.090, 0.006), (0.106, 0.013)], ENAMEL_RED, centre=0.021)
    m.place((0, 0, 0), m.rot)
    slots(m, y + 0.004, 0.612, 9, 0.07, 0.038, 0.10)


def front(m, y):
    y = y + 0.012
    dark = (0.8, 0.78, 0.78)
    w, h, rise = 0.92, 0.66, 0.24
    k = m.pick(12, 6)
    o = arch(w, h, rise, k)
    south = turn("z", pi)
    m.place(south @ [0, y, 0.690], south)
    relief(m, "iron", o, m.pick([(0, -0.012), (0, 0.014), (0.009, 0.024), (0.030, 0.024), (0.042, 0.012), (0.05, -0.002)], [(0, -0.02), (0, 0.022), (0.05, 0.0)]), dark)
    # The fire behind a sunburst of iron bars.
    g = inset(o, 0.05)
    q = np.vstack([g, g[:1]])
    P = np.stack([np.stack([-q[:, 0] * k, 0 * q[:, 0] - 0.002, 0.3 + (q[:, 1] - 0.3) * k], -1) for k in (1, 0)], 1)
    m.grid("fire", P, 0.5 + P[..., 0] / 0.86, 0.80 - P[..., 2] / 0.64 * 0.78, (0, 1, 0), shift=False)
    rays = m.pick(9, 5)
    c = np.array([0, 0.05])
    r = (w * w / 4 + rise * rise) / (2 * rise)
    cz = h - r

    def reach(a):
        """From the sun's centre to the frame's inner edge."""
        d = np.array([sin(a), cos(a)])
        q = c - [0, cz]
        b = q @ d
        t = -b + (b * b - (q @ q - (r - 0.045) ** 2)) ** 0.5
        side = (w / 2 - 0.045) / max(abs(d[0]), 1e-6)
        return min(t, side)

    for i in range(rays):
        a = (i / (rays - 1) - 0.5) * pi * 0.86
        d = np.array([sin(a), 0, cos(a)])
        s, e = np.array([0, 0.004, 0.05]) + d * 0.13, np.array([0, 0.004, 0.05]) + d * reach(a)
        m.bar("iron", s, e, 0.026 if i != rays // 2 else 0.05, 0.014, (0, 1, 0), dark, lift=0.006)
    t = np.linspace(-pi / 2, pi / 2, m.pick(15, 6))
    # The sun itself, enamelled, and an arc that ties the rays together.
    m.lathe("enamel", m.pick([(0.135, 0.0), (0.135, 0.016), (0.120, 0.026), (0.07, 0.034), (0, 0.037)], [(0.135, 0), (0.125, 0.026), (0, 0.037)]), 14,
            (0, 0, 0.05), np.array([[1, 0, 0], [0, 0, 1], [0, 1, 0]]).T @ np.eye(3), ENAMEL_RED, (0, pi), low_n=6, out=1)
    if not m.low:
        m.sweep("iron", np.stack([0.27 * np.sin(t), 0 * t + 0.004, 0.05 + 0.27 * np.cos(t)], -1), [(0.011, 0), (0.011, 0.011), (0.006, 0.016), (-0.006, 0.016), (-0.011, 0.011), (-0.011, 0)],
                tint=dark, frame=(np.stack([np.sin(t), 0 * t, np.cos(t)], -1), (0, 1, 0)), ring=False, out=(0, 1, 0))
    # Meeting rail of the two doors, latch and hinges.
    m.board("iron", (-w / 2 + 0.03, 0.006, 0.05), (w / 2 - 0.03, 0.006, 0.05), 0.044, 0.03, (0, 1, 0), 0.006, dark, (False, False), under=False)
    if not m.low:
        for s in (1, -1):
            for zz in (0.13, 0.36):
                m.tube("iron", [(s * (w / 2 + 0.004), 0.014, zz - 0.045), (s * (w / 2 + 0.004), 0.014, zz + 0.045)], 0.018, 8, tint=dark, caps=True)
                m.ball("brass", (s * (w / 2 + 0.004), 0.014, zz + 0.05), 0.013, 8, 4)
        m.tube("brass", bend([(0.035, 0.010, 0.33), (0.035, 0.030, 0.33), (0.035, 0.030, 0.20), (0.035, 0.010, 0.20)], 0.012, 3), 0.0085, 8)
    m.place((0, 0, 0), south)
    slots(m, y + 0.004, 0.612, 9, 0.07, 0.038, 0.10)
    # Pressure gauge on the cornice and the safety valve on the dome.
    G = turn("x", -pi / 2)
    if m.low:
        m.lathe("brass", [(0.062, -0.07), (0.062, 0.03), (0, 0.03)], 12, (0, 0.712, 1.425), G, low_n=8)
    else:
        m.lathe("brass", [(0.075, -0.075), (0.075, 0.018), (0.068, 0.027), (0.060, 0.027), (0.056, 0.019)], 20, (0, 0.720, 1.425), G)
        # Domed: a flat dial would mirror the horizon as a dark bar.
        m.lathe("enamel", [(0.058, 0.0185), (0.054, 0.0200), (0.036, 0.0225), (0.018, 0.0238), (0, 0.0242)], 20, (0, 0.720, 1.425), G)
        m.board("iron", (0.012, 0.7446, 1.415), (-0.030, 0.7446, 1.450), 0.006, 0.002, (0, 1, 0), 0.0005, SOOT)
        for i in range(0):
            a = (i / 6 - 0.5) * 4.2
            d = np.array([sin(a), 0, cos(a)])
            m.board("iron", np.array([0, 0.7395, 1.425]) + d * 0.041, np.array([0, 0.7395, 1.425]) + d * 0.051, 0.0035, 0.0015, (0, 1, 0), 0.0004, SOOT, (False, False), under=False)
    m.lathe("brass", m.pick([(0.030, 1.56), (0.030, 1.60), (0.022, 1.606), (0.022, 1.645), (0.034, 1.652), (0.034, 1.664), (0.014, 1.672), (0, 1.674)],
                            [(0.03, 1.56), (0.03, 1.66), (0, 1.67)]), 12, (0.40, 0.30, 0))


def cask(m):
    """The giant oval cask on its cradle: staves, hoops, a carved head at each end and a brass tap."""
    L, zc = 0.95, 1.035
    a0, b0 = 0.600, 0.570  # half axes of the ends, across and up
    bulge = 0.043
    n = m.pick(20, 16)

    def ring(t, x, off=0.0):
        k = 1 - (x / L) ** 2
        a, b = a0 + bulge * k + off, b0 + bulge * k + off
        return np.stack([np.broadcast_to(x, np.broadcast(t, x).shape), a * np.cos(t), zc + b * np.sin(t)], -1)

    def norm(t):
        return np.stack([0 * t, np.cos(t) / a0, np.sin(t) / b0], -1)

    xs = np.linspace(-L, L, m.pick(9, 4))
    for i in range(n):
        t0, t1 = 2 * pi * i / n, 2 * pi * (i + 1) / n
        g = 0.006 / a0
        t = np.array(m.pick([t0, t0 + g, t1 - g, t1], [t0, t1]))
        off = np.array(m.pick([-0.007, 0, 0, -0.007], [0, 0])) + (0 if m.low else m.rng.normal(0, 0.0012))
        P = ring(t[None], xs[:, None], off[None])
        tint = np.array([0.78, 0.62, 0.5]) * (1 + m.rng.normal(0, 0.07))
        m.grid("oak", P, (t - t0)[None] * a0, xs[:, None], norm(t)[None], tint)
    # Stave ends, and the croze behind which the heads sit.
    t = np.linspace(0, 2 * pi, m.pick(40, 16) + 1)
    for s in (1, -1):
        rows = [ring(t, np.float64(s * L), o) for o in (0.0, -0.045)] + [ring(t, np.float64(s * (L - 0.075)), -0.05)]
        P = np.stack(rows, 1)
        m.grid("oak", P[:, :2], np.array([[0, 0.045]]), t[:, None] * a0, (s, 0, 0), (0.6, 0.47, 0.38), (True, False))
        m.grid("oak", P[:, 1:], np.array([[0, 0.075]]), t[:, None] * a0, -norm(t)[:, None], (0.5, 0.4, 0.33), (True, False))
        head(m, s, L - 0.075, zc, a0 - 0.049, b0 - 0.049)
    for x, w in ((-0.86, 0.075), (-0.52, 0.06), (0.52, 0.06), (0.86, 0.075), (-0.20, 0.05), (0.20, 0.05)):
        h = m.pick([(-w / 2, -0.002), (-w / 2 + 0.002, 0.007), (w / 2 - 0.002, 0.007), (w / 2, -0.002)], [(-w / 2, 0.001), (-w / 2, 0.007), (w / 2, 0.007), (w / 2, 0.001)])
        P = np.stack([ring(t, np.float64(x + dx), o) for dx, o in h], 1)
        m.grid("iron", P, np.array([[q[0] for q in h]]), t[:, None] * a0, norm(t)[:, None], (0.85, 0.8, 0.8), (True, False))
        tt = pi / 2 + 0.55
        p = ring(np.array([tt, tt + 0.05]), np.float64(x), 0.007)
        m.rivets("iron", np.concatenate([p + [0.014, 0, 0], p - [0.014, 0, 0]]), norm(np.array([tt] * 4)), 0.009, 0.007, SOOT)
    # Cradle: two saddles on corner posts, tied by rails. A mouse runs under it.
    for s in (1, -1):
        x = s * 0.84
        for sy in (1, -1):
            m.block("oak", (x - 0.095, sy * 0.45 - 0.0 if sy > 0 else -0.65, 0), (x + 0.095, 0.65 if sy > 0 else -0.45, 0.425), 0.012, (0.52, 0.4, 0.33), "z", jitter=0.04)
        # The saddle's top follows the belly.
        y = np.linspace(-0.645, 0.645, m.pick(15, 7))
        c = zc - (b0 + 0.012) * np.sqrt(np.clip(1 - (y / (a0 + 0.045)) ** 2, 0, 1))
        top = np.minimum(np.maximum(c, 0.49), 0.86)
        lo = 0 * y + 0.423
        for d in (1, -1):
            P = np.stack([np.stack([0 * y + x + d * 0.085, y, q], -1) for q in (lo, top)], 1)
            m.grid("oak", P, P[..., 2], P[..., 1], (d, 0, 0), (0.52, 0.4, 0.33))
        P = np.stack([np.stack([0 * y + x + d * 0.085, y, top], -1) for d in (1, -1)], 1)
        m.grid("oak", P, P[..., 0], P[..., 1], (0, 0, 1), (0.55, 0.43, 0.35))
        P[..., 2] = 0.423
        m.grid("oak", P, P[..., 0], P[..., 1], (0, 0, -1), (0.4, 0.31, 0.26))
        for sy in (1, -1):
            P = np.array([[(x - 0.085, sy * 0.645, 0.423), (x - 0.085, sy * 0.645, top[0])], [(x + 0.085, sy * 0.645, 0.423), (x + 0.085, sy * 0.645, top[0])]])
            m.grid("oak", P, P[..., 0], P[..., 2], (0, sy, 0), (0.52, 0.4, 0.33))
            m.rivets("iron", [(x - 0.05, sy * 0.646, 0.47), (x + 0.05, sy * 0.646, 0.47)], (0, sy, 0), 0.014, 0.008, SOOT)
    for sy in (1, -1):
        m.block("oak", (-0.76, sy * 0.55 - 0.05, 0.428), (0.76, sy * 0.55 + 0.05, 0.50), 0.008, (0.52, 0.4, 0.33), "x", under=True)


def head(m, s, x, zc, a, b):
    """The flat end: boards, a cross rail, and a carved cheese with a brass tap under it."""
    # Boards as strips of the oval, upright, each with a groove beside it.
    n = m.pick(9, 1)
    k = m.pick(8, 14)
    for i in range(n):
        y0, y1 = -a + 2 * a * i / n, -a + 2 * a * (i + 1) / n
        y = np.linspace(y0, y1, k + 1 if m.low else 5)
        h = b * np.sqrt(np.clip(1 - (y / a) ** 2, 0, 1))
        P = np.stack([np.stack([0 * y + s * x, y, zc + f * h], -1) for f in np.linspace(-1, 1, 5)], 1)
        if not m.low:
            for e, q in ((0, 0.004), (-1, -0.004)):
                P[e, :, 0] -= s * 0.007
            P[1, :, 1], P[-2, :, 1] = y0 + 0.007, y1 - 0.007
            hh = b * np.sqrt(np.clip(1 - (P[:, 0, 1] / a) ** 2, 0, 1))
            P[..., 2] = zc + np.linspace(-1, 1, 5)[None] * hh[:, None]
        m.grid("oak", P, P[..., 1], P[..., 2], (s, 0, 0), np.array([0.92, 0.74, 0.58]) * (1 + m.rng.normal(0, 0.05)))
    # Cross rail with pegs.
    z = zc - 0.17
    w = a * (1 - (0.17 / b) ** 2) ** 0.5 - 0.01
    m.board("oak", (s * (x + 0.012), -w, z), (s * (x + 0.012), w, z), 0.12, 0.05, (s, 0, 0), 0.008, (0.6, 0.46, 0.36), under=False)
    m.rivets("oak", [(s * (x + 0.036), q * w, z) for q in (-0.85, -0.55, 0.55, 0.85)], (s, 0, 0), 0.017, 0.008, (0.45, 0.34, 0.28))
    # The carved sign: a wedge of cheese in a rope oval.
    R = np.array([[0, 0, s], [s, 0, 0], [0, 1, 0]], float)  # local X -> y, local Y -> z, local Z -> outwards
    sign(m, (s * (x + 0.002), 0, zc + 0.155), R)
    # Tap.
    if not m.low:
        c = np.array([s * (x + 0.036), 0, z])
        m.lathe("brass", [(0.042, 0), (0.042, 0.006), (0.024, 0.012), (0.024, 0.02)], 14, c, R)
        m.tube("brass", bend([c, c + [s * 0.0, 0, 0] + np.array([s * 0.031, 0, 0]), c + np.array([s * 0.031, 0, -0.075])], 0.025, 4)[1:], 0.018, 10, caps=True)


def sign(m, at, R):
    m.place(at, R)
    a, b = 0.27, 0.185
    t = np.linspace(0, 2 * pi, m.pick(32, 12) + 1)
    e = np.stack([a * np.cos(t), b * np.sin(t), 0 * t], -1)
    rows = m.pick([(1.0, 0), (1.0, 0.014), (0.965, 0.022), (0.90, 0.022), (0.87, 0.012), (0.0, 0.012)], [(1.0, 0), (1.0, 0.02), (0.9, 0.02), (0.87, 0.012), (0, 0.012)])
    P = np.stack([e * [r, r, 1] + [0, 0, z] for r, z in rows], 1)
    o = np.stack([np.broadcast_to(unit(e)[:, :], P.shape[:1] + (3,)) * (0.3 if i < 1 else 0.0) + UP for i in range(len(rows))], 1)
    tint = np.ones((len(t), len(rows), 3)) * [0.62, 0.45, 0.33]
    tint[:, 4 if not m.low else 3:] = [0.16, 0.30, 0.27]
    m.grid("oak", P, P[..., 1], P[..., 0], o, tint, (True, False), shift=False)
    # Cheese: a wedge with its rind, in gold.
    if m.low:
        q = np.array([(-0.15, -0.065), (0.14, -0.065), (0.14, 0.03), (0.05, 0.085), (-0.15, -0.005)])
    else:
        q = np.array([(-0.15, -0.065), (0.0, -0.068), (0.145, -0.06), (0.15, 0.0), (0.14, 0.045), (0.05, 0.095), (-0.05, 0.05), (-0.15, -0.005)])
    d = [(0, 0.012), (0, 0.024), (0.006, 0.030)]
    rings = [np.vstack([p, p[:1]]) for p in (inset(q, i) for i, _ in d)]
    P = np.stack([np.concatenate([r, np.full((len(r), 1), z)], 1) for r, (_, z) in zip(rings, d)], 1)
    c = np.array([0.02, 0.0, 0.031])
    P = np.concatenate([P, np.broadcast_to(c, (len(P), 1, 3))], 1)
    m.grid("brass", P, P[..., 0], P[..., 1], P - [0.02, 0, 0], (1, 0.85, 0.5), (True, False))
    if not m.low:
        for x, y, r in ((0.08, -0.02, 0.022), (0.0, 0.012, 0.016), (-0.055, -0.03, 0.013), (0.085, 0.04, 0.012)):
            m.disc("oak", (x, y, 0.0318), (0, 0, 1), r, 12, (0.25, 0.17, 0.10))
        line = [((-0.147, -0.008, 0.032), (0.14, 0.004, 0.032))]
        for p0, p1 in line:
            m.board("oak", p0, p1, 0.005, 0.002, (0, 0, 1), 0.0005, (0.3, 0.2, 0.12), (False, False), under=False)
    m.place()


OAK = np.array([0.62, 0.47, 0.37])  # shared oak, aged
OAK_DARK = np.array([0.42, 0.32, 0.26])
OAK_PALE = np.array([0.95, 0.80, 0.66])


def coal_bin(m):
    """Heavy boards with iron corners, full of coal up to a mouse's step."""
    w, d, h = 0.695, 0.445, 0.597
    n = m.pick(3, 1)
    dz = (h - 0.02) / n
    for i in range(n):
        z0, z1 = 0.02 + i * dz + 0.002, 0.02 + (i + 1) * dz - 0.002
        z = (z0 + z1) / 2
        for s in (1, -1):
            m.board("oak", (-w, s * (d - 0.02), z), (w, s * (d - 0.02), z), z1 - z0, 0.04, (0, s, 0), 0.006, OAK_DARK * 1.05, (False, False), jitter=0.08)
            m.board("oak", (s * (w - 0.02), -d + 0.04, z), (s * (w - 0.02), d - 0.04, z), z1 - z0, 0.04, (s, 0, 0), 0.006, OAK_DARK * 1.05, (False, False), jitter=0.08)
    if not m.low:  # behind the gaps
        for s in (1, -1):
            P = np.array([[(x, s * (d - 0.03), z) for x in (-w + 0.03, w - 0.03)] for z in (0.02, 0.5)])
            m.grid("oak", P, P[..., 2], P[..., 0], (0, s, 0), OAK_DARK * 0.12)
            P = np.array([[(s * (w - 0.03), y, z) for y in (-d + 0.03, d - 0.03)] for z in (0.02, 0.5)])
            m.grid("oak", P, P[..., 2], P[..., 1], (s, 0, 0), OAK_DARK * 0.12)
    # Iron angles on the corners, with bolts.
    for sx in (1, -1):
        for sy in (1, -1):
            sec = [(sx * (w - 0.075), sy * (d + 0.005)), (sx * (w + 0.005), sy * (d + 0.005)), (sx * (w + 0.005), sy * (d - 0.075))]
            for (x0, y0), (x1, y1), o in ((sec[0], sec[1], (0, sy, 0)), (sec[1], sec[2], (sx, 0, 0))):
                P = np.array([[(x0, y0, z), (x1, y1, z)] for z in (0.0, h)])
                m.grid("iron", P, np.array([[0, 0.08]]), P[..., 2], o, SOOT)
            m.rivets("iron", [(sx * (w - 0.035), sy * (d + 0.005), z) for z in (0.09, 0.30, 0.51)], (0, sy, 0), 0.013, 0.004)
            m.rivets("iron", [(sx * (w + 0.005), sy * (d - 0.035), z) for z in (0.09, 0.30, 0.51)], (sx, 0, 0), 0.013, 0.004)
    # The hatch in front, where the shovel goes in.
    y = d
    for s in (1, -1):
        m.bar("iron", (s * 0.25, y - 0.004, 0.03), (s * 0.25, y - 0.004, 0.46), 0.045, 0.012, (0, 1, 0), SOOT)
    m.bar("iron", (-0.27, y - 0.004, 0.46), (0.27, y - 0.004, 0.46), 0.045, 0.013, (0, 1, 0), SOOT)
    if not m.low:
        P = np.array([[(x, y + 0.003, z) for z in (0.03, 0.44)] for x in (-0.23, 0.23)])
        m.grid("iron", P, P[..., 0], P[..., 2], (0, 1, 0), (0.9, 0.85, 0.85))
        m.tube("iron", bend([(-0.07, y, 0.33), (-0.07, y + 0.006, 0.33), (0.07, y + 0.006, 0.33), (0.07, y, 0.33)], 0.006, 2), 0.007, 6, tint=SOOT)
    # Coal: broken lumps with flat faces, on a dark bed.
    P = np.array([[(x, y, 0.548) for x in (-w + 0.03, w - 0.03)] for y in (-d + 0.03, d - 0.03)])
    m.grid("iron", P, P[..., 0], P[..., 1], UP, COAL * 0.5)
    nx, ny = m.pick((13, 8), (6, 4))
    rad = m.pick(0.062, 0.12)
    for i in range(nx):
        for j in range(ny):
            q = np.array([w - 0.035, d - 0.035]) - rad
            c = q * (2 * (np.array([i, j]) + m.rng.uniform(-0.28, 0.28, 2)) / (nx - 1, ny - 1) - 1)
            c = np.clip(c, -q, q)
            n = m.pick(5, 4)
            a = (np.arange(n) + m.rng.uniform(-0.25, 0.25, n)) * 2 * pi / n + m.rng.uniform(0, 6)
            e = np.stack([np.cos(a), np.sin(a)], -1)
            lo = np.c_[c + e * rad * m.rng.uniform(0.85, 1.0, (n, 1)), np.full(n, 0.545)]
            tilt = m.rng.uniform(-0.25, 0.25, 2)
            up = c + m.rng.uniform(-0.012, 0.012, 2) + e * rad * m.rng.uniform(0.42, 0.72, (n, 1))
            hi = np.c_[up, m.rng.uniform(0.585, 0.601) + (up - c) @ tilt * 0.5]
            k = COAL * m.rng.uniform(0.7, 1.7)
            for g in range(n):
                f = [g, (g + 1) % n]
                m.grid("iron", np.stack([lo[f], hi[f]], 1), np.array([[0], [0.05]]), np.array([[0, 0.05]]), np.r_[e[f].mean(0), 0.6], k)
            m.fan("iron", hi if n % 2 == 0 else np.vstack([hi, (hi[-1:] + hi[:1]) / 2]), UP, k)


COAL = np.array([0.34, 0.33, 0.36])


def crate(m):
    """A slatted box with a flat lid and hand holes."""
    a, h = 0.275, 0.418
    # Dark inside, seen through the gaps.
    q = a - 0.026
    for s in (1, -1):
        for ax in (0, 1):
            P = np.array([[(-q, s * q, z), (q, s * q, z)] for z in (0.012, h - 0.03)])
            if ax:
                P = P[..., [1, 0, 2]]
            m.grid("oak", P, P[..., 2], P[..., 0] + P[..., 1], (0, s, 0) if ax == 0 else (s, 0, 0), (0.10, 0.075, 0.06))
    rows = m.pick(3, 1)
    dz = (h - 0.045) / rows
    for i in range(rows):
        z = 0.012 + dz * (i + 0.5)
        hh = dz - m.pick(0.016, 0.0)
        for s in (1, -1):
            for ax in (0, 1):
                p, r = np.array([-a + 0.012, s * (a - 0.014), z]), np.array([a - 0.012, s * (a - 0.014), z])
                o = np.array([0, s, 0])
                if ax:
                    p[0], r[0] = -a + 0.0245, a - 0.0245
                    p, r, o = p[[1, 0, 2]], r[[1, 0, 2]], o[[1, 0, 2]]
                m.board("oak", p, r, hh, 0.018, o, 0.004, OAK_PALE * 0.8, (False, False), jitter=0.07, under=False)
    for sx in (1, -1):
        for sy in (1, -1):
            for ax in (0, 1):
                # Corner battens outside the slats.
                p = np.array([sx * (a - 0.026), sy * (a - 0.0015), 0.0])
                o = np.array([0, sy, 0])
                if ax:
                    p, o = np.array([sx * (a - 0.0015), sy * (a - 0.026), 0]), np.array([sx, 0, 0])
                m.bar("oak", p, p + UP * (h - 0.026), 0.054, 0.006, o, OAK * 1.1, 0.88, 0.006)
                m.rivets("oak", [p + o * 0.0055 + UP * z for z in (0.075, 0.335)], o, 0.0065, 0.003, NAIL, 5)
    n = m.pick(4, 1)
    wd = 2 * a / n
    for i in range(n):
        y = -a + wd * (i + 0.5)
        m.board("oak", (-a, y, h - 0.012), (a, y, h - 0.012), wd - m.pick(0.007, 0), 0.024, UP, 0.004, OAK_PALE * 0.86, jitter=0.06, under=False)
        for s in (1, -1):
            m.rivets("oak", [(s * (a - 0.03), y, h)], UP, 0.0065, 0.002, NAIL, 5)
    # Hand holes with a worn edge, and a brand burnt into the front.
    if not m.low:
        for s in (1, -1):
            t = np.linspace(0, 2 * pi, 13)
            loop = np.stack([np.clip(np.cos(t) * 1.6, -1, 1) * 0.02 + np.sign(np.cos(t)) * 0.032 * (abs(np.cos(t)) > 0.1), np.sin(t) * 0.017], -1)
            P = np.stack([np.stack([0 * t + s * (a - 0.0035), loop[:, 0] * k, 0.215 + loop[:, 1] * k], -1) for k in (0, 1)], 1)
            m.grid("oak", P, P[..., 1], P[..., 2], (s, 0, 0), (0.06, 0.045, 0.04))
        w = np.array([(-0.075, -0.035), (0.07, -0.035), (0.075, 0.015), (0.02, 0.045), (-0.075, -0.002)])
        c = np.vstack([w, w[:1]])
        for r0, r1 in ((0.88, 1.0),):
            P = np.stack([np.stack([-c[:, 0] * k, 0 * c[:, 0] + a - 0.0035, 0.215 + c[:, 1] * k], -1) for k in (r0, r1)], 1)
            m.grid("oak", P, P[..., 0], P[..., 2], (0, 1, 0), (0.16, 0.10, 0.07))


def pipe(m):
    """Two copper pipes carry a plank: a bridge for mice along the wall."""
    top, r = 1.018, 0.062
    n = m.pick(3, 1)
    for i in range(n):
        x0, x1 = -1.195 + 2.39 * i / n, -1.195 + 2.39 * (i + 1) / n
        m.board("oak", (x0 + 0.002, 0, top - 0.0125), (x1 - 0.002, 0, top - 0.0125), 0.336, 0.025, UP, 0.005, OAK_PALE * 0.78, jitter=0.06)
    zc = 0.93
    for s in (1, -1):
        m.tube("copper", [(x, s * 0.095, zc) for x in (-1.15, 1.15)], r, 12, 6)
        for x in (-0.62, 0.0, 0.62) if not m.low else ():
            m.lathe("copper", [(r, -0.04), (r + 0.008, -0.036), (r + 0.008, 0.036), (r, 0.04)], 12, (x + 0.2, s * 0.095, zc), turn("y", pi / 2), 0.8)
    for x in (-0.55, 0.05, 0.65):
        # Straps under the plank.
        sec = [(-0.167, 0.992), (-0.160, 0.90), (-0.12, 0.864), (0.12, 0.864), (0.160, 0.90), (0.167, 0.992)]
        P = np.array([[(x + d, y, z) for y, z in sec] for d in (-0.017, 0.017)])
        m.grid("iron", P, P[..., 0], P[..., 1], P - [x, 0, 0.99], SOOT)
    for s in (1, -1):
        x = s * 1.15
        m.lathe("copper", m.pick([(0, -0.168), (0.052, -0.168), (0.066, -0.155), (0.066, 0.155), (0.052, 0.168), (0, 0.168)], [(0, -0.168), (0.064, -0.165), (0.064, 0.165), (0, 0.168)]),
                12, (s * 1.133, 0, zc), turn("x", -pi / 2), 0.85, low_n=6)
        m.tube("copper", [(x, 0, 0.0), (x, 0, 0.90)], 0.043, 12, 6)
        for z in (0.0, 0.46):
            m.lathe("copper", m.pick([(0.043, z), (0.058, z), (0.058, z + 0.022), (0.052, z + 0.028), (0.043, z + 0.03)], [(0.056, z), (0.056, z + 0.025), (0.043, z + 0.03)]), 12, (x, 0, 0), None, 0.7, low_n=6)
        m.rivets("iron", [(x + 0.05 * cos(a), 0.05 * sin(a), 0.026) for a in (0.8, 2.4, 3.9, 5.5)], UP, 0.008, 0.006, SOOT)
    # A little valve wheel on the left header.
    if not m.low:
        c = np.array([-1.128, 0.167, zc])
        t = np.linspace(0, 2 * pi, 15)
        m.tube("iron", np.stack([c[0] + 0.055 * np.cos(t), 0 * t + c[1], c[2] + 0.055 * np.sin(t)], -1), 0.0065, 6, tint=(1.6, 0.35, 0.25), closed=True)
        for a in (0.3, 0.3 + 2.094, 0.3 + 4.189):
            m.bar("iron", c + 0.0115 * np.array([cos(a), 0, sin(a)]), c + 0.053 * np.array([cos(a), 0, sin(a)]), 0.011, 0.005, (0, 1, 0), (1.6, 0.35, 0.25), lift=0.004)
        m.ball("iron", c, 0.012, 8, 4, SOOT)


def cloth(m, mat, X, Y, Z, tint, out=UP, U=None, V=None):
    m.grid(mat, np.stack([X, Y, Z], -1), X if U is None else U, Y if V is None else V, out, tint)


def laundry(m):
    """Three sheets dropped down the chute: soft, low and safe to land on."""
    CREAM, TEAL, ROSE = (0.98, 0.93, 0.84), (0.20, 0.50, 0.47), (0.80, 0.30, 0.22)
    sheets = []
    for k, (cx, cy, wx, wy, rot, tint, lift, seed) in enumerate(((-0.04, -0.02, 0.50, 0.43, 0.06, CREAM, 0.0, 3), (0.20, 0.13, 0.31, 0.30, 0.5, TEAL, 0.022, 5), (-0.22, -0.14, 0.27, 0.27, -0.35, ROSE, 0.024, 8))):
        n = m.pick((17, 11, 11)[k], (7, 4, 4)[k])
        u, v = np.meshgrid(np.linspace(-1, 1, n + 1), np.linspace(-1, 1, n + 1), indexing="ij")
        # A crumpled round outline out of the square cloth.
        q = np.maximum(abs(u), abs(v))
        ang = np.arctan2(v, u)
        rr = q * (1 - 0.13 * np.sin(2 * ang) ** 2) * (1 + 0.045 * ripple(ang, seed, 1.9) * q)
        x0, y0 = rr * np.cos(ang) * wx, rr * np.sin(ang) * wy
        x = cx + x0 * cos(rot) - y0 * sin(rot)
        y = cy + x0 * sin(rot) + y0 * cos(rot)
        dome = 1 - smooth(q, 0.62, 1.0)
        folds = 0.5 + 0.28 * np.sin(5.5 * x0 / wx + 1.7 * np.sin(2.6 * y0 / wy + seed) + seed) + 0.22 * np.sin(7.0 * y0 / wy - 2.0 * x0 / wx + 2 * seed)
        z = (0.022 + 0.058 * folds) * dome + lift * smooth(dome) + 0.001
        z = np.minimum(z, 0.104)
        shade = 0.72 + 0.28 * folds
        t = np.asarray(tint)[None, None] * shade[..., None]
        if k == 0:
            t = np.where(((abs(v) > 0.72) & (abs(v) < 0.86))[..., None], t * [0.45, 0.62, 0.72], t)
        sheets.append((x, y, z, t, x0, y0))
    # Spread to the edges of the soft landing.
    X, Y = (np.concatenate([s[i].ravel() for s in sheets]) for i in (0, 1))
    for x, y, z, t, x0, y0 in sheets:
        cloth(m, "linen", np.interp(x, (X.min(), X.max()), (-0.55, 0.55)), np.interp(y, (Y.min(), Y.max()), (-0.5, 0.5)), z, t, U=x0, V=y0)


def sheet(m, half, tints, seed):
    """Washing on a line. The hem hangs 0.45 m above the floor, room for a mouse and a view of its feet."""
    n = m.pick(42, 16)
    x = np.linspace(-half + 0.004, half - 0.004, n + 1)
    bands = len(tints) == 2
    if not bands:  # stripes along the cloth: a doubled column at each edge
        x = np.sort(np.r_[x, x[2:-1:m.pick(3, 4)]])
    n = len(x) - 1
    rope = lambda x: 1.700 + 0.038 * (abs(x) / half) ** 2
    pegs = np.linspace(-half + 0.07, half - 0.07, 4)
    f = np.linspace(0, 1, m.pick(8, 3) + 1)
    if bands:
        edges = m.pick([0.79, 0.80, 0.82, 0.88, 0.90, 0.91], [0.80, 0.90])
        f = np.sort(np.r_[f[f < 0.78], edges, edges, 1.0])
    k = len(f) - 1
    near = np.min(abs(x[:, None] - pegs[None]), axis=1)
    sag = 0.020 * smooth(near, 0, 0.27)
    top = rope(x) - sag * 0.8
    hem = 0.455 + 0.006 * (1 + np.sin(x * 7 + seed))
    Z = top[:, None] * (1 - f) + hem[:, None] * f
    # Pleats hang from the pegs and widen on the way down.
    warp = x[:, None] + 0.035 * np.sin(2.3 * f + seed)[None] * f
    A = (0.35 + 0.65 * smooth(f, 0, 0.55))[None]
    Yc = A * (0.017 * np.sin(2 * pi * warp / 0.262 + seed) + 0.007 * np.sin(2 * pi * warp / 0.147 + 2 * seed) + 0.004 * np.sin(2 * pi * warp / 0.55))
    X = np.repeat(x[:, None], k + 1, 1)
    ground, stripe = np.asarray(tints[0]), np.asarray(tints[1])
    t = np.broadcast_to(ground, X.shape + (3,)).copy()
    if bands:
        t[:, np.searchsorted(edges, (f + np.r_[f[1:], 1.0]) / 2, "right") % 2 == 1] = stripe
        second = np.r_[False, np.diff(f) < 1e-9]
        first = np.r_[np.diff(f) < 1e-9, False]
        t[:, first] = t[:, np.where(first)[0] - 1]
        del second
    else:
        gap = np.cumsum(np.r_[0, np.diff(x) < 1e-9])
        t[gap % 2 == 1] = stripe
    valley = Yc / 0.028
    for s in (1, -1):
        shade = 0.86 + 0.14 * np.clip(s * valley, -1, 1)
        cloth(m, "linen", X, Yc + s * 0.0025, Z, t * shade[..., None], (0, s, 0), X, Z)
    # Hem between the two faces, seen from a mouse's height; and the fold over the line.
    P = np.stack([np.stack([x, Yc[:, -1] + s * 0.0025, hem], -1) for s in (1, -1)], 1)
    m.grid("linen", P, P[..., 0], P[..., 1], (0, 0, -1), ground * 0.7)
    P = np.stack([np.stack([x, Yc[:, 0] + dy, top + dz], -1) for dy, dz in ((0.0025, 0), (0.006, 0.010), (0, 0.016), (-0.006, 0.010), (-0.0025, 0))], 1)
    m.grid("linen", P, P[..., 0], P[..., 1], P - np.stack([x, Yc[:, 0], top], -1)[:, None], ground)
    # The line, the poles and the pegs.
    q = np.linspace(-half - 0.02, half + 0.02, m.pick(13, 5))
    m.tube("linen", np.stack([q, 0 * q, rope(q) + 0.006], -1), 0.006, 6, 3, (0.75, 0.62, 0.45))
    for s in (1, -1):
        c = s * (half + 0.025)
        m.lathe("oak", m.pick([(0.030, 0), (0.030, 0.03), (0.021, 0.05), (0.019, 0.9), (0.017, 1.78), (0.024, 1.79), (0.026, 1.815), (0.018, 1.84), (0, 1.848)], [(0.029, 0), (0.02, 0.05), (0.018, 1.79), (0.024, 1.815), (0, 1.848)]),
                12, (c, 0, 0), None, OAK_PALE * 0.8, low_n=6)
        if not m.low:
            for z in (1.735, 1.743, 1.751):
                a = np.linspace(0, 2 * pi, 11)
                m.tube("linen", np.stack([c + 0.021 * np.cos(a), 0.021 * np.sin(a), 0 * a + z], -1), 0.005, 5, tint=(0.75, 0.62, 0.45), closed=True)
    if not m.low:
        for x0 in pegs:
            z = float(rope(x0))
            for s in (1, -1):
                m.board("oak", (x0, s * 0.0125, z - 0.050), (x0, s * 0.0095, z + 0.026), 0.013, 0.008, (0, s, 0), 0.002, OAK_PALE)


def sheet_long(m):
    sheet(m, 0.9, ((0.98, 0.93, 0.84), (0.16, 0.46, 0.44)), 1.0)


def sheet_short(m):
    sheet(m, 0.8, ((0.72, 0.84, 0.90), (0.95, 0.95, 0.92), 1), 2.6)


def pull(m, at, out, w=0.05, mat="paint", tint=(0.055, 0.05, 0.05)):
    """A cup handle on a drawer."""
    if m.low:
        return
    at, out = np.asarray(at, float), np.asarray(out, float)
    X = np.cross(out, UP)
    t = np.linspace(0, pi, 7)
    P = np.stack([at + X * (w * np.cos(t))[:, None] * r + UP * (0.030 * np.sin(t))[:, None] * r + out * d for r, d in ((1.0, 0.0), (0.92, 0.012), (0.55, 0.018), (0.0, 0.019))], 1)
    m.grid(mat, P, t[:, None] * w, np.array([[0, 0.02, 0.04, 0.06]]), out, tint)


def workbench(m):
    """Drawers under a thick beech top, with a vice; mice pass between its short legs."""
    n = m.pick(3, 1)
    for i in range(n):
        y = -0.3 + 0.6 * (i + 0.5) / n
        m.board("oak", (-0.898, y, 0.785), (0.898, y, 0.785), 0.6 / n - m.pick(0.003, 0), 0.066, UP, 0.006, OAK_PALE * 0.82, jitter=0.05)
    # The case, closed below.
    x, y0, y1 = 0.868, -0.275, 0.268
    for s in (1, -1):
        P = np.array([[(s * x, a, z) for a in (y0, y1)] for z in (0.424, 0.752)])
        m.grid("oak", P, P[..., 1], P[..., 2], (s, 0, 0), OAK * 0.9)
        P = np.array([[(a, s * y1 if s > 0 else y0, z) for a in (-x, x)] for z in (0.424, 0.752)])
        m.grid("oak", P, P[..., 2], P[..., 0], (0, s, 0), OAK * m.pick(0.5, 0.85))
    P = np.array([[(a, b, 0.424) for a in (-x, x)] for b in (y0, y1)])
    m.grid("oak", P, P[..., 1], P[..., 0], (0, 0, -1), OAK * 0.6)
    TEAL = np.array([0.17, 0.44, 0.42])
    if m.low:
        P = np.array([[(a, y1 + 0.012, z) for a in (-0.85, 0.81)] for z in (0.44, 0.742)])
        m.grid("paint", P, P[..., 2], P[..., 0], (0, 1, 0), TEAL)
    else:
        for i, c in enumerate((-0.585, -0.02, 0.545)):
            wd = 0.265
            for z0, z1 in ((0.44, 0.588), (0.602, 0.742)) if i != 1 else ((0.44, 0.742),):
                loop = np.array([(wd, z0), (wd, z1), (-wd, z1), (-wd, z0)])
                m.place((c, y1, 0))
                relief(m, "paint", loop, [(0, -0.004), (0.0, 0.012), (0.004, 0.016), (0.026, 0.016), (0.032, 0.010)], TEAL, centre=0.010)
                m.place()
                pull(m, (c, y1 + 0.010, (z0 + z1) / 2 - 0.012), (0, 1, 0), 0.042)
    for sx in (1, -1):
        for sy in (1, -1):
            m.block("oak", (sx * 0.86 - 0.036, sy * 0.26 - 0.036, 0), (sx * 0.86 + 0.036, sy * 0.26 + 0.036, 0.43), 0.007, OAK * 0.95, "z")
    # The vice: an oak jaw on an iron screw, under the edge of the top.
    if not m.low:
        m.board("oak", (0.835, 0.284, 0.448), (0.835, 0.284, 0.748), 0.05, 0.03, (0, 1, 0), 0.006, OAK_PALE * 0.7)
        G = turn("x", -pi / 2)
        m.lathe("paint", [(0.022, 0), (0.022, 0.008), (0.012, 0.011), (0, 0.011)], 10, (0.835, 0.298, 0.60), G, (0.055, 0.05, 0.05))
        m.tube("paint", [(0.835, 0.303, 0.535), (0.835, 0.303, 0.665)], 0.006, 6, tint=(0.055, 0.05, 0.05), caps=True)


def wood_pile(m):
    """Split logs, stacked with their cut ends outwards."""
    BARK, CUT = np.array([0.30, 0.225, 0.18]), np.array([1.0, 0.80, 0.60])

    def log(x, z, r, rot, split=None):
        # A round, or a half that shows its split face.
        n = m.pick(8, 5)
        L = 0.34 + m.rng.uniform(-0.012, 0.008)
        if split is None:
            t = np.linspace(0, 2 * pi, n + 1) + rot
            e = np.stack([np.cos(t), np.sin(t)], -1) * r * (1 + 0.05 * np.sin(3 * t + rot))[:, None]
        else:
            t = np.linspace(0, pi, n) + rot
            e = np.stack([np.cos(t), np.sin(t)], -1) * r
            e = np.vstack([e, e[:1]])
            e -= np.array([cos(rot + pi / 2), sin(rot + pi / 2)]) * r * 0.42
        k = m.rng.uniform(0.8, 1.2)
        s = np.r_[0, np.cumsum(np.hypot(*np.diff(e, axis=0).T))]
        P = np.stack([np.stack([x + e[:, 0], 0 * s + y, z + e[:, 1]], -1) for y in (-L, L)], 1)
        o = np.stack([e[:, 0], 0 * s, e[:, 1]], -1)[:, None]
        if split is None:
            m.grid("oak", P, s[:, None], np.array([[0, 2 * L]]), o, BARK * k, (True, False))
        else:
            m.grid("oak", P[:-1], s[:-1, None], np.array([[0, 2 * L]]), o[:-1], BARK * k)
            m.grid("oak", P[-2:], s[-2:, None], np.array([[0, 2 * L]]), (-cos(rot + pi / 2), 0, -sin(rot + pi / 2)), CUT * 0.82 * k)
        for y in (-L, L):
            ring = np.stack([x + e[:, 0], 0 * s + y, z + e[:, 1]], -1)
            c = ring[:-1].mean(0)
            rows = [ring, c + (ring - c) * 0.86, np.broadcast_to(c, ring.shape)] if not m.low else [ring, np.broadcast_to(c, ring.shape)]
            Q = np.stack(rows, 1)
            tint = np.ones(Q.shape) * CUT * m.rng.uniform(0.82, 1.05)
            tint[:, 0] = BARK * 1.3 if not m.low else CUT * 0.8
            tint[:, -1] *= 0.82
            m.grid("oak", Q, Q[..., 0], Q[..., 2], (0, np.sign(y), 0), tint)

    def stack(x0, x1, z0, z1, rows, cols):
        dz, dx = (z1 - z0) / rows, (x1 - x0) / cols
        for j in range(rows):
            odd = j % 2
            for i in range(cols - odd):
                r = min(dx, dz * 1.08) / 2 * m.rng.uniform(0.95, 1.04)
                x = x0 + dx * (i + 0.5 + odd / 2) + m.rng.uniform(-0.004, 0.004)
                z = min(z0 + dz * (j + 0.5), z1 - r) + 0.0
                half = m.rng.uniform() < 0.4 and 1 < i < cols - odd - 2 and j < rows - 1
                log(np.clip(x, x0 + r, x1 - r), max(z, z0 + r), r, m.rng.choice([0.2, pi - 0.3, pi + 0.25]) if half else m.rng.uniform(0, 6), half or None)

    # What shows between the logs.
    for lo, hi in (((-0.76, 0.02), (0.76, 0.37)), ((-0.38, 0.37), (0.38, 0.77))):
        for s in (1, -1):
            P = np.array([[(x, s * 0.29, z) for x in (lo[0], hi[0])] for z in (lo[1], hi[1])])
            m.grid("oak", P, P[..., 2], P[..., 0], (0, s, 0), (0.05, 0.04, 0.035))
        P = np.array([[(x, y, hi[1]) for x in (lo[0], hi[0])] for y in (-0.29, 0.29)])
        m.grid("oak", P, P[..., 1], P[..., 0], UP, (0.05, 0.04, 0.035))
        for s in (1, -1):
            P = np.array([[(s * hi[0], y, z) for y in (-0.29, 0.29)] for z in (lo[1], hi[1])])
            m.grid("oak", P, P[..., 2], P[..., 1], (s, 0, 0), (0.05, 0.04, 0.035))
    stack(-0.895, 0.895, 0.002, 0.462, 3, 11)
    stack(-0.495, 0.495, 0.455, 0.862, 3, 7)


def rack(m, w, d, top, boards, back):
    """Open shelves with a closed back: boards at given heights and spans, corner posts of 4 cm."""
    for x0, x1, z in boards:
        n = m.pick(2, 1)
        for i in range(n):
            y = -d + 2 * d * (i + 0.5) / n
            m.board("oak", (max(x0, -w + 0.002), y, z - 0.02), (min(x1, w - 0.002), y, z - 0.02), 2 * d / n - 0.003, 0.036, UP, 0.004, OAK * 1.05, jitter=0.05)
    for sx in (1, -1):
        for sy in (1, -1):
            m.block("oak", (sx * (w - 0.02) - 0.02, sy * (d - 0.02) - 0.02, 0), (sx * (w - 0.02) + 0.02, sy * (d - 0.02) + 0.02, top - 0.02), 0.004, OAK * 0.85, "z")
        # A diagonal brace says that the sides are open.
    n = m.pick(back, 1)
    for i in range(n):
        x = -w + 2 * w * (i + 0.5) / n
        P = np.array([[(x + e * (w / n - m.pick(0.003, 0)), -d - 0.001, z) for e in (-1, 1)] for z in (0.0, top)])
        k = OAK * 0.62 * (1 + m.rng.normal(0, 0.07))
        m.grid("oak", P, P[..., 0], P[..., 2], (0, 1, 0), k)
    for y, o, k in ((-d - 0.018, -1, 0.5), (-d - 0.006, 1, 0.12)):
        P = np.array([[(x, y, z) for x in (-w, w)] for z in (0.0, top)])
        m.grid("oak", P, P[..., 0], P[..., 2], (0, o, 0), OAK * k)
    for s in (1, -1):
        P = np.array([[(s * (w - 0.001), y, z) for y in (-d - 0.018, -d)] for z in (0.0, top)])
        m.grid("oak", P, P[..., 1], P[..., 2], (s, 0, 0), OAK * 0.6)


def jam_shelves(m):
    rack(m, 0.9, 0.2, 1.8, [(-0.9, 0.9, 0.46), (-0.3, 0.9, 0.92), (-0.9, 0.3, 1.38), (-0.9, 0.9, 1.8)], 9)
    # Scalloped paper lace on the shelf edges, as over a kitchen dresser.
    for x0, x1, z in ((-0.86, 0.86, 0.46), (-0.3, 0.86, 0.92), (-0.86, 0.3, 1.38), (-0.86, 0.86, 1.8)):
        k = max(1, round((x1 - x0) / 0.115))
        n = k * m.pick(4, 1)
        x = np.linspace(x0, x1, n + 1)
        drop = 0.022 + (0.024 * abs(np.sin(np.linspace(0, k * pi, n + 1))) if not m.low else 0.02 + 0 * x)
        for s in (1, -1):
            P = np.stack([np.stack([x, 0 * x + 0.2015 + (0.0012 if s > 0 else 0), z - 0.003 - drop * f], -1) for f in (0, 0.72, 1)], 1)
            t = np.ones(P.shape) * (0.96, 0.90, 0.78)
            t[:, 1] = (0.80, 0.26, 0.18)
            m.grid("linen", P, P[..., 0], P[..., 2], (0, s, 0), t)


def wine_rack(m):
    rack(m, 1.0, 0.21, 1.8, [(-1, 1, 0.46), (-0.4, 1, 0.92), (-1, 0.4, 1.38), (-1, 1, 1.8)], 9)
    # Bottles lie in the wall behind: their ends look out of round holes.
    y = -0.2095
    for row, z in enumerate((0.565, 0.69, 0.815, 1.025, 1.15, 1.275, 1.49, 1.615, 1.725)):
        for i in range(13 - row % 2):
            x = -0.84 + 0.14 * i + 0.07 * (row % 2)
            if m.rng.uniform() < 0.16:
                if not m.low:
                    m.disc("oak", (x, y, z), (0, 1, 0), 0.043, 7, (0.06, 0.05, 0.045))
                continue
            if m.low:
                m.disc("enamel", (x, y + 0.004, z), (0, 1, 0), 0.04, 4, (0.13, 0.15, 0.11))
                continue
            G = turn("x", -pi / 2)
            tint = [(0.10, 0.22, 0.12), (0.16, 0.09, 0.06), (0.08, 0.17, 0.17), (0.34, 0.06, 0.06)][m.rng.integers(4)]
            # A rim that catches the light round a deep punt.
            m.lathe("enamel", [(0.046, 0.0), (0.036, 0.009), (0.018, 0.005), (0.0, 0.003)], 7, (x, y, z), G,
                    np.asarray(tint) * np.array([0.25, 1.9, 0.8, 0.12])[None, :, None])


def barrel(m):
    n = m.pick(16, 12)
    r = lambda z: 0.292 + 0.064 * (1 - ((z - 0.42) / 0.43) ** 2)
    zs = np.linspace(0, 0.848, m.pick(8, 4))
    for i in range(n):
        t0, t1 = 2 * pi * i / n, 2 * pi * (i + 1) / n
        t = np.array(m.pick([t0, t0 + 0.016, t1 - 0.016, t1], [t0, t1]))
        off = np.array(m.pick([-0.006, 0, 0, -0.006], [0, 0]))
        R = r(zs)[None] + off[:, None]
        P = np.stack([R * np.cos(t)[:, None], R * np.sin(t)[:, None], np.broadcast_to(zs, R.shape)], -1)
        o = np.stack([np.cos(t), np.sin(t), 0 * t], -1)[:, None]
        m.grid("oak", P, (t - t0)[:, None] * 0.35, zs[None], o, np.array([0.70, 0.55, 0.44]) * (1 + m.rng.normal(0, 0.08)))
    e = float(r(0.848))
    m.lathe("oak", [(e, 0.848), (e - 0.03, 0.848)], 20, low_n=12, tint=OAK * 0.9)
    m.lathe("oak", [(e - 0.03, 0.848), (e - 0.032, 0.838)], 20, low_n=12, tint=OAK * 0.6)
    k, a = m.pick(5, 1), e - 0.028
    for i in range(k):
        x = np.linspace(-a + 2 * a * i / k + 0.0015, -a + 2 * a * (i + 1) / k - 0.0015, m.pick(3, 8) + 1)
        h = np.sqrt(np.clip(a * a - x * x, 0, None))
        P = np.stack([np.stack([x, s * h, 0 * x + 0.840], -1) for s in (-1, 1)], 1)
        m.grid("oak", P, P[..., 0], P[..., 1], UP, np.array([0.82, 0.66, 0.53]) * (1 + m.rng.normal(0, 0.05)))
    t = np.linspace(0, 2 * pi, m.pick(24, 12) + 1)
    for z, w in ((0.075, 0.06), (0.25, 0.045), (0.60, 0.045), (0.775, 0.06)):
        rows = m.pick([(-w / 2, -0.001), (-w / 2 + 0.002, 0.006), (w / 2 - 0.002, 0.006), (w / 2, -0.001)], [(-w / 2, 0.004), (w / 2, 0.004)])
        P = np.stack([np.stack([(r(z + dz) + o) * np.cos(t), (r(z + dz) + o) * np.sin(t), 0 * t + z + dz], -1) for dz, o in rows], 1)
        m.grid("iron", P, np.array([[q[0] for q in rows]]), t[:, None] * 0.35, np.stack([np.cos(t), np.sin(t), 0 * t], -1)[:, None], (0.85, 0.8, 0.8), (True, False))
    # A bung in the belly.
    if not m.low:
        m.lathe("oak", [(0.034, 0), (0.032, 0.007), (0, 0.009)], 10, (0, float(r(0.425)) - 0.004, 0.425), turn("x", -pi / 2), OAK_DARK)


def root_bin(m):
    """Slatted bin with a burlap lining, full of potatoes, beets and carrots."""
    w, d, h = 0.595, 0.295, 0.47
    rows = m.pick(3, 1)
    dz = h / rows
    for i in range(rows):
        z = dz * (i + 0.5)
        for s in (1, -1):
            m.board("oak", (-w, s * (d - 0.014), z), (w, s * (d - 0.014), z), dz - m.pick(0.018, 0), 0.022, (0, s, 0), 0.005, OAK * 1.05, (False, False), jitter=0.07, under=False)
            m.board("oak", (s * (w - 0.014), -d + 0.026, z), (s * (w - 0.014), d - 0.026, z), dz - m.pick(0.018, 0), 0.022, (s, 0, 0), 0.005, OAK * 1.05, (False, False), jitter=0.07, under=False)
    for sx in (1, -1):
        for sy in (1, -1):
            m.block("oak", (sx * (w - 0.022) - 0.026, sy * (d - 0.022) - 0.026, 0), (sx * (w - 0.022) + 0.026, sy * (d - 0.022) + 0.026, 0.482), 0.006, OAK * 0.85, "z")
    # Burlap shows between the slats and rolls over the rim.
    q, e = w - 0.026, d - 0.026
    P, N = rounded(q, 0.03, 2, hy=e, mids=m.pick(9, 0))
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    wob = ripple(s, 4, 0.16) * smooth(np.minimum(s, s[-1] - s), 0, 0.1)
    rows = [(0.0, 0.01, 0), (0.0, 0.462, 0), (0.028, 0.474, 0.3), (0.034, 0.488, 0.5), (0.020, 0.498, 0.4), (-0.025, 0.492, 0.3), (-0.05, 0.44, 0)]
    Q = np.stack([np.concatenate([P + N * (o + 0.004 * k * wob)[:, None], (z + 0.004 * k * wob)[:, None]], 1) for o, z, k in rows], 1)
    rr = np.array([r[:2] for r in rows])
    dr = np.gradient(rr, axis=0)
    o = np.concatenate([N[:, None] * dr[None, :, 1:], np.broadcast_to(-dr[None, :, :1], (len(P), len(rows), 1))], -1)
    m.grid("canvas", Q, s[:, None], np.r_[0, np.cumsum(np.hypot(*np.diff(rr, axis=0).T))][None], o, (0.82, 0.68, 0.50), (True, False))
    P = np.array([[(x, y, 0.45) for x in (-q, q)] for y in (-e, e)])
    m.grid("canvas", P, P[..., 0], P[..., 1], UP, (0.10, 0.075, 0.06))
    KINDS = (((0.72, 0.52, 0.32), (0.055, 0.042, 0.036)), ((0.34, 0.06, 0.11), (0.048, 0.048, 0.044)), ((0.95, 0.36, 0.08), (0.095, 0.026, 0.026)))
    nx, ny = m.pick((9, 5), (5, 3))
    for i in range(nx):
        for j in range(ny):
            f = (i + 0.5) / nx + m.rng.uniform(-0.05, 0.05)
            k = 0 if f < 0.42 else 1 if f < 0.70 else 2
            tint, r = KINDS[k]
            r = np.array(r) * m.rng.uniform(0.92, 1.18) * m.pick(1, 1.5)
            x, y = -q + 0.07 + (2 * q - 0.14) * (i + m.rng.uniform(-0.2, 0.2)) / (nx - 1), -e + 0.06 + (2 * e - 0.12) * (j + m.rng.uniform(-0.2, 0.2)) / (ny - 1)
            x = np.clip(x, -q + r[0] * 0.8, q - r[0] * 0.8)
            m.lump("canvas", (x, np.clip(y, -e + 0.05, e - 0.05), m.rng.uniform(0.488, 0.502) - r[2]), r, 6, 4, turn("z", m.rng.uniform(-0.5, 0.5) if k == 2 else m.rng.uniform(0, 6)), np.array(tint) * m.rng.uniform(0.8, 1.15), 0.05, low_n=4)


PIECES = {
    # Boiler room.
    "boiler": (boiler, "furniture"),
    "coal-bin": (coal_bin, "furniture"),
    "crate": (crate, "prop"),
    "pipe": (pipe, "furniture"),
    "laundry-heap": (laundry, "prop"),
    "sheet": (sheet_long, "furniture"),
    "sheet-short": (sheet_short, "furniture"),
    "workbench": (workbench, "furniture"),
    "wood-pile": (wood_pile, "furniture"),
    "jam-shelves": (jam_shelves, "furniture"),
    # Cellar.
    "giant-cask": (cask, "furniture"),
    "barrel": (barrel, "furniture"),
    "wine-rack": (wine_rack, "furniture"),
    "root-bin": (root_bin, "furniture"),
}


if __name__ == "__main__":
    asked = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    for name in asked or PIECES:
        make, kind = PIECES[name]

        def model(low):
            m = Piece(name, low)
            make(m)
            return m.mesh()

        kit.export(f"{kind}/{name}", {name: model}, glow={"fire": {"image": fire(), "strength": 1.6}} if name == "boiler" else None)
