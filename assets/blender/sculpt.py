"""Sculpt the characters: soft unions of simple shapes, turned into skinned, unwrapped and painted meshes.

A `Sculpt` is a list of balls, tubes and boxes, joined with a blend radius, so a shoulder grows out of
the chest as clay does. Everything else is read from the same formulas: the mesh and its lighter
version, the bones each point follows, the direction the fur lies in, the exact normals and the
occlusion that go into the maps. No sculpted file is kept: characters.py is the source.

Frame: y up, the character looks to -z, +x is its right. A unit is a thousandth of the cat's height, for the
mouse a thousandth of 36 cm. Shapes given for x > 0 stand on both sides (`mirror`), and both sides
share their part of the texture.
"""
import functools
import math
import multiprocessing
import os

import bmesh
import bpy
import numpy as np
import openvdb

F = np.float32
TAU = 2 * math.pi


def unit(v):
    v = np.asarray(v, F)
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


def smooth(x, a=0.0, b=1.0):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def mix(a, b, t):
    return a + (b - a) * t


def linear(c):
    if isinstance(c, int):
        c = np.array([c >> 16 & 255, c >> 8 & 255, c & 255]) / 255.0
    c = np.asarray(c, F)
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4).astype(F)


def srgb(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.0031308, 12.92 * c, 1.055 * c ** (1 / 2.4) - 0.055)


_job = None


def _work(i):
    return _job(i)


def share(f, items):
    """[f(x) for x in items], in forked processes: they see everything made so far, and only do sums."""
    global _job
    if _job or len(items) < 2:
        return [f(x) for x in items]
    _job = lambda i: f(items[i])
    try:
        with multiprocessing.get_context("fork").Pool(min(len(items), int(os.environ.get("CORES", 4)))) as pool:
            return pool.map(_work, range(len(items)), chunksize=1)
    finally:
        _job = None


