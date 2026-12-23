"""Things for the walls, shelves and washing lines of a lived-in room (house/life-<room>), on top of kit.py.

The room's frame is the map's: metres from the corner with the smallest x and z, y up from the floor.
`with wall(m, "n", at):` turns to a wall: x runs along it to the viewer's left, y is up, z comes out of it.
Rules for places: "Things nobody can touch" in assets/HOUSE.md.
"""
import math
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit  # noqa: E402
from joinery import rings  # noqa: E402

PI, TAU = math.pi, 2 * math.pi
kit.MATERIALS["prints"] = {"size": [1, 1], "color": [1, 1, 1], "metallic": 0, "roughness": 0.9}
WOOD, DARK, CREAM = 0xB07A48, 0x6E4527, 0xF6EFDD


def wall(m, side, along, y, off=0.0, roll=0.0, face=0.0):
    """The wall on the side s, n, w or e of the room (its face at z or x = `face`), at `along` metres and height y."""
    yaw = {"s": 0, "n": PI, "w": PI / 2, "e": -PI / 2}[side]
    out = {"s": (0, 1), "n": (0, -1), "w": (1, 0), "e": (-1, 0)}[side]
    p = (along, y, face + out[1] * off) if side in "sn" else (face + out[0] * off, y, along)
    return m.at(p, yaw=yaw, roll=roll)


def picture(m, page, w, h, z=0.0, curl=0.0, tint=None):
    """A page of the sheet, w x h around the origin, facing +z. curl lifts its lower edge."""
    u0, v0, u1, v1 = page.uv
    n = 1 if m.low or not curl else 4
    t = np.linspace(0, 1, n + 1)
    P = np.array([[[x, h / 2 - h * k, z + curl * k**3] for x in (w / 2, -w / 2)] for k in t])  # +x is on the viewer's left
    uv = np.array([[(u, v0 + (v1 - v0) * k) for u in (u0, u1)] for k in t])
    m.grid("prints", P, (0, 0, 1), uv, tint, None, shift=False)


def frame(m, page, w, h, tint=WOOD, bar=0.03, deep=0.026, key="paint"):
    """A framed picture, w x h over all, its back on the wall."""
    prof = [(0, 0), (0, deep), (bar, deep * 0.4)] if m.low else [(0, 0), (0, deep * 0.8), (bar * 0.18, deep), (bar * 0.55, deep * 0.92), (bar * 0.7, deep * 0.55), (bar, deep * 0.4)]
    rings(m, key, -w / 2, w / 2, -h / 2, h / 2, prof, tint, fill=False)
    picture(m, page, w - 2 * bar, h - 2 * bar, deep * 0.4)


def oval(m, page, w, h, tint=WOOD, bar=0.022, deep=0.024, key="paint", sides=28):
    """A picture in a round or oval frame."""
    n = 9 if m.low else sides
    a = np.linspace(0, TAU, n, endpoint=False)
    c = np.stack([np.cos(a), np.sin(a)], -1)
    u0, v0, u1, v1 = page.uv
    rim = c * [w / 2 - bar * 0.6, h / 2 - bar * 0.6]
    P = np.concatenate([[[0, 0, deep * 0.4]], np.concatenate([rim, np.full((n, 1), deep * 0.4)], 1)])
    uv = np.concatenate([[[0.5, 0.5]], np.stack([0.5 - c[:, 0] / 2, 0.5 - c[:, 1] / 2], -1)]) * [u1 - u0, v1 - v0] + [u0, v0]
    m.add("prints", P, [(0, i + 1, (i + 1) % n + 1) for i in range(n)], uv, (0, 0, 1), None, (0, 0, 1), shift=False)
    path = np.concatenate([c * [w / 2 - bar / 2, h / 2 - bar / 2], np.full((n, 1), deep / 2)], 1)
    m.tube(key, path, bar / 2, 8, (0, 0, 1), tint, closed=True, arc=TAU * 0.75)


def tape(m, x, y, z, roll=0.0, tint=0xE9DFC0, w=0.05, h=0.018):
    with m.at((x, y, z), roll=roll):
        m.box("paint", (0, 0, 0.0005), (w, h, 0.001), 0, 0, tint, "-z")


