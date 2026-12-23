"""Furniture of the library: half dark, a green lamp, the globe.

    blender -b --factory-startup --python-exit-code 1 -P assets/blender/library.py -- [globe ...]

Sizes and collision boxes: assets/HOUSE.md.
"""
import math
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit  # noqa: E402
from joinery import flat, knob, leg, mould, slab  # noqa: E402

PI, TAU = math.pi, 2 * math.pi
WOOD, DEEP, GREEN = 0x6E4528, 0x4C2D1A, 0x3E6B4C
SEA, LANDS = 0x3F7A8C, (0xC9A45C, 0x8FA25A, 0xB9774A, 0xD0B878, 0x7F9660)


ISLAND = (-0.25, 5.90)  # latitude and longitude of the place somebody wants to go to; the map in life_library.py shows it too


def lands():
    """The continents: latitude, longitude, size (radians)."""
    return [(0.3, 0.2, 0.55), (0.65, 1.5, 0.42), (-0.35, 1.0, 0.45), (0.15, 2.5, 0.5), (0.75, 3.7, 0.5), (-0.1, 4.0, 0.42), (-0.7, 4.9, 0.36), (0.35, 5.2, 0.38), (1.35, 0.4, 0.28), (-1.35, 2.0, 0.3)]


def around(lat, lon, w, t):
    """Points at the angles w from a place, in the directions t."""
    c = np.array([math.cos(lat) * math.cos(lon), math.sin(lat), math.cos(lat) * math.sin(lon)])
    e = kit.unit(np.cross([0, 1.0, 0], c))
    f = np.cross(c, e)
    d = np.broadcast_to(w, t.shape)[:, None]
    return np.cos(d) * c + np.sin(d) * (np.cos(t)[:, None] * e + np.sin(t)[:, None] * f)


def coast(i, n, q=1.0):
    """The shore of continent i on a sphere of radius 1; q draws it in towards its middle."""
    lat, lon, size = lands()[i]
    ph = np.random.default_rng(8).uniform(0, TAU, (len(lands()), 4))[i]
    t = np.linspace(0, TAU, n + 1)
    return around(lat, lon, q * size * (0.76 + 0.16 * np.sin(2 * t + ph[0]) + 0.11 * np.sin(3 * t + ph[1]) + 0.05 * np.sin(5 * t + ph[2])), t)