def in_parts(f):
    """Runs f(self, points, ...) in slices that fit the cache, many of them on several cores."""
    @functools.wraps(f)
    def run(self, p, *more):
        n = len(p)
        if n <= 6000:
            return f(self, p, *more)
        many = n > 20000 and not _job
        step = max(4096, n // 48) if many else 4096
        parts = [p[i:i + step] for i in range(0, n, step)]
        if many:
            return np.concatenate(share(lambda q: run(self, q, *more), parts))
        return np.concatenate([f(self, q, *more) for q in parts])
    return run


# ---- noise in space

_LATTICE = np.random.default_rng(11).random((64, 64, 64)).astype(F)


def noise(p, size, seed=0):
    """Smooth noise 0..1 with features of `size`."""
    q = p / size + seed * 7.31
    i = np.floor(q).astype(np.int32)
    f = (q - i).astype(F)
    f = f * f * (3 - 2 * f)
    a, b = i & 63, (i + 1) & 63
    x, y, z = f[:, 0], f[:, 1], f[:, 2]
    L = _LATTICE
    c00 = mix(L[a[:, 0], a[:, 1], a[:, 2]], L[b[:, 0], a[:, 1], a[:, 2]], x)
    c10 = mix(L[a[:, 0], b[:, 1], a[:, 2]], L[b[:, 0], b[:, 1], a[:, 2]], x)
    c01 = mix(L[a[:, 0], a[:, 1], b[:, 2]], L[b[:, 0], a[:, 1], b[:, 2]], x)
    c11 = mix(L[a[:, 0], b[:, 1], b[:, 2]], L[b[:, 0], b[:, 1], b[:, 2]], x)
    return mix(mix(c00, c10, y), mix(c01, c11, y), z)


def strands(p, flow, width, length, seed=0, steps=12):
    """Noise drawn out along `flow`: hair. 0..1, about even."""
    total = np.zeros(len(p), F)
    for k in range(steps):
        total += noise(p + flow * (length * ((k + 0.5) / steps - 0.5)), width, seed)
    # The mean of the steps has less spread than one of them.
    return np.clip((total / steps - 0.5) * 2.4 + 0.5, 0, 1)


# ---- shapes: each gives the distance to its surface, negative inside

def _turned(rot):
    a, b, c = rot
    x = np.array([[1, 0, 0], [0, math.cos(a), -math.sin(a)], [0, math.sin(a), math.cos(a)]])
    y = np.array([[math.cos(b), 0, math.sin(b)], [0, 1, 0], [-math.sin(b), 0, math.cos(b)]])
    z = np.array([[math.cos(c), -math.sin(c), 0], [math.sin(c), math.cos(c), 0], [0, 0, 1]])
    return (y @ x @ z).astype(F)


class Ball:
    """An ellipsoid; `rot` turns it about x, y and z. `flow`: where its fur points."""

    def __init__(self, at, r, rot=(0, 0, 0), flow=None, away=None):
        self.at, self.r = np.array(at, F), np.broadcast_to(np.array(r, F), 3)
        self.turn = _turned(rot)
        self.flow = None if flow is None else unit(flow)
        self.away = None if away is None else np.array(away, F)

    def __call__(self, p):
        q = (p - self.at) @ self.turn
        k0 = np.linalg.norm(q / self.r, axis=1)
        k1 = np.linalg.norm(q / self.r**2, axis=1)
        return np.where(k0 < 1e-3, -self.r.min(), k0 * (k0 - 1) / np.maximum(k1, 1e-9))

    def lies(self, p):
        if self.away is not None:
            return unit(p - self.away)
        return np.broadcast_to(self.flow if self.flow is not None else np.array([0, -1, 0], F), p.shape)

    def bones(self, p, names):
        return None


class Box:
    """A box with round edges."""

    def __init__(self, at, half, edge, rot=(0, 0, 0), flow=(0, -1, 0)):
        self.at, self.half, self.edge = np.array(at, F), np.array(half, F) - edge, edge
        self.turn, self.flow = _turned(rot), unit(flow)

    def local(self, p):
        return (p - self.at) @ self.turn

    def __call__(self, p):
        q = np.abs(self.local(p)) - self.half
        return np.linalg.norm(np.maximum(q, 0), axis=1) + np.minimum(q.max(1), 0) - self.edge

    def lies(self, p):
        return np.broadcast_to(self.flow, p.shape)


class Tube:
    """A soft tube through (x, y, z, radius) rows.

    `flat`: the thickness as a part of the width, one number or one per row, lying with the `face` direction
    (one or one per row) towards its thin side. `fine` rounds the path. `bone` of `Sculpt.add` may name one bone per row.
    """

    def __init__(self, rows, flat=None, face=(0, 0, -1), fine=4, square=2.0, closed=False):
        rows = np.array(rows, F)
        n = len(rows)
        extra = np.column_stack([np.broadcast_to(np.array(1.0 if flat is None else flat, F), n), np.broadcast_to(np.array(face, F), (n, 3))])
        rows = np.hstack([rows, extra, np.arange(n, dtype=F)[:, None]])
        if fine > 1 and n > 2:
            if closed:
                ext = np.vstack([rows[-2], rows, rows[1]])
                ext[0, -1], ext[-1, -1] = -1, n
            else:
                ext = np.vstack([2 * rows[0] - rows[1], rows, 2 * rows[-1] - rows[-2]])
            out = []
            for i in range(1, n):
                a, b, c, d = ext[i - 1], ext[i], ext[i + 1], ext[i + 2]
                for t in np.arange(fine) / fine:
                    out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t**3))
            rows = np.array([*out, rows[-1]], F)
        self.P, self.R = rows[:, :3], np.maximum(rows[:, 3], 0.5)
        self.Q, self.N, self.row = np.clip(rows[:, 4], 0.05, 1.5), unit(rows[:, 5:8]), rows[:, 8]
        self.flat, self.square, self.n = flat is not None, square, n
        self.S = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(self.P, axis=0), axis=1))]).astype(F)
        self.along = unit(np.gradient(self.P, axis=0))

    def _near(self, p):
        best = np.full(len(p), 1e9, F)
        seg = np.zeros(len(p), np.int32)
        at = np.zeros(len(p), F)
        for i in range(len(self.P) - 1):
            a, ab = self.P[i], self.P[i + 1] - self.P[i]
            t = np.clip((p - a) @ ab / max(float(ab @ ab), 1e-9), 0, 1)
            v = p - a - t[:, None] * ab
            d = self._gap(v, i, t)
            less = d < best
            best[less], seg[less], at[less] = d[less], i, t[less]
        return best, seg, at

    def _gap(self, v, i, t):
        r = mix(self.R[i], self.R[i + 1], t)
        if not self.flat:
            return np.linalg.norm(v, axis=1) - r
        q = mix(self.Q[i], self.Q[i + 1], t)
        n = unit(mix(self.N[i], self.N[i + 1], t[:, None]))
        thin = (v * n).sum(1)
        wide = np.linalg.norm(v - n * thin[:, None], axis=1)
        if self.square != 2:
            e = self.square
            k = ((wide / r) ** e + (np.abs(thin) / (r * q)) ** e) ** (1 / e)
            return (k - 1) * r * np.where(wide / r > np.abs(thin) / (r * q), 1.0, q)
        k0 = np.hypot(wide / r, thin / (r * q))
        k1 = np.hypot(wide / r**2, thin / (r * q) ** 2)
        return np.where(k0 < 1e-3, -r * q, k0 * (k0 - 1) / np.maximum(k1, 1e-9))

    def __call__(self, p):
        return self._near(p)[0]

    def param(self, p):
        """Along the path in units, round it in radians from `face`, and the row."""
        return self._param(p, *self._near(p)[1:])

    def both(self, p):
        """The distance, the way along the path and the angle."""
        d, i, t = self._near(p)
        return (d, *self._param(p, i, t)[:2])

    def way(self, p, h=9.0):
        """The way along the path without a jump in the inside of a bend, where two parts of the path are as near."""
        total, sum_ = np.full(len(p), 1e-12, F), np.zeros(len(p), F)
        best = self._near(p)[0]
        for i in range(len(self.P) - 1):
            a, ab = self.P[i], self.P[i + 1] - self.P[i]
            t = np.clip((p - a) @ ab / max(float(ab @ ab), 1e-9), 0, 1)
            w = np.exp(-np.minimum((self._gap(p - a - t[:, None] * ab, i, t) - best) / h, 50))
            total += w
            sum_ += w * mix(self.S[i], self.S[i + 1], t)
        return sum_ / total

    def _param(self, p, i, t):
        j = i + 1
        c = mix(self.P[i], self.P[j], t[:, None])
        d = unit(mix(self.along[i], self.along[j], t[:, None]))
        n = mix(self.N[i], self.N[j], t[:, None])
        n = unit(n - d * (n * d).sum(1, keepdims=True))
        b = np.cross(d, n)
        v = p - c
        return mix(self.S[i], self.S[j], t), np.arctan2((v * b).sum(1), (v * n).sum(1)), mix(self.row[i], self.row[j], t)

    def lies(self, p):
        _, i, t = self._near(p)
        return unit(mix(self.along[i], self.along[i + 1], t[:, None]))