def cloth(m, key, columns, tint, z=0.0, folds=3.0, depth=0.012, rows=7, both=True, bands=(), seed=0, flare=0.0, fine=5):
    """Hanging cloth facing +z. columns: [(x, top, bottom), ...] from one side to the other, twice the same x
    for a step. bands: [(from, to, tint)] shares of the height, over the whole width. Its folds open downwards."""
    r = np.random.default_rng(seed)
    c = np.asarray(columns, float)
    n = 1 if m.low else fine
    runs, start = [], 0
    for i in range(1, len(c)):
        if abs(c[i, 0] - c[i - 1, 0]) < 1e-9:
            runs.append(c[start:i])
            start = i
    runs.append(c[start:])
    x0, x1 = c[0, 0], c[-1, 0]
    ph = r.uniform(0, TAU, 3)

    def wave(x, k):
        t = (x - x0) / (x1 - x0) * folds * TAU
        return depth * (0.25 + 0.75 * k) * (0.7 * np.sin(t + ph[0]) + 0.3 * np.sin(1.7 * t + ph[1]))

    edges = sorted({0.0, 1.0, *[b for band in bands for b in band[:2]]})
    for run in runs:
        if len(run) < 2:
            continue
        xs = np.unique(np.concatenate([np.linspace(a, b, n + 1) for a, b in zip(run[:-1, 0], run[1:, 0])])) if run[-1, 0] > run[0, 0] else None
        top, low = np.interp(xs, run[:, 0], run[:, 1]), np.interp(xs, run[:, 0], run[:, 2])
        for e0, e1 in zip(edges, edges[1:]):
            colour = next((b[2] for b in bands if b[0] <= e0 + 1e-6 and b[1] >= e1 - 1e-6), tint)
            k = np.linspace(e0, e1, max(2, (2 if m.low else 1 + math.ceil(rows * (e1 - e0)))))[:, None]
            Y = top * (1 - k) + low * k
            Z = z + wave(xs[None], k) + flare * k
            P = np.stack([np.repeat(xs[None], len(k), 0), Y, Z], -1)
            uv = np.stack([P[..., 1], P[..., 0]], -1)
            m.grid(key, P, (0, 0, 1), uv, colour, None, False)
            if both:
                m.grid(key, P - [0, 0, 0.0025], (0, 0, -1), uv, colour, None, False)


def peg(m, x, y, z=0.0, tint=0xD9A55E):
    m.box("paint", (x, y, z), (0.012, 0.05, 0.018), 0, 1, tint, "-y" if m.low else "")


def line(m, a, b, sag=0.05, r=0.0035, tint=0xEFE6D2, n=12):
    """A cord between two points; returns the height of the cord at a share of the way."""
    a, b = np.asarray(a, float), np.asarray(b, float)
    t = np.linspace(0, 1, 4 if m.low else n + 1)
    drop = lambda s: 4 * sag * s * (1 - s)
    P = a + (b - a) * t[:, None]
    P[:, 1] -= drop(t)
    m.tube("linen", P, r, 5, (0, 1, 0), tint)
    return lambda s: float(a[1] + (b[1] - a[1]) * s - drop(s))


def folded(m, x, y, z, w, d, sheets, key="linen", seed=0):
    """A stack of folded linen from y up: sheets [(height, tint), ...]. Returns the height it reaches."""
    r = np.random.default_rng(seed)
    for h, tint in sheets:
        dx, dz = r.uniform(-0.008, 0.008, 2)
        a = np.linspace(-PI / 2, PI / 2, 3 if m.low else 6)
        e = h / 2
        # The fold faces the room: a half round along the front.
        front = np.stack([np.full(len(a), 0.0), y + e + np.sin(a) * e, z + d / 2 - e + np.cos(a) * e + dz], -1)
        prof = np.concatenate([[[0, y, z - d / 2]], front, [[0, y + h, z - d / 2]]])
        P = np.stack([prof + [x + dx - w / 2, 0, 0], prof + [x + dx + w / 2, 0, 0]], 1)
        c = np.array([x, y + e, z - d * 0.2])
        m.grid(key, P, P - c, None, tint, None)
        for s in (-1, 1):
            edge = prof + [x + dx + s * w / 2, 0, 0]
            k = len(edge)
            m.add(key, edge, [tuple(range(k))[i:i + 1] + (i + 1, k - 1) for i in range(k - 2)], edge[:, [2, 1]], (s, 0, 0), tint, (s, 0, 0))
        y += h + 0.0005
    return y


def flat_page(m, page, x, z, w, h, turn=0.0, y=0.004, tint=None):
    """A page lying on a floor or a table, its upper edge away from a reader at +z when turn is 0."""
    with m.at((x, y, z), yaw=turn):
        with m.at(pitch=-PI / 2):
            picture(m, page, w, h, tint=tint)


def lying(m, x0, x1, y0, y1, z0, z1, tint, page=0xEFE4C8, key="paint"):
    """A closed book on its side, its back at x1."""
    t = 0.006
    m.box(key, ((x0 + x1) / 2, y0 + t / 2, (z0 + z1) / 2), (x1 - x0, t, z1 - z0), 0, 0, tint, "-y")
    m.box(key, ((x0 + x1) / 2, y1 - t / 2, (z0 + z1) / 2), (x1 - x0, t, z1 - z0), 0.002, 0, tint)
    m.box(key, (x1 - 0.004, (y0 + y1) / 2, (z0 + z1) / 2), (0.008, y1 - y0 - 2 * t, z1 - z0), 0, 2, tint, "-y+y")
    m.box(key, ((x0 + x1) / 2 - 0.002, (y0 + y1) / 2, (z0 + z1) / 2), (x1 - x0 - 0.018, y1 - y0 - 2 * t, z1 - z0 - 0.02), 0, 0, page, "-y+y+x")


