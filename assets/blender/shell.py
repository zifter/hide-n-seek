"""Room shells of the house: floors, walls, ceilings, stairs and railings with their baked light.

    import shell
    room = shell.Room("boiler", mood=(0.8, 0.7, 0.6), lights=[...])
    walls = room.piece("house/walls-boiler")
    for s in walls.surfaces:
        s.paint(None, "brick")
        for o in s.openings:
            s.frame(o, 0.09, "oak")
    room.export(walls)

Run inside Blender. A piece starts from the collision boxes of its placement in the map: boxes that
touch become one body, and only the faces that can be seen from inside the room are kept, so there
are no seams, no double faces and no open reveals. Coordinates are those of the model: metres, x
right, y up, origin where the placement stands.

A Surface is one flat, connected face. Its own coordinates (u, v) are plain model coordinates: (x, y)
or (z, y) on a wall, (x, z) on a floor or ceiling. paint() puts a material on a rectangle, tiles()
lays stones or boards; both may stand out of the box or sink into it by a height h. Things that are
not part of a face (balusters, a cornice) go into `piece.extra`, a kit.Mesh.

The second UV set gives every surface its own chart. The bake writes the format that the game expects
(src/client/scene/lightmap.ts): a multiplier for the ambient light only, halved, sRGB, 0.35 at least.
"""
import ctypes
import ctypes.util
import json
import math
import os
import subprocess
import sys
import tempfile

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit  # noqa: E402
from kit import MATERIALS, linear, unit  # noqa: E402
from static_mesh import webp  # noqa: E402

ROOT = os.path.join(kit.HERE, "../..")
EPS = 1e-6
STOREY = 2.88
PAD = 8  # texels around a chart


def load_house():
    """The whole house as the game places it."""
    path = os.path.join(tempfile.mkdtemp(), "house.json")
    subprocess.run(["node", "scripts/run-ts.mjs", "scripts/house/export.ts", path], cwd=ROOT, check=True)
    with open(path) as f:
        return json.load(f)


# ---- rectangles (u0, v0, u1, v1)

def overlap(a, b):
    r = (max(a[0], b[0]), max(a[1], b[1]), min(a[2], b[2]), min(a[3], b[3]))
    return r if r[2] - r[0] > EPS and r[3] - r[1] > EPS else None


def clip(rects, area):
    return [r for a in rects for b in area if (r := overlap(a, b))]


def cut(rects, area):
    """clip(), but what is left of one rectangle stays in as few pieces as possible."""
    out = []
    for r in rects:
        q = clip([r], area)
        joined = True
        while joined:
            joined = False
            for i, a in enumerate(q):
                for b in q[i + 1:]:
                    # Side by side with the same height, or on top of each other with the same width.
                    if any(abs(a[k] - b[k]) < EPS and abs(a[k + 2] - b[k + 2]) < EPS and min(abs(a[3 - k] - b[1 - k]), abs(b[3 - k] - a[1 - k])) < EPS for k in (0, 1)):
                        q = [c for c in q if c is not a and c is not b] + [(min(a[0], b[0]), min(a[1], b[1]), max(a[2], b[2]), max(a[3], b[3]))]
                        joined = True
                        break
                if joined:
                    break
        out += q
    return out


def subtract(rects, holes):
    """`rects` without `holes`, as rectangles again."""
    for h in holes:
        out = []
        for r in rects:
            o = overlap(r, h)
            if not o:
                out.append(r)
                continue
            for q in ((r[0], r[1], o[0], r[3]), (o[2], r[1], r[2], r[3]), (o[0], r[1], o[2], o[1]), (o[0], o[3], o[2], r[3])):
                if q[2] - q[0] > EPS and q[3] - q[1] > EPS:
                    out.append(q)
        rects = out
    return rects


def inside(rects, u, v):
    out = np.zeros(np.broadcast(u, v).shape, bool)
    for r in rects:
        out |= (u > r[0]) & (u < r[2]) & (v > r[1]) & (v < r[3])
    return out


def merged(cells, us, vs):
    """Few rectangles that cover a grid of cells: runs along v first."""
    left, out = cells.copy(), []
    for i, j in np.argwhere(cells):
        if not left[i, j]:
            continue
        k = j
        while k + 1 < left.shape[1] and left[i, k + 1]:
            k += 1
        n = i
        while n + 1 < left.shape[0] and left[n + 1, j:k + 1].all():
            n += 1
        left[i:n + 1, j:k + 1] = False
        out.append((us[i], vs[j], us[n + 1], vs[k + 1]))
    return out


def rows(rect, height, width, bond=0.5, jitter=0.0, seed=0, along="u"):
    """Courses of stones or boards over a rectangle, joints shifted from one course to the next."""
    u0, v0, u1, v1 = rect if along == "u" else (rect[1], rect[0], rect[3], rect[2])
    rng = np.random.default_rng(seed)
    n = max(1, round((v1 - v0) / height))
    out = []
    for i in range(n):
        a, b = v0 + (v1 - v0) * i / n, v0 + (v1 - v0) * (i + 1) / n
        u = u0 - width * ((i * bond) % 1.0 + (rng.random() * jitter if jitter else 0))
        while u < u1 - EPS:
            w = width * (1 + jitter * rng.uniform(-0.5, 0.5))
            # No slivers at the end of a course.
            e = u1 if u1 - (u + w) < width * 0.25 else u + w
            s = max(u, u0)
            if e - s > EPS and not (s == u0 and e - s < width * 0.25 and e < u1):
                first = [r for r in out if r[1] == a]
                out.append((s if first else u0, a, min(e, u1), b))
            u = e
    return out if along == "u" else [(r[1], r[0], r[3], r[2]) for r in out]


