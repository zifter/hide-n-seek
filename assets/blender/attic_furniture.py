"""Furniture of the attic, to the sizes in assets/HOUSE.md. The landmark is the model aeroplane.

    blender -b --factory-startup --python-exit-code 1 -P assets/blender/attic_furniture.py -- [name ...]
"""
import os
import sys
from math import pi

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit  # noqa: E402
from cellar import NAIL, OAK, OAK_DARK, OAK_PALE, relief, rounded  # noqa: E402
from house_kit import UP, Piece, bend, ripple, turn, unit  # noqa: E402

RED, CREAM, TEAL, MUSTARD = (0.95, 0.155, 0.075), (1.0, 0.95, 0.86), (0.10, 0.26, 0.33), (0.98, 0.60, 0.13)
TAN, BROWN = (0.62, 0.42, 0.28), (0.26, 0.17, 0.12)
ALONG_X = np.array([[0, 0, 1], [1, 0, 0], [0, 1, 0]], float)  # local Z -> x, X -> y, Y -> z
ALONG_Y = np.array([[-1, 0, 0], [0, 0, 1], [0, 1, 0]], float)  # local Z -> y, X -> -x, Y -> z


def loft(m, mat, rings, along, tint=1.0, centre=None):
    """A skin over closed outlines (rings, points, 3)."""
    P = np.asarray(rings, float)
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P[len(P) // 2], axis=0), axis=1))]
    c = P[:, :-1].mean(1, keepdims=True) if centre is None else centre
    m.grid(mat, P, s[None], np.asarray(along, float)[:, None], P - c, tint, (False, True))


# ---------------------------------------------------------------- the aeroplane

def plane(m):
    """A big model aeroplane on two trestles: red fabric, cream wings, a copper engine."""
    k = m.pick(4, 2)

    def ring(y, w, lo, hi):
        r = min(0.13, w * 0.75, (hi - lo) * 0.36)
        p, _ = rounded(w, r, k, hy=(hi - lo) / 2)
        return np.stack([p[:, 0], 0 * p[:, 0] + y, (hi + lo) / 2 + p[:, 1]], -1)

    hull = [(-1.27, 0.085, 0.70, 0.945), (-1.10, 0.120, 0.655, 0.948), (-0.90, 0.155, 0.61, 0.95), (-0.55, 0.205, 0.55, 0.95), (-0.15, 0.240, 0.512, 0.95), (0.25, 0.25, 0.50, 0.95), (0.95, 0.25, 0.50, 0.95)]
    # A cream band before the tail; hard edges need the station twice.
    band = [(-1.27, RED), (-1.10, RED), (-0.90, CREAM), (-0.55, RED), (-0.15, RED), (0.25, RED), (0.95, RED)]
    for (a, b), t in zip(zip(hull, hull[1:]), [RED, CREAM, RED, RED, RED, RED]):
        loft(m, "canvas", [ring(*a), ring(*b)] if m.low else [ring(*(np.array(a) * (1 - f) + np.array(b) * f)) for f in (0, 0.5, 1)], [a[0], b[0]] if m.low else [a[0], (a[0] + b[0]) / 2, b[0]], t)
    p = ring(*hull[0])
    m.fan("canvas", p[:-1], (0, -1, 0), RED)
    if not m.low:
        # Stitched seams over the frames.
        for y in (-0.72, -0.36, 0.0, 0.36, 0.66):
            i = next(j for j in range(len(hull) - 1) if hull[j][0] <= y <= hull[j + 1][0])
            f = (y - hull[i][0]) / (hull[i + 1][0] - hull[i][0])
            q = np.array(hull[i]) * (1 - f) + np.array(hull[i + 1]) * f
            g = [ring(y + d, q[1] + o, q[2] - o, min(q[3] + o, 0.955)) for d, o in ((-0.014, -0.001), (-0.010, 0.0035), (0.010, 0.0035), (0.014, -0.001))]
            loft(m, "canvas", g, [0, 0.005, 0.025, 0.03], np.array(RED) * 0.72)
    # Engine: a copper ring with seven cylinders in the dark behind the propeller.
    cowl = [(0.950, 0.0), (0.956, 0.006), (1.10, 0.005), (1.17, -0.012), (1.20, -0.035), (1.19, -0.055), (1.06, -0.06)]
    g = [ring(y, 0.25 + o, 0.50 - o, 0.95 + o) for y, o in cowl]
    c = np.array([0, 1.10, 0.725])
    loft(m, "copper", g[:5], [q[0] for q in cowl[:5]], (0.95, 0.95, 0.95))
    P = np.array(g[4:])
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P[0], axis=0), axis=1))]
    m.grid("copper", P, s[None], np.array([[0], [0.02], [0.15]]), c - P, (0.55, 0.5, 0.5), (False, True))
    m.fan("canvas", ring(1.062, 0.192, 0.558, 0.892)[:-1], (0, 1, 0), (0.05, 0.04, 0.035))
    n = 7
    if not m.low:
        for i in range(n):
            a = 2 * pi * i / n + pi / 2
            d = np.array([np.cos(a), 0, np.sin(a)])
            q = [c + [0, 0.0, 0] + d * r for r in (0.05, 0.078, 0.082, 0.108, 0.112, 0.138, 0.142, 0.155)]
            m.tube("copper", np.array(q) + [0, 0.02, 0], [0.026, 0.026, 0.036, 0.036, 0.027, 0.027, 0.036, 0.036], 6, tint=(0.42, 0.40, 0.42))
        for x in (-1, 1):
            m.tube("copper", bend([(x * 0.22, 0.90, 0.60), (x * 0.245, 0.80, 0.575), (x * 0.243, 0.45, 0.575)], 0.05, 3), 0.014, 6, tint=(0.8, 0.8, 0.8), caps=True)
    # Propeller and spinner.
    z = 0.725
    m.lathe("copper", [(0.05, 1.10), (0.05, 1.235), (0.044, 1.262), (0.026, 1.286), (0, 1.297)], 14, (0, 0, z), ALONG_Y, (1, 1, 1))
    for s in (1, -1):
        r = np.linspace(0.03, 0.218, m.pick(8, 4))
        w = 0.034 * np.sin(np.clip((r - 0.0) / 0.225, 0, 1) * pi * 0.86) ** 0.6 + 0.004
        tw = np.linspace(0.75, 0.25, len(r))
        for d in (1, -1):
            P = np.stack([np.stack([s * w * e, 1.236 + d * 0.006 * (1 - abs(e)) + s * w * e * tw * 0.35, z + s * r], -1) for e in (-1, -0.4, 0.4, 1)], 1)
            tint = np.ones((len(r), 4, 3)) * (OAK * 1.25)
            tint[r > 0.185] = np.array(MUSTARD) * [1.2, 1.2, 1.0]
            m.grid("oak", P, P[..., 0], P[..., 2], (0, d, 0), tint)
    # Tail: rudder and a short tailplane.
    fin = np.array([(-1.05, 0.70), (-1.05, 0.945), (-1.24, 0.95), (-1.297, 0.90), (-1.297, 0.62), (-1.25, 0.575), (-1.16, 0.60)])
    slab(m, "canvas", fin, 0.032, 0, CREAM)
    if not m.low:
        for s in (1, -1):
            P = np.array([[(s * 0.0175, y, z0) for z0 in (0.70, 0.90)] for y in (-1.285, -1.21)])
            m.grid("canvas", P, P[..., 1], P[..., 2], (s, 0, 0), RED)
    for s in (1, -1):
        q = np.array([(0.06, -0.98), (0.20, -1.03), (0.249, -1.09), (0.249, -1.20), (0.21, -1.25), (0.06, -1.25)]) * [s, 1]
        flat(m, "canvas", q, 0.80, 0.83, CREAM)
    for s in (1, -1):
        wing(m, s)
    # Two cockpits under laced covers, flush with the back, so that nothing trips a mouse.
    for y in (0.22, -0.32):
        t = np.linspace(0, 2 * pi, m.pick(20, 8) + 1)
        e = np.stack([np.cos(t) * 0.150, np.sin(t) * 0.19, 0 * t], -1)
        rows = m.pick([(1.0, 0.944), (0.990, 0.957), (0.90, 0.959), (0.86, 0.953), (0.0, 0.954)], [(1.0, 0.944), (0.97, 0.958), (0.86, 0.953), (0, 0.953)])
        P = np.stack([e * [r, r, 1] + [0, y, h] for r, h in rows], 1)
        tint = np.ones((len(t), len(rows), 3)) * BROWN
        tint[:, -2:] = np.array(TAN) * 0.8
        m.grid("canvas", P, P[..., 0], P[..., 1], e[:, None] * 0.2 + UP, tint, (True, False))
        m.rivets("copper", [(np.cos(a) * 0.118, y + np.sin(a) * 0.15, 0.953) for a in np.arange(8) * pi / 4 + pi / 8], UP, 0.009, 0.005)
    # Trestles.
    for y, top in ((0.95, 0.505), (-0.95, 0.60)):
        m.block("oak", (-0.119, y - 0.048, 0), (0.119, y + 0.048, 0.05), 0.006, OAK, "x")
        m.block("oak", (-0.119, y - 0.045, 0.43), (0.119, y + 0.045, top + 0.02), 0.006, OAK, "x", under=True)
        for s in (1, -1):
            m.board("oak", (s * 0.092, y, 0.045), (s * 0.058, y, 0.435), 0.05, 0.045, (0, 1, 0), 0.005, OAK * 0.92, (False, False))
        m.board("oak", (-0.075, y, 0.22), (0.075, y, 0.22), 0.05, 0.03, (0, 1, 0), 0.004, OAK * 0.8, (False, False))


