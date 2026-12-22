"""The living-room armchair of the flat, with the house's shared materials (kit.py).

    blender -b --factory-startup --python-exit-code 1 -P assets/blender/armchair.py

Cloth-simulated cushions and a parametric shell, sampled at two densities for LOD0 and LOD1. The
simulation takes about a minute and is kept in --work for the next build.

Modelling frame: metres, z up, the sitter faces +y, origin at the bottom centre; it becomes the
game's frame on export. The collision boxes are z 0..0.45 over the whole footprint and z 0.45..0.95
for y < -0.25, so the arms stay at seat height and all of the back lives in the rear 0.2 m.
"""
import argparse
import hashlib
import math
import os
import subprocess
import sys
import time

import bpy
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit  # noqa: E402

ap = argparse.ArgumentParser()
ap.add_argument("--work", default="/tmp/armchair-build")
ap.add_argument("--simulate", help="only simulate this cushion into --work (used by the build itself)")
args = ap.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [])
os.makedirs(args.work, exist_ok=True)

SIM_VERSION = 2  # bump when simulate() changes
START = time.time()


def log(what):
    print(f"[{time.time() - START:6.1f} s] {what}", flush=True)


WOOL, CREAM, LINING = 0xB9583F, 0xEBDCBC, 0x2B2422


def smooth(x, a=0.0, b=1.0):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


# ---------------------------------------------------------------- surfaces: material, tint, metres on it

def fabric(u, v):
    return ("wool", WOOL), np.stack([u, v], -1)


def cream(u, v):  # the same yarn, cut finer
    return ("wool", CREAM), np.stack([v, u * 0.02], -1) * 1.9


def wood(u, v):
    return ("walnut", None), np.stack([v, u * 0.09], -1)


def brass(u, v):
    return ("brass", None), np.stack([u * 0.05, v], -1)


def lining(u, v):
    return ("walnut", LINING), np.stack([u, v], -1)


# ---------------------------------------------------------------- mesh collector

class Part:
    """A smooth-shaded piece made of grids of points."""

    def __init__(self, name):
        self.name, self.v, self.f, self.uv, self.look, self.n = name, [], [], [], [], 0

    def add(self, pts, quads, look, uv, out):
        """pts (n,3); quads (m,3|4); uv (n,2) metres; out: the outside, a vector or one per point."""
        pts, quads = np.asarray(pts, float), np.asarray(quads)
        if quads.shape[1] == 4:
            quads = np.concatenate([quads[:, [0, 1, 2]], quads[:, [0, 2, 3]]])
        q = pts[quads]
        n = np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0])
        keep = np.linalg.norm(n, axis=1) > 1e-11
        quads, n = quads[keep], n[keep]
        o = np.broadcast_to(out, pts.shape)[quads].mean(1)
        if (n * o).sum() < 0:
            quads = quads[:, ::-1]
        self.f.append(quads + self.n)
        self.v.append(pts)
        self.uv.append(uv)
        self.look.append((look, len(quads)))
        self.n += len(pts)

    def grid(self, P, U, V, surface, out, pick=None):
        """P (a,b,3) with the surface's metres U, V. pick: use only these cells."""
        a, b = P.shape[:2]
        i = np.arange(a * b).reshape(a, b)
        q = np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 4)
        look, uv = surface(np.broadcast_to(U, (a, b)), np.broadcast_to(V, (a, b)))
        self.add(P.reshape(-1, 3), q if pick is None else q[pick], look, uv.reshape(-1, 2),
                 np.broadcast_to(out, P.shape).reshape(-1, 3))

    def merge(self, other):
        self.f += [f + self.n for f in other.f]
        self.v += other.v
        self.uv += other.uv
        self.look += other.look
        self.n += other.n


def into(mesh, part):
    """Weld what touches, shade it smooth, and hand it to the kit in the game's frame."""
    V, F, UV = np.concatenate(part.v), np.concatenate(part.f), np.concatenate(part.uv)
    _, who = np.unique(np.round(V * 2e5).astype(np.int64), axis=0, return_inverse=True)
    who = who.ravel()
    face = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
    face /= np.linalg.norm(face, axis=1, keepdims=True)
    total = np.zeros((who.max() + 1, 3))
    for c in range(3):
        a, b = V[F[:, (c + 1) % 3]] - V[F[:, c]], V[F[:, (c + 2) % 3]] - V[F[:, c]]
        cos = (a * b).sum(1) / (np.linalg.norm(a, axis=1) * np.linalg.norm(b, axis=1))
        np.add.at(total, who[F[:, c]], face * np.arccos(np.clip(cos, -1, 1))[:, None])
    N = total[who]
    start = 0
    looks = {}
    for look, n in part.look:
        looks.setdefault(look, []).append(F[start:start + n])
        start += n
    for (key, tint), faces in looks.items():
        f = np.concatenate(faces)
        used, inv = np.unique(f, return_inverse=True)
        swap = lambda a: a[used][:, [0, 2, 1]]
        mesh.add(key, swap(V), inv.reshape(-1, 3), UV[used], swap(N), tint, swap(N), shift=0)


# ---------------------------------------------------------------- the shell

YF, XO = 0.441, 0.4445  # arm front and outer face, before padding
R = 0.135  # rear corner radius in plan
ZB, ZARM, ZTOP = 0.165, 0.4455, 0.9395
RC = 0.05  # corner at the front of the arm
L1 = YF + XO - R
LARC = R * math.pi / 2
LTOT = L1 + LARC + XO - R  # arm front to the centre of the back
SA, SB = L1 - 0.082, L1 + LARC + 0.045  # where the arm sweeps up into the back
BULGE = 0.0085