def gaps(a, b, taken):
    """What is left of a..b between the taken stretches."""
    out = []
    for p, q in sorted(taken) + [(b, b)]:
        if p - a > 0.12:
            out.append((a, min(p, b)))
        a = max(a, q)
    return out


# ---- colour

def factor(key, tint):
    """Vertex colour for a wanted average colour (0xRRGGBB), or a plain multiplier (r, g, b)."""
    if tint is None:
        return np.ones(3)
    if isinstance(tint, (int, np.integer)):
        c = linear(int(tint)) / MATERIALS[key]["color"]
        return c / max(1, c.max())
    return np.broadcast_to(np.asarray(tint, float), 3)


class Surface:
    def __init__(self, axis, sign, at, mask, kind):
        self.axis, self.sign, self.at, self.mask, self.kind = axis, sign, at, mask, kind
        self.u_axis, self.v_axis = {0: (2, 1), 1: (0, 2), 2: (0, 1)}[axis]
        self.normal = np.zeros(3)
        self.normal[axis] = sign
        self.along = np.eye(3)[[self.u_axis, self.v_axis]]
        m = np.array(mask)
        self.box = (*m[:, :2].min(0), *m[:, 2:].max(0))
        self.openings = [r for r in subtract([self.box], mask)] if kind == "wall" else []
        self.regions, self.fields = [], []

    @property
    def name(self):
        return ("+" if self.sign > 0 else "-") + "xyz"[self.axis]

    def doors(self):
        """Doorways, those of the upper storey of a two-storey room too."""
        return [o for o in self.openings if min(abs(o[1]), abs(o[1] - STOREY)) < 0.02 and 1.8 < o[3] - o[1] < 2.4]

    def ways(self):
        """The doorways of both storeys as whole rectangles, also where the wall is cut in pieces beside them."""
        left = list(self.openings)
        k = 0
        while k < len(left):
            for j in range(len(left)):
                a, b = left[k], left[j]
                for u, v, w, h in ((0, 1, 2, 3), (1, 0, 3, 2)):
                    if j != k and abs(a[w] - b[u]) < EPS and abs(a[v] - b[v]) < EPS and abs(a[h] - b[h]) < EPS:
                        left[k] = (min(a[0], b[0]), min(a[1], b[1]), max(a[2], b[2]), max(a[3], b[3]))
                        del left[j]
                        k = -1
                        break
                else:
                    continue
                break
            k += 1
        out = []
        for a, b, c, d in left:
            foot = STOREY if d > STOREY + 1 and b > 2 else 0.0
            if 1.8 < d - foot < 2.4 and b < foot + 0.02:
                out.append((a, foot, c, d))
        return out

    def holes(self):
        return [o for o in self.openings if o[1] < EPS and o[3] < 0.5]

    def paint(self, rect, key, tint=None, h=0.0, bevel=0.008, grain="u", shift=(0, 0), lines=(), cell=0.9):
        """A material on a rectangle (None: all of it). Later ones lie over earlier ones.

        h: how far it stands out (+) or sinks in (-); None keeps what lies below; a number, or a
        function of (u, v) arrays, for which `lines` = (us, vs) says where to divide. Sides slope over `bevel`; let the rectangle
        reach beyond the surface where a side should not slope.
        """
        b = self.box
        whole = rect is None
        rect = (b[0] - 1, b[1] - 1, b[2] + 1, b[3] + 1) if whole else tuple(rect)
        self.regions.append(dict(rect=rect, key=key, tint=tint, h=h, bevel=bevel, grain=grain, shift=shift, lines=lines, cell=cell))
        return self

    def rim(self, width, key, tint=None, h=0.0, bevel=0.008):
        """A band along the edge of a floor or ceiling and around its holes."""
        a, b, c, d = self.box
        for q, g in (((a - 1, b - 1, c + 1, b + width), "u"), ((a - 1, d - width, c + 1, d + 1), "u"), ((a - 1, b - 1, a + width, d + 1), "v"), ((c - width, b - 1, c + 1, d + 1), "v")):
            self.paint(q, key, tint, h, bevel, g)
        for o in subtract([self.box], self.mask):
            self.paint((o[0] - width, o[1] - width, o[2] + width, o[3] + width), key, tint, h, bevel, "u" if o[2] - o[0] > o[3] - o[1] else "v")
        return self

    def frame(self, o, width, key, tint=None, h=0.009, bevel=0.007, foot=False):
        """A flat surround of an opening that stands on the floor, or of a window with `foot`."""
        u0, v0, u1, v1 = o
        self.paint((u0 - width, v1, u1 + width, v1 + width), key, tint, h, bevel)
        self.paint((u0 - width, v0 - (1 if v0 < EPS else 0), u0, v1), key, tint, h, bevel, "v", (0.31, 0.17))
        self.paint((u1, v0 - (1 if v0 < EPS else 0), u1 + width, v1), key, tint, h, bevel, "v", (0.63, 0.41))
        if foot:
            self.paint((u0 - width, v0 - width, u1 + width, v0), key, tint, h, bevel)
        return self

    def tiles(self, area, rects, key, tint, depth=0.006, bevel=0.007, grain="u", loose=True, tilt=0.0, seed=1, joint=None, grime=0.5):
        """Stones or boards with sunk joints over the rectangles `area`. tint: a list to pick from, or f(rect, rng)."""
        area = clip(area, self.mask)
        self.fields.append(dict(area=area, rects=cut(rects, area), key=key, tint=tint, depth=depth, bevel=bevel, grain=grain, loose=loose, seed=seed, tilt=tilt, joint=joint, grime=grime))
        return self

    # ---- geometry

    def point(self, u, v, h):
        P = np.empty((*np.broadcast(u, v).shape, 3))
        P[..., self.u_axis], P[..., self.v_axis] = u, v
        P[..., self.axis] = self.at + self.sign * h
        return P

    def build(self, wear):
        parts = []
        fields = [a for f in self.fields for a in f["area"]]
        self._cells(parts, subtract(self.mask, fields), wear)
        for f in self.fields:
            self._tiles(parts, f, wear)
        return parts

    def _cells(self, parts, area, wear):
        U, V = [[self.box[k], self.box[k + 2]] for k in (0, 1)]
        for a in area:
            U += a[::2]
            V += a[1::2]
        for r in self.regions:
            q = r["rect"]
            e = r["bevel"] if r["h"] is not None and any(callable(o["h"]) or o["h"] for o in self.regions) else 0
            U += [q[0], q[0] + e, q[2] - e, q[2]]
            V += [q[1], q[1] + e, q[3] - e, q[3]]
            if r["lines"]:
                U += list(r["lines"][0])
                V += list(r["lines"][1])
        step = min(r["cell"] for r in self.regions) if self.regions else 1.0
        lines = []
        for k, L in enumerate((U, V)):
            L = np.unique(np.round(np.clip(L, self.box[k], self.box[k + 2]), 5))
            # Lines that nearly meet would leave slivers too thin for the lightmap.
            far = np.r_[True, np.diff(L) > 4e-4]
            if not far[-1]:
                far[np.flatnonzero(far)[-1]], far[-1] = len(L) == 1 or np.count_nonzero(far) == 1, True
            L = L[far]
            more = [np.linspace(a, b, max(1, math.ceil((b - a) / step - 1e-6)) + 1)[:-1] for a, b in zip(L[:-1], L[1:])]
            lines.append(np.concatenate([*more, L[-1:]]))
        us, vs = lines
        u, v = np.meshgrid(us, vs, indexing="ij")
        H = np.zeros(u.shape)
        cu, cv = np.meshgrid((us[1:] + us[:-1]) / 2, (vs[1:] + vs[:-1]) / 2, indexing="ij")
        top = np.full(cu.shape, -1)
        for i, r in enumerate(self.regions):
            q = r["rect"]
            top[inside([q], cu, cv)] = i
            if r["h"] is None:
                continue
            d = np.minimum(np.minimum(u - q[0], q[2] - u), np.minimum(v - q[1], q[3] - v))
            w = np.clip(d / max(r["bevel"], 1e-9), 0, 1)
            H += (np.broadcast_to(r["h"](u, v) if callable(r["h"]) else r["h"], u.shape) - H) * w
        self.grid = (us, vs, H)
        P = self.point(u, v, H)
        use = inside(area, cu, cv)
        assert (top[use] >= 0).all(), f"{self.kind} {self.name} at {self.at:.2f}: paint it all"
        # A normal per corner: smooth over gentle slopes, sharp over steep ones.
        a, b = P[1:, 1:] - P[:-1, :-1], P[:-1, 1:] - P[1:, :-1]
        n = np.cross(a, b)
        n *= np.sign((n * self.normal).sum(-1, keepdims=True))
        nn = unit(n)
        corner = np.zeros((*cu.shape, 4, 3))
        for c, (di, dj) in enumerate(((0, 0), (1, 0), (1, 1), (0, 1))):
            for ai in (-1, 0):
                for aj in (-1, 0):
                    i, j = np.meshgrid(np.arange(cu.shape[0]) + di + ai, np.arange(cu.shape[1]) + dj + aj, indexing="ij")
                    ok = (i >= 0) & (j >= 0) & (i < cu.shape[0]) & (j < cu.shape[1])
                    i, j = i.clip(0, cu.shape[0] - 1), j.clip(0, cu.shape[1] - 1)
                    near = ok & use[i, j] & ((nn[i, j] * nn).sum(-1) > 0.55)
                    corner[..., c, :] += n[i, j] * near[..., None]
        corner = unit(corner)
        for i, r in enumerate(self.regions):
            sel = np.argwhere(use & (top == i))
            if not len(sel):
                continue
            I = np.stack([sel[:, 0], sel[:, 0] + 1, sel[:, 0] + 1, sel[:, 0]], 1).ravel()
            J = np.stack([sel[:, 1], sel[:, 1], sel[:, 1] + 1, sel[:, 1] + 1], 1).ravel()
            N = corner[sel[:, 0], sel[:, 1]].reshape(-1, 3)
            soft = isinstance(r["h"], (int, float)) and 0 < abs(r["h"]) <= r["bevel"]
            self._emit(parts, r["key"], r["tint"], u[I, J], v[I, J], H[I, J], N, r["grain"], r["shift"], wear, soft=soft)

    def _tiles(self, parts, f, wear):
        rng = np.random.default_rng(f["seed"])
        tint = f["tint"]
        for r in f["rects"]:
            if min(r[2] - r[0], r[3] - r[1]) < 1e-3:
                continue
            e = min(f["bevel"], (r[2] - r[0]) * 0.4, (r[3] - r[1]) * 0.4)
            c = ((r[0] + r[2]) / 2, (r[1] + r[3]) / 2)
            # A side on the edge of the field meets its neighbour flush; the others sink into the joint.
            sunk = [bool(inside(f["area"], np.float64(a), np.float64(b))) for a, b in ((r[0] - 2e-3, c[1]), (r[2] + 2e-3, c[1]), (c[0], r[1] - 2e-3), (c[0], r[3] + 2e-3))]
            u = np.array([r[0], r[2], r[2], r[0], r[0] + e, r[2] - e, r[2] - e, r[0] + e])
            v = np.array([r[1], r[1], r[3], r[3], r[1] + e, r[1] + e, r[3] - e, r[3] - e])
            side_u, side_v = np.array([0, 1, 1, 0]), np.array([2, 2, 3, 3])
            low = np.array([sunk[a] and sunk[b] for a, b in zip(side_u, side_v)])
            h = np.r_[np.where(low, -f["depth"], 0), np.zeros(4)]
            if f["tilt"]:
                k = rng.uniform(-1, 1, 2) * f["tilt"]
                h[4:] += np.abs((u[4:] - c[0]) * k[0] + (v[4:] - c[1]) * k[1]) * -1
            N = np.tile(self.normal, (8, 1))
            s = np.array([-1, 1, 1, -1]) * [sunk[a] for a in side_u], np.array([-1, -1, 1, 1]) * [sunk[a] for a in side_v]
            N[:4] += 0.55 * (s[0][:, None] * self.along[0] + s[1][:, None] * self.along[1])
            F = [[4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]]
            colour = tint(r, rng) if callable(tint) else tint[rng.integers(len(tint))]
            shift = rng.random(2) * 3 if f["loose"] else (0, 0)
            dirt = lambda P, N, low=low: wear(P, N) * np.r_[np.where(low, f["grime"], 1), np.ones(4)][:, None]
            self._emit(parts, f["key"], colour, u, v, h, unit(N), f["grain"], shift, dirt, F)
        # Behind the joints, so that no light shows between two courses.
        for a in f["area"]:
            u, v = np.array([a[0], a[2], a[2], a[0]]), np.array([a[1], a[1], a[3], a[3]])
            self._emit(parts, f["key"], f["joint"] or (0.25, 0.25, 0.25), u, v, np.full(4, -f["depth"] - 0.004), np.tile(self.normal, (4, 1)), "u", (0, 0), wear, dark=True)

    def _emit(self, parts, key, tint, u, v, h, N, grain, shift, wear, F=None, dark=False, soft=False):
        P = self.point(u, v, h)
        F = np.arange(len(u)).reshape(-1, 4) if F is None else np.array(F)
        # Two triangles each, facing out.
        a = P[F]
        flip = (np.cross(a[:, 2] - a[:, 0], a[:, 3] - a[:, 1]) @ self.normal) < 0
        F[flip] = F[flip][:, ::-1]
        # The height goes into the texture coordinate, so the side of a beam is not smeared. On a soft
        # slope it would only bend the grain.
        h = np.zeros_like(h) if soft else h
        uv = np.stack([u, v + h], -1) if grain == "u" else np.stack([v, u + h], -1)
        col = np.clip(factor(key, tint) * wear(P, N), 0, 1)
        parts.append(dict(key=key, P=P, N=N, uv=uv + np.asarray(shift), col=np.broadcast_to(col, P.shape),
                          F=np.concatenate([F[:, [0, 1, 2]], F[:, [0, 2, 3]]]), chart=None if dark else self, uv1=np.stack([u, v], -1)))

    # ---- chart

    def sample(self, u, v):
        us, vs, H = self.grid
        i, j = np.clip(np.searchsorted(us, u) - 1, 0, len(us) - 2), np.clip(np.searchsorted(vs, v) - 1, 0, len(vs) - 2)
        a, b = (u - us[i]) / (us[i + 1] - us[i]), (v - vs[j]) / (vs[j + 1] - vs[j])
        h = (1 - a) * ((1 - b) * H[i, j] + b * H[i, j + 1]) + a * ((1 - b) * H[i + 1, j] + b * H[i + 1, j + 1])
        return self.point(u, v, h), inside([(r[0] - 1e-3, r[1] - 1e-3, r[2] + 1e-3, r[3] + 1e-3) for r in self.mask], u, v)


