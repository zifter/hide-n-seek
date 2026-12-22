"""Квартира living-room armchair, built headless in Blender 5.3.

    blender --background --python assets/blender/armchair.py -- [--out FILE.glb] [--work DIR] [--quick]

Everything is generated here (no third-party input): cloth-simulated cushions and a parametric shell
make the high-poly source, the same functions sampled coarsely make LOD0 and LOD1, and Cycles bakes
normal and ambient occlusion from one to the other. See assets/blender/README.md.

Blender frame: metres, Z up, the sitter faces +Y (glTF -Z, as in the rest of the kit), origin at the
bottom centre. The collision boxes are z 0..0.45 over the whole footprint and z 0.45..0.95 for
y < -0.25, so the arms stay at seat height and all of the back lives in the rear 0.2 m.
"""
import argparse
import hashlib
import json
import math
import os
import struct
import subprocess
import sys
import time

import bpy
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ap = argparse.ArgumentParser()
ap.add_argument("--out", default=os.path.join(HERE, "armchair.glb"))
ap.add_argument("--work", default="/tmp/armchair-build")
ap.add_argument("--quick", action="store_true", help="fewer bake samples")
ap.add_argument("--simulate", help="only simulate this cushion into --work (used by the build itself)")
args = ap.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [])
os.makedirs(args.work, exist_ok=True)

SIM_VERSION = 2  # bump when simulate() changes
START = time.time()


def log(what):
    print(f"[{time.time() - START:6.1f} s] {what}", flush=True)


SIZE = 1024
PAD = 5  # pixels around each UV island
TU, TV = 0.21, 0.28  # metres covered by the fabric tile
FAB0, FABW = 16, 768  # the tile's pixel columns in the base colour map; it wraps in V
WOOD0, WOODW = 806, 138
CREAM0, CREAMW = 954, 30
MISC0, MISCW = 994, 26  # brass (upper half) and lining (lower half)
rng = np.random.default_rng(7)


# ---------------------------------------------------------------- textures

def smooth(x, a=0.0, b=1.0):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def pnoise(h, w, sy, sx, seed):
    """Periodic Gaussian noise with feature size (sy, sx) pixels, unit variance."""
    r = np.random.default_rng(seed)
    fy = np.fft.fftfreq(h)[:, None]
    fx = np.fft.fftfreq(w)[None, :]
    k = np.exp(-2 * (math.pi**2) * ((fy * sy) ** 2 + (fx * sx) ** 2))
    n = np.real(np.fft.ifft2(np.fft.fft2(r.normal(size=(h, w))) * k))
    return (n - n.mean()) / n.std()


def srgb(hexv):
    return np.array([(hexv >> 16 & 255), (hexv >> 8 & 255), hexv & 255]) / 255.0