# ---- a sculpture

class Sculpt:
    def __init__(self, mirror=True):
        self.mirror, self.ops = mirror, []

    def add(self, shape, bone, k=20.0, tag="", soft=False, fur=1.0):
        """Joins a shape with blend radius k. `soft`: also blends with its mirror image. `bone`: a name, a
        {name: weight}, or for a tube one of these per row."""
        self.ops.append(("add", shape, k, bone, tag, soft, fur))
        return shape

    def cut(self, shape, k=8.0, tag=""):
        self.ops.append(("cut", shape, k, None, tag, False, 0))
        return shape

    def on(self, rows, out=0.0):
        """Rows of a tube with their places moved onto the surface, `out` above it."""
        rows = np.array(rows, F)
        at = self.settle(rows[:, :3], 40)
        rows[:, :3] = at + self.normal(at) * out
        return rows

    def crease(self, shape, depth, width):
        """Presses a soft line along a thin shape."""
        self.ops.append(("crease", shape, (depth, width), None, "", False, 0))
        return shape

    def bend(self, move):
        """Moves the surface by move(p), outwards."""
        self.ops.append(("bend", move, 0, None, "", False, 0))

    def _in(self, p):
        if not self.mirror:
            return p
        q = p.copy()
        q[:, 0] = np.abs(q[:, 0])
        return q

    @in_parts
    def __call__(self, p):
        p = self._in(np.asarray(p, F))
        d = np.full(len(p), 1e4, F)
        for how, s, k, _, _, soft, _ in self.ops:
            if how == "bend":
                near = np.abs(d) < 60
                if near.any():
                    d[near] -= s(p[near])
                continue
            e = s(p)
            if soft:
                e2 = s(p * np.array([-1, 1, 1], F))
                e = np.minimum(e, e2) - np.maximum(k - np.abs(e - e2), 0) ** 2 / (4 * k)
            if how == "add":
                d = np.minimum(d, e) - np.maximum(k - np.abs(d - e), 0) ** 2 / (4 * k)
            elif how == "cut":
                d = np.maximum(d, -e) + np.maximum(k - np.abs(d + e), 0) ** 2 / (4 * k)
            else:
                d = d + k[0] * np.exp(-(np.maximum(e, 0) / k[1]) ** 2)
        return d

    @in_parts
    def normal(self, p, eps=1.5):
        e = np.array([[1, -1, -1], [-1, -1, 1], [-1, 1, -1], [1, 1, 1]], F)
        return unit(sum(self(p + eps * v)[:, None] * v for v in e))

    @in_parts
    def settle(self, p, steps=4):
        """Moves points onto the surface."""
        e = np.array([[1, -1, -1], [-1, -1, 1], [-1, 1, -1], [1, 1, 1]], F)
        for _ in range(steps):
            g = sum(self(p + v)[:, None] * v for v in e) / 4
            g2 = np.maximum((g * g).sum(1), 0.05)
            p = p - g * np.clip(self(p) / g2, -4, 4)[:, None]
        return p

    def _pull(self, p, reach):
        """How much each added shape has to say at each point."""
        q = self._in(p)
        shapes = [o for o in self.ops if o[0] == "add"]
        D = np.stack([o[1](q) for o in shapes], 1)
        w = np.exp(-(D - D.min(1, keepdims=True)) / reach)
        return q, shapes, w / w.sum(1, keepdims=True)

    def weights(self, p, names, reach):
        q, shapes, w = self._pull(p, reach)
        out = np.zeros((len(p), len(names)), F)

        def row(b):
            v = np.zeros(len(names), F)
            for name, share in (b.items() if isinstance(b, dict) else [(b, 1)]):
                v[names.index(name)] += share
            return v / v.sum()

        for i, (_, s, _, bone, *_) in enumerate(shapes):
            if isinstance(bone, list):
                table = np.stack([row(b) for b in bone])
                r = np.clip(s.param(q)[2], 0, len(table) - 1)
                a = np.minimum(r.astype(int), len(table) - 2)
                out += w[:, i, None] * mix(table[a], table[a + 1], smooth(r - a)[:, None])
            else:
                out += w[:, i, None] * row(bone)
        return out

    @in_parts
    def flow(self, p, reach=14):
        q, shapes, w = self._pull(p, reach)
        return unit(sum(w[:, i, None] * o[1].lies(q) for i, o in enumerate(shapes)))

    @in_parts
    def tags(self, p):
        """The tag of the nearest added shape."""
        q = self._in(p)
        shapes = [o for o in self.ops if o[0] == "add"]
        D = np.stack([o[1](q) for o in shapes], 1).argmin(1)
        return np.array([o[4] for o in shapes])[D]

    def surface(self, lo, hi, step):
        """The surface as quads. Only the neighbourhood of the surface is measured finely."""
        lo, hi = np.array(lo, F), np.array(hi, F)
        n = np.ceil((hi - lo) / step / 4).astype(int)
        big = 4 * step
        g = np.stack(np.meshgrid(*[lo[i] + (np.arange(n[i]) + 0.5) * big for i in range(3)], indexing="ij"), -1).reshape(-1, 3).astype(F)
        rough = self(g)
        near = np.abs(rough) < big * 1.5
        cells = np.stack(np.unravel_index(np.nonzero(near)[0], n), 1)
        full = np.repeat(np.repeat(np.repeat(np.where(rough < 0, -big, big).reshape(n), 4, 0), 4, 1), 4, 2).astype(F)
        off = np.stack(np.meshgrid(*[np.arange(4)] * 3, indexing="ij"), -1).reshape(-1, 3)
        ix = (cells[:, None] * 4 + off).reshape(-1, 3)
        full[ix[:, 0], ix[:, 1], ix[:, 2]] = self((lo + (ix + 0.5) * step).astype(F))
        grid = openvdb.FloatGrid(big)
        grid.copyFromArray(full)
        pts, quads = grid.convertToQuads(0.0)
        return self.settle((lo + (pts + 0.5) * step).astype(F), 2), quads.astype(int)