def height(s):
    s = np.asarray(s, float)
    c = np.clip(s, 0, RC)
    arc = ZARM - RC + np.sqrt(np.clip(RC**2 - (RC - c) ** 2, 0, None))
    return arc + (ZTOP - ZARM) * smooth(s, SA, SB)


def thick(s):
    return 0.112 + (0.077 - 0.112) * smooth(s, 0.45, L1 + 0.05)


def curve_normal(s):
    e = 1e-5
    d = (height(s + e) - height(np.maximum(s - e, 0))) / (e + np.minimum(s, e))
    n = np.stack([-d, np.ones_like(d)], -1)
    n[np.asarray(s) <= 1e-9] = [-1, 0]
    return n / np.linalg.norm(n, axis=-1, keepdims=True)


def plan(s, w):
    """Right half of the plan path (s from the arm front), offset w inward."""
    s, w = np.broadcast_arrays(np.asarray(s, float), w)
    a = np.clip((s - L1) / R, 0, math.pi / 2)
    x = np.where(s < L1, XO, XO - R + R * np.cos(a))
    y = np.where(s < L1, YF - s, -(XO - R) - R * np.sin(a))
    x = np.where(s > L1 + LARC, XO - R - (s - L1 - LARC), x)
    return x - w * np.cos(a), y + w * np.sin(a), a


def wall_pt(s, w, z):
    x, y, _ = plan(s, w)
    return np.stack([x, y, np.broadcast_to(z, x.shape)], -1)


_s = np.concatenate([np.zeros(80), RC * (1 - np.cos(np.linspace(0, math.pi / 2, 40))), np.linspace(RC, LTOT * 1.05, 700)])
_z = np.concatenate([np.linspace(ZB, ZARM - RC, 80), height(_s[80:])])
EDGE = np.stack([_s, _z], -1)


def edge_dist(s, z):
    p = np.stack([s.ravel(), z.ravel()], -1)
    out = np.empty(len(p))
    for i in range(0, len(p), 4000):
        out[i:i + 4000] = np.sqrt(((p[i:i + 4000, None] - EDGE[None]) ** 2).sum(-1)).min(1)
    return out.reshape(s.shape)


def ripple(t, seed, scale):
    r = np.random.default_rng(seed)
    k = r.uniform(0.5, 1.6, 9) * 2 * math.pi / scale
    return sum(np.sin(t * a + b) for a, b in zip(k, r.uniform(0, 6.28, 9))) / 3


SEAM_S = L1 + LARC + 0.035  # vertical seams on the outside back


def wall_offset(s, z, inner, high):
    d = edge_dist(s, z)
    puff = (0.0035 if inner else 0.0042) * (1 - np.exp(-d / 0.016))
    if not inner:
        puff *= 1 - 0.9 * np.exp(-np.clip(z - ZB, 0, None) / 0.008)
    if high:
        t = s + z * 1.0
        puff = puff + 0.0011 * ripple(t, 5 + inner, 0.045) * np.exp(-d / 0.022) * (1 - np.exp(-d / 0.004))
        puff = puff + 0.0006 * ripple(s * 1.0 - z * 0.6, 9, 0.21)
        if not inner:
            ds = np.abs(s - SEAM_S)
            puff = puff - 0.0012 * np.exp(-((ds / 0.007) ** 2)) + 0.0010 * ripple(z, 77, 0.05) * np.exp(-ds / 0.02)
    return thick(s) + puff if inner else -puff


def welts(part, n, nseg, high):
    """Piped seams down the outside back, from the wing to the frame."""
    t = np.linspace(0, 1, n) if high else np.array([0, 0.03, 0.12, 0.88, 0.97, 1])
    z = ZB + (float(height(np.array([SEAM_S]))[0]) - ZB) * t
    S = np.full(len(z), SEAM_S)
    C = wall_pt(S, wall_offset(S, z, False, False) + 0.0012, z)
    _, _, a = plan(S, 0 * z)
    out = np.stack([np.cos(a), -np.sin(a), 0 * a], -1)
    for side in (1, -1):
        sweep(part, C, out, z - ZB, nseg, side, high, r=0.0038, arc=1.75)


