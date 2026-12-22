"""Curved and boarded shapes for the big house, on top of kit.py. Pieces are grids of points in Blender's frame: metres, Z up, the
piece's front towards +Y, origin at the bottom centre (the map's x, z, y).

Every grid names a shared material and carries its UVs in metres: U across the grain or weave, V along
it. A tint multiplies the material's usual look, LOOK. Normals are weighted by face area, so the narrow strips of a bevel shade as a soft edge between the
flat faces beside them.
"""
from math import ceil, cos, pi, sin, sqrt

import numpy as np

import kit

# What a tint of 1 looks like, linear.
LOOK = dict(iron=(0.05, 0.048, 0.052), enamel=(0.85, 0.84, 0.8), copper=(0.58, 0.224, 0.115), brass=(0.72, 0.45, 0.123),
            oak=(0.50, 0.29, 0.135), paint=(0.80, 0.78, 0.72), linen=(0.68, 0.66, 0.61), canvas=(0.58, 0.52, 0.40),
            brick=(1, 1, 1), stone=(1, 1, 1), leather=(1, 1, 1), walnut=(0.2258, 0.0876, 0.0334), wool=(0.54, 0.53, 0.51))
UP = np.array([0.0, 0.0, 1.0])


def smooth(x, a=0.0, b=1.0):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def unit(v):
    v = np.asarray(v, float)
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


def turn(axis, angle):
    """Rotation matrix about x, y or z."""
    c, s = cos(angle), sin(angle)
    i, j = {"x": (1, 2), "y": (2, 0), "z": (0, 1)}[axis]
    m = np.eye(3)
    m[i, i] = m[j, j] = c
    m[i, j], m[j, i] = -s, s
    return m


def ripple(t, seed, scale):
    """Smooth unit noise along a line."""
    r = np.random.default_rng(seed)
    k = r.uniform(0.5, 1.6, 8) * 2 * pi / scale
    return sum(np.sin(np.asarray(t) * a + b) for a, b in zip(k, r.uniform(0, 6.28, 8))) / 2.4