# ---- meshes

class Piece:
    """A mesh with everything that is painted and bound later. Half of it, when it is mirrored."""

    def __init__(self, name, points, faces, normals, weights, paint, mirror=False, material="coat", density=1.0, labels=None, seams=None, uv=None, keep_low=True, low=0.3, repeat=1):
        self.name, self.P, self.F, self.N, self.W = name, np.asarray(points, F), faces, np.asarray(normals, F), weights
        self.paint, self.mirror, self.material, self.density = paint, mirror, material, density
        self.labels, self.seams, self.uv = labels, seams, uv
        self.keep_low, self.low = keep_low, low
        # So many equal lots of faces that share one place in the map.
        self.repeat = repeat


def _object(points, faces, name="piece"):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([tuple(map(float, p)) for p in points], [], [tuple(map(int, f)) for f in faces])
    mesh.update()
    ob = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def _arrays(mesh):
    P = np.empty(len(mesh.vertices) * 3, F)
    mesh.vertices.foreach_get("co", P)
    mesh.calc_loop_triangles()
    T = np.empty(len(mesh.loop_triangles) * 3, np.int32)
    mesh.loop_triangles.foreach_get("vertices", T)
    return P.reshape(-1, 3), T.reshape(-1, 3)


def reduced(points, faces, count, keep=None, half=False):
    """About `count` triangles of a dense mesh. `keep` (0..1 per point) says where detail matters."""
    ob = _object(points, faces)
    if half:
        bm = bmesh.new()
        bm.from_mesh(ob.data)
        bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], dist=1e-4, plane_co=(0, 0, 0), plane_no=(1, 0, 0), clear_inner=True)
        bm.to_mesh(ob.data)
        bm.free()
    P, T = _arrays(ob.data)
    mod = ob.modifiers.new("less", "DECIMATE")
    mod.ratio = min(1, count / len(T))
    if keep is not None:
        group = ob.vertex_groups.new(name="keep")
        for i, w in enumerate(keep(P)):
            group.add([i], float(w), "REPLACE")
        mod.vertex_group, mod.vertex_group_factor, mod.invert_vertex_group = "keep", 1.0, True
    done = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    P, T = _arrays(done)
    bpy.data.objects.remove(ob)
    if half:
        P[np.abs(P[:, 0]) < 0.6, 0] = 0
    return P, T