def shell(name, cols, nfront, nrow, nrim, npipe, high=False):
    """cols: s of the wall columns; nfront: rows up the arm front, shared by walls and rim."""
    walls, rim, pipe = Part(name + "_wall"), Part(name + "_rim"), Part(name + "_pipe")
    cols = np.asarray(cols)
    t = np.linspace(0, 1, nrow + 1)
    for inner in (False, True):
        zb = np.full(len(cols), ZB) if not inner else np.full(len(cols), 0.29)
        for side in (1, -1):
            S = np.repeat(cols[:, None], nrow + 1, 1)
            Z = zb[:, None] + (height(cols) - zb)[:, None] * t[None]
            P = wall_pt(S, wall_offset(S, Z, inner, high), Z) * [side, 1, 1]
            out = (wall_pt(S, 0 * S, Z) - wall_pt(S, 0 * S + 1e-3, Z)) * (-1 if inner else 1)
            walls.grid(P, (LTOT - S) * side, Z, fabric, out * [side, 1, 1])
    # The boundary curve: up the arm front, along the arm, up the wing, to the centre back.
    zf = ZB + (ZARM - RC - ZB) * np.linspace(0, 1, nfront + 1)[:-1]
    cs = np.concatenate([np.zeros(nfront), cols])
    cz = np.concatenate([zf, height(cols)])
    n = np.concatenate([np.tile([-1.0, 0.0], (nfront, 1)), curve_normal(cols)])
    ln = arc_len(cs, cz)
    f = np.linspace(0, 1, nrim + 1)
    for side in (1, -1):
        T = thick(cs)[:, None]
        w = T * f[None]
        edge = np.minimum(f, 1 - f)[None] * T
        b = BULGE * np.sqrt(np.clip(1 - (1 - np.clip(edge / 0.034, 0, 1)) ** 2, 0, 1))
        if high:
            b = b + 0.0009 * ripple(ln[:, None] + w * 0.3, 15, 0.05) * np.exp(-edge / 0.015) * (1 - np.exp(-edge / 0.004))
        s2, z2 = cs[:, None] + n[:, :1] * b, cz[:, None] + n[:, 1:] * b
        P = wall_pt(s2, w, z2) * [side, 1, 1]
        out = P - wall_pt(cs[:, None] - n[:, :1] * 1e-3, w, cz[:, None] - n[:, 1:] * 1e-3) * [side, 1, 1]
        LL = np.repeat(ln[:, None], nrim + 1, 1)
        rim.grid(P, w * side, LL, fabric, out)
        for which in (0, 1):
            # Piping sits in the joint, facing half way between the wall and the rim.
            wo = -1.0 if which == 0 else 1.0
            C = wall_pt(cs, which * thick(cs), cz)
            e = 1e-3
            d_wall = (wall_pt(cs, which * thick(cs) + wo * e, cz) - C) / e
            d_rim = (wall_pt(cs + n[:, 0] * e, which * thick(cs), cz + n[:, 1] * e) - C) / e
            sweep(pipe, C, d_wall + d_rim, ln, npipe, side, high, off=0.0006)
    return [walls, rim, pipe]


def arc_len(s, z):
    """Arc length of the boundary curve at its points, measured on the dense curve."""
    seg = np.r_[0, np.cumsum(np.hypot(*np.diff(EDGE, axis=0).T))]
    out = np.where(s <= 0, z - ZB, 0.0)
    m = s > 0
    out[m] = np.interp(s[m], EDGE[80:, 0], seg[80:])
    return out




PIPE_R = 0.0044


def sweep(part, C, out, ln, nseg, side, high, off=0.0, arc=2.3, r=PIPE_R, T=None):
    """A tube along C whose open side points away from `out`. nseg segments over 2*arc radians."""
    if T is None:
        # Mean of the unit segments: rings bisect each bend however uneven the spacing.
        g = np.diff(C, axis=0)
        g /= np.linalg.norm(g, axis=1, keepdims=True)
        T = np.concatenate([g[:1], g[:-1] + g[1:], g[-1:]])
    T = T / np.linalg.norm(T, axis=1, keepdims=True)
    out = out - (out * T).sum(1, keepdims=True) * T
    out /= np.linalg.norm(out, axis=1, keepdims=True)
    B = np.cross(T, out)
    a = np.linspace(-arc, arc, nseg + 1)[None, :, None]
    if high:  # the bias-cut cover twists around the cord
        r = r * (1 + 0.035 * np.sin(2 * math.pi * ln[:, None] / 0.0085 + a[..., 0]) + 0.03 * ripple(ln, 3, 0.03)[:, None])
        r = r[..., None]
    P = C[:, None] + out[:, None] * off + r * (np.cos(a) * out[:, None] + np.sin(a) * B[:, None])
    LL = np.repeat(ln[:, None], nseg + 1, 1)
    A = np.repeat((a[..., 0] + arc) / (2 * arc), len(C), 0)
    P = P * [side, 1, 1]
    part.grid(P, A, LL, cream, P - (C * [side, 1, 1])[:, None])


# ---------------------------------------------------------------- cushions