def slab(m, mat, loop, t, x, tint):
    """An upright plate over an outline of (y, z)."""
    c = loop.mean(0)
    for s in (1, -1):
        P = np.stack([np.stack([0 * loop[:, 0] + x + s * t / 2, loop[:, 0], loop[:, 1]], -1), np.broadcast_to([x + s * t / 2, *c], (len(loop), 3))], 1)
        P = np.concatenate([P, P[:1]])
        m.grid(mat, P, P[..., 1], P[..., 2], (s, 0, 0), tint, (True, False))
    q = np.vstack([loop, loop[:1]])
    P = np.stack([np.stack([0 * q[:, 0] + x + s * t / 2, q[:, 0], q[:, 1]], -1) for s in (1, -1)], 1)
    m.grid(mat, P, np.array([[0, t]]), np.r_[0, np.cumsum(np.hypot(*np.diff(q, axis=0).T))][:, None], P - [x, *c], tint)


def flat(m, mat, loop, z0, z1, tint):
    """A lying plate over an outline of (x, y)."""
    c = loop.mean(0)
    q = np.vstack([loop, loop[:1]])
    for z, s in ((z1, 1), (z0, -1)):
        P = np.stack([np.concatenate([q, 0 * q[:, :1] + z], 1), np.broadcast_to([*c, z], (len(q), 3))], 1)
        m.grid(mat, P, P[..., 0], P[..., 1], (0, 0, s), tint, (True, False))
    P = np.stack([np.concatenate([q, 0 * q[:, :1] + z], 1) for z in (z0, z1)], 1)
    m.grid(mat, P, np.array([[0, z1 - z0]]), np.r_[0, np.cumsum(np.hypot(*np.diff(q, axis=0).T))][:, None], P - [*c, (z0 + z1) / 2], tint)