class Piece:
    """One detail level of one model."""

    def __init__(self, name, low=False):
        self.name, self.low = name, low
        self.grids = []
        self.rng = np.random.default_rng(sum(name.encode()))
        self.at, self.rot = np.zeros(3), np.eye(3)

    def pick(self, high, low):
        return low if self.low else high

    def place(self, at=(0, 0, 0), rot=None):
        """Frame for what is added next."""
        self.at, self.rot = np.asarray(at, float), np.eye(3) if rot is None else rot

    def grid(self, mat, P, U, V, out, tint=1.0, wrap=(False, False), shift=True):
        """P (a, b, 3). `out` is a direction, or an array of them, on the visible side: the game culls
        the other one. `shift` starts the texture at a random place, so equal parts do not match."""
        P = np.asarray(P, float)
        a, b = P.shape[:2]
        U, V = (np.broadcast_to(np.asarray(q, float), (a, b)).copy() for q in (U, V))
        if shift:
            du, dv = self.rng.uniform(0, 1, 2)
            U += du
            V += dv
        f = np.cross(P[1:, 1:] - P[:-1, :-1], P[:-1, 1:] - P[1:, :-1])
        o = np.broadcast_to(np.asarray(out, float), P.shape)
        oc = (o[1:, 1:] + o[:-1, :-1] + o[:-1, 1:] + o[1:, :-1]) / 4
        flip = (f * oc).sum() < 0
        if flip:
            f = -f
        area = np.linalg.norm(f, axis=-1, keepdims=True)
        w = f * area**0.8
        n = np.zeros((a, b, 3))
        for i in (0, 1):
            for j in (0, 1):
                n[i:a - 1 + i, j:b - 1 + j] += w
        if wrap[0]:
            n[0] = n[-1] = n[0] + n[-1]
        if wrap[1]:
            n[:, 0] = n[:, -1] = n[:, 0] + n[:, -1]
        ln = np.linalg.norm(n, axis=-1, keepdims=True)
        n = np.where(ln > 1e-14, n / np.maximum(ln, 1e-14), unit(o))
        self.grids.append(dict(mat=mat, P=P @ self.rot.T + self.at, N=n @ self.rot.T, U=U, V=V, flip=flip,
                               tint=np.broadcast_to(np.asarray(tint, float) * np.ones(3), (a, b, 3)).copy()))
        return self.grids[-1]

    # ---- solids ---------------------------------------------------------------------------------

    def lathe(self, mat, prof, n, at=(0, 0, 0), rot=None, tint=1.0, arc=(0, 2 * pi), low_n=None, squash=(1, 1), out=1):
        """Turned profile [(r, z)] about the local Z axis. Split a profile where an edge must be hard."""
        n = self.pick(n, low_n or max(6, ceil(n * 0.45)))
        prof = np.asarray(prof, float)
        t = np.linspace(*arc, n + 1)
        full = abs(arc[1] - arc[0] - 2 * pi) < 1e-9
        R = np.eye(3) if rot is None else rot
        ring = np.stack([np.cos(t) * squash[0], np.sin(t) * squash[1], 0 * t], -1)
        P = ring[:, None] * prof[None, :, :1] + UP * prof[None, :, 1:]
        ln = np.r_[0, np.cumsum(np.hypot(*np.diff(prof, axis=0).T))]
        rm = prof[:, 0].max()
        # Outwards is the side to the right of the profile as it goes up.
        d = np.gradient(prof, axis=0)
        o = ring[:, None] * d[None, :, 1:] - UP * d[None, :, :1]
        return self.grid(mat, P @ R.T + np.asarray(at, float), t[:, None] * rm, ln[None], (o * out) @ R.T, tint, (full, False))

    def tube(self, mat, path, r, n=10, low_n=5, tint=1.0, caps=False, along=True, closed=False):
        """Round bar along a path. r: a number or one per point."""
        n = self.pick(n, low_n)
        path = np.asarray(path, float)
        T, X, Y = frames(path, closed)
        r = np.broadcast_to(np.asarray(r, float), len(path))
        t = np.linspace(0, 2 * pi, n + 1)
        ring = X[:, None] * np.cos(t)[None, :, None] + Y[:, None] * np.sin(t)[None, :, None]
        P = path[:, None] + ring * r[:, None, None]
        ln = np.r_[0, np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]
        U, V = np.broadcast_arrays(t[None] * r.max(), ln[:, None])
        if not along:
            U, V = V, U
        self.grid(mat, P, U, V, ring, tint, (closed, True))
        if caps:
            for i, s in ((0, -1), (-1, 1)):
                self.disc(mat, path[i], T[i] * s, r[i], n, tint, X[i])

    def disc(self, mat, c, normal, r, n=12, tint=1.0, start=None):
        normal = unit(normal)
        X = unit(np.cross(normal, [0.3, 0.5, 0.81])) if start is None else start
        Y = np.cross(normal, X)
        t = np.linspace(0, 2 * pi, n + 1)
        ring = X * np.cos(t)[:, None] + Y * np.sin(t)[:, None]
        P = np.stack([np.asarray(c, float) + 0 * ring, np.asarray(c, float) + r * ring], 1)
        k = np.array([0.02, 1])
        self.grid(mat, P, r * np.cos(t)[:, None] * k, r * np.sin(t)[:, None] * k, normal, tint)

    def sweep(self, mat, path, section, out=None, closed=False, tint=1.0, caps=False, frame=None, ring=True):
        """A flat section [(across, up)] carried along a path. `frame` (X, Y) fixes its axes."""
        path, section = np.asarray(path, float), np.asarray(section, float)
        T, X, Y = frames(path, closed)
        if frame is not None:
            X, Y = (np.broadcast_to(np.asarray(q, float), path.shape) for q in frame)
        if ring:
            section = np.vstack([section, section[:1]])
        P = path[:, None] + X[:, None] * section[None, :, :1] + Y[:, None] * section[None, :, 1:]
        ln = np.r_[0, np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]
        sl = np.r_[0, np.cumsum(np.hypot(*np.diff(section, axis=0).T))]
        o = P - path[:, None] - (X[:, None] * section[:, :1].mean() + Y[:, None] * section[:, 1:].mean()) if out is None else out
        self.grid(mat, P, sl[None], ln[:, None], o, tint, (closed, ring))
        if caps and ring:
            for i, s in ((0, -1), (-1, 1)):
                self.fan(mat, P[i, :-1], T[i] * s, tint, X[i], Y[i])

    def fan(self, mat, loop, normal, tint=1.0, X=None, Y=None):
        """Closes a convex outline."""
        loop = np.asarray(loop, float)
        if X is None:
            X = unit(loop[1] - loop[0])
            Y = np.cross(normal, X)
        k = len(loop)
        # Two chains from one end to the other make a strip without a middle point.
        a = loop[: k // 2]
        b = loop[k // 2:][::-1]
        P = np.stack([a, b], 1)
        self.grid(mat, P, P @ X, P @ Y, normal, tint)

    def board(self, mat, a, b, w, t, up=UP, bevel=0.004, tint=1.0, caps=(True, True), jitter=0.0, under=True):
        """A board from a to b, w wide and t thick; `up` is the direction of its thickness. The grain
        runs along it. `under=False` leaves the lower face out."""
        a, b, up = (np.asarray(q, float) for q in (a, b, up))
        L = np.linalg.norm(b - a)
        T = (b - a) / L
        X = unit(np.cross(T, up))
        Y = np.cross(X, T)
        w, t = w / 2, t / 2
        e = 0 if self.low else min(bevel, w * 0.8, t * 0.8)
        if jitter:
            tint = np.asarray(tint, float) * (1 + self.rng.normal(0, jitter))
        if e:
            sec = [(w - e, -t), (w, -t + e), (w, t - e), (w - e, t), (-w + e, t), (-w, t - e), (-w, -t + e), (-w + e, -t)]
            s, k = [0, e, L - e, L], [e, 0, 0, e]
        else:
            sec = [(w, -t), (w, t), (-w, t), (-w, -t)]
            s, k = [0, L], [0, 0]
        if under:
            sec.append(sec[0])
        sec = np.array(sec)
        P = np.stack([a + T * q + X * (sec[:, :1] - np.sign(sec[:, :1]) * i) + Y * (sec[:, 1:] - np.sign(sec[:, 1:]) * i)
                      for q, i in zip(s, k)])
        sl = np.r_[0, np.cumsum(np.hypot(*np.diff(sec, axis=0).T))]
        o = np.broadcast_to(X * sec[:, :1] / w + Y * sec[:, 1:] / t, P.shape)
        if self.low:
            # Hard corners: a grid per side.
            for i in range(len(sec) - 1):
                self.grid(mat, P[:, i:i + 2], sl[i:i + 2][None], np.array(s)[:, None], o[:, i:i + 2].mean(1, keepdims=True), tint)
        else:
            self.grid(mat, P, sl[None], np.array(s)[:, None], o, tint, (False, under))
        for i, c, d in ((0, caps[0], -T), (-1, caps[1], T)):
            if c:
                m = len(sec) - 1 if under else len(sec)
                self.fan(mat, P[i, :m] if len(P[i, :m]) % 2 == 0 else P[i, :m - 1], d, tint, X, Y)

    def bar(self, mat, a, b, w, t, up=UP, tint=1.0, taper=0.7, lift=0.0):
        """A plain bar on a surface: top and two sloping sides, open below and at the ends."""
        a, b, up = (np.asarray(q, float) for q in (a, b, up))
        T = unit(b - a)
        X = unit(np.cross(T, up))
        Y = np.cross(X, T)
        sec = np.array([(w / 2, -lift), (w / 2 * taper, t), (-w / 2 * taper, t), (-w / 2, -lift)])
        o = np.array([X, Y, Y, -X])[None] + 0.6 * np.array([Y, 0 * Y, 0 * Y, Y])[None]
        P = np.stack([q + X * sec[:, :1] + Y * sec[:, 1:] for q in (a, b)])
        self.grid(mat, P, np.r_[0, np.cumsum(np.hypot(*np.diff(sec, axis=0).T))][None], np.array([[0], [np.linalg.norm(b - a)]]), o, tint)

    def lump(self, mat, c, r, n=8, m=5, rot=None, tint=1.0, rough=0.0, low_n=5):
        """An uneven ellipsoid: a potato, a lump of coal, a pebble."""
        n, m = self.pick(n, low_n), self.pick(m, 3)
        t = np.linspace(0, 2 * pi, n + 1)
        a = np.linspace(0, pi, m + 1)
        k = 1 + self.rng.normal(0, rough, (n + 1, m + 1))
        k[-1] = k[0]
        k[:, 0] = k[0, 0]
        k[:, -1] = k[0, -1]
        d = np.stack([np.cos(t)[:, None] * np.sin(a), np.sin(t)[:, None] * np.sin(a), 0 * t[:, None] + np.cos(a)], -1)
        R = np.eye(3) if rot is None else rot
        rr = np.asarray(r, float) * np.ones(3)
        P = (d * k[..., None] * rr) @ R.T + np.asarray(c, float)
        self.grid(mat, P, t[:, None] * rr.max(), a[None] * rr.max(), d @ R.T, tint, (True, False))

    def block(self, mat, lo, hi, bevel=0.006, tint=1.0, grain="x", under=False, jitter=0.0):
        """An upright box given by its corners, with the grain along x, y or z."""
        lo, hi = np.asarray(lo, float), np.asarray(hi, float)
        c, s = (lo + hi) / 2, hi - lo
        k = "xyz".index(grain)
        d = np.eye(3)[k] * s[k] / 2
        if k == 2:
            self.board(mat, c - d, c + d, s[0], s[1], (0, 1, 0), bevel, tint, (under, True), jitter)
        else:
            self.board(mat, c - d, c + d, s[1 - k], s[2], UP, bevel, tint, jitter=jitter, under=under)

    def ball(self, mat, c, r, n=12, m=6, tint=1.0, top=1.0, rot=None, low_n=6):
        """A sphere, or a dome cut at `top` of its height."""
        m = self.pick(m, 3)
        a = np.linspace(pi * (1 - top), pi, m + 1)[::-1]
        self.lathe(mat, np.stack([r * np.sin(a), r * np.cos(a)], -1)[::-1][::-1], n, c, rot, tint, low_n=low_n)

    def rivets(self, mat, pts, normals, r, h=None, tint=1.0, n=6):
        """Small domes; left out of the far level."""
        if self.low:
            return
        for p, d in zip(np.asarray(pts, float), np.broadcast_to(np.asarray(normals, float), np.shape(pts))):
            Z = unit(d)
            X = unit(np.cross([0.31, 0.52, 0.8], Z))
            R = np.stack([X, np.cross(Z, X), Z], 1)
            hh = h or r * 0.7
            self.lathe(mat, [(r, -0.001), (r * 0.8, hh * 0.65), (0, hh)], n, p, R, tint)

    # ---- result ---------------------------------------------------------------------------------

    def triangles(self):
        """Per grid the vertex indices of its triangles, without the collapsed ones."""
        out, base = [], 0
        for g in self.grids:
            a, b = g["P"].shape[:2]
            i = np.arange(a * b).reshape(a, b)
            q = np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 4)
            p = g["P"].reshape(-1, 3)
            # Cut each quad along its shorter diagonal.
            alt = np.linalg.norm(p[q[:, 0]] - p[q[:, 2]], axis=1) > np.linalg.norm(p[q[:, 1]] - p[q[:, 3]], axis=1) + 1e-9
            t = np.where(alt[:, None], q[:, [0, 1, 3, 1, 2, 3]], q[:, [0, 1, 2, 0, 2, 3]]).reshape(-1, 3)
            area = np.linalg.norm(np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]]), axis=1)
            t = t[area > 1e-10]
            out.append((t[:, ::-1] if g["flip"] else t) + base)
            base += a * b
        return out

    def mesh(self):
        """As a kit.Mesh: y up, the front towards +z, U along the grain."""
        out = kit.Mesh(self.low)
        base = 0
        for g, tri in zip(self.grids, self.triangles()):
            mat, n = g["mat"], g["P"].shape[0] * g["P"].shape[1]
            col = np.ones((n, 3))
            if mat in LOOK:
                col = np.clip(g["tint"].reshape(-1, 3) * LOOK[mat] / kit.MATERIALS[mat]["color"], 0, 1)
            swap = [0, 2, 1]
            uv = np.stack([g["V"], g["U"]] if mat in LOOK else [g["U"], g["V"]], -1).reshape(-1, 2)
            # The change of handedness turns the triangles over.
            out.parts.setdefault(mat, []).append((g["P"].reshape(-1, 3)[:, swap], g["N"].reshape(-1, 3)[:, swap], uv, col, tri[:, ::-1] - base))
            base += n
        return out

    def count(self):
        return sum(len(t) for t in self.triangles())

    def points(self):
        return np.concatenate([g["P"].reshape(-1, 3) for g in self.grids])