def globe(low):
    """The landmark: an invented world in a brass ring under a small roof, on a stand one hides under."""
    m = kit.Mesh(low)
    for sx in (-1, 1):
        for sz in (-1, 1):
            leg(m, "walnut", sx * 0.37, sz * 0.37, 0.44, 0.058, WOOD, "brass")
    slab(m, "walnut", -0.4, 0.4, -0.4, 0.4, 0.44, 0.5, WOOD, 0.014)
    mould(m, "walnut", -0.4, 0.4, -0.4, 0.4, [(0, 0.45), (0.005, 0.454), (0.005, 0.464), (0, 0.468)], DEEP)
    C, R = np.array([0, 0.894, 0]), 0.318
    m.lathe("walnut", (0, 0.5, 0), [(0, 0.16), (0.012, 0.165), (0.022, 0.15), (0.03, 0.09), (0.05, 0.06), (0.066, 0.05)], 24, 1, DEEP)
    tilt = 0.41
    with m.at(C, roll=tilt):
        k = 7 if low else 17
        a = np.linspace(-PI / 2, PI / 2, k + 1)
        m.lathe("paint", (0, 0, 0), np.stack([np.sin(a) * R, np.cos(a) * R], -1), 36, 1, SEA, 80)
        for i, (lat, lon, size) in enumerate(lands()):
            P = np.stack([coast(i, 7 if low else 20, q) * (R + lift) for q, lift in ((1.0, -0.001), (0.975, 0.0035), (0.5, 0.005), (0.0, 0.005))])
            m.grid("paint", P, P, None, 0xEDEBDD if abs(lat) > 1.2 else LANDS[i % 5], P / np.linalg.norm(P, axis=-1, keepdims=True))
        # The island, ringed in red, and the way there.
        t = np.linspace(0, TAU, 6 if low else 14)
        P = np.stack([around(*ISLAND, w, t) * (R + lift) for w, lift in ((0.075, -0.001), (0.06, 0.005), (0.0, 0.006))])
        m.grid("paint", P, P, None, LANDS[0], P / np.linalg.norm(P, axis=-1, keepdims=True))
        ring = around(*ISLAND, 0.19, t[:-1])
        m.tube("paint", ring * (R + 0.001), 0.007, 5, ring, 0xC8402C, closed=True, arc=TAU * 0.7)
        for k in range(2 if low else 5):
            q = np.array([around(-0.25 - 0.06 * k, 5.62 - 0.13 * k - e, 0.0, np.zeros(1))[0] for e in (0, 0.07)])
            m.tube("paint", q * (R + 0.001), 0.006, 4, q, 0xC8402C, arc=TAU * 0.7)
        # The ring with its pins.
        t = PI / 2 - tilt + np.linspace(0, TAU, 14 if low else 40, endpoint=False)  # one point at the very top
        ring = np.stack([np.cos(t), np.sin(t), 0 * t], -1)
        m.tube("brass", ring * 0.335, 0.0085, 6, ring, closed=True)
        for s in (-1, 1):
            m.tube("brass", [(0, s * (R - 0.004), 0), (0, s * 0.331, 0)], 0.016, 10, (1, 0, 0))
    # Four columns carry the flat top a mouse can stand on, with a compass rose.
    prof = [(0, 0.031), (0.02, 0.031), (0.03, 0.02), (0.09, 0.0165), (0.38, 0.021), (0.70, 0.0165), (0.742, 0.031), (0.764, 0.031)]
    for sx in (-1, 1):
        for sz in (-1, 1):
            at = (sx * 0.325, 0.5, sz * 0.325)
            m.lathe("walnut", at, [prof[i] for i in (0, 3, 5, 7)] if low else prof, 10, 1, WOOD, grain_up=True)
            if not low:
                m.lathe("brass", at, [(0.032, 0.0205), (0.037, 0.026), (0.043, 0.0205)], 10, 1)
    slab(m, "walnut", -0.36, 0.36, -0.36, 0.36, 1.262, 1.3, WOOD, 0.01)
    mould(m, "walnut", -0.36, 0.36, -0.36, 0.36, [(0, 1.268), (0.005, 1.272), (0.005, 1.281), (0, 1.285)], DEEP)
    with m.at((0, 1.3, 0), pitch=-PI / 2):
        for k in range(8):
            r = 0.27 if k % 2 == 0 else 0.17
            with m.at((0, 0, 0.0006 if k % 2 else 0.0012), roll=k * PI / 4):
                for s in (-1, 1):
                    P = np.array([[0, 0, 0], [s * 0.036, 0.055, 0], [0, r, 0]])
                    m.add("brass" if s > 0 else "leather", P, [(0, 1, 2) if s > 0 else (0, 2, 1)], P[:, :2], (0, 0, 1), None if s > 0 else GREEN, (0, 0, 1))
    # The foot of the ring.
    m.lathe("brass", (0, 0.535, 0), [(0, 0.05), (0.008, 0.05), (0.016, 0.02), (0.02, 0.018)], 12, 1)
    return m