def wing(m, s):
    """A stubby wing with a flat top, ribs under the fabric, a red tip and a roundel."""
    ribs = np.linspace(0.46, 1.18, 4)
    X = [0.20]
    for r in m.pick(ribs, []):
        X += [r - 0.012, r, r + 0.012]
    X += [1.30, 1.30, 1.40, 1.48, 1.54, 1.58, 1.598] if not m.low else [1.30, 1.30, 1.45, 1.55, 1.598]
    X = np.array(X)
    c = 0.35 * np.sqrt(np.clip(1 - (np.clip(X - 1.32, 0, None) / 0.30) ** 2, 0, 1))
    sec = np.array(m.pick([(1.0, 0.030), (0.990, 0.052), (0.93, 0.072), (0.80, 0.0795), (0.0, 0.08), (-0.75, 0.0795), (-1.0, 0.045), (-0.9, 0.020), (0.0, 0.001), (0.85, 0.001), (0.97, 0.012), (1.0, 0.030)],
                          [(1.0, 0.035), (0.85, 0.079), (-0.75, 0.079), (-1.0, 0.045), (-0.8, 0.002), (0.85, 0.002), (1.0, 0.035)]))
    P = np.stack([np.stack([0 * X + s * x, 0 * X + a * q, 0 * X + 0.5 + h], -1)[0] for x, q in zip(X, c) for a, h in sec]).reshape(len(X), len(sec), 3)
    tint = np.ones((len(X), len(sec), 3)) * CREAM
    if not m.low:
        for r in ribs:
            tint[np.abs(X - r) < 0.002] *= 0.74
    split = len(X) - (6 if not m.low else 4)
    ln = np.r_[0, np.cumsum(np.hypot(sec[1:, 0] * 0.35 - sec[:-1, 0] * 0.35, np.diff(sec[:, 1])))]
    o = P - np.array([0, 0, 0.54]) * 1.0
    o[..., 0] = 0
    o[..., 2] *= 6
    m.grid("canvas", P[:split], ln[None], X[:split, None], o[:split], tint[:split], (False, True))
    m.grid("canvas", P[split:], ln[None], X[split:, None], o[split:], RED, (False, True))
    tip = P[-1, :-1]
    m.fan("canvas", np.vstack([tip, tip[-1:]]) if len(tip) % 2 else tip, (s, 0, 0), RED, np.array([0, 1.0, 0]), UP)
    t = np.linspace(0, 2 * pi, m.pick(24, 12) + 1)
    for r0, r1, col in ((0.135, 0.20, TEAL), (0.07, 0.135, CREAM), (0.0, 0.07, MUSTARD)):
        for z, d in ((0.5835, 1),):
            P = np.stack([np.stack([s * 0.86 + np.cos(t) * r, np.sin(t) * r, 0 * t + z], -1) for r in (r0, r1)], 1)
            m.grid("canvas", P, P[..., 0], P[..., 1], (0, 0, d), col, (True, False))


# ---------------------------------------------------------------- chimney