class Cushion:
    """A boxed cushion simulated as inflated cloth between two pinned, piped seams.

    Local frame: a, b across the panel, c up through it. `buttons` pull the top panel in.
    """

    def __init__(self, name, ha, hb, r, depth, crown, side_puff, world, buttons=(), seed=1, step=0.0062):
        self.ha, self.hb, self.r, self.depth, self.crown = ha, hb, r, depth, crown
        self.world, self.buttons, self.name = world, buttons, name
        self.a = np.linspace(-ha, ha, 2 * round(ha / step) + 1)
        self.b = np.linspace(-hb, hb, 2 * round(hb / step) + 1)
        self.nc = 16
        # The simulation is the slow step, so a rebuild with the same inputs reuses it.
        key = hashlib.sha1(repr((SIM_VERSION, ha, hb, r, depth, crown, side_puff, buttons, seed, step)).encode()).hexdigest()[:12]
        cache = f"{args.work}/{name}-{key}.npz"
        fields = ("top", "box", "ring_param", "ring_len", "ring_rest", "ring_nrm")
        if os.path.exists(cache):
            with np.load(cache) as z:
                for f in fields:
                    setattr(self, f, z[f])
        else:
            self.simulate(side_puff, seed)
            np.savez(cache, **{f: getattr(self, f) for f in fields})
        log(name + " cushion")

    def rest(self, a, b):
        """Coons patch from the parameter rectangle to the rounded panel."""
        ha, hb, r = self.ha, self.hb, self.r

        def edge(p, h, h2):  # along p, on the side at +h2
            t = np.clip((np.abs(p) - (h - r)) / r, 0, 1) * math.pi / 4
            return np.where(np.abs(p) < h - r, p, np.sign(p) * (h - r + r * np.sin(t))), h2 - r + r * np.cos(t)

        A, B = np.meshgrid(a, b, indexing="ij")
        ex, ey = edge(A, ha, hb)  # top and bottom edges (b = +-hb)
        fy, fx = edge(B, hb, ha)  # side edges (a = +-ha)
        # Only the corner zone moves, so tile columns inside the panel stay straight.
        u = np.sign(A) * np.clip((np.abs(A) - (ha - 2 * r)) / (2 * r), 0, 1)
        v = np.sign(B) * np.clip((np.abs(B) - (hb - 2 * r)) / (2 * r), 0, 1)
        k = r * (1 - math.sin(math.pi / 4))
        cx, cy = ha - k, hb - k
        x = ex + u * (fx - cx)
        y = fy + v * (ey - cy)
        return np.stack([x, y], -1)

    def ring(self, na, nb):
        """Indices (i, j) of the panel's border, counter-clockwise from (0, 0)."""
        return ([(i, 0) for i in range(na)] + [(na - 1, j) for j in range(1, nb)]
                + [(i, nb - 1) for i in range(na - 2, -1, -1)] + [(0, j) for j in range(nb - 2, 0, -1)])

    folds = 1.8

    def simulate(self, side_puff, seed):
        na, nb, nc, D = len(self.a), len(self.b), self.nc, self.depth
        xy = self.rest(self.a, self.b)
        dome = 0.25 * self.crown * (1 - (self.a / self.ha)[:, None] ** 4) * (1 - (self.b / self.hb)[None] ** 4)
        r = np.random.default_rng(seed)
        dome = dome + 0.0006 * r.normal(size=dome.shape)
        dome[0] = dome[-1] = 0
        dome[:, 0] = dome[:, -1] = 0
        top = np.concatenate([xy, (D + dome)[..., None]], -1).reshape(-1, 3)
        bot = np.concatenate([xy, (-dome)[..., None]], -1).reshape(-1, 3)
        ring = self.ring(na, nb)
        rt = np.array([i * nb + j for i, j in ring])
        nt = len(top)
        verts, faces = [top, bot], []
        g = np.arange(nt).reshape(na, nb)
        q = np.stack([g[:-1, :-1], g[1:, :-1], g[1:, 1:], g[:-1, 1:]], -1).reshape(-1, 4)
        faces += q.tolist() + (q[:, ::-1] + nt).tolist()
        layers, n = [rt + nt], 2 * nt
        for k in range(1, nc):
            p = top[rt].copy()
            p[:, 2] = D * k / nc
            verts.append(p)
            layers.append(np.arange(n, n + len(rt)))
            n += len(rt)
        layers.append(rt)
        for lo, hi in zip(layers, layers[1:]):
            faces += np.stack([lo, np.roll(lo, -1), np.roll(hi, -1), hi], -1).tolist()
        V = np.concatenate(verts)
        pins = list(rt) + list(rt + nt)
        for bx, by, pull in self.buttons:
            d = np.hypot(xy[..., 0] - bx, xy[..., 1] - by).ravel()
            V[:nt, 2] -= (pull + 0.25 * self.crown) * np.exp(-((d / 0.03) ** 2))
            near = np.where(d < 0.0085)[0]
            V[near, 2] = D - pull
            pins += near.tolist()
        me = bpy.data.meshes.new("sim")
        me.from_pydata(V.tolist(), [], faces)
        ob = bpy.data.objects.new("sim", me)
        sc = bpy.context.scene
        sc.collection.objects.link(ob)
        ob.vertex_groups.new(name="pin").add([int(p) for p in pins], 1.0, "REPLACE")
        cl = ob.modifiers.new("cloth", "CLOTH")
        st = cl.settings
        st.quality = 8
        st.mass = 0.25
        st.tension_stiffness = st.compression_stiffness = 22
        st.shear_stiffness = 9
        st.bending_stiffness = 0.6
        st.tension_damping = st.compression_damping = st.shear_damping = 12
        st.air_damping = 4
        st.vertex_group_mass = "pin"
        st.shrink_min = -0.035  # a little too much cloth: it gathers along the seams
        st.use_pressure = True
        st.uniform_pressure_force = 6.0
        st.effector_weights.gravity = 0
        cl.collision_settings.use_collision = False
        frames = 70
        cl.point_cache.frame_start, cl.point_cache.frame_end = 1, frames
        sc.frame_start, sc.frame_end = 1, frames
        for f in range(1, frames + 1):
            sc.frame_set(f)
        ev = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).data
        co = np.empty(len(V) * 3, np.float32)
        ev.vertices.foreach_get("co", co)
        co = co.reshape(-1, 3).astype(float)
        bpy.data.objects.remove(ob)
        T = co[:nt].reshape(na, nb, 3)
        raw = T[..., 2].max() - D
        T[..., 2] = D + (T[..., 2] - D) * np.where(T[..., 2] > D, self.crown / raw, 1)
        self.top = T
        self.ring_param = np.array([[self.a[i], self.b[j]] for i, j in ring])
        rest = top[rt, :2]
        seg = np.linalg.norm(np.roll(rest, -1, 0) - rest, axis=1)
        self.ring_len = np.r_[0, np.cumsum(seg)]
        B = np.stack([co[l] for l in layers], 1)  # ring x (nc+1)
        out = B[..., :2] - rest[:, None]
        # Outward puff of the boxing, limited so it clears the arms and the collision box.
        nrm = self.ring_normal(rest)
        o = (out * nrm[:, None]).sum(-1)
        print(self.name, "crown", round(raw, 4), "side", round(o.max(), 4), "min", round(o.min(), 4))
        B[..., :2] = rest[:, None] + nrm[:, None] * (o * min(1, side_puff / max(o.max(), 1e-6)))[..., None]
        self.box, self.ring_rest, self.ring_nrm = B, rest, nrm

    @staticmethod
    def ring_normal(p):
        t = np.roll(p, -1, 0) - np.roll(p, 1, 0)
        n = np.stack([t[:, 1], -t[:, 0]], -1)
        return n / np.linalg.norm(n, axis=1, keepdims=True)

    def sample_top(self, a, b, sm):
        F = blur(self.top, sm) if sm else self.top
        # The model has no normal map, so the folds are deepened to read at a mouse's distance.
        F = F + (F - blur(self.top, 45)) * [0, 0, self.folds]
        # Deeper, not higher: the crown stays inside the collision box.
        rise = F[..., 2] - self.depth
        F[..., 2] = self.depth + np.where(rise > 0, rise * min(1, self.crown / rise.max()), rise)
        ia = np.interp(a, self.a, np.arange(len(self.a)))
        ib = np.interp(b, self.b, np.arange(len(self.b)))
        i, j = np.minimum(ia.astype(int), len(self.a) - 2), np.minimum(ib.astype(int), len(self.b) - 2)
        fa, fb = (ia - i)[:, None, None], (ib - j)[None, :, None]
        return ((F[i][:, j] * (1 - fa) + F[i + 1][:, j] * fa) * (1 - fb)
                + (F[i][:, j + 1] * (1 - fa) + F[i + 1][:, j + 1] * fa) * fb)

    def ring_at(self, params):
        """Fractional ring index of border parameters."""
        out = []
        for a, b in params:
            d = np.abs(self.ring_param - [a, b]).sum(1)
            k = int(d.argmin())
            best = float(k)
            for s in (-1, 1):
                q = self.ring_param[(k + s) % len(d)]
                p = self.ring_param[k]
                L = np.abs(q - p).sum()
                t = np.dot([a, b] - p, q - p) / (L * L)
                if t > 1e-6:
                    best = k + s * t
            out.append(best % len(d))
        return np.array(out)

    def panel(self, part, la, lb, sm):
        P = self.sample_top(la, lb, sm)
        r = self.rest(la, lb)
        part.grid(self.world(P), r[..., 0], r[..., 1], fabric,
                  self.world(P + [0, 0, 1e-3]) - self.world(P))

    def border(self, la, lb, keep):
        """Border points of the low grid as runs of ring indices, one per kept side."""
        na, nb = len(la), len(lb)
        sides = {"b-": [(i, 0) for i in range(na)], "a+": [(na - 1, j) for j in range(nb)],
                 "b+": [(i, nb - 1) for i in range(na - 1, -1, -1)], "a-": [(0, j) for j in range(nb - 1, -1, -1)]}
        for k in keep:
            yield k, self.ring_at([(la[i], lb[j]) for i, j in sides[k]])

    def take(self, F, idx):
        n = len(F)
        i = np.floor(idx).astype(int)
        f = (idx - i).reshape(-1, *([1] * (F.ndim - 1)))
        return F[i % n] * (1 - f) + F[(i + 1) % n] * f

    def run_len(self, idx):
        L = np.interp(idx, np.arange(len(self.ring_len)), self.ring_len)
        L[1:] = np.where(L[1:] < L[:-1].min(), L[1:] + self.ring_len[-1], L[1:])
        return L

    def boxing(self, part, runs, rows, sm):
        F = blur(self.box, sm, wrap=True) if sm else self.box
        for k, idx in runs:
            P = self.take(F, idx)
            N = np.concatenate([self.take(self.ring_nrm, idx), np.zeros((len(idx), 1))], 1)[:, None]
            P = np.stack([np.stack([np.interp(rows, np.linspace(0, 1, self.nc + 1), P[i, :, c]) for c in range(3)], -1)
                          for i in range(len(P))])
            L = np.repeat(self.run_len(idx)[:, None], len(rows), 1)
            H = np.repeat((rows * self.depth)[None], len(idx), 0)
            part.grid(self.world(P), H, L, fabric,
                      self.world(P + N * 1e-3) - self.world(P))

    def rear(self, part, runs, rows):
        """A margin of the rear panel: all that shows between the cushion and the shell."""
        for k, idx in runs:
            C, N = self.take(self.ring_rest, idx), self.take(self.ring_nrm, idx)
            c = np.array([self.ha, self.hb])
            t = np.linspace(0, 1, rows + 1)[None, :, None]
            q = np.clip(C, -(c - 0.07), c - 0.07)
            P = C[:, None] * (1 - t) + q[:, None] * t
            P = np.concatenate([P, -0.004 * np.sin(t * math.pi / 2) + 0 * P[..., :1]], -1)
            L = np.repeat((self.run_len(idx) - self.run_len(idx).min())[:, None], rows + 1, 1)
            W = np.repeat(t[..., 0] * 0.07, len(idx), 0)
            part.grid(self.world(P), W, L, fabric,
                      self.world(P - [0, 0, 1e-3]) - self.world(P))

    def piping(self, part, runs, nseg, z, high):
        for k, idx in runs:
            C2, N2 = self.take(self.ring_rest, idx), self.take(self.ring_nrm, idx)
            C = np.concatenate([C2, np.full((len(C2), 1), z)], 1)
            up = np.full((len(C2), 1), 0.75 if z > 0 else -0.75)
            out = np.concatenate([N2, up], 1)
            Cw = self.world(C)
            # Tangents come from the whole loop, so neighbouring runs meet without a notch.
            along = np.stack([-N2[:, 1], N2[:, 0], 0 * N2[:, 0]], 1)
            sweep(part, Cw, self.world(C + out * 1e-3) - Cw, self.run_len(idx) - self.run_len(idx).min(), nseg,
                  1, high, off=0.0021, T=self.world(C + along * 1e-3) - Cw)