def roll(m, a, b, r, tint=0xEFE0BC, band=None, key="paint"):
    """A rolled sheet from a to b."""
    a, b = np.asarray(a, float), np.asarray(b, float)
    d = (b - a) / np.linalg.norm(b - a)
    up = (0, 1, 0) if abs(d[1]) < 0.9 else (1, 0, 0)
    m.tube(key, [a, b], r, 8, up, tint, caps=True)
    if band is not None:
        c = (a + b) / 2
        m.tube(key, [c - d * 0.008, c + d * 0.008], r * 1.08, 8, up, band)


def cutout(m, page, w, h, outline, z=0.0, dome=0.03):
    """A shape cut from a page (outline in page pixels, seen from its middle), bulging towards the viewer."""
    q = np.asarray(outline, float)
    c = np.array([page.w / 2, page.h / 2])
    n = len(q)
    u0, v0, u1, v1 = page.uv
    P, uv = [], []
    for k, lift in ((1.0, 0.0), (0.8, 0.62), (0.4, 0.93), (0.0, 1.0)):
        s = c + (q - c) * k
        P.append(np.stack([(0.5 - s[:, 0] / page.w) * w, (s[:, 1] / page.h - 0.5) * h, np.full(n, z + dome * lift)], -1))
        uv.append(np.stack([u0 + (u1 - u0) * s[:, 0] / page.w, v1 - (v1 - v0) * s[:, 1] / page.h], -1))
    if m.low:
        P, uv = [P[0], P[3]], [uv[0], uv[3]]
    P, uv = np.array(P), np.array(uv)
    m.grid("prints", np.concatenate([P, P[:, :1]], 1), (0, 0, 1), np.concatenate([uv, uv[:, :1]], 1), None, None, shift=False)


def beads(m, path, r, tint, key="paint", sides=6):
    """A string of beads along a path."""
    p = np.asarray(path, float)
    ln = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
    n = max(3, int(ln[-1] / (r * 2.1)) // (3 if m.low else 1))
    t = np.linspace(0, ln[-1], 2 * n + 1)
    q = np.stack([np.interp(t, ln, p[:, k]) for k in range(3)], -1)
    m.tube(key, q, np.where(np.arange(2 * n + 1) % 2, r, r * 0.35), sides, (0, 0, 1), tint)


GLOW = [0xFF9A3C, 0xF2694A, 0xFFE2A8, 0xFFC46A]


def glow_sheet():
    """The colours of lit paper, side by side."""
    from prints import rgb
    from static_mesh import webp
    y = np.linspace(0, 1, 32)[:, None, None]
    c = np.concatenate([np.repeat(rgb(t)[None, None], 16, 1) * (0.62 + 0.5 * np.sin(np.pi * (0.12 + 0.8 * y))) for t in GLOW], 1)
    return webp(c, 90)


kit.MATERIALS["glow"] = {"size": [1, 1], "color": [0, 0, 0], "metallic": 0, "roughness": 1}


def lit(m, centre, profile, colour, sides=12, ribs=0.0):
    """Something that shines, turned about a standing axis: profile [(height, radius), ...]."""
    prof = np.asarray(profile, float)
    n = 7 if m.low else sides
    if m.low:
        prof = prof[np.unique(np.linspace(0, len(prof) - 1, 4).astype(int))]
    a = np.linspace(0, TAU, n + 1)
    k = 1 + ribs * np.cos(a * 6)
    P = np.stack([np.stack([np.cos(a) * r * k, np.full(n + 1, h), np.sin(a) * r * k], -1) for h, r in prof])
    v = 1 - (prof[:, 0] - prof[0, 0]) / np.ptp(prof[:, 0])
    uv = np.stack([np.full((len(prof), n + 1), (GLOW.index(colour) + 0.5) / len(GLOW)), np.repeat(v[:, None], n + 1, 1)], -1)
    m.grid("glow", P + np.asarray(centre), P * [1, 0, 1] + [0, 1e-6, 0], uv, None, None, shift=False)


def on_sheet(m, keys, spot):
    """Moves the pieces of small materials to the sheet: each material of a model is a draw call. They lie on its white
    spot and have their colour from the vertices."""
    for key in [k for k in keys if k in m.parts]:
        for P, N, uv, colour, tri in m.parts.pop(key):
            m.parts.setdefault("prints", []).append((P, N, np.tile(spot, (len(P), 1)), np.clip(colour * kit.MATERIALS[key]["color"], 0, 1), tri))
    return m


def export(room, model, sheet, reach=0.1, shine=0.0, merge=("paint", "wool", "brass", "linen"), **more):
    """shine: how strongly the parts made with lit() glow; 0 if there are none. merge: what needs no material of its own."""
    if shine:
        more["glow"] = {"glow": {"image": glow_sheet(), "strength": shine}}
    spot = sheet.white()
    kit.export("life/life-" + room, {"life-" + room: lambda low: on_sheet(model(low), merge, spot)}, reach=reach, prints={"prints": sheet.webp()}, snap=True, **more)