def chimney(m):
    """A brick stack with a stone foot, a soot door and a copper pan on a nail."""
    def shaft(mat, a, b, tint=1.0):
        """Four sides between (half width, height) a and b, courses level all around."""
        for i in range(4):
            R = turn("z", i * pi / 2)
            P = np.array([[(-w, w, z), (0, w, z), (w, w, z)] for w, z in (a, b)])
            ln = np.hypot(b[0] - a[0], b[1] - a[1])
            v = np.array([a[1], a[1] + ln])[:, None]
            m.grid(mat, P @ R.T, v, P[..., 0] + i * 0.37, np.array([0, 1, 0.3 if a[1] < 1 else -0.3]) @ R.T, tint, shift=False)

    s = 0.562
    stone = (0.55, 0.55, 0.58)
    shaft("stone", (0.598, 0.0), (0.598, 0.26), stone)
    shaft("stone", (0.598, 0.26), (s, 0.32), np.array(stone) * 1.15)
    wall = (0.80, 0.76, 0.76)
    shaft("brick", (s, 0.32), (s, 2.08), wall)
    for w0, w1, z0, z1 in ((s, 0.575, 2.08, 2.16), (0.575, 0.588, 2.16, 2.24), (0.588, 0.599, 2.24, 2.5)):
        shaft("brick", (w0, z0), (w1, z0 + 0.001), 0.4)
        shaft("brick", (w1, z0 + 0.001), (w1, z1), np.array(wall) * 0.92)
    q = np.array([[(x, y, 2.4995) for x in (-0.599, 0.599)] for y in (-0.599, 0.599)])
    m.grid("brick", q, q[..., 0], q[..., 1], UP, 0.5)
    # Soot door on the side that faces the room.
    for x0, z0, w, h, t in ((0.0, 0.66, 0.36, 0.32, 0.016), (0.0, 0.66, 0.28, 0.24, 0.028)):
        m.board("iron", (x0 - w / 2, s + t / 2 - 0.002, z0), (x0 + w / 2, s + t / 2 - 0.002, z0), h, t, (0, 1, 0), 0.0035, (1.0, 0.98, 0.95), under=False)
    m.tube("copper", bend([(0.09, s + 0.02, 0.70), (0.09, s + 0.034, 0.70), (0.09, s + 0.034, 0.62), (0.09, s + 0.02, 0.62)], 0.01, 3), 0.006, 6, 4)
    m.rivets("iron", [(x, s + 0.014, z) for x in (-0.16, 0.16) for z in (0.52, 0.80)], (0, 1, 0), 0.010, 0.006)
    # Anchor plates of the tie rods on the other sides, where the eye would otherwise find nothing.
    for i in (1, 3):
        R = turn("z", i * pi / 2)
        for a in (pi / 4, -pi / 4):
            d = np.array([np.sin(a), 0, np.cos(a)]) * 0.17
            c = np.array([0, s + (0.008 if a > 0 else 0.013), 1.45])
            m.board("iron", (c - d) @ R.T, (c + d) @ R.T, 0.05, 0.018, np.array([0, 1.0, 0]) @ R.T, 0.004, (0.9, 0.88, 0.85), under=False)
        m.rivets("iron", [np.array([0, s + 0.021, 1.45]) @ R.T], np.array([0, 1.0, 0]) @ R.T, 0.026, 0.012, 1.0, 8)
    # The pan.
    c = np.array([-0.24, s, 1.42])
    m.lathe("copper", [(0.150, 0.002), (0.158, 0.012), (0.156, 0.026), (0.146, 0.031)], 24, c, ALONG_Y, 1.0, low_n=12)
    g = m.lathe("copper", [(0.146, 0.031), (0.10, 0.034), (0.0, 0.0355)], 24, c, ALONG_Y, 1.0, low_n=12)
    g["U"], g["V"] = g["P"][..., 0], g["P"][..., 2]  # the metal does not run to the middle
    m.board("copper", c + [0, 0.0165, 0.156], c + [0, 0.0165, 0.40], 0.026, 0.010, (0, 1, 0), 0.002, 0.8, under=False)
    m.rivets("iron", [c + [0, 0.004, 0.40]], (0, 1, 0), 0.014, 0.028)


# ---------------------------------------------------------------- luggage