def blur(F, sm, wrap=False):
    """Binomial blur over the first two axes that keeps the seams in place."""
    F = F.copy()
    for _ in range(sm):
        for ax in (0, 1):
            G = np.moveaxis(F, ax, 0)
            if ax == 0 and wrap:
                H = (np.roll(G, 1, 0) + 2 * G + np.roll(G, -1, 0)) / 4
            else:
                H = G.copy()
                H[1:-1] = (G[:-2] + 2 * G[1:-1] + G[2:]) / 4
            F = np.moveaxis(H, 0, ax).copy()
    return F


# ---------------------------------------------------------------- frame, legs, small parts

def plinth(name, ncorner, nside, high=False):
    """Walnut rail under the upholstery: a rounded rectangle swept with a bevelled section."""
    part = Part(name)
    e, r, z0, z1, bv = 0.434, 0.12, 0.118, 0.168, 0.007
    prof = [(0.045, z0), (bv, z0), (0, z0 + bv), (0, z1 - bv), (bv, z1)]
    if high:
        c = lambda cx, cz, a0, a1: [(cx - bv * math.cos(t), cz + bv * math.sin(t)) for t in np.linspace(a0, a1, 9)]
        prof = [(0.045, z0)] + c(bv, z0 + bv, -math.pi / 2, 0) + c(bv, z1 - bv, 0, math.pi / 2)
    prof = np.array(prof)
    pl = np.r_[0, np.cumsum(np.hypot(*np.diff(prof, axis=0).T))]
    # Quarter path: front centre -> right corner -> right side centre; mirrored to the other three.
    a = np.linspace(0, math.pi / 2, ncorner + 1)
    st = np.linspace(0, e - r, nside + 1)[:-1]
    px = np.r_[st, e - r + r * np.sin(a), np.full(nside, e)]
    py = np.r_[np.full(nside, e), e - r + r * np.cos(a), (e - r) - np.linspace(0, e - r, nside + 1)[1:]]
    nx = np.r_[0 * st, np.sin(a), np.ones(nside)]
    ny = np.r_[np.ones(nside), np.cos(a), np.zeros(nside)]
    s = np.r_[st, e - r + r * a, e - r + r * math.pi / 2 + np.linspace(0, e - r, nside + 1)[1:]]
    for sx in (1, -1):
        for sy in (1, -1):
            P = np.stack([(px[:, None] - nx[:, None] * prof[None, :, 0]) * sx,
                          (py[:, None] - ny[:, None] * prof[None, :, 0]) * sy,
                          np.repeat(prof[None, :, 1], len(px), 0)], -1)
            S, Q = np.repeat(s[:, None], len(prof), 1), np.repeat(pl[None], len(px), 0)
            part.grid(P, Q / pl[-1], S, wood, np.stack([nx * sx, ny * sy, 0 * nx], -1)[:, None])
    # Dark lining closes the underside.
    z, q, k = z0 + 0.004, e - 0.04, 0.05
    P = np.array([[q - k, q, z], [q, q - k, z], [q, k - q, z], [q - k, -q, z], [k - q, -q, z], [-q, k - q, z],
                  [-q, q - k, z], [k - q, q, z]], float)
    for quad in ((0, 1, 2, 3), (0, 3, 4, 7), (7, 4, 5, 6)):
        look, uv = lining(P[list(quad), 0], P[list(quad), 1])
        part.add(P[list(quad)], [(0, 1, 2, 3)], look, uv, (0, 0, -1))
    return part