def frames(path, closed=False):
    """Tangents and two steady normals along a path (parallel transport)."""
    d = np.diff(path, axis=0)
    d = unit(d)
    if closed:
        T = unit(np.concatenate([d[-1:] + d[:1], d[:-1] + d[1:], d[-1:] + d[:1]]))
    else:
        T = unit(np.concatenate([d[:1], d[:-1] + d[1:], d[-1:]]))
    ref = np.array([0.0, 0, 1]) if abs(T[0][2]) < 0.9 else np.array([0.0, 1, 0])
    X = [unit(np.cross(ref, T[0]))]
    for t in T[1:]:
        X.append(unit(X[-1] - t * (X[-1] @ t)))
    X = np.array(X)
    return T, X, np.cross(T, X)


def bend(points, r, k=4):
    """A polyline with its inner corners rounded to radius r."""
    p = np.asarray(points, float)
    out = [p[0]]
    for a, b, c in zip(p, p[1:], p[2:]):
        u, v = unit(a - b), unit(c - b)
        half = np.arccos(np.clip(u @ v, -1, 1)) / 2
        if half > pi / 2 - 1e-3:
            out.append(b)
            continue
        m = unit(u + v)
        centre = b + m * r / sin(half)
        s, e = b + u * r / np.tan(half), b + v * r / np.tan(half)
        sweep = pi - 2 * half
        for i in range(k + 1):
            f = i / k
            q = (s - centre) * sin((1 - f) * sweep) / sin(sweep) + (e - centre) * sin(f * sweep) / sin(sweep)
            out.append(centre + q)
    out.append(p[-1])
    return np.array(out)