def trunk(m):
    """A travelling trunk with a flat lid: canvas panels, oak slats, brass corners."""
    a, b, h, lid = 0.55, 0.32, 0.5, 0.36
    e = 0.012
    for z0, z1 in ((0.012, lid - 0.004), (lid + 0.004, h - 0.010)):
        m.block("canvas", (-a + e, -b + e, z0), (a - e, b - e, z1), 0.008, TEAL, "x")
    trim = np.array(OAK) * 0.95
    # Edges.
    for z0, z1 in ((0.0, 0.045), (lid - 0.036, lid - 0.002), (lid + 0.002, lid + 0.034), (h - 0.036, h - 0.001)):
        for s in (1, -1):
            m.bar("oak", (-a + 0.02, s * (b - e), (z0 + z1) / 2), (a - 0.02, s * (b - e), (z0 + z1) / 2), z1 - z0, e - 0.002, (0, s, 0), trim, 0.8, 0.002)
            m.bar("oak", (s * (a - e), -b + 0.02, (z0 + z1) / 2), (s * (a - e), b - 0.02, (z0 + z1) / 2), z1 - z0, e - 0.002, (s, 0, 0), trim, 0.8, 0.002)
    for s in (1, -1):
        for t in (1, -1):
            for z0, z1 in ((0.0, lid - 0.002), (lid + 0.002, h - 0.002)):
                m.bar("oak", (s * (a - 0.034), t * (b - e), z0), (s * (a - 0.034), t * (b - e), z1), 0.04, e - 0.003, (0, t, 0), trim, 0.8, 0.002)
                m.bar("oak", (s * (a - e), t * (b - 0.034), z0), (s * (a - e), t * (b - 0.034), z1), 0.04, e - 0.003, (s, 0, 0), trim, 0.8, 0.002)
    # Slats over the lid and down the front and back.
    for x in (-0.27, 0.27):
        m.bar("oak", (x, -b + 0.008, h - 0.0105), (x, b - 0.008, h - 0.0105), 0.07, 0.010, UP, OAK_PALE * 0.72, 0.86, 0.002)
        for s in (1, -1):
            for z0, z1 in ((0.0, lid - 0.002), (lid + 0.002, h - 0.002)):
                m.bar("oak", (x, s * (b - e), z0), (x, s * (b - e), z1), 0.07, 0.0115, (0, s, 0), OAK_PALE * 0.72, 0.86, 0.002)
            m.rivets("brass", [(x, s * (b - 0.001), z) for z in (0.05, 0.31, 0.41)], (0, s, 0), 0.010, 0.006)
    for y in (-0.20, 0.20):
        m.bar("oak", (-a + 0.01, y, h - 0.0105), (a - 0.01, y, h - 0.0105), 0.05, 0.0075, UP, OAK_PALE * 0.66, 0.86, 0.002)
    # Brass corners, lock and side handles.
    for sx in (1, -1):
        for sy in (1, -1):
            for z0, z1 in ((0.0, 0.075), (h - 0.075, h)):
                m.block("brass", (min(sx * a, sx * (a - 0.075)), min(sy * b, sy * (b - 0.075)), z0), (max(sx * a, sx * (a - 0.075)), max(sy * b, sy * (b - 0.075)), z1 - 0.0005), 0.010, 0.85, "z")
    m.board("brass", (-0.05, b - 0.002, lid - 0.005), (0.05, b - 0.002, lid - 0.005), 0.10, 0.020, (0, 1, 0), 0.004, 0.95, under=False)
    m.rivets("brass", [(0, b + 0.007, lid - 0.022)], (0, 1, 0), 0.016, 0.0025, 0.6, 8)
    if not m.low:
        for s in (1, -1):
            m.tube("canvas", bend([(s * (a - 0.012), -0.10, 0.25), (s * (a - 0.004), -0.085, 0.25), (s * (a - 0.004), -0.06, 0.225), (s * (a - 0.004), 0.06, 0.225), (s * (a - 0.004), 0.085, 0.25), (s * (a - 0.012), 0.10, 0.25)], 0.012, 2), 0.011, 6, tint=BROWN)
            m.rivets("brass", [(s * (a - 0.012), y, 0.25) for y in (-0.10, 0.10)], (s, 0, 0), 0.022, 0.012, 0.9, 7)
        # Labels of journeys the family never talks about.
        for x, z, w, h2, col, g in ((-0.12, 0.17, 0.17, 0.11, MUSTARD, 0.12), (0.10, 0.22, 0.13, 0.10, CREAM, -0.16), (0.41, 0.17, 0.12, 0.12, RED, 0.08)):
            label(m, (x, b - e + 0.001, z), w, h2, col, g)


def label(m, at, w, h, col, g, way=1):
    """A paper label on a face towards +y, or -y: a border, a field and a small mark."""
    R = turn("y", g)
    for k, t, y in ((1.0, CREAM, 0.0008), (0.86, np.array(col) * 0.9, 0.0018), (0.34, CREAM if col is not CREAM else TEAL, 0.0028)):
        P = np.array([[(x * w * k / 2, y * way, z * h * (k if k > 0.5 else 0.22) / 2) for x in (-1, 1)] for z in (-1, 1)]) @ R.T + at
        m.grid("canvas", P, P[..., 0], P[..., 2], (0, way, 0), t)