def legs(name, nside, high=False):
    part = Part(name)
    zt, zb, zf = 0.124, 0.0, 0.026
    rad = lambda z: 0.0150 + 0.0135 * (z / zt) ** 0.9
    cx = lambda z: 0.3985 - 0.036 * (z / zt)
    if high:
        zs = np.r_[0, 0.0004, 0.0012, 0.0025, np.linspace(0.004, zf - 0.0025, 8), zf - 0.0012, zf - 0.0003, zf,
                   zf + 0.0002, np.linspace(zf + 0.001, zt, 40)]
        rr = rad(zs)
        rr[zs <= zf] += 0.0012
        for z, k in ((0, 0.0025), (0.0004, 0.0014), (0.0012, 0.0006)):
            rr[zs == z] -= k
        rr[np.isclose(zs, zf)] -= 0.0011
    else:
        zs = np.array([0, zf - 0.0004, zf, zt]) if nside > 7 else np.array([0, zf, zt])
        rr = rad(zs)
        if nside > 7:
            rr[:2] += 0.0012
    a = np.linspace(0, 2 * math.pi, nside + 1)
    for sx in (1, -1):
        for sy in (1, -1):
            P = np.stack([(cx(zs)[None] + rr[None] * np.cos(a)[:, None]) * sx,
                          (cx(zs)[None] + rr[None] * np.sin(a)[:, None]) * sy, np.repeat(zs[None], nside + 1, 0)], -1)
            Z = np.repeat(zs[None], nside + 1, 0)
            U = np.repeat(2 * np.abs(a / math.pi % 1 - 0.5)[:, None], len(zs), 1)
            tip = ((Z[:-1, :-1] + Z[:-1, 1:]) / 2).ravel() < zf + 1e-6
            axis = P - np.stack([cx(zs) * sx, cx(zs) * sy, zs], -1)[None]
            part.grid(P, U, Z + 0.05 * sx + 0.09 * sy, wood, axis, ~tip)
            part.grid(P, U, Z, brass, axis, tip)
            ring = np.arange(nside)
            mid = np.vstack([P[:-1, 0], P[:-1, 0].mean(0)])
            look, uv = brass(mid[:, 0], mid[:, 1])
            part.add(mid, np.stack([(ring + 1) % nside, ring, np.full(nside, nside)], 1), look, uv, (0, 0, -1))
    return part