def desk(low):
    """A writing table on turned legs; green leather, brass corners."""
    m = kit.Mesh(low)
    for sx in (-1, 1):
        for sz in (-1, 1):
            leg(m, "walnut", sx * 0.72, sz * 0.32, 0.722, 0.058, WOOD, "brass")
    slab(m, "walnut", -0.75, 0.75, -0.35, 0.35, 0.72, 0.768, WOOD, 0.008)
    with m.at((0, 0.7688, 0), pitch=-PI / 2):
        flat(m, "leather", -0.62, 0.62, -0.26, 0.26, 0.0, 0, GREEN)
        for x0, x1, y0, y1 in ((-0.63, 0.63, 0.26, 0.268), (-0.63, 0.63, -0.268, -0.26), (-0.63, -0.62, -0.26, 0.26), (0.62, 0.63, -0.26, 0.26)):
            flat(m, "brass", x0, x1, y0, y1, 0.0006, 0 if x1 - x0 > 0.1 else 1)
    mould(m, "walnut", -0.75, 0.75, -0.35, 0.35, [(0, 0.727), (0.005, 0.731), (0.005, 0.738), (0, 0.742)], DEEP)
    for x in (-0.42, 0, 0.42):  # drawers in the edge
        knob(m, "brass", x, 0.752, 0.35, 0.007, 0.008)
    return m


def book(m, x0, x1, y0, y1, z0, z1, tint, spine):
    """A folio lying flat. spine: the side (-1 or 1 along x) that shows its back."""
    t = 0.011
    a, b = (x0, x1)
    m.box("leather", ((a + b) / 2, y0 + t / 2, (z0 + z1) / 2), (b - a, t, z1 - z0), 0.003, 0, tint)
    m.box("leather", ((a + b) / 2, y1 - t / 2, (z0 + z1) / 2), (b - a, t, z1 - z0), 0.003, 0, tint)
    e = b if spine > 0 else a
    n = 3 if m.low else 7
    f = np.linspace(-1, 1, n)
    Y, Z = np.meshgrid((y0 + y1) / 2 + f * ((y1 - y0) / 2 - t * 0.5), [z0 + 0.002, z1 - 0.002])
    X = e - spine * (0.002 + 0.010 * np.meshgrid(f**2, [0, 1])[0])
    m.grid("leather", np.stack([X, Y, Z], -1), np.stack([0 * X + spine, np.meshgrid(f, [0, 1])[0] * 0.6, 0 * X], -1), None, tint)
    # The page block, a little inside the boards.
    c0, c1 = (a + 0.012, b - 0.012)
    m.box("paint", ((c0 + c1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), (c1 - c0, y1 - y0 - 2 * t, z1 - z0 - 0.022), 0, 0, 0xE9DDBE, "+y-y")
    if not m.low:
        for q in (0.2, 0.5, 0.8):  # raised bands on the spine
            z = z0 + (z1 - z0) * q
            m.box("brass", (e - spine * 0.006, (y0 + y1) / 2, z), (0.013, (y1 - y0) * 0.72, 0.008), 0.002, 1)
    for sx in (-1, 1):  # corners
        for sz in (-1, 1):
            m.box("brass", ((a + b) / 2 + sx * ((b - a) / 2 - 0.018), y1 - t / 2, (z0 + z1) / 2 + sz * ((z1 - z0) / 2 - 0.018)), (0.0375, t + 0.002, 0.0375), 0, 0)


def book_steps(low):
    """Six folios piled into three even steps."""
    m = kit.Mesh(low)
    tints = (0x7C3B2E, 0x3E6B4C, 0x3A5476, 0x8A6A35, 0x5E3557, 0x2F6060)
    k = 0
    for i, (z0, z1) in enumerate(((0.131, 0.379), (-0.119, 0.129), (-0.369, -0.121))):
        for r in range(i + 1):
            book(m, -0.299 + 0.004 * ((k * 5) % 3), 0.299 - 0.004 * ((k * 7) % 3), 0.12 * r + 0.0005, 0.12 * (r + 1) - 0.0005, z0, z1, tints[k], 1 if k % 2 else -1)
            k += 1
    return m


MODELS = {"globe": globe, "desk": desk, "book-steps": book_steps}

if __name__ == "__main__":
    asked = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    for name in asked or MODELS:
        kit.export("furniture/" + name, {name: MODELS[name]}, reach=0.03 if name == "book-steps" else 0.2)