def case(m, y0, y1, h, mat, tint, trim, seam):
    """A suitcase on its edge, the lid towards +y, its handle folded flat on top."""
    a, top = 0.348, h - 0.022
    k = m.pick(3, 1)
    p, N = rounded(a, 0.035, k, hy=top / 2)
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
    d = y1 - y0
    cut = y0 + d * 0.62
    e = 0.012
    rows = [(0.003, -e), (0.006, -e * 0.3), (e, 0), (cut - y0 - 0.007, 0), (cut - y0 - 0.004, -0.007), (cut - y0 + 0.004, -0.007), (cut - y0 + 0.007, 0), (d - e, 0), (d - 0.006, -e * 0.3), (d - 0.003, -e)] if not m.low else [(0.003, -e), (e, 0), (d - e, 0), (d - 0.003, -e)]
    P = np.stack([np.stack([p[:, 0] + N[:, 0] * o, 0 * s + y0 + y, top / 2 + 0.001 + p[:, 1] + N[:, 1] * o], -1) for y, o in rows], 1)
    out = np.stack([N[:, 0], 0 * s, N[:, 1]], -1)[:, None] + 0 * P
    out[:, 0, 1], out[:, -1, 1] = -1, 1
    m.grid(mat, P, np.array([[r[0] for r in rows]]), s[:, None], out, tint, (True, False))
    for y, q, n in ((0, 0, -1), (-1, -1, 1)):
        m.fan(mat, P[:-1, q], (0, n, 0), tint)
    # Leather corners, straps and brass.
    for sx in (1, -1):
        for z in (0.0, top):
            lo = (min(sx * (a + 0.001), sx * (a - 0.075)), y0, max(z - 0.075, 0.0) if z else 0.0)
            hi = (max(sx * (a + 0.001), sx * (a - 0.075)), y1, z + 0.002 if z else 0.075)
            m.block("leather", lo, hi, 0.014, trim, "y", under=True)
    for x in (-0.18, 0.18):
        m.bar("leather", (x, y0 + 0.004, top + 0.0005), (x, y1 - 0.004, top + 0.0005), 0.045, 0.006, UP, np.array(trim) * 0.9, 0.9, 0.003)
        m.bar("leather", (x, y1 - 0.0045, 0.01), (x, y1 - 0.0045, top), 0.045, 0.0045, (0, 1, 0), np.array(trim) * 0.9, 0.9, 0.003)
        m.bar("leather", (x, y0 + 0.0045, 0.01), (x, y0 + 0.0045, top), 0.045, 0.0045, (0, -1, 0), np.array(trim) * 0.9, 0.9, 0.003)
        z = top - 0.085
        m.board("brass", (x - 0.028, y1 - 0.001, z), (x + 0.028, y1 - 0.001, z), 0.04, 0.008, (0, 1, 0), 0.002, 0.95, under=False)
    y = (y0 + y1) / 2 - 0.03
    m.tube("leather", bend([(-0.085, y, top), (-0.075, y, top + 0.011), (0.075, y, top + 0.011), (0.085, y, top)], 0.01, 2), 0.0105, 7, 4, np.array(trim) * 0.75)
    m.rivets("brass", [(x, y, top) for x in (-0.09, 0.09)], UP, 0.017, 0.009, 0.95, 8)


def suitcases(m):
    """Three suitcases side by side, a stair for mice."""
    case(m, -0.449, -0.153, 0.9, "canvas", (0.62, 0.20, 0.13), (0.42, 0.33, 0.30), 0)
    case(m, -0.149, 0.149, 0.6, "leather", (0.85, 0.80, 0.75), (0.38, 0.30, 0.28), 0)
    case(m, 0.153, 0.449, 0.3, "canvas", (0.17, 0.40, 0.47), (0.55, 0.45, 0.42), 0)
    if not m.low:
        label(m, (0.02, 0.149, 0.45), 0.17, 0.11, MUSTARD, 0.10)
        label(m, (-0.03, -0.152, 0.72), 0.16, 0.11, TEAL, -0.12)
        label(m, (0.05, -0.449, 0.58), 0.19, 0.13, MUSTARD, 0.13, -1)
        label(m, (-0.07, -0.449, 0.36), 0.15, 0.15, TEAL, -0.09, -1)


# ---------------------------------------------------------------- carpets

def carpets(m):
    """Two rolled carpets with a lane between them."""
    INDIGO, ROSE, SAND, SAGE = (0.10, 0.15, 0.36), (0.72, 0.13, 0.12), (1.0, 0.82, 0.55), (0.24, 0.42, 0.30)
    for y, w, main, second, seed in ((0.275, 0.175, ROSE, INDIGO, 1), (-0.55, 0.20, INDIGO, ROSE, 2)):
        a, b, zc = w - 0.012, 0.188, 0.2
        n = m.pick(20, 10)
        t = np.linspace(0, 2 * pi, n + 1) + 0.9
        # The free edge of the wool lies on the roll.
        step = np.linspace(0.0, 1.0, n + 1) * 0.016
        cuts = [-0.990, -0.95, -0.90, -0.78, -0.74, -0.44, -0.40, -0.36, -0.32, -0.28, -0.05]
        edges = [c for c in cuts for _ in (0, 1)][1:]
        cols = [q for c in (SAND, second, SAND, second, main, SAGE, SAND, second, SAND, main) for q in (c, c)]
        X = np.array(edges + [-e for e in edges[::-1]])
        band = cols[:-1] + [None] + [SAGE] + [None] + cols[:-1][::-1]
        for i in range(len(X) - 1):
            if X[i + 1] - X[i] < 1e-6:
                continue
            xs = np.array([X[i], X[i + 1]])
            P = np.stack([np.stack([0 * t + x, y + (a - step) * np.cos(t), zc + (b - step) * np.sin(t)], -1) for x in xs])
            tint = band[i]
            m.grid("wool", P, t[None] * w, xs[:, None], P - [0, y, zc], tint, shift=False)
        # The step at the free edge.
        c, s = np.cos(t[0]), np.sin(t[0])
        P = np.array([[(x, y + (a - o) * c, zc + (b - o) * s) for o in (0, 0.016)] for x in (-0.990, 0.990)])
        m.grid("wool", P, np.array([[0, 0.016]]), P[..., 0], (0, s, -c), np.array(main) * 0.6)
        # Ends: the turns of the roll.
        k = m.pick(4, 2)
        rr = np.linspace(1, 0.12, k * 2)
        for d in (1, -1):
            P = np.stack([np.stack([0 * t + d * (0.990 - (0.012 if i % 2 else 0.0)), y + (a - step) * r * np.cos(t), zc + (b - step) * r * np.sin(t)], -1) for i, r in enumerate(rr)], 1)
            tint = np.ones((n + 1, len(rr), 3)) * SAND * 0.8
            tint[:, 1::2] = np.array(second) * 0.45
            m.grid("wool", P, P[..., 1], P[..., 2], (d, 0, 0), tint, (False, False))
            if not m.low:
                # Fringe.
                for q in np.linspace(0, 2 * pi, 15)[:-1]:
                    c = np.array([d * 0.989, y + (a - 0.012) * np.cos(q), zc + (b - 0.012) * np.sin(q)])
                    m.bar("canvas", c, c + [d * 0.0100, 0, -0.002], 0.016, 0.004, (0, np.cos(q), np.sin(q)), SAND, 0.6)
        for x in (-0.55, 0.52):
            q = np.linspace(0, 2 * pi, m.pick(20, 8) + 1)
            P = np.stack([0 * q + x + 0.01 * np.sin(q), y + (w - 0.0095) * np.cos(q), zc + 0.1905 * np.sin(q)], -1)
            m.tube("canvas", P, 0.0095, 6, 3, (0.95, 0.78, 0.5), closed=True)
            if not m.low:
                m.lump("canvas", (x, y + (w - 0.02) * np.cos(1.1), zc + 0.183 * np.sin(1.1)), 0.018, 6, 4, tint=(0.9, 0.72, 0.45))