def loose_ends(P, T):
    """Drops triangles of no size and points nothing uses."""
    n = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])
    T = T[np.linalg.norm(n, axis=1) > 1e-4]
    used, T = np.unique(T, return_inverse=True)
    return P[used], T.reshape(-1, 3)


def model(sculpt, name, lo, hi, step, count, bones, paint, reach=12, keep=None, labels=None, seams=None, **more):
    """A Piece of a sculpture: `count` triangles for all of it."""
    half = sculpt.mirror
    if half:
        lo = (-4 * step, *lo[1:])
    pts, quads = sculpt.surface(lo, hi, step)
    P, T = reduced(pts, quads, count / (2 if half else 1), keep, half)
    P, T = loose_ends(P, T)
    edge = P[:, 0] == 0
    P = sculpt.settle(P)
    if half:
        P[edge, 0] = 0
        P[:, 0] = np.maximum(P[:, 0], 0)
    N = sculpt.normal(P, 2.0)
    if half:
        N[edge, 0] = 0
        N = unit(N)
    # Outwards.
    n = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])
    if (n * N[T].sum(1)).sum() < 0:
        T = T[:, ::-1]
    W = sculpt.weights(P, bones, reach)
    W = relaxed(W, T, 3)
    piece = Piece(name, P, T, N, W, paint, half, labels=labels, seams=seams, **more)
    piece.solid = sculpt
    return piece


def relaxed(W, T, times):
    """Weights a little like the neighbours', so nothing tears."""
    e = np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]])
    e = np.concatenate([e, e[:, ::-1]])
    count = np.bincount(e[:, 0], minlength=len(W))[:, None]
    for _ in range(times):
        total = np.zeros_like(W)
        np.add.at(total, e[:, 0], W[e[:, 1]])
        W = 0.5 * W + 0.5 * total / np.maximum(count, 1)
    return W


