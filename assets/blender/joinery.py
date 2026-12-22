"""Furniture parts on top of kit.py: panelled fronts, mouldings, turned legs, cushions, handles.

Flat parts are drawn facing +z around the origin; place them with `with m.at(...)`.
"""
import math

import numpy as np

from kit import TAU, unit


def flat(m, key, x0, x1, y0, y1, z=0.0, grain=0, tint=None, shift=True):
    """One rectangle facing +z."""
    P = np.array([[[x0, y0, z], [x1, y0, z]], [[x0, y1, z], [x1, y1, z]]], float)
    uv = P[..., [0, 1]] if grain == 0 else P[..., [1, 0]]
    m.grid(key, P, (0, 0, 1), uv, tint, (0, 0, 1), shift)


def rings(m, key, x0, x1, y0, y1, profile, tint=None, grain=1, fill=True, fill_tint=None):
    """Nested rectangles from the edge inwards: profile [(inset, z), ...]; closes with a flat field."""
    shift = m._shift(key)
    cx, cy, hx, hy = (x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2, (y1 - y0) / 2
    for (a, za), (b, zb) in zip(profile, profile[1:]):
        for ax, sign in ((0, -1), (0, 1), (1, -1), (1, 1)):
            def corner(inset, z, end):
                h = (hx - inset, hy - inset)
                p = [0, 0, z]
                p[ax], p[1 - ax] = sign * h[ax], end * h[1 - ax]
                return [p[0] + cx, p[1] + cy, z]
            P = np.array([[corner(a, za, -1), corner(a, za, 1)], [corner(b, zb, -1), corner(b, zb, 1)]])
            n = np.array([0.0, 0, b - a])
            n[ax] = sign * (zb - za)
            along = P[..., 1 - ax]
            across = np.array([[0, 0], [1, 1]]) * math.hypot(b - a, za - zb) + a + (1 + sign) * 0.11
            m.grid(key, P, n, np.stack([along, across], -1), tint, n, shift)
    if fill:
        i, z = profile[-1]
        flat(m, key, x0 + i, x1 - i, y0 + i, y1 - i, z, grain, fill_tint or tint)


def panelled(m, key, w, h, openings, tint=None, panel=None, depth=0.012, raised=True, lip=0.008):
    """A framed front, w x h around x 0 from y 0, its frame at z 0.

    openings: [(x0, x1, y0, y1)] in columns that share their x range; between them lies the frame.
    """
    cols = sorted({(o[0], o[1]) for o in openings})
    x = -w / 2
    for a, b in cols + [(w / 2, None)]:
        if a - x > 1e-6:
            flat(m, key, x, a, 0, h, 0, 1, tint)
        if b is None:
            break
        y = 0.0
        for o in sorted(o for o in openings if o[:2] == (a, b)) + [(a, b, h, None)]:
            if o[2] - y > 1e-6:
                flat(m, key, a, b, y, o[2], 0, 0, tint)
            y = o[3]
        x = b
    for x0, x1, y0, y1 in openings:
        s = min(x1 - x0, y1 - y0)
        prof = [(0, 0), (lip, -depth)]
        if raised and not m.low:
            prof += [(lip + s * 0.05, -depth), (lip + s * 0.05 + min(0.03, s * 0.12), -depth * 0.35)]
        rings(m, key, x0, x1, y0, y1, prof, tint, 1 if y1 - y0 > x1 - x0 else 0, True, panel)


def _runs(prof, crease):
    """Split a polyline where it turns sharply; yields index ranges and point normals (left of travel)."""
    seg = np.diff(prof, axis=0)
    n = unit(np.stack([seg[:, 1], -seg[:, 0]], -1))
    first, out = 0, []
    for i in range(1, len(seg) + 1):
        if i == len(seg) or n[i] @ n[i - 1] < math.cos(math.radians(crease)):
            s = n[first:i]
            out.append((first, i, unit(np.concatenate([s[:1], s[:-1] + s[1:], s[-1:]]))))
            first = i
    return out


def mould(m, key, x0, x1, z0, z1, profile, tint=None, sides="+x-x+z-z", crease=40):
    """A moulding around a rectangle seen from above: profile [(outset, y), ...] from bottom to top."""
    prof = np.asarray(profile, float)
    if m.low and len(prof) > 4:
        prof = prof[np.unique(np.round(np.linspace(0, len(prof) - 1, 4)).astype(int))]
    ln = np.r_[0, np.cumsum(np.linalg.norm(np.diff(prof, axis=0), axis=1))]
    c, h = np.array([(x0 + x1) / 2, (z0 + z1) / 2]), np.array([(x1 - x0) / 2, (z1 - z0) / 2])
    shift = m._shift(key)
    for a, name in ((0, "x"), (1, "z")):
        for s in (-1, 1):
            if "-+"[s > 0] + name not in sides:
                continue
            for lo, hi, n in _runs(prof, crease):
                p = prof[lo:hi + 1]
                P, N = np.zeros((len(p), 2, 3)), np.zeros((len(p), 2, 3))
                for e, end in enumerate((-1, 1)):
                    q = np.zeros((len(p), 2))
                    q[:, a] = c[a] + s * (h[a] + p[:, 0])
                    q[:, 1 - a] = c[1 - a] + end * (h[1 - a] + p[:, 0])
                    P[:, e] = np.stack([q[:, 0], p[:, 1], q[:, 1]], -1)
                    N[:, e, 0 if a == 0 else 2] = s * n[:, 0]
                    N[:, e, 1] = n[:, 1]
                uv = np.stack([P[..., 2 if a == 0 else 0], np.repeat(ln[lo:hi + 1, None], 2, 1) + a * 0.2 + s * 0.05], -1)
                m.grid(key, P, N, uv, tint, N, shift)


def slab(m, key, x0, x1, z0, z1, y0, y1, tint=None, edge=0.008, bottom=True, sides="+x-x+z-z"):
    """A table top or lid with a softened upper edge; its faces reach the given sizes."""
    e = min(edge, (y1 - y0) * 0.5)
    prof = [(0, y0), (0, y1 - e), (-e * 0.3, y1 - e * 0.3), (-e, y1)]
    if m.low:
        prof, e = [(0, y0), (0, y1)], 0
    mould(m, key, x0, x1, z0, z1, prof, tint, sides, 60)
    grain = 0 if x1 - x0 >= z1 - z0 else 1
    with m.at((0, y1, 0), pitch=-math.pi / 2):
        flat(m, key, x0 + e, x1 - e, -z1 + e, -z0 - e, 0, grain, tint)
    if bottom:
        with m.at((0, y0, 0), pitch=math.pi / 2):
            flat(m, key, x0, x1, z0, z1, 0, grain, tint)


# Profiles of turned legs: (height share, radius share).
TURNED = [(0, 0.40), (0.02, 0.50), (0.05, 0.54), (0.08, 0.46), (0.10, 0.40), (0.13, 0.42), (0.40, 0.62), (0.62, 0.80),
          (0.70, 0.80), (0.73, 0.62), (0.745, 0.60), (0.76, 0.74), (0.785, 0.80), (0.81, 0.74), (0.825, 0.62), (0.84, 0.64)]


def leg(m, key, x, z, h, size, tint=None, foot=None, foot_tint=None, sides=12):
    """A turned leg inside a square of side `size`, its upper end left square. foot: material of the tip."""
    r = size / 2
    prof = [(a * h, b * r) for a, b in (TURNED if not m.low else TURNED[1::5] + [(0.84, 0.64)])]
    if foot:
        cut = 0.06 * h
        m.lathe(foot, (x, 0, z), [(0, 0), (0, r * 0.52), (cut * 0.3, r * 0.6), (cut, r * 0.6), (cut * 1.02, r * 0.45)], sides, 1, foot_tint)
        prof = [(cut, r * 0.45)] + [p for p in prof if p[0] > cut * 1.1]
    else:
        prof = [(0, 0)] + prof
    m.lathe(key, (x, 0, z), prof, sides, 1, tint, grain_up=True)
    m.box(key, (x, 0.92 * h, z), (size - 0.003, 0.16 * h, size - 0.003), 0.004, 1, tint, "+y")


def cushion(m, key, x0, x1, z0, z1, y0, y1, tint=None, crown=0.02, corner=0.05, n=(12, 8), piping=None, pipe_r=0.004,
            buttons=(), pull=0.012, button=None, wrinkle=0.0, seed=1):
    """A filled pad: straight boxing up to y1 - crown, then a domed top. piping: (material, tint)."""
    hx, hz, cx, cz = (x1 - x0) / 2, (z1 - z0) / 2, (x0 + x1) / 2, (z0 + z1) / 2
    corner = min(corner, hx * 0.9, hz * 0.9)
    if m.low:
        n = tuple(max(3, k // 3) for k in n)
    ease = lambda k: np.sign(k) * (1 - (1 - np.abs(k)) ** 1.35)
    a, b = ease(np.linspace(-1, 1, n[0] + 1)), ease(np.linspace(-1, 1, n[1] + 1))
    if buttons and not m.low:  # grid lines through the buttons
        a = np.unique(np.r_[a, [bx + k * 0.028 / hx for bx, _ in buttons for k in (-1, 0, 1)]])
        b = np.unique(np.r_[b, [bz + k * 0.028 / hz for _, bz in buttons for k in (-1, 0, 1)]])
        a, b = a[np.r_[True, np.diff(a) > 1e-3]], b[np.r_[True, np.diff(b) > 1e-3]]
    A, B = np.meshgrid(a, b)
    X, Z = A * hx, B * hz
    # Round the corners: squeeze the outer zone towards the inscribed arc.
    k = 1 - 1 / math.sqrt(2)
    u, v = np.clip((np.abs(X) - (hx - 2 * corner)) / (2 * corner), 0, 1), np.clip((np.abs(Z) - (hz - 2 * corner)) / (2 * corner), 0, 1)
    X, Z = X - np.sign(X) * corner * k * u * v**2.0, Z - np.sign(Z) * corner * k * v * u**2.0
    top = y1 - crown
    dome = ((1 - np.abs(A) ** 3.2) * (1 - np.abs(B) ** 3.2)) ** 0.62
    Y = top + crown * dome
    r = np.random.default_rng(seed)
    if wrinkle and not m.low:
        ph = r.uniform(0, TAU, 6)
        wave = np.sin(A * hx * 38 + ph[0] + 2 * np.sin(B * 3 + ph[1])) + np.sin(B * hz * 44 + ph[2] + 2 * np.sin(A * 4 + ph[3]))
        Y = Y + wrinkle * wave * 0.5 * dome * (1 - 0.6 * dome)
    for bx, bz in buttons:
        d = np.hypot((A - bx) * hx, (B - bz) * hz)
        Y = Y - pull * np.exp(-((d / 0.035) ** 2)) * (dome > 0) - pull * 0.35 * np.exp(-((d / 0.09) ** 2)) * dome
    P = np.stack([X + cx, np.minimum(Y, y1), Z + cz], -1)
    if m.low:
        P[..., 1] = np.where(dome > 0, P[..., 1], top)
    m.grid(key, P, (0, 1, 0), np.stack([X, Z], -1), tint)
    loop = np.concatenate([P[0, :-1], P[:-1, -1], P[-1, :0:-1], P[:0:-1, 0]])
    out = unit((loop - [cx, 0, cz]) * [1, 0, 1])
    t = unit(np.roll(loop, -1, 0) - np.roll(loop, 1, 0))
    nrm = np.cross([0, 1.0, 0], t)
    nrm *= np.sign((nrm * out).sum(1))[:, None]
    ring = np.concatenate([loop, loop[:1]])
    rn = np.concatenate([nrm, nrm[:1]])
    if top - y0 > 0.004:
        rows = [0.0, 1.0] if m.low or top - y0 < 0.025 else [0.0, 0.25, 0.75, 1.0]
        bulge = 0.12 * min(top - y0, 0.05)
        S = np.stack([np.stack([ring[:, 0], np.full(len(ring), top + (y0 - top) * q), ring[:, 2]], -1)
                      + rn * bulge * (4 * q * (1 - q)) for q in rows])
        m.grid(key, S, rn[None], None, tint)
    if piping:
        m.tube(piping[0], loop + nrm * pipe_r * 0.2, pipe_r, 6, nrm + [0, 0.8, 0], piping[1], closed=True, arc=TAU * 0.72)
    for bx, bz in buttons:
        bk, bt = button or (key, tint)
        yb = float(np.interp(0, [0, 1], [y1 - pull * 1.35, 0]))
        m.lathe(bk, (cx + bx * hx, yb, cz + bz * hz), [(-0.002, 0.0125), (0.003, 0.0105), (0.0055, 0.006), (0.0065, 0)], 9, 1, bt, 80)


def knob(m, key, x, y, z, r=0.014, depth=0.012, tint=None):
    """A flat knob on a front facing +z."""
    m.lathe(key, (x, y, z), [(0, r * 0.9), (depth * 0.25, r), (depth * 0.8, r * 0.85), (depth, r * 0.4), (depth, 0)], 12, 2, tint, 50)


def pull(m, key, x, y, z, w=0.09, tint=None, depth=0.011):
    """A drop handle with its two rosettes, on a front facing +z."""
    if not m.low:
        for s in (-1, 1):
            m.lathe(key, (x + s * w / 2, y, z), [(0, 0.011), (0.003, 0.009), (0.004, 0)], 8, 2, tint, 50)
    t = np.linspace(0, math.pi, 4 if m.low else 9)
    path = np.stack([x - np.cos(t) * w / 2, y - np.sin(t) ** 0.7 * w * 0.24, np.full(len(t), z + depth * 0.6)], -1)
    m.tube(key, path, 0.0035, 6, (0, 0, 1), tint)


def pillow(m, key, centre, half, tint=None, power=0.42, n=(14, 9), sag=0.0, seed=1, ripple=0.0):
    """A closed stuffed sack: a rounded block, flatter with a smaller `power`."""
    if m.low:
        n = (8, 5)
    a, b = np.linspace(0, TAU, n[0] * 2 + 1), np.linspace(-math.pi / 2, math.pi / 2, n[1] + 1)
    A, B = np.meshgrid(a, b)
    s = lambda v, p: np.sign(v) * np.abs(v) ** p
    X, Y, Z = s(np.cos(B), power) * s(np.cos(A), power), s(np.sin(B), power * 1.3), s(np.cos(B), power) * s(np.sin(A), power)
    r = np.random.default_rng(seed)
    if ripple and not m.low:
        w = ripple * np.sin(A * 9 + r.uniform(0, TAU)) * np.cos(B * 3) * np.cos(B)
        X, Z = X * (1 - np.abs(w)), Z * (1 - np.abs(w))
    P = np.stack([X * half[0], Y * half[1], Z * half[2]], -1)
    P[:, -1] = P[:, 0]
    out = P / np.square(half)
    run = lambda q: np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]
    mid = len(b) // 2
    uv = np.stack(np.meshgrid(run((P[mid] + P[mid - 1 + len(b) % 2]) / 2), run(P[:, 0])), -1)
    m.grid(key, P + np.asarray(centre), out, uv, tint)


def leaves(m, key, at, along, size, tint, normal=None, fold=0.25, width=0.42, face=None):
    """One leaf: base point, direction, length. Seen from both sides, or only from `face`."""
    d = unit(along)
    side = np.cross(d, face if face is not None else [0, 1.0, 0] if abs(d[1]) < 0.95 else [1.0, 0, 0])
    side = unit(side)
    up = np.cross(side, d)
    w = size * width / 2
    p = np.array([[0, 0, 0], d * size * 0.45 + side * w + up * w * fold, d * size, d * size * 0.45 - side * w + up * w * fold]) + at
    n = up if normal is None else normal
    uv = np.array([[0, 0], [size * 0.45, w], [size, 0], [size * 0.45, -w]])
    f = [(0, 1, 2), (0, 2, 3)]
    m.add(key, p, f, uv, up, tint, n)
    if face is None:
        m.add(key, p, f, uv, -up, tint, n if normal is not None else -n)