# ---------------------------------------------------------------- crates

def crates(m):
    """Two slatted crates; each lid is flat."""
    slatted(m, (-0.4, -0.4, 0.0), (0.4, 0.4, 0.46), OAK_PALE * 0.72, 4)
    slatted(m, (-0.4, -0.4, 0.46), (0.1, 0.4, 0.92), np.array(OAK) * 1.05, 3)
    if not m.low:
        # An arrow stencilled on the lower one, a wedge of cheese on the upper one.
        y = 0.4 - 0.0035
        for q, c in ((np.array([(-0.025, -0.07), (0.025, -0.07), (0.025, 0.0), (0.065, 0.0), (0.0, 0.075), (-0.065, 0.0), (-0.025, 0.0)]), (0.19, 0.235)), (np.array([(-0.09, -0.045), (0.09, -0.045), (0.09, 0.01), (0.03, 0.055), (-0.09, 0.0)]), (-0.15, 0.69))):
            mid = np.array([0.0, 0.012])
            P = np.stack([np.stack([c[0] + p[:, 0], 0 * p[:, 0] + y, c[1] + p[:, 1]], -1) for p in (np.vstack([q, q[:1]]), np.broadcast_to(mid, (len(q) + 1, 2)))], 1)
            m.grid("oak", P, P[..., 2], P[..., 0], (0, 1, 0), (1.1, 1.05, 1.0), (True, False))


def slatted(m, lo, hi, tint, rows):
    lo, hi = np.array(lo, float), np.array(hi, float)
    c, h = (lo + hi) / 2, (hi - lo) / 2
    rows = m.pick(rows, 1)
    H = hi[2] - lo[2]
    for ax in (0, 1):
        for s in (1, -1):
            n = np.eye(3)[1 - ax] * s
            along = np.eye(3)[ax]
            half, off = h[ax], h[1 - ax]
            face = c * [1, 1, 0] + n * off + UP * lo[2]
            # Dark inside, then slats, then battens at the corners.
            q = half - 0.03
            P = np.array([[face - n * 0.03 + along * x + UP * z for x in (-q, q)] for z in (0.01, H - 0.03)])
            m.grid("oak", P, P[..., 2], P[..., 0] + P[..., 1], n, (0.09, 0.07, 0.055))
            dz = (H - 0.04) / rows
            for i in range(rows):
                p = face - n * 0.014 + UP * (0.012 + dz * (i + 0.5))
                r = half - (0.012 if ax == 0 else 0.0245)
                m.board("oak", p - along * r, p + along * r, dz - m.pick(0.018, 0), 0.018, n, 0.004, tint, (False, False), jitter=0.08, under=False)
            for e in (1, -1):
                p = face - n * 0.0055 + along * e * (half - 0.036)
                m.bar("oak", p, p + UP * (H - 0.026), 0.07, 0.0055, n, OAK_DARK * 1.25, 0.9, 0.004)
                m.rivets("oak", [p + n * 0.005 + UP * z for z in (0.07, H - 0.09)], n, 0.008, 0.003, NAIL, 5)
    n = m.pick(5, 1)
    w = 2 * h[1] / n
    for i in range(n):
        y = lo[1] + w * (i + 0.5)
        m.board("oak", (lo[0], y, hi[2] - 0.013), (hi[0], y, hi[2] - 0.013), w - m.pick(0.007, 0), 0.026, UP, 0.004, tint * 1.08, jitter=0.07, under=False)
        m.rivets("oak", [(x, y, hi[2]) for x in (lo[0] + 0.036, hi[0] - 0.036)], UP, 0.008, 0.002, NAIL, 5)