def spun(name, at, rows, bone, bones, paint, n=14, turn=(0, 0, 0), squash=(1, 1, 1), **more):
    """A turned shape: (radius, height) rows from its front pole, about the local z axis. Unwrapped as seen from the front."""
    at, R, squash = np.array(at, F), _turned(turn), np.array(squash, F)
    rows = np.array(rows, F)
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(rows, axis=0), axis=1))])
    b = TAU * np.arange(n + 1) / n
    ring = np.stack([np.cos(b), np.sin(b)], 1)
    P = np.concatenate([np.column_stack([r * ring, np.full(n + 1, z)]) for r, z in rows]) * squash
    uv = np.concatenate([d * ring for d in s])
    g = np.gradient(rows, axis=0)
    slope = np.column_stack([-g[:, 1], g[:, 0]])
    N = np.concatenate([np.column_stack([k[0] * ring, np.full(n + 1, k[1])]) for k in -slope]) / squash
    T = []
    for j in range(len(rows) - 1):
        for i in range(n):
            a, c = j * (n + 1) + i, (j + 1) * (n + 1) + i
            T += [(a, a + 1, c + 1), (a, c + 1, c)]
    T = np.array(T)
    size = np.linalg.norm(np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]), axis=1)
    T = T[size > 1e-3]
    N = unit(N)
    f = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])
    if (f * N[T].sum(1)).sum() < 0:
        T = T[:, ::-1]
    W = np.zeros((len(P), len(bones)), F)
    W[:, bones.index(bone)] = 1
    return Piece(name, at + P @ R.T, T, N @ R.T, W, paint, uv=uv.astype(F), **more)


def dome(r, start=0.0, end=math.pi, rows=8):
    """Rows of a ball for `spun`, its front pole at -z."""
    a = np.linspace(start, end, rows + 1)
    return [(r * math.sin(x), -r * math.cos(x)) for x in a]


# ---- unwrapping

def folded(mesh):
    """How many triangles lie upside down in the unwrap."""
    uv = np.empty(len(mesh.loops) * 2, F)
    mesh.uv_layers[0].data.foreach_get("uv", uv)
    uv = uv.reshape(-1, 3, 2)
    return int((np.cross(uv[:, 1] - uv[:, 0], uv[:, 2] - uv[:, 0]) < 0).sum())