RAIL_TOP = 0.2945  # the seat cushion's lower welt rests on it


def front_rail(name, xs, zs, high=False):
    part = Part(name)
    X, Z = np.meshgrid(xs, zs, indexing="ij")
    zt = RAIL_TOP
    d = np.minimum(np.minimum(Z - ZB, zt - Z) + 0.002, 0.338 - np.abs(X))
    puff = 0.0065 * (1 - np.exp(-np.clip(d, 0, None) / 0.014))
    if high:
        puff = puff + 0.0010 * ripple(X, 41, 0.05) * np.exp(-d / 0.025) * (1 - np.exp(-d / 0.004))
    P = np.stack([X, 0.4305 + puff, Z], -1)
    part.grid(P, X, Z, fabric, (0, 1, 0))
    # The deck under the cushion, seen past its rounded corners.
    X, D = np.meshgrid(xs, np.linspace(0, 0.79, 20 if high else 2), indexing="ij")
    P = np.stack([X, 0.4325 - D, np.full_like(X, zt)], -1)
    part.grid(P, X, D + zt, fabric, (0, 0, 1))
    return part


def button_mesh(part, c, r, nr, na):
    t = np.linspace(0, math.pi / 2, nr + 1)
    a = np.linspace(0, 2 * math.pi, na + 1)
    P = np.stack([c[0] + r * np.sin(t)[:, None] * np.cos(a)[None], c[1] + r * 0.55 * np.cos(t)[:, None] + 0 * a[None],
                  c[2] + r * np.sin(t)[:, None] * np.sin(a)[None]], -1)
    k = t[:, None] / math.pi * 2
    part.grid(P, 0.5 + 0.4 * k * np.cos(a)[None], r * k * np.sin(a)[None], cream, (0, 1, 0))


# ---------------------------------------------------------------- assembling the levels

seat = back = None


def seat_world(P):
    """The filling settles: corners drop and the front edge bows, piping included."""
    x, y, z = P[..., 0], P[..., 1], P[..., 2]
    u, v = x / 0.3265, y / 0.364
    drop = 0.0075 * np.abs(u) ** 5 * np.abs(v) ** 5 * np.clip(z / 0.092, 0, 1)
    sag = 0.0024 * np.sin(u * 3.6 + 0.6) * np.clip(z / 0.092, 0, 1) * np.abs(v) ** 6 * (1 - u**4)
    bow = 0.0060 * (1 - u**2) * np.clip(v, 0, 1) ** 3
    return np.stack([x * (1 - 0.006 * (1 - v**2)), y + 0.0610 + bow, np.minimum(z + 0.2985 - drop + sag, 0.4594)], -1)


def back_world(P):
    # Panel a -> -x, b -> z, c -> +y, so the frame stays right-handed.
    x, z, y = P[..., 0], P[..., 1], P[..., 2]
    u, v = x / 0.36, z / 0.233
    crown = 0.0070 * (1 - u**2) * np.clip(v, 0, 1) ** 3 + 0.0022 * np.sin(u * 5 + 1) * np.clip(v, 0, 1) ** 4 * (1 - u**4)
    lean = 0.0060 * np.abs(u) ** 4 * np.abs(v) ** 4 * np.clip(y / 0.066, 0, 1)
    return np.stack([-x * (1 - 0.008 * (1 - v**2)), np.minimum(y - 0.3605 - lean, -0.2408), z + 0.6650 + crown], -1)


BUTTONS = [(-0.21, 0.035, -0.006), (0.0, 0.035, -0.006), (0.21, 0.035, -0.006)]


def sym(vals):
    return sorted({round(s * v, 6) for v in vals for s in (1, -1)})