# ---------------------------------------------------------------- dummy

def dummy(m):
    """A tailor's dummy with a tape around its neck."""
    g = m.lathe("oak", [(0.198, 0.0), (0.199, 0.018), (0.190, 0.030), (0.165, 0.036), (0.150, 0.048), (0.05, 0.058), (0.030, 0.0595)], 24, tint=OAK, low_n=12)
    g["U"], g["V"] = g["P"][..., 0] + 0.3 * g["P"][..., 2], g["P"][..., 1]
    m.lathe("copper", [(0.028, 0.055), (0.028, 0.075), (0.017, 0.085), (0.017, 0.42), (0.026, 0.43), (0.026, 0.47), (0.017, 0.48), (0.017, 0.83)], 10, low_n=6)
    prof = np.array([(0.150, 0.803), (0.185, 0.815), (0.197, 0.87), (0.190, 0.94), (0.155, 1.02), (0.133, 1.09), (0.146, 1.17), (0.178, 1.26), (0.184, 1.31), (0.172, 1.37), (0.130, 1.42), (0.075, 1.445), (0.058, 1.46), (0.057, 1.475)])
    if m.low:
        prof = prof[[0, 2, 4, 5, 7, 8, 10, 12, 13]]
    n = m.pick(24, 10)
    t = np.linspace(0, 2 * pi, n + 1)
    ring = np.stack([np.cos(t), np.sin(t) * 0.74, 0 * t], -1)
    P = ring[:, None] * prof[None, :, :1] + UP * prof[None, :, 1:]
    tint = np.ones((n + 1, len(prof), 3)) * (0.93, 0.80, 0.62)
    if not m.low:
        tint[::4] *= 0.84  # seams between the panels
        tint[:, 5] *= 0.88
    ln = np.r_[0, np.cumsum(np.hypot(*np.diff(prof, axis=0).T))]
    m.grid("linen", P, t[:, None] * 0.18, ln[None], ring[:, None] + 0 * P, tint, (True, False))
    m.lathe("oak", [(0.0, 0.8035), (0.151, 0.803)], n, tint=OAK_DARK, squash=(1, 0.74), low_n=10)
    m.lathe("oak", [(0.060, 1.472), (0.062, 1.480), (0.050, 1.486), (0.020, 1.488), (0.016, 1.492), (0.0, 1.499)], 16, tint=OAK, low_n=8)
    m.lathe("copper", [(0.186, 0.806), (0.1895, 0.812), (0.1925, 0.826), (0.1905, 0.830)], 24, squash=(1, 0.755), low_n=10)

    def on(x, z, off=0.004):
        r = np.interp(z, prof[:, 1], prof[:, 0])
        return np.array([x, 0.74 * np.sqrt(max(r * r - x * x, 0)) + off, z])

    if not m.low:
        for s, end in ((1, 0.93), (-1, 1.08)):
            z = np.linspace(1.445, end, 12)
            x = s * np.interp(z, [end, 1.30, 1.445], [0.075, 0.078, 0.045])
            p = np.array([on(a, b) for a, b in zip(x, z)])
            w = np.array([0.011, 0, 0])
            tint = np.ones((12, 2, 3)) * MUSTARD
            tint[1::2] *= 0.8
            P = np.stack([p - w, p + w], 1)
            m.grid("linen", P, np.array([[0, 0.022]]), z[:, None], (0, 1, 0), tint)
        a = np.linspace(-0.25, pi + 0.25, 11)
        q = np.stack([0.063 * np.cos(a + pi), 0.048 * np.sin(a + pi) - 0.0, 0 * a + 1.458], -1)
        P = np.stack([q, q * [1.12, 1.12, 1] - [0, 0, 0.014]], 1)
        m.grid("linen", P, np.array([[0, 0.022]]), a[:, None] * 0.06, P * [1, 1, 0] + UP * 0.05, MUSTARD)
        m.rivets("copper", [on(0.0, z, 0.0) for z in (0.93, 1.02, 1.17, 1.26, 1.35)], (0, 1, 0), 0.009, 0.006)


PIECES = {
    "model-plane": (plane, "furniture"),
    "chimney": (chimney, "furniture"),
    "trunk": (trunk, "furniture"),
    "suitcases": (suitcases, "furniture"),
    "rolled-carpets": (carpets, "furniture"),
    "crate-stack": (crates, "furniture"),
    "tailor-dummy": (dummy, "furniture"),
}


if __name__ == "__main__":
    asked = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    for name in asked or PIECES:
        make, kind = PIECES[name]

        def model(low):
            m = Piece(name, low)
            make(m)
            return m.mesh()

        kit.export(f"{kind}/{name}", {name: model})