def unwrap(pieces, size, gap=5, shape="CONCAVE"):
    """Lays all pieces out on one square. Sets piece.T3 (triangles), piece.uv3 (uv per corner)."""
    obs = []
    bpy.ops.object.select_all(action="DESELECT")
    for piece in pieces:
        faces = piece.F[:len(piece.F) // piece.repeat]
        ob = _object(piece.P, faces, piece.name)
        mesh = ob.data
        layer = mesh.uv_layers.new(name="uv")
        if piece.uv is None:
            mid = piece.P[piece.F].mean(1)
            label = piece.labels(mid, piece.N[piece.F].mean(1)) if piece.labels else np.zeros(len(mid), int)
            piece.label = np.asarray(label)
            around = piece.seams(mid) if piece.seams else np.zeros(len(mid), F)
            bm = bmesh.new()
            bm.from_mesh(mesh)
            bm.faces.ensure_lookup_table()
            for e in bm.edges:
                if len(e.link_faces) == 2:
                    a, b = (f.index for f in e.link_faces)
                    e.seam = bool(label[a] != label[b] or abs(around[a] - around[b]) > math.pi)
            bm.to_mesh(mesh)
            bm.free()
        else:
            piece.label = np.zeros(len(faces), int)
            at = np.empty(len(mesh.loops), np.int32)
            mesh.loops.foreach_get("vertex_index", at)
            layer.data.foreach_set("uv", piece.uv[at].ravel())
        obs.append(ob)
    for ob, piece in zip(obs, pieces):
        if piece.uv is not None:
            continue
        ob.select_set(True)
        bpy.context.view_layer.objects.active = ob
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.uv.select_all(action="SELECT")
        bpy.ops.uv.unwrap(method="ANGLE_BASED", margin=0.0)
        bpy.ops.object.mode_set(mode="OBJECT")
        if folded(ob.data):
            # Two triangles on the same bit of the picture would each spoil the paint of the other.
            bpy.ops.object.mode_set(mode="EDIT")
            bpy.ops.uv.unwrap(method="MINIMUM_STRETCH", margin=0.0, iterations=30, no_flip=True)
            bpy.ops.object.mode_set(mode="OBJECT")
            print(piece.name, "unwrapped again, still folded:", folded(ob.data), flush=True)
        ob.select_set(False)
    # Even scale over all, then more for what is looked at.
    for ob, piece in zip(obs, pieces):
        mesh = ob.data
        uv = np.empty(len(mesh.loops) * 2, F)
        mesh.uv_layers[0].data.foreach_get("uv", uv)
        uv = uv.reshape(-1, 3, 2)
        flat = np.abs(np.cross(uv[:, 1] - uv[:, 0], uv[:, 2] - uv[:, 0]))
        a, b, c = (piece.P[piece.F[:len(uv), i]] for i in range(3))
        real = np.linalg.norm(np.cross(b - a, c - a), axis=1)
        for l in np.unique(piece.label):
            on = piece.label == l
            density = piece.density(l) if callable(piece.density) else piece.density
            uv[on] *= math.sqrt(real[on].sum() / max(flat[on].sum(), 1e-9)) * density
        mesh.uv_layers[0].data.foreach_set("uv", uv.ravel())
    for ob in obs:
        ob.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.pack_islands(udim_source="CLOSEST_UDIM", rotate=True, scale=True, margin_method="FRACTION", margin=gap / size, shape_method=shape)
    bpy.ops.object.mode_set(mode="OBJECT")
    for ob, piece in zip(obs, pieces):
        uv = np.empty(len(ob.data.loops) * 2, F)
        ob.data.uv_layers[0].data.foreach_get("uv", uv)
        uv = uv.reshape(-1, 3, 2) * np.array([1, -1], F) + np.array([0, 1], F)
        if piece.repeat > 1:
            # Every lot has its points in the same order.
            per = len(piece.P) // piece.repeat
            table = np.zeros((per, 2), F)
            table[piece.F[:len(uv)].ravel()] = uv.reshape(-1, 2)
            uv = table[piece.F % per]
        piece.uv3 = uv
        bpy.data.objects.remove(ob)


def corners(piece):
    """One vertex per corner that differs: arrays P, N, W, UV, X (tangents, w the side) and triangles."""
    P, T, uv = piece.P, piece.F, piece.uv3
    a, b = P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]
    s, t = uv[:, 1] - uv[:, 0], uv[:, 2] - uv[:, 0]
    det = s[:, 0] * t[:, 1] - s[:, 1] * t[:, 0]
    side = np.where(det < 0, -1, 1).astype(F)
    # glTF's v runs down the picture; its bitangent runs up.
    U = (a * t[:, 1, None] - b * s[:, 1, None]) * side[:, None]
    key = np.column_stack([T.ravel(), np.round(uv.reshape(-1, 2) * 16384), np.repeat(side, 3)]).astype(np.int64)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    inv = inv.ravel()
    v = T.ravel()[first]
    X = np.zeros((len(first), 3), F)
    np.add.at(X, inv, np.repeat(U, 3, 0))
    N = piece.N[v]
    X = unit(X - N * (X * N).sum(1, keepdims=True))
    # A sliver has no direction of its own: any one along the surface.
    none = (X ** 2).sum(1) < 0.5
    X[none] = unit(np.cross(N[none], np.eye(3, dtype=F)[np.abs(N[none]).argmin(1)]))
    return dict(P=P[v], N=N, W=piece.W[v], UV=uv.reshape(-1, 2)[first], X=np.column_stack([X, -np.repeat(side, 3)[first]]), T=inv.reshape(-1, 3))


# ---- painting