def armchair(low):
    hi = not low
    # Columns follow the boundary's turning in 3D, so the silhouette bends evenly.
    corner = RC * (1 - np.cos(np.linspace(0, math.pi / 2, 7 if hi else 3)))
    d = np.linspace(RC, LTOT, 4000)
    C = wall_pt(d, 0 * d, height(d))
    T = np.gradient(C, axis=0)
    T /= np.linalg.norm(T, axis=1, keepdims=True)
    turn = np.r_[0, np.cumsum(np.linalg.norm(np.diff(T, axis=0), axis=1))]
    bends = np.interp(np.linspace(0, turn[-1], 22 if hi else 15), turn, d)
    cols = np.unique(np.r_[corner, bends[1:], SEAM_S if hi else []])
    wall, rim, pipe = shell("L", cols, 2 if hi else 1, 2 if hi else 1, 5 if hi else 2, 4 if hi else 2)
    ha, hb = seat.ha, seat.hb
    seatp, boxp, pipep = Part("seat"), Part("seatbox"), Part("seatpipe")
    e = seat.r
    if hi:
        la = np.array(sym([0, .105, .21, ha - e * 1.1, ha - e * .75, ha - e * .45, ha - e * .2, ha]))
        lb = np.array(sym([0, .11, .21, hb - e * 1.6, hb - e * .95, hb - e * .6, hb - e * .3, hb]))
    else:
        la = np.array(sym([0, .21, ha - e * .5, ha]))
        lb = np.array(sym([0.13, hb - e * .5, hb]))
    seat.panel(seatp, la, lb, 2 if hi else 6)
    runs = list(seat.border(la, lb, ["a+", "b+", "a-"]))
    front = [r for r in runs if r[0] == "b+"]
    k = 2 if hi else 1  # the lower welt turns the corners before it disappears between the arms
    lower = [(la[-1], lb[-1 - i]) for i in range(k, 0, -1)] + [(a, lb[-1]) for a in la[::-1]] + [(la[0], lb[-1 - i]) for i in range(1, k + 1)]
    lower = [("b+", seat.ring_at(lower))]
    seat.boxing(boxp, runs if hi else front, np.linspace(0, 1, 4 if hi else 2), 6)
    seat.piping(pipep, runs, 4 if hi else 2, seat.depth, False)
    seat.piping(pipep, lower, 4 if hi else 2, 0, False)
    ha, hb, e = back.ha, back.hb, back.r
    backp, bboxp, bpipe, btn = Part("back"), Part("backbox"), Part("backpipe"), Part("buttons")
    if hi:
        # Dense enough for the pulls between the buttons and the gathers at the seams.
        la = np.array(sym([0, .018, .045, .078, .105, .132, .165, .192, .21, .228, .255, .285, ha - e * .75, ha - e * .4, ha - e * .15, ha]))
        lb = np.array(sorted([-hb, -hb + e * .3, -hb + e * .8, -.135, -.09, -.045, -.01, .017, .035, .053, .08, .115, .15, hb - e * .7, hb - e * .3, hb]))
    else:
        la = np.array(sym([0, .21, ha - e * .4, ha]))
        lb = np.array([-hb, -hb + e * .5, .035, hb - e * .5, hb])
    back.panel(backp, la, lb, 1)
    runs = list(back.border(la, lb, ["b-", "a+", "b+", "a-"]))
    vis = [r for r in runs if r[0] != "b-"]
    back.boxing(bboxp, vis, np.linspace(0, 1, 4 if hi else 2), 6)
    back.rear(bboxp, vis, 1)
    back.piping(bpipe, runs if hi else vis, 3 if hi else 2, back.depth, False)
    if hi:
        back.piping(bpipe, vis, 2, 0, False)
    for bx, by, pull in BUTTONS:
        button_mesh(btn, back_world(np.array([bx, by, back.depth - pull + 0.0015])), 0.0150, 2 if hi else 1, 8 if hi else 5)
    xs = np.array(sym([0, .105, .21, .30, .338]) if hi else sym([0, .21, .338]))
    rail = front_rail("rail", xs, np.linspace(ZB, RAIL_TOP, 6 if hi else 3))
    if hi:
        welts(pipe, 3, 2, False)
    groups = {
        "wall": [wall], "rim": [rim], "pipe": [pipe], "seat": [seatp, boxp], "seatpipe": [pipep],
        "back": [backp, bboxp], "backpipe": [bpipe], "button": [btn], "rail": [rail],
        "plinth": [plinth("pl", 5 if hi else 3, 1)], "legs": [legs("legs", 10 if hi else 6)],
    }
    mesh = kit.Mesh(low)
    for pieces in groups.values():
        whole = Part("")
        for p in pieces:
            whole.merge(p)
        if whole.n:
            into(mesh, whole)
            print("  ", next(k for k, v in groups.items() if v is pieces), sum(len(f) for f in whole.f))
    return mesh


# ---------------------------------------------------------------- main

bpy.ops.wm.read_factory_settings(use_empty=True)
CUSHIONS = {
    "seat": lambda: Cushion("seat", 0.3265, 0.3640, 0.055, 0.092, 0.0585, 0.0100, seat_world, seed=3),
    "back": lambda: Cushion("back", 0.3600, 0.2330, 0.060, 0.066, 0.0525, 0.0070, back_world, BUTTONS, seed=4),
}
if args.simulate:
    CUSHIONS[args.simulate]()
    sys.exit()
# Cloth runs on one core, so the two cushions are simulated side by side.
jobs = [subprocess.Popen([bpy.app.binary_path, "--background", "--factory-startup", "--python-exit-code", "1", "--python", __file__, "--",
                          "--work", args.work, "--simulate", k]) for k in CUSHIONS]
if any([j.wait() for j in jobs]):
    sys.exit("cushion simulation failed")
seat, back = CUSHIONS["seat"](), CUSHIONS["back"]()

kit.export("furniture/armchair", {"armchair": armchair})