def prism(m, key, poly, h0, h1, tint, axis=2, at=0.0, sign=1, along=None, skip=()):
    """A flat piece on a wall: a convex outline (u, v), its back at h0 and its face at h1 in front of `at`. skip: edges that join another piece."""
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
    for i in set(range(n)) - set(skip):
        e = q[[i, (i + 1) % n]]
        d = np.zeros(3)
        side = np.array([e[1, 1] - e[0, 1], e[0, 0] - e[1, 0]])
        side = side * (1 if side @ (e.mean(0) - mid) > 0 else -1)
        d[u_axis], d[v_axis] = unit(side)
        t = tex(e)
        m.add(key, np.concatenate([p(e, h0), p(e, h1)]), [(0, 1, 3, 2)], np.concatenate([t, t + [0, h1 - h0]]), d, tint, d, shift=False)


class Slope(Surface):
    """The underside of a roof along x: u runs along x, v up the slope from `low` to `high`, both (y, z)."""

    def __init__(self, x0, x1, low, high):
        low, high = np.array([0, *low], float), np.array([0, *high], float)
        super().__init__(1, -1, 0.0, [(x0, 0.0, x1, float(np.linalg.norm(high - low)))], "slope")
        self.foot, up = low, unit(high - low)
        self.along = np.stack([[1.0, 0, 0], up])
        n = np.cross(self.along[0], up)
        self.normal = n if n[1] < 0 else -n

    def point(self, u, v, h):
        u, v, h = (np.asarray(a, float)[..., None] for a in (u, v, h))
        return self.foot + u * self.along[0] + v * self.along[1] + h * self.normal