class Texels:
    """The points on the surface under each pixel of the maps."""

    def __init__(self, size):
        self.size = size
        self.who = np.full(size * size, -1, np.int32)
        self.P, self.N, self.X = (np.zeros((size * size, k), F) for k in (3, 3, 4))

    def draw(self, index, c):
        s = self.size
        uv = c["UV"] * s
        for tri in c["T"]:
            a, b, d = uv[tri]
            lo, hi = np.floor(np.minimum(np.minimum(a, b), d) - 1).astype(int), np.ceil(np.maximum(np.maximum(a, b), d) + 1).astype(int)
            lo, hi = np.maximum(lo, 0), np.minimum(hi, s)
            if (hi <= lo).any():
                continue
            x, y = np.meshgrid(np.arange(lo[0], hi[0]) + 0.5, np.arange(lo[1], hi[1]) + 0.5)
            det = (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0])
            if abs(det) < 1e-9:
                continue
            u = ((x - a[0]) * (d[1] - a[1]) - (y - a[1]) * (d[0] - a[0])) / det
            v = ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / det
            w = 1 - u - v
            low = np.minimum(np.minimum(u, v), w)
            # A pixel beside the edge takes the edge's own colour.
            on = low > -0.6 / math.sqrt(abs(det))
            at = ((y - 0.5) * s + x - 0.5).astype(int)
            on &= (self.who[at] < 0) | (low >= 0)
            if not on.any():
                continue
            k = np.stack([w[on], u[on], v[on]], 1).astype(F)
            at = at[on]
            self.who[at] = index
            self.P[at], self.N[at], self.X[at] = k @ c["P"][tri], k @ c["N"][tri], k @ c["X"][tri]


def spread(image, known, times=10):
    """Carries colours over the empty ground round each island."""
    # A frame of empty ground, for the edges of a picture are no neighbours.
    image, known = np.pad(image, ((1, 1), (1, 1), (0, 0))), np.pad(known, 1)
    for _ in range(times):
        total, count = np.zeros_like(image), np.zeros(known.shape, F)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0), (1, 1), (-1, -1), (1, -1), (-1, 1)):
            k = np.roll(known, (dy, dx), (0, 1))
            total += np.roll(image, (dy, dx), (0, 1)) * k[..., None]
            count += k
        new = ~known & (count > 0)
        image[new] = total[new] / count[new][:, None]
        known |= new
        known[0] = known[-1] = known[:, 0] = known[:, -1] = False
    return image[1:-1, 1:-1]


class Air:
    """How open the space round each point is, from the distances to all sculptures."""

    def __init__(self, solids, lo, hi, step):
        self.lo, self.step = np.array(lo, F), step
        n = np.ceil((np.array(hi) - lo) / step / 2).astype(int)
        g = np.stack(np.meshgrid(*[lo[i] + (2 * np.arange(n[i]) + 0.5) * step for i in range(3)], indexing="ij"), -1).reshape(-1, 3).astype(F)
        far = np.minimum.reduce([s(g) for s in solids]).reshape(n)
        D = np.repeat(np.repeat(np.repeat(far, 2, 0), 2, 1), 2, 2)
        # Exact near the surfaces only.
        near = np.nonzero((np.abs(D) < 5 * step).ravel())[0]
        at = np.stack(np.unravel_index(near, D.shape), 1)
        q = (self.lo + at * step).astype(F)
        D[at[:, 0], at[:, 1], at[:, 2]] = np.minimum.reduce([s(q) for s in solids])
        self.D = D

    def gap(self, p):
        q = np.clip((p - self.lo) / self.step, 0, np.array(self.D.shape) - 1.001)
        i = q.astype(int)
        f = (q - i).astype(F)
        out = 0
        for c in range(8):
            o = np.array([c & 1, c >> 1 & 1, c >> 2 & 1])
            w = np.prod(np.where(o, f, 1 - f), 1)
            out = out + w * self.D[i[:, 0] + o[0], i[:, 1] + o[1], i[:, 2] + o[2]]
        return out

    def open(self, p, n, reach=70):
        """1 in the open, less in creases."""
        a = np.where(np.abs(n[:, 1:2]) < 0.9, np.array([[0, 1, 0]], F), np.array([[1, 0, 0]], F))
        t = unit(np.cross(n, a))
        b = np.cross(n, t)
        total, most = np.zeros(len(p), F), 0
        for tilt, spins in ((0.0, 1), (0.75, 5), (1.15, 5)):
            for i in range(spins):
                w = TAU * (i + tilt) / spins
                d = n * math.cos(tilt) + (t * math.cos(w) + b * math.sin(w)) * math.sin(tilt)
                shut = np.zeros(len(p), F)
                for h in (0.12, 0.3, 0.6, 1.0):
                    far = h * reach
                    want = far * math.cos(tilt) * 0.8
                    shut = np.maximum(shut, np.clip(1 - np.maximum(self.gap(p + d * far + n * 1.5), 0) / want, 0, 1) * (1 - 0.55 * h))
                total += (1 - shut) * math.cos(tilt)
                most += math.cos(tilt)
        return total / most