def yarn_cloth(h, w, nx, ny):
    """Plain weave of thick wool yarn. Returns height 0..1 and sRGB colour, both periodic."""
    y, x = np.mgrid[0:h, 0:w].astype(float)
    y += pnoise(h, w, 34, 34, 1) * 2.0 + 0.5
    x += pnoise(h, w, 34, 34, 2) * 2.0 + 0.5
    gx, gy = x / w * nx, y / h * ny
    fuzz = pnoise(h, w, 1.1, 1.1, 3)

    def yarn(across, along, count, count_along, seed, parity):
        i = np.floor(across).astype(int) % count
        r = np.random.default_rng(seed)
        width = 0.53 + 0.035 * r.normal(size=count)[i]
        d = (across % 1 - 0.5) / np.clip(width, 0.46, 0.60)
        prof = np.sqrt(np.clip(1 - d * d, 0, 1))
        wave = np.cos(math.pi * (along - 0.5 + i + parity))
        # Twisted plies: diagonal strands that follow the yarn's round section.
        ply = np.sin(2 * math.pi * (along * 1.5 + np.arcsin(np.clip(d, -1, 1)) * 0.55) + i * 1.7)
        fine = np.sin(2 * math.pi * (along * 5.0 + d * 1.6) + i * 2.1 + fuzz * 0.9)
        height = 0.62 * prof + 0.30 * wave * 1.0 + prof * (0.055 * ply + 0.03 * fine)
        tone = r.normal(size=count)[i]
        seg = r.normal(size=(count, count_along))[i, np.floor(along).astype(int) % count_along]
        return height, prof, ply, fine, tone, seg

    a = yarn(gx, gy, nx, ny, 11, 0)
    b = yarn(gy, gx, ny, nx, 12, 0)
    top = a[0] >= b[0]
    pick = lambda k: np.where(top, a[k], b[k])
    height, prof, ply, fine, tone, seg = (pick(k) for k in range(6))
    height = height + 0.03 * fuzz * prof
    lo, hi = np.percentile(height, [0.5, 99.8])
    height = np.clip((height - lo) / (hi - lo), 0, 1)
    base = np.where(top[..., None], srgb(FABRIC[0]), srgb(FABRIC[1]))
    shade = 1 + 0.05 * tone + 0.06 * seg + 0.05 * ply + 0.05 * fine + 0.045 * fuzz
    shade *= 0.63 + 0.40 * smooth(height, 0.05, 0.85)
    col = base * shade[..., None]
    # Loose fibres lie across the yarns in every direction.
    for k, (sy, sx) in enumerate(((9, 0.8), (0.8, 9), (6, 0.8), (0.8, 6))):
        f = pnoise(h, w, sy, sx, 40 + k)
        if k > 1:  # shear two of the layers by whole turns, which keeps them periodic
            f = f[(np.arange(h)[:, None] + (np.arange(w)[None] * h // w) * (1 if k == 2 else -1)) % h, np.arange(w)[None]]
        col = col * (1 + 0.16 * smooth(f, 1.0, 2.6) - 0.10 * smooth(-f, 1.2, 2.6))[..., None]
    # Tweed flecks: short lengths of lighter and darker wool.
    fleck = pnoise(h, w, 9, 9, 21) + 0.35 * fuzz
    col = col + (srgb(FABRIC[2]) - col) * (smooth(fleck, 1.75, 2.4) * 0.45)[..., None]
    fleck = pnoise(h, w, 9, 9, 22) + 0.35 * fuzz
    col = col + (srgb(FABRIC[3]) - col) * (smooth(fleck, 1.75, 2.4) * 0.45)[..., None]
    return height, np.clip(col, 0, 1)


FABRIC = (0xC4654B, 0xB45642, 0xE3A78A, 0x843A33)  # warp, weft, light fleck, dark fleck


def half(a):
    h, w = a.shape[:2]
    return a.reshape(h // 2, 2, w // 2, 2, *a.shape[2:]).mean(axis=(1, 3))


def make_base():
    h2, c2 = yarn_cloth(SIZE * 2, FABW * 2, 60, 66)
    height, cloth = half(h2), half(c2)
    img = np.zeros((SIZE, SIZE, 3))
    # Pad the tile with its own continuation, so filtering across a tile column is seamless.
    cols = (np.arange(-FAB0, FABW + 20)) % FABW
    img[:, : FAB0 + FABW + 20] = cloth[:, cols]
    # Walnut: long wavy grain along V, periodic.
    W0 = SIZE - (FAB0 + FABW + 20)
    y, x = np.mgrid[0:SIZE, 0:W0].astype(float)
    # Generate noise on a wider canvas than the strip so its own wrap never shows.
    bend = pnoise(SIZE, 512, 150, 40, 31)[:, :W0]
    streak = pnoise(SIZE, 512, 120, 1.6, 32)[:, :W0]
    pores = pnoise(SIZE, 512, 14, 0.8, 33)[:, :W0]
    rings = 0.5 + 0.5 * np.sin(2 * math.pi * (x / 21 + bend * 0.55))
    k = np.clip(0.30 + 0.38 * rings**1.6 + 0.12 * streak, 0, 1)[..., None]
    wood = srgb(0x6E3F22) * (1 - k) + srgb(0xA96C3E) * k
    wood = wood * (1 - 0.35 * smooth(pores, 1.2, 2.4))[..., None]
    x0 = SIZE - W0
    img[:, x0:] = wood
    # Cream piping: a fine twill cut on the bias.
    y, x = np.mgrid[0:SIZE, 0:46].astype(float)
    tw = np.sin(2 * math.pi * (y / 8 + x / 10)) * 0.5 + 0.5
    n = pnoise(SIZE, 64, 1.3, 1.3, 34)[:, :46]
    img[:, 946:992] = srgb(0xEBDDC0) * (0.86 + 0.13 * tw + 0.025 * n)[..., None]
    n = pnoise(SIZE, 64, 3, 1.2, 35)[:, :32]
    img[: SIZE // 2, 992:] = srgb(0xC79A4F) * (1 + 0.03 * n[: SIZE // 2])[..., None]
    img[SIZE // 2:, 992:] = srgb(0x2B2422) * (1 + 0.08 * n[SIZE // 2:])[..., None]
    return height, np.clip(img, 0, 1)


def to_image(name, arr, colour):
    """Numpy array, first row at V = 0 (Blender's bottom row), to a Blender image."""
    h, w = arr.shape[:2]
    im = bpy.data.images.new(name, w, h, alpha=False, float_buffer=not colour)
    im.colorspace_settings.name = "sRGB" if colour else "Non-Color"
    px = np.ones((h, w, 4), np.float32)
    px[..., :3] = arr if arr.ndim == 3 else arr[..., None]
    im.pixels.foreach_set(px.ravel())
    im.update()
    return im


# ---------------------------------------------------------------- UV1 (tiled base colour)

def uv_fabric(u, v):
    """Corner arrays (..., corners) in metres. Each face falls in one tile column; V wraps."""
    k = np.floor(u.mean(axis=-1, keepdims=True) / TU + 1e-6)
    return np.stack([(FAB0 + (u - k * TU) / TU * FABW) / SIZE, v / TV], -1)


def uv_strip(x0, w):
    return lambda u, v: np.stack([(x0 + np.clip(u, 0, 1) * w) / SIZE, v / TV], -1)


uv_wood, uv_cream = uv_strip(WOOD0, WOODW), uv_strip(CREAM0, CREAMW)


def uv_misc(row):
    return lambda u, v: np.stack([(MISC0 + 13 + 0 * u) / SIZE, row + 0 * v], -1)


# ---------------------------------------------------------------- mesh collector

class Part:
    """A smooth-shaded piece: grids of points with metric UV0 charts and tiled UV1."""

    def __init__(self, name):
        self.name, self.v, self.f, self.uv0, self.uv1, self.mir = name, [], [], [], [], []
        self.n = 0

    def add(self, pts, quads, isl, uv0, uv1, out, mirrored=None):
        """pts (n,3); quads (m,3|4) indices; uv0/uv1 (m,k,2): UV0 in metres inside island `isl`.

        `out` (a vector, or one per point) says which side is outside: the game culls back faces.
        """
        quads, uv0, uv1 = np.asarray(quads), np.asarray(uv0), np.asarray(uv1)
        q = pts[quads]
        n = np.cross(q[:, 2] - q[:, 0], q[:, -1] - q[:, 1])
        o = np.broadcast_to(out, pts.shape)[quads].mean(1)
        if (n * o).sum() < 0:
            quads, uv0, uv1 = quads[:, ::-1], uv0[:, ::-1], uv1[:, ::-1]
        isl = [isl] * len(quads) if isinstance(isl, str) else isl
        mirrored = np.zeros(len(quads), bool) if mirrored is None else mirrored
        for q, a, b, i, m in zip(quads, uv0, uv1, isl, mirrored):
            keep = [k for k in range(len(q)) if np.linalg.norm(pts[q[k]] - pts[q[k - 1]]) > 1e-7]
            if len(keep) < 3:
                continue
            self.f.append([int(q[k]) + self.n for k in keep])
            self.uv0.append((i, a[keep]))
            self.uv1.append(b[keep])
            self.mir.append(bool(m))
        self.v.append(pts)
        self.n += len(pts)

    def grid(self, P, isl, U0, V0, U1, V1, uvfn, out, mirrored=None):
        """P (a,b,3) with per-vertex charts; `out` as in add(), broadcast over the grid."""
        a, b = P.shape[:2]
        idx = np.arange(a * b).reshape(a, b)
        c = lambda M: np.stack([M[:-1, :-1], M[1:, :-1], M[1:, 1:], M[:-1, 1:]], -1).reshape(-1, 4)
        self.add(P.reshape(-1, 3), c(idx), isl, np.stack([c(U0), c(V0)], -1), uvfn(c(U1), c(V1)),
                 np.broadcast_to(out, P.shape).reshape(-1, 3), mirrored)


def cells(M):
    """Per-face mean of a per-vertex grid."""
    return ((M[:-1, :-1] + M[1:, :-1] + M[1:, 1:] + M[:-1, 1:]) / 4).ravel()


def to_object(part, rects=None, shift_mirrored=False):
    me = bpy.data.meshes.new(part.name)
    me.from_pydata(np.concatenate(part.v).tolist(), [], part.f)
    if rects is not None:
        lay = me.uv_layers.new(name="UV0")
        out = []
        for (i, uv), m in zip(part.uv0, part.mir):
            p = place(rects[i], uv)
            out.append(p + [1.0, 0.0] if m and shift_mirrored else p)
        lay.data.foreach_set("uv", np.concatenate(out).astype(np.float32).ravel())
    lay = me.uv_layers.new(name="UV1")
    lay.data.foreach_set("uv", np.concatenate(part.uv1).astype(np.float32).ravel())
    me.shade_smooth()
    me.validate()
    ob = bpy.data.objects.new(part.name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


# ---------------------------------------------------------------- the shell

YF, XO = 0.441, 0.4445  # arm front and outer face, before padding
R = 0.135  # rear corner radius in plan
ZB, ZARM, ZTOP = 0.165, 0.4455, 0.9395
RC = 0.05  # corner at the front of the arm
L1 = YF + XO - R
LARC = R * math.pi / 2
LTOT = L1 + LARC + XO - R  # arm front to the centre of the back
SA, SB = L1 - 0.093, L1 + LARC + 0.045  # where the arm sweeps up into the back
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


CUTS = [LTOT * k / 6 for k in range(7)]  # six fabric tiles from arm front to centre back
SPLIT = LTOT / 2  # the arm and back charts of a wall meet here


def with_cuts(vals, cuts, tol):
    vals = [v for v in vals if all(abs(v - c) > (tol if c > 0 else 0.001) for c in cuts)]
    return np.array(sorted(vals + list(cuts)))


def welts(part, n, nseg, high):
    """Piped seams down the outside back, from the wing to the frame."""
    t = np.linspace(0, 1, n) if high else np.array([0, 0.03, 0.12, 0.88, 0.97, 1])
    z = ZB + (float(height(np.array([SEAM_S]))[0]) - ZB) * t
    S = np.full(len(z), SEAM_S)
    C = wall_pt(S, wall_offset(S, z, False, False) + 0.0012, z)
    _, _, a = plan(S, 0 * z)
    out = np.stack([np.cos(a), -np.sin(a), 0 * a], -1)
    for side in (1, -1):
        sweep(part, C, out, z - ZB, nseg, "welt", side, high, r=0.0038, arc=1.75)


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
            U1 = (LTOT - S) * side * 6 * TU / LTOT
            arm = cells(S) < SPLIT
            tag = "in" if inner else "out"
            isl = [tag + ("_arm" if a else "_back") for a in arm]
            # Separate vertices at the centre back would break its normals, so both halves weld later.
            walls.grid(P, isl, S, Z, U1, Z, uv_fabric, out * [side, 1, 1], np.full(len(arm), side < 0))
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
        rim.grid(P, "rim", LL, w, w + 0.02, LL, uv_fabric, out, np.full((len(cs) - 1) * nrim, side < 0))
        for which in (0, 1):
            # Piping sits in the joint, facing half way between the wall and the rim.
            wo = -1.0 if which == 0 else 1.0
            C = wall_pt(cs, which * thick(cs), cz)
            e = 1e-3
            d_wall = (wall_pt(cs, which * thick(cs) + wo * e, cz) - C) / e
            d_rim = (wall_pt(cs + n[:, 0] * e, which * thick(cs), cz + n[:, 1] * e) - C) / e
            sweep(pipe, C, d_wall + d_rim, ln, npipe, f"pipe{which}", side, high, off=0.0006)
    return [walls, rim, pipe]


def arc_len(s, z):
    """Arc length of the boundary curve at its points, measured on the dense curve."""
    seg = np.r_[0, np.cumsum(np.hypot(*np.diff(EDGE, axis=0).T))]
    out = np.where(s <= 0, z - ZB, 0.0)
    m = s > 0
    out[m] = np.interp(s[m], EDGE[80:, 0], seg[80:])
    return out




PIPE_R = 0.0044


def sweep(part, C, out, ln, nseg, isl, side, high, off=0.0, arc=2.3, mirrored=None, r=PIPE_R, T=None):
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
    A = np.repeat((a[..., 0] + arc) * PIPE_R, len(C), 0)
    P = P * [side, 1, 1]
    n = (len(C) - 1) * nseg
    part.grid(P, isl, LL, A, A / (2 * arc * PIPE_R), LL, uv_cream, P - (C * [side, 1, 1])[:, None],
              mirrored=np.full(n, side < 0) if mirrored is None else mirrored)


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

    def panel(self, part, la, lb, isl, sm):
        P = self.sample_top(la, lb, sm)
        r = self.rest(la, lb)
        part.grid(self.world(P), isl, r[..., 0] + self.ha, r[..., 1] + self.hb, r[..., 0], r[..., 1], uv_fabric,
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
            part.grid(self.world(P), f"{self.name}_box_{k}", L - L.min(), H, H + 0.01, L, uv_fabric,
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
            part.grid(self.world(P), f"{self.name}_rear_{k}", L, W, W + 0.01, L, uv_fabric,
                      self.world(P - [0, 0, 1e-3]) - self.world(P))

    def piping(self, part, runs, nseg, z, high, tag):
        for k, idx in runs:
            C2, N2 = self.take(self.ring_rest, idx), self.take(self.ring_nrm, idx)
            C = np.concatenate([C2, np.full((len(C2), 1), z)], 1)
            up = np.full((len(C2), 1), 0.75 if z > 0 else -0.75)
            out = np.concatenate([N2, up], 1)
            Cw = self.world(C)
            # Tangents come from the whole loop, so neighbouring runs meet without a notch.
            along = np.stack([-N2[:, 1], N2[:, 0], 0 * N2[:, 0]], 1)
            sweep(part, Cw, self.world(C + out * 1e-3) - Cw, self.run_len(idx) - self.run_len(idx).min(), nseg,
                  f"{self.name}_pipe{tag}_{k}", 1, high, off=0.0021, mirrored=np.zeros((len(C) - 1) * nseg, bool), T=self.world(C + along * 1e-3) - Cw)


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
            part.grid(P, "plinth", S, Q, Q / pl[-1], S, uv_wood,
                      np.stack([nx * sx, ny * sy, 0 * nx], -1)[:, None],
                      mirrored=np.full((len(px) - 1) * (len(prof) - 1), not (sx > 0 and sy > 0)))
    # Dark lining closes the underside.
    z, q, k = z0 + 0.004, e - 0.04, 0.05
    P = np.array([[q - k, q, z], [q, q - k, z], [q, k - q, z], [q - k, -q, z], [k - q, -q, z], [-q, k - q, z],
                  [-q, q - k, z], [k - q, q, z]], float)
    lin = np.full((1, 4), 0.01)
    for tri in ((0, 1, 2, 3), (0, 3, 4, 7), (7, 4, 5, 6)):
        uv = P[list(tri)][:, :2] * 0.02 + 0.01
        part.add(P, [tri], "lining", [uv], uv_misc(0.75)(lin, lin), (0, 0, -1), mirrored=np.array([False]))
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
            idx_first = part.n
            P = np.stack([(cx(zs)[None] + rr[None] * np.cos(a)[:, None]) * sx,
                          (cx(zs)[None] + rr[None] * np.sin(a)[:, None]) * sy, np.repeat(zs[None], nside + 1, 0)], -1)
            A = np.repeat((a * 0.024)[:, None], len(zs), 1)
            Z = np.repeat(zs[None], nside + 1, 0)
            tri = 2 * np.abs((a / (math.pi / 2)) / 2 % 1 - 0.5)
            U = np.repeat(tri[:, None], len(zs), 1)
            brass = cells(Z) < zf + 1e-6

            def uv(u, v, brass=brass):
                w, m = uv_wood(u, v + 0.05 * sx + 0.09 * sy), uv_misc(0.25)(u, v)
                return np.where(brass[:, None, None], m, w)

            mir = not (sx > 0 and sy > 0)
            part.grid(P, "leg", A, Z, U, Z, uv, P - np.stack([cx(zs) * sx, cx(zs) * sy, zs], -1)[None], mirrored=np.full(len(brass), mir))
            if not high:
                ring = np.arange(nside)
                cap = P[:-1, 0]
                mid = np.vstack([cap, cap.mean(0)])
                t = np.stack([(ring + 1) % nside, ring, np.full(nside, nside)], 1)
                loc = (np.abs(mid[:, :2]) - 0.3985 + 0.02)
                part.add(mid, t, "legcap", loc[t], uv_misc(0.25)(np.zeros((nside, 3)), np.zeros((nside, 3))),
                         (0, 0, -1), mirrored=np.full(nside, mir))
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
    part.grid(P, "rail", X + 0.34, Z - ZB, X, Z, uv_fabric, (0, 1, 0))
    # The deck under the cushion, seen past its rounded corners.
    X, D = np.meshgrid(xs, np.linspace(0, 0.79, 20 if high else 2), indexing="ij")
    P = np.stack([X, 0.4325 - D, np.full_like(X, zt)], -1)
    part.grid(P, "deck", X + 0.34, D, X, D + zt, uv_fabric, (0, 0, 1))
    return part


def button_mesh(part, c, r, nr, na):
    t = np.linspace(0, math.pi / 2, nr + 1)
    a = np.linspace(0, 2 * math.pi, na + 1)
    P = np.stack([c[0] + r * np.sin(t)[:, None] * np.cos(a)[None], c[1] + r * 0.55 * np.cos(t)[:, None] + 0 * a[None],
                  c[2] + r * np.sin(t)[:, None] * np.sin(a)[None]], -1)
    U = t[:, None] / (math.pi / 2) * np.cos(a)[None] * r + r
    V = t[:, None] / (math.pi / 2) * np.sin(a)[None] * r + r
    part.grid(P, "button", U, V, U / (2 * r), V, uv_cream, (0, 1, 0))


def stitches():
    """Top-stitching beside the back seams, as real threads for the normal map."""
    part = Part("stitch")
    for side in (1, -1):
        for off in (-0.0125, 0.0125):
            z = np.arange(ZB + 0.012, float(height(np.array([SEAM_S + off]))[0]) - 0.012, 0.0085)
            for z0 in z:
                zz = np.linspace(z0, z0 + 0.0062, 7)
                S = np.full(7, SEAM_S + off)
                w = wall_offset(S, zz, False, True) - 0.0007 * np.sin(np.linspace(0, math.pi, 7)) + 0.0003
                C = wall_pt(S, w, zz)
                x, y, a = plan(S, w)
                sweep(part, C, np.stack([np.cos(a), -np.sin(a), 0 * a], -1), zz, 6, "out_back", side, False, r=0.0009)
    return part


# ---------------------------------------------------------------- assembling the levels

seat = back = None


def seat_world(P):
    """The filling settles: corners drop and the front edge bows, piping included."""
    x, y, z = P[..., 0], P[..., 1], P[..., 2]
    u, v = x / 0.3265, y / 0.364
    drop = 0.0075 * np.abs(u) ** 5 * np.abs(v) ** 5 * np.clip(z / 0.092, 0, 1)
    sag = 0.0024 * np.sin(u * 3.6 + 0.6) * np.clip(z / 0.092, 0, 1) * np.abs(v) ** 6 * (1 - u**4)
    bow = 0.0060 * (1 - u**2) * np.clip(v, 0, 1) ** 3
    return np.stack([x * (1 - 0.006 * (1 - v**2)), y + 0.0610 + bow, z + 0.2985 - drop + sag], -1)


def back_world(P):
    # Panel a -> -x, b -> z, c -> +y, so the frame stays right-handed.
    x, z, y = P[..., 0], P[..., 1], P[..., 2]
    u, v = x / 0.36, z / 0.233
    crown = 0.0070 * (1 - u**2) * np.clip(v, 0, 1) ** 3 + 0.0022 * np.sin(u * 5 + 1) * np.clip(v, 0, 1) ** 4 * (1 - u**4)
    lean = 0.0060 * np.abs(u) ** 4 * np.abs(v) ** 4 * np.clip(y / 0.066, 0, 1)
    return np.stack([-x * (1 - 0.008 * (1 - v**2)), y - 0.3605 - lean, z + 0.6650 + crown], -1)


BUTTONS = [(-0.21, 0.035, -0.006), (0.0, 0.035, -0.006), (0.21, 0.035, -0.006)]


def merge(name, parts):
    out = Part(name)
    for p in parts:
        for f, a, b, m in zip(p.f, p.uv0, p.uv1, p.mir):
            out.f.append([i + out.n for i in f])
            out.uv0.append(a)
            out.uv1.append(b)
            out.mir.append(m)
        out.v += p.v
        out.n += p.n
    return out


def sym(vals):
    return sorted({round(s * v, 6) for v in vals for s in (1, -1)})


def low_parts(lod):
    hi = lod == 0
    # Columns follow the boundary's turning in 3D, so the silhouette bends evenly.
    corner = RC * (1 - np.cos(np.linspace(0, math.pi / 2, 7 if hi else 3)))
    d = np.linspace(RC, LTOT, 4000)
    C = wall_pt(d, 0 * d, height(d))
    T = np.gradient(C, axis=0)
    T /= np.linalg.norm(T, axis=1, keepdims=True)
    turn = np.r_[0, np.cumsum(np.linalg.norm(np.diff(T, axis=0), axis=1))]
    bends = np.interp(np.linspace(0, turn[-1], 22 if hi else 15), turn, d)
    cols = with_cuts(np.r_[corner, bends[1:-1], SEAM_S if hi else []], CUTS, 0.007 if hi else 0.018)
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
    seat.panel(seatp, la, lb, "seat_top", 6)
    runs = list(seat.border(la, lb, ["a+", "b+", "a-"]))
    front = [r for r in runs if r[0] == "b+"]
    k = 2 if hi else 1  # the lower welt turns the corners before it disappears between the arms
    lower = [(la[-1], lb[-1 - i]) for i in range(k, 0, -1)] + [(a, lb[-1]) for a in la[::-1]] + [(la[0], lb[-1 - i]) for i in range(1, k + 1)]
    lower = [("b+", seat.ring_at(lower))]
    seat.boxing(boxp, runs if hi else front, np.linspace(0, 1, 4 if hi else 2), 6)
    seat.piping(pipep, runs, 4 if hi else 2, seat.depth, False, "T")
    seat.piping(pipep, lower, 4 if hi else 2, 0, False, "B")
    ha, hb, e = back.ha, back.hb, back.r
    backp, bboxp, bpipe, btn = Part("back"), Part("backbox"), Part("backpipe"), Part("buttons")
    if hi:
        la = np.array(sym([0, .03, .105, .18, .21, .24, .285, ha - e * .75, ha - e * .45, ha - e * .2, ha]))
        lb = np.array(sorted([-hb, -hb + e * .3, -hb + e * .8, -.12, -.05, .007, .035, .063, .12, hb - e * .95, hb - e * .6, hb - e * .3, hb]))
    else:
        la = np.array(sym([0, .21, ha - e * .4, ha]))
        lb = np.array([-hb, -hb + e * .5, .035, hb - e * .5, hb])
    back.panel(backp, la, lb, "back_top", 2)
    runs = list(back.border(la, lb, ["b-", "a+", "b+", "a-"]))
    vis = [r for r in runs if r[0] != "b-"]
    back.boxing(bboxp, vis, np.linspace(0, 1, 4 if hi else 2), 6)
    back.rear(bboxp, vis, 1)
    back.piping(bpipe, runs if hi else vis, 4 if hi else 2, back.depth, False, "T")
    if hi:
        back.piping(bpipe, vis, 3, 0, False, "B")
    for bx, by, pull in BUTTONS:
        button_mesh(btn, back_world(np.array([bx, by, back.depth - pull + 0.0015])), 0.0150, 2 if hi else 1, 8 if hi else 5)
    xs = np.array(sym([0, .105, .21, .30, .338]) if hi else sym([0, .21, .338]))
    rail = front_rail("rail", xs, np.linspace(ZB, RAIL_TOP, 6 if hi else 3))
    if hi:
        welts(pipe, 3, 3, False)
    groups = {
        "wall": [wall], "rim": [rim], "pipe": [pipe], "seat": [seatp, boxp], "seatpipe": [pipep],
        "back": [backp, bboxp], "backpipe": [bpipe], "button": [btn], "rail": [rail],
        "plinth": [plinth("pl", 5 if hi else 3, 1)], "legs": [legs("legs", 12 if hi else 6)],
    }
    return {k: merge(k, v) for k, v in groups.items() if any(p.n for p in v)}


def high_parts():
    cols = with_cuts(np.r_[RC * (1 - np.cos(np.linspace(0, math.pi / 2, 24))), np.linspace(RC, LTOT, 420)[1:],
                           SEAM_S + np.linspace(-.02, .02, 60)], CUTS, 0.0004)
    cols[0] = 0.0
    wall, rim, pipe = shell("H", cols, 70, 150, 40, 14, high=True)
    welts(pipe, 400, 12, True)
    s, sb, sp = Part("s"), Part("sb"), Part("sp")
    fa, fb = lambda c: np.linspace(-c.ha, c.ha, 2 * len(c.a) - 1), lambda c: np.linspace(-c.hb, c.hb, 2 * len(c.b) - 1)
    seat.panel(s, fa(seat), fb(seat), "x", 1)
    runs = list(seat.border(fa(seat), fb(seat), ["b-", "a+", "b+", "a-"]))
    seat.boxing(sb, runs, np.linspace(0, 1, 40), 1)
    seat.piping(sp, runs, 14, seat.depth, True, "T")
    seat.piping(sp, runs, 14, 0, True, "B")
    b, bb, bp, bt = Part("b"), Part("bb"), Part("bp"), Part("bt")
    back.panel(b, fa(back), fb(back), "x", 1)
    runs = list(back.border(fa(back), fb(back), ["b-", "a+", "b+", "a-"]))
    back.boxing(bb, runs, np.linspace(0, 1, 40), 1)
    back.rear(bb, runs, 20)
    back.piping(bp, runs, 14, back.depth, True, "T")
    back.piping(bp, runs, 14, 0, True, "B")
    for bx, by, pull in BUTTONS:
        button_mesh(bt, back_world(np.array([bx, by, back.depth - pull + 0.0015])), 0.0150, 14, 48)
    rail = front_rail("rail", np.linspace(-.338, .338, 260), np.linspace(ZB, RAIL_TOP, 60), True)
    groups = {"wall": [wall, stitches()], "rim": [rim], "pipe": [pipe], "seat": [s, sb], "seatpipe": [sp], "back": [b, bb],
              "backpipe": [bp], "button": [bt], "rail": [rail], "plinth": [plinth("pl", 40, 30, True)],
              "legs": [legs("legs", 64, True)]}
    return {k: merge("high_" + k, v) for k, v in groups.items()}


# ---------------------------------------------------------------- UV0 packing

# Texel density relative to the seat. Hidden or low-interest charts get less.
DENSITY = {"in_back": 0.25, "in_arm": 0.7, "out_back": 0.78, "out_arm": 0.9, "plinth": 0.6, "legcap": 0.4, "lining": 0.5, "deck": 0.12,
           "seat_top": 1.12, "back_top": 1.12}


def density(name):
    if name.startswith("back_box") or name.startswith(("back_pipeB", "back_rear")):
        return 0.55
    return DENSITY.get(name, 1.0)


CHUNK = 0.72  # long strips are cut to this many metres


def chunk_islands(parts_by_lod):
    """Cut long strips at cross edges shared by both levels' charts, then rename their islands."""
    for parts in parts_by_lod:
        for p in parts.values():
            for k, (i, uv) in enumerate(p.uv0):
                if i.startswith(("rim", "pipe0", "pipe1", "plinth")):
                    n = STRIP_BREAKS[i.rstrip("01") if i.startswith("pipe") else i]
                    m = uv[:, 0].mean()
                    c = int(np.searchsorted(n, m))
                    p.uv0[k] = (f"{i}#{c}", uv - [n[c - 1] if c else 0.0, 0])


def pack(sizes):
    """Skyline packing with rotation; returns name -> (x, y, rot, scale) in pixels."""
    def attempt(scale):
        items = []
        for n, (lo, hi) in sizes.items():
            w, h = (hi - lo) * scale * density(n)
            w, h = math.ceil(w) + 2 * PAD, math.ceil(h) + 2 * PAD
            items.append((n, w, h))
        items.sort(key=lambda t: (-max(t[1], t[2]), -min(t[1], t[2])))
        sky = np.zeros(SIZE, int)
        out = {}
        for n, w, h in items:
            best = None
            for rot in (0, 1):
                ww, hh = (h, w) if rot else (w, h)
                if ww > SIZE or hh > SIZE:
                    continue
                win = np.lib.stride_tricks.sliding_window_view(sky, ww)
                tops = win.max(1)
                waste = (tops[:, None] - win).sum(1) if ww * len(win) < 3e6 else 0
                cost = (tops + hh) * 1.0 + waste / ww * 0.8
                x = int(cost.argmin())
                if tops[x] + hh <= SIZE and (best is None or cost[x] < best[0]):
                    best = (cost[x], x, int(tops[x]), rot, ww, hh)
            if best is None:
                return None
            _, x, y, rot, ww, hh = best
            sky[x:x + ww] = y + hh
            out[n] = (x + PAD, y + PAD, rot, scale * density(n), sizes[n][0], sizes[n][1])
        return out

    lo, hi = 200.0, 1500.0
    for _ in range(18):
        m = (lo + hi) / 2
        if attempt(m):
            lo = m
        else:
            hi = m
    print("UV0 density", round(lo), "px/m")
    return attempt(lo)


def place(rect, uv):
    x, y, rot, s, lo, hi = rect
    p = (uv - lo) * s
    if rot:
        p = np.stack([p[:, 1], (hi[0] - lo[0]) * s - p[:, 0]], -1)
    return (p + [x, y]) / SIZE


# ---------------------------------------------------------------- baking

def bake_all(lows, highs, rects, weave):
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    try:
        pr = bpy.context.preferences.addons["cycles"].preferences
        pr.compute_device_type = "METAL"
        pr.get_devices()
        for d in pr.devices:
            d.use = True
        sc.cycles.device = "GPU"
    except Exception as e:  # any CPU gives the same picture, only slower
        print("CPU bake:", e)
    world = bpy.data.worlds.new("w")
    sc.world = world
    world.light_settings.distance = 0.35

    def mat(name, bump):
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        nt = m.node_tree
        bsdf = nt.nodes["Principled BSDF"]
        if bump:
            uv = nt.nodes.new("ShaderNodeUVMap")
            uv.uv_map = "UV1"
            tx = nt.nodes.new("ShaderNodeTexImage")
            tx.image = weave
            bp = nt.nodes.new("ShaderNodeBump")
            bp.inputs["Distance"].default_value = 0.0011
            bp.inputs["Strength"].default_value = 1.0
            nt.links.new(uv.outputs[0], tx.inputs[0])
            nt.links.new(tx.outputs[0], bp.inputs["Height"])
            nt.links.new(bp.outputs[0], bsdf.inputs["Normal"])
        return m

    cloth, plain = mat("cloth", True), mat("plain", False)
    hob = {}
    for k, p in highs.items():
        ob = to_object(p)
        ob.data.materials.append(cloth if k in ("wall", "rim", "seat", "back", "rail") else plain)
        hob[k] = ob
    # The stitches, last in the wall part, are plain thread.
    hob["wall"].data.materials.append(plain)
    n, ns = len(highs["wall"].f), len(stitches().f)
    hob["wall"].data.polygons.foreach_set("material_index", np.r_[np.zeros(n - ns, int), np.ones(ns, int)])
    # Weld the two halves of the shell at the centre back for continuous normals.
    for ob in hob.values():
        weld(ob)
    floor = bpy.data.meshes.new("floor")
    floor.from_pydata([(-3, -3, -.0005), (3, -3, -.0005), (3, 3, -.0005), (-3, 3, -.0005)], [], [(0, 1, 2, 3)])
    sc.collection.objects.link(bpy.data.objects.new("floor", floor))

    images = {k: bpy.data.images.new("bake_" + k, SIZE, SIZE, alpha=False, float_buffer=True) for k in ("NORMAL", "AO")}
    for im in images.values():
        im.colorspace_settings.name = "Non-Color"
    images["NORMAL"].generated_color = (0.5, 0.5, 1, 1)
    images["AO"].generated_color = (1, 1, 1, 1)
    tm = bpy.data.materials.new("target")
    tm.use_nodes = True
    node = tm.node_tree.nodes.new("ShaderNodeTexImage")
    tm.node_tree.nodes.active = node
    for k, p in lows.items():
        ob = to_object(p, rects=rects, shift_mirrored=True)
        weld(ob)
        ob.data.materials.append(tm)
        ob.data.uv_layers.active = ob.data.uv_layers["UV0"]
        ob.data.uv_layers["UV0"].active_render = True
        bpy.ops.object.select_all(action="DESELECT")
        hob[k].select_set(True)
        ob.select_set(True)
        bpy.context.view_layer.objects.active = ob
        for kind, im in images.items():
            node.image = im
            sc.cycles.samples = (8 if args.quick else 48) if kind == "NORMAL" else (24 if args.quick else 256)
            bpy.ops.object.bake(type=kind, use_selected_to_active=True, cage_extrusion=0.014 if k in ("seat", "back") else 0.007,
                                max_ray_distance=0.035 if k in ("seat", "back") else 0.02,
                                margin=4, use_clear=False, normal_space="TANGENT")
        bpy.data.objects.remove(ob)
        log("baked " + k)
    out = {}
    for k, im in images.items():
        px = np.empty(SIZE * SIZE * 4, np.float32)
        im.pixels.foreach_get(px)
        out[k] = px.reshape(SIZE, SIZE, 4)[..., :3]
    return out


def weld(ob):
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    # Parts are closed by overlapping, so only vertices that coincide exactly belong together.
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=2e-6)
    bm.to_mesh(ob.data)
    bm.free()
    ob.data.shade_smooth()


# ---------------------------------------------------------------- GLB

def geometry(parts, rects):
    """Indexed vertex streams with MikkTSpace tangents, in glTF's frame."""
    streams = []
    for p in parts.values():
        ob = to_object(p, rects=rects)
        weld(ob)
        me = ob.data
        import bmesh
        bm = bmesh.new()
        bm.from_mesh(me)
        bmesh.ops.triangulate(bm, faces=bm.faces, quad_method="SHORT_EDGE")
        bm.to_mesh(me)
        bm.free()
        me.calc_tangents(uvmap="UV0")
        n = len(me.loops)
        get = lambda c, a, k: (lambda b: (c.foreach_get(a, b), b.reshape(-1, k))[1])(np.empty(len(c) * k, np.float32))
        vi = np.empty(n, np.int32)
        me.loops.foreach_get("vertex_index", vi)
        pos = get(me.vertices, "co", 3)[vi]
        nor, tan = get(me.loops, "normal", 3), get(me.loops, "tangent", 3)
        sig = get(me.loops, "bitangent_sign", 1)
        u0, u1 = get(me.uv_layers["UV0"].data, "uv", 2), get(me.uv_layers["UV1"].data, "uv", 2)
        streams.append(np.hstack([pos, nor, tan, sig, u0, u1]))
        bpy.data.objects.remove(ob)
    a = np.concatenate(streams)
    z = lambda c: np.stack([c[:, 0], c[:, 2], -c[:, 1]], -1)
    a = np.hstack([z(a[:, :3]), z(a[:, 3:6]), z(a[:, 6:9]), a[:, 9:10], a[:, 10:11], 1 - a[:, 11:12], a[:, 12:13], 1 - a[:, 13:14]])
    key = np.round(a * np.array([1e5] * 3 + [500] * 3 + [60] * 3 + [1] + [2e4] * 2 + [1e4] * 2)).astype(np.int64)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    order = np.argsort(first)
    rank = np.empty_like(order)
    rank[order] = np.arange(len(order))
    return a[first[order]], rank[inv.ravel()].astype(np.uint16)


def webp(arr, path, q, extra=()):
    im = to_image(os.path.basename(path), arr, True)  # sRGB tag: bytes pass through untouched
    im.file_format = "PNG"
    im.filepath_raw = path + ".png"
    im.save()
    subprocess.run(["cwebp", "-quiet", "-m", "6", "-q", str(q), *extra, path + ".png", "-o", path], check=True)
    return open(path, "rb").read()


def write_glb(levels, images, out):
    blob, views, acc, meshes = bytearray(), [], [], []

    def view(data, target=None, stride=None):
        while len(blob) % 4:
            blob.append(0)
        v = {"buffer": 0, "byteOffset": len(blob), "byteLength": len(data)}
        if target:
            v["target"] = target
        if stride:
            v["byteStride"] = stride
        blob.extend(data)
        views.append(v)
        return len(views) - 1

    def accessor(data, comp, typ, n, target, norm=False, stride=None, **kw):
        a = {"bufferView": view(data, target, stride), "componentType": comp, "count": n, "type": typ, **kw}
        if norm:
            a["normalized"] = True
        acc.append(a)
        return len(acc) - 1

    for name, (v, idx) in levels:
        n = len(v)
        s16 = lambda a: np.round(np.clip(a, -1, 1) * 32767).astype("<i2")
        s8 = lambda a: np.round(np.clip(a, -1, 1) * 127).astype("i1")
        pos = v[:, :3].astype("<f4")
        attrs = {
            "POSITION": accessor(pos.tobytes(), 5126, "VEC3", n, 34962, min=pos.min(0).tolist(), max=pos.max(0).tolist()),
            "NORMAL": accessor(np.hstack([s16(v[:, 3:6]), np.zeros((n, 1), "<i2")]).tobytes(), 5122, "VEC3", n, 34962, True, 8),
            "TANGENT": accessor(s8(v[:, 6:10]).tobytes(), 5120, "VEC4", n, 34962, True),
            "TEXCOORD_0": accessor(np.round(np.clip(v[:, 10:12], 0, 1) * 65535).astype("<u2").tobytes(), 5123, "VEC2", n, 34962, True),
            "TEXCOORD_1": accessor(v[:, 12:14].astype("<f4").tobytes(), 5126, "VEC2", n, 34962),
        }
        ind = accessor(idx.astype("<u2").tobytes(), 5123, "SCALAR", len(idx), 34963)
        meshes.append({"name": name, "primitives": [{"attributes": attrs, "indices": ind, "material": 0, "mode": 4}]})
    imgs = [{"name": n, "mimeType": "image/webp", "bufferView": view(d)} for n, d in images]
    while len(blob) % 4:
        blob.append(0)
    doc = {
        "asset": {"version": "2.0", "generator": "Nooks assets/blender/armchair.py"},
        "extensionsUsed": ["EXT_texture_webp", "KHR_mesh_quantization"],
        "extensionsRequired": ["EXT_texture_webp", "KHR_mesh_quantization"],
        "scene": 0, "scenes": [{"nodes": list(range(len(meshes)))}],
        "nodes": [{"name": m["name"], "mesh": i} for i, m in enumerate(meshes)],
        "meshes": meshes,
        "materials": [{
            "name": "armchair",
            "pbrMetallicRoughness": {"baseColorTexture": {"index": 0, "texCoord": 1}, "metallicRoughnessTexture": {"index": 2}},
            "normalTexture": {"index": 1}, "occlusionTexture": {"index": 2},
        }],
        "samplers": [{"magFilter": 9729, "minFilter": 9987, "wrapS": 10497, "wrapT": 10497}],
        "textures": [{"sampler": 0, "extensions": {"EXT_texture_webp": {"source": i}}} for i in range(3)],
        "images": imgs, "accessors": acc, "bufferViews": views, "buffers": [{"byteLength": len(blob)}],
    }
    js = json.dumps(doc, separators=(",", ":")).encode()
    js += b" " * (-len(js) % 4)
    total = 28 + len(js) + len(blob)
    with open(out, "wb") as f:
        f.write(struct.pack("<4sIIII", b"glTF", 2, total, len(js), 0x4E4F534A) + js)
        f.write(struct.pack("<II", len(blob), 0x004E4942) + blob)
    return total


BRASS_METAL = 0.4  # the game has no reflections, where full metal turns black


def raster_masks(lows, rects):
    """Roughness and metalness per texel, from each chart's bounding box."""
    rough, metal = np.full((SIZE, SIZE), 0.9), np.zeros((SIZE, SIZE))
    for n, r in rects.items():
        lo, hi = r[4], r[5]
        c = place(r, np.array([lo, hi]))
        (x0, y0), (x1, y1) = np.floor(c.min(0) * SIZE).astype(int) - 4, np.ceil(c.max(0) * SIZE).astype(int) + 4
        box = np.s_[max(y0, 0):y1, max(x0, 0):x1]
        if n.startswith("plinth"):
            rough[box] = 0.46
        elif "pipe" in n:
            rough[box] = 0.82
        elif n == "leg":
            rough[box] = 0.43
            # The ferrule is the lowest 26 mm; find it in the chart's own frame.
            yy, xx = np.mgrid[y0:y1, x0:x1]
            px = np.stack([xx + 0.5 - r[0], yy + 0.5 - r[1]], -1).astype(float)
            z = px[..., 0] / r[3] if r[2] else px[..., 1] / r[3]
            f = z + lo[1] < 0.026
            rough[box] = np.where(f, 0.3, rough[box])
            metal[box] = np.where(f, BRASS_METAL, 0.0)
        elif n == "legcap":
            rough[box], metal[box] = 0.4, BRASS_METAL
    return rough, metal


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
jobs = [subprocess.Popen([bpy.app.binary_path, "--background", "--python-exit-code", "1", "--python", __file__, "--",
                          "--work", args.work, "--simulate", k]) for k in CUSHIONS]
if any([j.wait() for j in jobs]):
    sys.exit("cushion simulation failed")
seat, back = CUSHIONS["seat"](), CUSHIONS["back"]()

weave_h, base = make_base()
lods = [low_parts(0), low_parts(1)]
STRIP_BREAKS = {}
strips = {}
for lv in lods:
    for p in lv.values():
        for i, uv in p.uv0:
            if i in ("rim", "pipe0", "pipe1", "plinth"):
                strips.setdefault(i.rstrip("01") if i.startswith("pipe") else i, []).append((id(lv), uv[:, 0].min(), uv[:, 0].max()))
for k, rows in strips.items():
    per = [{round(r[2], 5) for r in rows if r[0] == id(lv)} for lv in lods]
    common = np.array(sorted(per[0] & per[1]))
    end = common.max()
    want = np.linspace(0, end, max(2, round(end / CHUNK)) + 1)[1:-1]
    STRIP_BREAKS[k] = np.array(sorted({float(common[np.abs(common - w).argmin()]) for w in want}))
    print("strip", k, STRIP_BREAKS[k], "of", end)
chunk_islands(lods)

sizes = {}
for lv in lods:
    for p in lv.values():
        for i, uv in p.uv0:
            lo, hi = sizes.get(i, (np.array([9.0, 9]), np.array([-9.0, -9])))
            sizes[i] = (np.minimum(lo, uv.min(0)), np.maximum(hi, uv.max(0)))
rects = pack(sizes)

highs = high_parts()
log('high-poly')
# The high-poly samples the weave through the same UV1 as the base colour, so relief and colour agree.
relief = np.full((SIZE, SIZE), 0.5)
relief[:, : FAB0 + FABW + 20] = weave_h[:, np.arange(-FAB0, FABW + 20) % FABW]
maps = bake_all(lods[0], highs, rects, to_image("relief", relief, False))

ao = np.clip(maps["AO"].mean(-1), 0, 1)
rough, metal = raster_masks(lods[0], rects)
rough = np.clip(rough + 0.05 * (1 - ao), 0, 1)
orm = np.stack([ao, rough, metal], -1)
n = maps["NORMAL"] * 2 - 1
# The far side of a tube can bake facing away; keep every normal in front of the surface.
n[..., 2] = np.maximum(n[..., 2], 0.3)
n /= np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-6)
images = [
    ("armchair_base", webp(base, f"{args.work}/base.webp", 75)),
    ("armchair_normal", webp(n * 0.5 + 0.5, f"{args.work}/normal.webp", 72)),
    ("armchair_orm", webp(orm, f"{args.work}/orm.webp", 72)),
]
levels = [(f"armchair_LOD{i}", geometry(lv, rects)) for i, lv in enumerate(lods)]
total = write_glb(levels, images, args.out)
for name, (v, idx) in levels:
    lo, hi = v[:, :3].min(0), v[:, :3].max(0)
    bad = v[(v[:, 1] > 0.461) & (v[:, 2] < 0.239)]  # above the seat box, in front of the back box
    print(f"{name}: {len(idx) // 3} triangles, {len(v)} vertices, bounds {lo.round(4)} {hi.round(4)}, outside boxes: {len(bad)}")
print("images", [(n, len(d)) for n, d in images], "GLB", total)
for k in lods[0]:
    print("  ", k, *(sum(len(f) - 2 for f in lv[k].f) if k in lv else 0 for lv in lods))