class _Patch:
    """The chart of a bit of free geometry: a view along one axis."""

    def __init__(self, axis, sign, P, F):
        from mathutils.bvhtree import BVHTree
        self.u_axis, self.v_axis = {0: (2, 1), 1: (0, 2), 2: (0, 1)}[axis]
        self.axis, self.sign = axis, sign
        self.normal = np.zeros(3)
        self.normal[axis] = sign
        q = P[np.unique(F)]
        self.box = (q[:, self.u_axis].min(), q[:, self.v_axis].min(), q[:, self.u_axis].max(), q[:, self.v_axis].max())
        self.far = (q[:, axis] * sign).max() + 0.01
        self.tree = BVHTree.FromPolygons(P.tolist(), F.tolist(), all_triangles=True)

    def sample(self, u, v):
        from mathutils import Vector
        P, ok = np.zeros((len(u), 3)), np.zeros(len(u), bool)
        for k in range(len(u)):
            s = np.zeros(3)
            s[self.u_axis], s[self.v_axis], s[self.axis] = u[k], v[k], self.far * self.sign
            hit = self.tree.ray_cast(Vector(s), Vector(-self.normal))[0]
            if hit:
                P[k], ok[k] = hit, True
        return P, ok


class Piece:
    def __init__(self, house, asset, room=None, hide=()):
        self.asset, self.name = asset, asset.split("/")[1]
        self.house, self.room = house, room
        # The closed ways stand only in some variants.
        self.place = next(p for p in house["placements"] + house["shut"]["placements"] if p["asset"] == asset)
        self.pos = np.array(self.place["pos"], float)
        self.boxes = self._local([b for b in house["boxes"] + house["shut"]["boxes"] if b.get("slot") == self.place["slot"]])
        self.extra = kit.Mesh()
        self.is_room = self.name.startswith(("walls-", "floor-"))
        self.surfaces = self._surfaces(hide)

    def _local(self, boxes):
        return np.array([[np.array(b["min"]) - self.pos, np.array(b["max"]) - self.pos] for b in boxes]).reshape(-1, 2, 3)

    def of(self, *kinds):
        return [s for s in self.surfaces if s.kind in kinds]

    def split(self, s, heights, key, tint):
        """Cut a wall into bands, so that the lines of one do not run on through the next. key: what lies behind the joints."""
        v = [s.box[1], *[h for h in heights if s.box[1] + 0.01 < h < s.box[3] - 0.01], s.box[3]]
        bands = [Surface(s.axis, s.sign, s.at, clip(s.mask, [(-99, lo, 99, hi)]), s.kind) for lo, hi in zip(v, v[1:])]
        k = next(i for i, q in enumerate(self.surfaces) if q is s)
        self.surfaces[k:k + 1] = bands
        for h in v[1:-1]:
            for r in clip(s.mask, [(-99, h - 0.03, 99, h + 0.03)]):
                prism(self.extra, key, [(r[0], r[1]), (r[2], r[1]), (r[2], r[3]), (r[0], r[3])], 0, 0, tint, s.axis, s.at - s.sign * 0.03, s.sign)
        return bands

    def _surfaces(self, hide):
        slots = {"walls": self.place["slot"].replace("floor-", "walls-", 1), "floor": self.place["slot"].replace("walls-", "floor-", 1)}
        lo, hi = self.boxes[:, 0].min(0), self.boxes[:, 1].max(0)
        if self.is_room:
            pair = self._local([b for b in self.house["boxes"] if b.get("slot") in slots.values()])
            floor = self._local([b for b in self.house["boxes"] if b.get("slot") == slots["floor"]])
            lo, hi = pair[:, 0].min(0), pair[:, 1].max(0)
        kinds = {p["slot"]: p["class"] for p in self.house["placements"]}
        other = self._local([b for b in self.house["boxes"] if kinds.get(b.get("slot")) == "roomkit" and b["slot"] != self.place["slot"] and (b["slot"] in hide or not self.is_room)])
        other = other[((other[:, 0] < hi + 1e-4) & (other[:, 1] > lo - 1e-4)).all(1)] if len(other) else other
        solid_boxes = pair if self.is_room else self.boxes
        axes = []
        for k in range(3):
            c = np.r_[solid_boxes[:, :, k].ravel(), np.clip(other[:, :, k].ravel(), lo[k], hi[k]), lo[k], hi[k]]
            c = np.sort(np.round(c, 5))
            c = c[np.r_[True, np.diff(c) > 1e-4]]
            axes.append(np.r_[c[0] - 0.5, c, c[-1] + 0.5] if not self.is_room else c)
        mid = [(a[1:] + a[:-1]) / 2 for a in axes]

        def fill(boxes):
            g = np.zeros([len(m) for m in mid], bool)
            for b in np.asarray(boxes, float):
                g[np.ix_(*[(m > b[0, k]) & (m < b[1, k]) for k, m in enumerate(mid)])] = True
            return g

        own, taken = fill(self.boxes), fill(other)
        if self.is_room:
            solid = fill(pair)
            # The room is over its floor and under its ceiling, and in the depth of its windows.
            foot = fill([[[b[0, 0], -9, b[0, 2]], [b[1, 0], 9, b[1, 2]]] for b in np.concatenate([floor, self._local([b for b in self.house["boxes"] if b.get("slot") == slots["walls"] and b["min"][1] > self.pos[1] + 2])])])
            up = np.maximum.accumulate(solid, 1) & np.maximum.accumulate(solid[:, ::-1], 1)[:, ::-1]
            over_floor = fill([[[b[0, 0], -9, b[0, 2]], [b[1, 0], 9, b[1, 2]]] for b in floor])
            r = next(r for r in self.house["rooms"] if r["id"] == self.name.split("-", 1)[1])
            a, b = np.array(r["min"]) - self.pos, np.array(r["max"]) - self.pos
            within = fill([[[a[0], -9, a[2]], [b[0], 9, b[2]]]])
            ok = ~solid & (over_floor | (foot & within) | up)
            seed = ok & over_floor & ((axes[1][:-1] < 0.01) & (axes[1][1:] > 0.01))[None, :, None]
            air = np.zeros_like(ok)
            first = np.argwhere(seed)
            # Start in the biggest cell of the floor.
            size = [np.prod([axes[k][i[k] + 1] - axes[k][i[k]] for k in range(3)]) for i in first]
            todo = [tuple(first[int(np.argmax(size))])]
            air[todo[0]] = True
            while todo:
                c = todo.pop()
                for k in range(3):
                    for d in (-1, 1):
                        n = list(c)
                        n[k] += d
                        if 0 <= n[k] < ok.shape[k] and ok[tuple(n)] and not air[tuple(n)]:
                            air[tuple(n)] = True
                            todo.append(tuple(n))
            air &= ~taken
        else:
            air = ~own & ~taken
        out = []
        for k in range(3):
            u_axis, v_axis = {0: (2, 1), 1: (0, 2), 2: (0, 1)}[k]
            for s in (-1, 1):
                a = np.moveaxis(own, k, 0)
                b = np.moveaxis(air, k, 0)
                face = a[:-1] & b[1:] if s > 0 else a[1:] & b[:-1]
                rest = [q for q in range(3) if q != k]
                for i in range(len(face)):
                    m = face[i] if rest == [u_axis, v_axis] else face[i].T
                    for part in _islands(m):
                        out.append(self._surface(k, s, axes[k][i + 1], merged(part, axes[u_axis], axes[v_axis])))
        return out

    def _surface(self, axis, sign, at, mask):
        m = np.array(mask)
        w, h = m[:, 2:].max(0) - m[:, :2].min(0)
        if axis == 1:
            top = self.boxes[:, 1, 1].max()
            kind = "floor" if sign > 0 else "ceiling" if at > top - 0.2 and self.is_room else "head"
            if sign > 0 and self.is_room and at > 0.02:
                kind = "sill"
        else:
            kind = "wall" if w > 0.12 and h > 0.05 else "reveal"
        return Surface(axis, sign, at, mask, kind)

    def parts(self):
        """Everything that is modelled, with its charts."""
        wear = self.wear if hasattr(self, "wear") else lambda P, N: np.ones((len(P), 1))
        out = [p for s in self.surfaces if s.regions or s.fields for p in s.build(wear)]
        bare = [s for s in self.surfaces if not (s.regions or s.fields)]
        assert not bare, f"{self.name}: nothing painted on {[(s.kind, s.name, round(float(s.at), 2)) for s in bare]}"
        for key, pieces in self.extra.parts.items():
            for p, n, uv, col, f in pieces:
                fn = np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]])
                k = np.abs(fn).argmax(1)
                way = k * 2 + (fn[np.arange(len(f)), k] > 0)
                _, who = np.unique(np.round(p * 1e5).astype(np.int64), axis=0, return_inverse=True)
                for w in np.unique(way):
                    g = f[way == w]
                    for isle in _connected(who.ravel()[g]):
                        q = g[isle]
                        use, F = np.unique(q, return_inverse=True)
                        F = F.reshape(-1, 3)
                        c = _Patch(int(w) // 2, 1 if w % 2 else -1, p[use], F)
                        out.append(dict(key=key, P=p[use], N=n[use], uv=uv[use], col=np.clip(col[use] * wear(p[use], n[use]), 0, 1), F=F, chart=c, uv1=p[use][:, [c.u_axis, c.v_axis]]))
        return out


def _islands(m):
    """Connected parts of a grid of cells."""
    left = m.copy()
    while left.any():
        todo, part = [tuple(np.argwhere(left)[0])], np.zeros_like(m)
        left[todo[0]], part[todo[0]] = False, True
        while todo:
            i, j = todo.pop()
            for n in ((i - 1, j), (i + 1, j), (i, j - 1), (i, j + 1)):
                if 0 <= n[0] < m.shape[0] and 0 <= n[1] < m.shape[1] and left[n]:
                    left[n], part[n] = False, True
                    todo.append(n)
        yield part


def _connected(tri):
    parent = {int(i): int(i) for i in np.unique(tri)}

    def find(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    for a, b, c in tri.tolist():
        parent[find(b)] = parent[find(c)] = find(a)
    root = np.array([find(int(t[0])) for t in tri])
    return [np.flatnonzero(root == r) for r in np.unique(root)]


class Room:
    """What a room's pieces share when they are baked: its mood and its lights.

    mood: the colour of the ambient light, 1 as in the flat. lights: dicts with `at` (points in house
    coordinates), `color` (linear, at one metre) and optionally `normal`, the way the light faces.
    Sunlight has `sun`, the way to the sun, and `through` instead: windows as (corner, side, side).
    """

    def __init__(self, name, mood=(1, 1, 1), lights=(), reach=2.4, bounce=0.35, low=0.38):
        self.house = load_house()
        self.name, self.mood, self.lights, self.reach, self.bounce, self.low = name, np.array(mood, float), lights, reach, bounce, low
        self.pieces = []

    def piece(self, asset, hide=()):
        p = Piece(self.house, asset, self, hide)
        self.pieces.append(p)
        return p

    # ---- light

    def _scene(self, piece, parts):
        """The piece as modelled and everything else as boxes, in the frame of the piece."""
        from mathutils.bvhtree import BVHTree
        P, F, C, n = [], [], [], 0
        for p in parts:
            P.append(p["P"])
            F.append(p["F"] + n)
            C.append(np.tile(p["col"].mean(0) * MATERIALS[p["key"]]["color"], (len(p["F"]), 1)))
            n += len(p["P"])
        lo, hi = piece.boxes[:, 0].min(0) - self.reach, piece.boxes[:, 1].max(0) + self.reach
        colours = {p["slot"]: linear(p["color"]) for p in self.house["placements"]}
        corner = np.array([[i >> 2 & 1, i >> 1 & 1, i & 1] for i in range(8)])
        side = np.array([[0, 1, 3], [0, 3, 2], [4, 6, 7], [4, 7, 5], [0, 4, 5], [0, 5, 1], [2, 3, 7], [2, 7, 6], [0, 2, 6], [0, 6, 4], [1, 5, 7], [1, 7, 3]])
        for b in self.house["boxes"]:
            if b.get("slot") == piece.place["slot"]:
                continue
            a = piece._local([b])[0]
            if (a[0] > hi).any() or (a[1] < lo).any():
                continue
            P.append(np.where(corner, a[1] - 5e-4, a[0] + 5e-4))
            F.append(side + n)
            C.append(np.tile(colours.get(b.get("slot"), np.full(3, 0.4)), (12, 1)))
            n += 8
        P, F = np.concatenate(P), np.concatenate(F)
        return BVHTree.FromPolygons(P.tolist(), F.tolist(), all_triangles=True), np.concatenate(C)

    def _bake(self, piece, tree, albedo, charts, step, rays):
        """Light over each chart on a coarse grid: {chart: (values, us, vs)}."""
        from mathutils import Vector
        R = kit._rays(rays)
        lights = [(Vector(np.asarray(p, float) - piece.pos), np.asarray(light["color"], float) / len(light["at"]), light.get("normal")) for light in self.lights for p in light.get("at", ())]
        suns = [(unit(np.array(light["sun"], float)), np.array(light["color"], float), np.asarray(w[0], float) - piece.pos, *np.array(w[1:], float)) for light in self.lights for w in light.get("through", ())]
        out, direct, weight = {}, np.zeros(3), 0.0
        for c in charts:
            n = c.normal
            X = unit(np.cross(n, [0, 0, 1] if abs(n[2]) < 0.9 else [1, 0, 0]))
            Y = np.cross(n, X)
            D = [Vector(d) for d in R[:, :1] * X + R[:, 1:2] * Y + R[:, 2:] * n]
            axes = []
            for k in (0, 1):
                a, b = c.box[k], c.box[k + 2]
                e = min(0.012, (b - a) * 0.3)
                axes.append(np.linspace(a + e, b - e, max(2, math.ceil((b - a) / step) + 1)))
            u, v = (q.ravel() for q in np.meshgrid(*axes, indexing="ij"))
            P, ok = c.sample(u, v)
            amb, glow = np.ones((len(u), 3)), np.zeros((len(u), 3))
            for i in np.flatnonzero(ok):
                start = Vector(P[i] + n * 0.004)
                shade, back = np.zeros(3), 0
                for d in D:
                    _, m, hit, t = tree.ray_cast(start, d, self.reach)
                    if hit is not None:
                        if m.dot(d) > 0:
                            back += 1
                        shade += (1 - t / self.reach) ** 2 * (1 - 0.52 * albedo[hit])
                if back > rays * 0.3:
                    ok[i] = False
                    continue
                amb[i] = 1 - shade / rays
                for at, colour, way in lights:
                    d = at - start
                    far = d.length
                    d.normalize()
                    cos = max(0.0, d.x * n[0] + d.y * n[1] + d.z * n[2])
                    if way is not None:
                        cos *= max(0.0, -(d.x * way[0] + d.y * way[1] + d.z * way[2]))
                    # Nothing below what eight bits can show.
                    if cos * colour.max() / (far * far + 0.09) < 0.002 or tree.ray_cast(start, d, far - 0.01)[2] is not None:
                        continue
                    glow[i] += colour * cos / (far * far + 0.09)
                for way, colour, corner, a, b in suns:
                    if n @ way <= 0:
                        continue
                    t, i1, i2 = np.linalg.solve(np.stack([-way, a, b], 1), P[i] - corner)
                    # Bars divide the window in four.
                    if t > 0 and 0 < i1 < 1 and 0 < i2 < 1 and min(abs(i1 - 0.5) * np.linalg.norm(a), abs(i2 - 0.5) * np.linalg.norm(b)) > 0.025 and tree.ray_cast(start, Vector(way), t - 0.03)[2] is None:
                        glow[i] += colour * (n @ way)
            area = (c.box[2] - c.box[0]) * (c.box[3] - c.box[1])
            if ok.any():
                direct += glow[ok].mean(0) * area
                weight += area
            shape = (len(axes[0]), len(axes[1]))
            out[c] = (amb.reshape(*shape, 3), glow.reshape(*shape, 3), ok.reshape(shape))
        spill = direct / max(weight, 1e-9) * self.bounce
        done = {}
        for c, (amb, glow, ok) in out.items():
            M = np.clip(amb, 0.3, None) * (self.mood + spill) + glow
            done[c] = _filled(M, ok)
        return done

    # ---- writing

    def export(self, piece, step=0.07, rays=64, size=1024, quality=92, density=60, limit=150000, glow=None):
        parts = piece.parts()
        tree, albedo = self._scene(piece, parts)
        charts = list(dict.fromkeys(p["chart"] for p in parts if p["chart"] is not None))
        light = self._bake(piece, tree, albedo, charts, step, rays)
        while True:
            density, where, height = _pack(charts, density, size)
            image = np.zeros((height, size, 3))
            image[:] = np.mean([m.mean((0, 1)) for m in light.values()], 0)
            for c, (x, y, w, h, turned) in where.items():
                m = _resized(light[c] if not turned else light[c].transpose(1, 0, 2), w, h)
                image[y - PAD:y + h + PAD, x - PAD:x + w + PAD] = np.pad(m, ((PAD, PAD), (PAD, PAD), (0, 0)), mode="edge")
            # The format loses colour detail, which can make the darkest texels darker than they went in.
            for grey in (0, 0.3, 0.45, 0.6):  # next to a strong lamp paler colours are the only way
                pale = np.maximum(image, grey * np.clip(image, 0, 2).max(-1, keepdims=True))
                for low in np.arange(self.low, 0.6, 0.02):
                    data = webp(255 * (1.055 * (np.clip(pale, low, 2.0) / 2) ** (1 / 2.4) - 0.055), quality)
                    dark = 2 * ((_decoded(data).min() / 255 + 0.055) / 1.055) ** 2.4
                    if dark >= 0.36:
                        break
                if dark >= 0.36:
                    break
            assert dark >= 0.35, f"{piece.name}: the lightmap gets too dark ({dark:.2f})"
            if len(data) <= limit:
                break
            density *= 0.85
        mesh = kit.Mesh()
        mesh.uv1 = {}
        # The backs of joints share a corner of the map that nothing else uses.
        spare = [0, 0]
        for p in parts:
            c = p["chart"]
            if c is None:
                q = p["uv1"] - p["uv1"].min(0)
                q = q / np.maximum(q.max(0), 1e-9) * 2 + [spare[0] * 3 + 0.5, 0.5]
                spare[0] += 1
                uv1 = q / [size, height]
            else:
                x, y, w, h, turned = where[c]
                q = (p["uv1"] - c.box[:2]) / np.maximum(np.subtract(c.box[2:], c.box[:2]), 1e-9)
                q = q[:, ::-1] if turned else q
                uv1 = ([x + 0.5, y + 0.5] + q * [w - 1, h - 1]) / [size, height]
            mesh.parts.setdefault(p["key"], []).append((p["P"], p["N"], p["uv"], p["col"], p["F"]))
            mesh.uv1.setdefault(p["key"], []).append(uv1)
        assert spare[0] * 3 < size
        kit.export("room/" + piece.name, {piece.name: (mesh,)}, glow=glow)
        with open(os.path.join(kit.ASSETS, "room", piece.name + "-light.webp"), "wb") as f:
            f.write(data)
        print(piece.name, len(charts), "charts,", round(density), "texels/m,", f"{size}x{height},", len(data), "bytes of light", flush=True)


def _decoded(data):
    lib = ctypes.CDLL(ctypes.util.find_library("webp") or "/opt/homebrew/lib/libwebp.dylib")
    w, h = ctypes.c_int(), ctypes.c_int()
    lib.WebPDecodeRGB.restype = ctypes.c_void_p
    p = lib.WebPDecodeRGB(data, ctypes.c_size_t(len(data)), ctypes.byref(w), ctypes.byref(h))
    out = np.frombuffer(ctypes.string_at(p, w.value * h.value * 3), np.uint8)
    lib.WebPFree(ctypes.c_void_p(p))
    return out


def _pack(charts, density, size):
    """Shelves of charts, the tallest first; the density gives way until they fit."""
    while True:
        todo = []
        for c in charts:
            w, h = (max(3, math.ceil((c.box[k + 2] - c.box[k]) * density) + 1) for k in (0, 1))
            todo.append((c, max(w, h), min(w, h), h > w))
        todo.sort(key=lambda t: (-t[2], -t[1]))
        where, x, y, row = {}, 0, 4, 0
        for c, w, h, turned in todo:
            if x + w + 2 * PAD > size:
                x, y, row = 0, y + row, 0
            if w + 2 * PAD > size or y + h + 2 * PAD > size:
                break
            where[c] = (x + PAD, y + PAD, w, h, turned)
            x += w + 2 * PAD
            row = max(row, h + 2 * PAD)
        else:
            return density, where, min(size, -(-(y + row) // 4) * 4)
        density *= 0.95


def _filled(M, ok):
    """Spreads the good values over samples that lie inside something."""
    if not ok.any():
        return np.full_like(M, 0.6)
    M, ok = np.where(ok[..., None], M, 0), ok.astype(float)
    while (ok == 0).any():
        a, w = np.zeros_like(M), np.zeros_like(ok)
        for di, dj in ((-1, 0), (1, 0), (0, -1), (0, 1), (-1, -1), (1, 1), (-1, 1), (1, -1)):
            q = np.pad(M, ((1, 1), (1, 1), (0, 0)))[1 + di:M.shape[0] + 1 + di, 1 + dj:M.shape[1] + 1 + dj]
            k = np.pad(ok, 1)[1 + di:M.shape[0] + 1 + di, 1 + dj:M.shape[1] + 1 + dj]
            a += q * k[..., None]
            w += k
        new = (ok == 0) & (w > 0)
        M[new] = a[new] / w[new][:, None]
        ok[new] = 1
    return M


def _resized(m, w, h):
    """The coarse grid (u, v) as an image of h rows and w columns."""
    a, b = np.linspace(0, m.shape[0] - 1, w), np.linspace(0, m.shape[1] - 1, h)
    i, j = np.minimum(a.astype(int), max(m.shape[0] - 2, 0)), np.minimum(b.astype(int), max(m.shape[1] - 2, 0))
    f, g = (a - i)[None, :, None], (b - j)[:, None, None]
    i1, j1 = np.minimum(i + 1, m.shape[0] - 1), np.minimum(j + 1, m.shape[1] - 1)
    q = m.transpose(1, 0, 2)
    return (1 - g) * ((1 - f) * q[j][:, i] + f * q[j][:, i1]) + g * ((1 - f) * q[j1][:, i] + f * q[j1][:, i1])
