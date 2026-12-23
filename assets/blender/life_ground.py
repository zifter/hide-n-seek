"""Signs of life in the rooms of the ground floor: art only, on walls, over head height or flat on the floor.

    blender -b --factory-startup --python-exit-code 1 -P assets/blender/life_ground.py -- [life-pantry ...]

The origin is the room's corner with the smallest x and z, on the floor. Nothing here has collision; the rules
for where things may be are in test/client/house-dressing.test.ts.
"""
import math
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit  # noqa: E402
import life_shapes as L  # noqa: E402
from life_shapes import STRING, blob, on_floor, on_wall, oval, plate, rect  # noqa: E402

PI, TAU = math.pi, 2 * math.pi
CREAM, WHITE, BLUE, NAVY, TEAL = 0xEFE6CF, 0xF6F1E4, 0x3F6FA3, 0x27406B, 0x3F7F7C
GREEN, SAGE, MOSS, PLUM, BERRY, RED = 0x3E6B3A, 0x7F9A62, 0x55702F, 0x6B2F55, 0x8E2440, 0xB5442F
MUSTARD = 0xE0A92E
GLASS_GREEN, GLASS_BLUE, OAK, DARK = 0x3F7A52, 0x4E8DB0, 0xC08A4C, 0x7A4C28


def shelf(m, length, depth, tint=0xB67E42, brackets=2):
    """A board on brackets; its top is y = 0, its back the wall."""
    m.box("oak", (0, -0.014, depth / 2), (length, 0.028, depth), 0.005, 0, tint, "-z")
    for i in range(brackets):
        x = length * ((i + 0.5) / brackets - 0.5) * 1.25 if brackets > 1 else 0
        x = max(-length / 2 + 0.08, min(length / 2 - 0.08, x))
        if m.low:
            continue
        m.box("oak", (x, -0.028 - 0.07, 0.013), (0.03, 0.14, 0.026), 0, 1, DARK, "-z+y")
        m.add("oak", [(x + s * 0.008, y, z) for s in (-1, 1) for y, z in ((-0.028, depth * 0.8), (-0.05, depth * 0.8), (-0.16, 0.026), (-0.12, 0.026))],
              [(0, 1, 2, 3), (4, 5, 6, 7), (1, 2, 6, 5), (0, 3, 7, 4)], [(0, 0), (0.02, 0), (0.02, 0.2), (0, 0.2)] * 2,
              [(s, y, z) for s in (-1, 1) for y, z in ((0.1, 0.1), (-0.8, 0.5), (-0.8, 0.5), (0.1, 0.1))], DARK)


def gingham(m, z0, z1, x, top, colours, step=0.32):
    """A scalloped paper edge on a rack's board along z, seen from both sides. It ends 3 cm under the board's top."""
    n = max(1, round((z1 - z0) / step))
    w = (z1 - z0) / n
    s = [(0, 0), (w, 0), (w, -0.034), (w * 0.72, -0.057), (w * 0.28, -0.057), (0, -0.034)]
    if m.low:
        n, w, s = 1, z1 - z0, [(0, 0), (z1 - z0, 0), (z1 - z0, -0.05), (0, -0.05)]
        colours = (0x9DB3C9,)
    for i in range(n):
        P = np.array([(x, top + v, z0 + i * w + u) for u, v in s])
        f = [(0, k, k + 1) for k in range(1, len(s) - 1)]
        for out in (1, -1):
            m.add("paint", P, f, np.array(s), (out, 0, 0), colours[i % len(colours)], (out, 0, 0))


def berries(m, x, y, z, tint, size=1.0):
    for dx, dy in ((-0.016, 0), (0.016, 0.002), (0, -0.024)):
        plate(m, "paint", oval(x + dx * size, y + dy * size, 0.015 * size, n=8), z, tint)
    plate(m, "paint", [(x - 0.004 * size, y + 0.012 * size), (x + 0.02 * size, y + 0.035 * size), (x - 0.02 * size, y + 0.03 * size)], z, GREEN)


def scales(m):
    """The big hanging scales, weighing plums for the jam. The dial's middle is the origin."""
    m.lathe("paint", (0, 0, 0), [(0, 0.27), (0.07, 0.262), (0.075, 0.225), (0.055, 0.222)], 20, 2, TEAL, 40)
    m.lathe("paint", (0, 0, 0), [(0.055, 0.225), (0.055, 0)], 20, 2, WHITE, 40)
    for i in range(0, 24, 6 if m.low else 2):
        a = PI / 2 - TAU * i / 24
        long = 0.05 if i % 6 == 0 else 0.026
        c, s = math.cos(a), math.sin(a)
        r0, r1, h = 0.21 - long, 0.21, 0.006 if i % 6 == 0 else 0.0032
        plate(m, "paint", [(c * r0 - s * h, s * r0 + c * h), (c * r1 - s * h, s * r1 + c * h), (c * r1 + s * h, s * r1 - c * h), (c * r0 + s * h, s * r0 - c * h)], 0.0570, NAVY)
    a = PI / 2 - 1.9
    c, s = math.cos(a), math.sin(a)
    plate(m, "paint", [(-c * 0.05 - s * 0.011, -s * 0.05 + c * 0.011), (c * 0.18, s * 0.18), (-c * 0.05 + s * 0.011, -s * 0.05 - c * 0.011)], 0.0592, RED)
    m.lathe("copper", (0, 0, 0.0602), [(0, 0.022), (0.012, 0.016), (0.014, 0)], 10, 2)
    m.box("copper", (0, -0.30, 0.09), (0.02, 0.07, 0.02), 0.003, 1)
    y = -0.62
    for s in (-1, 1):
        m.tube("copper", [(0, -0.33, 0.09), (s * 0.09, -0.42, 0.095), (s * 0.19, y + 0.05, 0.10)], 0.004, 3)
    m.lathe("copper", (0, y, 0.105), [(-0.045, 0.06), (-0.01, 0.17), (0.055, 0.21), (0.012, 0.16), (0.012, 0)], 14, 1, None, 40, squash=(0.46, 1))
    rng = np.random.default_rng(5)
    for i in range(3 if m.low else 8):
        q = 0.14 * math.sqrt((i + 0.4) / 10)
        x, z = q * math.cos(i * 2.4), 0.105 + 0.4 * q * math.sin(i * 2.4)
        L.fruit(m, (x, y + 0.045 + 0.035 * (1 - q / 0.15) + rng.uniform(0, 0.012), z), 0.032, (PLUM, 0x7E3A66, 0x54264A)[i % 3])


def goods(m, row, x, z, seed):
    """Things in a row on a shelf from x to the right; every entry is (kind, size, tints...)."""
    rng = np.random.default_rng(seed)
    for kind, r, *t in row:
        x += r
        with m.at((x, 0.001, z + rng.uniform(-0.008, 0.008)), yaw=rng.uniform(-0.3, 0.3)):
            if kind == "bottle":
                L.bottle(m, t[1], r - 0.006, t[0], label=t[2] if len(t) > 2 else None)
            elif kind == "jam":
                L.preserve(m, t[2], r - 0.008, t[0], t[1])
            elif kind == "crock":
                L.crock(m, t[2], r - 0.006, t[0], t[1])
            elif kind == "basket":
                L.basket(m, r - 0.004, 0.17)
                L.heap(m, 0.165, r * 0.62, 0.042, t[0], 6, seed + int(abs(x) * 10))
            elif kind == "sack":
                L.sack(m, 2 * r - 0.01, t[1], 0.17, t[0], t[2])
        x += r
    return x


def pantry(low):
    """Jam day: the shelves are filling up, plums lie on the scales, herbs dry on the beams and flour ran out of a sack."""
    m = kit.Mesh(low)
    caps = (RED, WHITE, BLUE)
    jams = lambda n, tint, h=0.12: [("jam", 0.066, tint, caps[i % 3] if tint != BERRY else (WHITE, BLUE)[i % 2], h * 1.3) for i in range(n)]
    bottles = lambda n, tints, h: [("bottle", 0.057, tints[i % len(tints)], h * 1.22 + 0.03 * (i % 2), CREAM) for i in range(n)]
    gap = [("none", 0.05)]
    apples, eggs, onions = (0x9DB64A, 0xC4483A, 0xB7C25A), (0xF1E3CB, 0xE4C9A2, 0xF6EFE0), (0xC98A4A, 0x8E3B5A, 0xD6A263)
    # East wall, over the stairs: two long shelves.
    with on_wall(m, "e", 5.95, 1.32, 4.0):
        shelf(m, 5.5, 0.20, brackets=6)
        goods(m, jams(4, BERRY) + gap + [("sack", 0.17, 0xD9CBA8, 0.42, BLUE)] + gap + bottles(4, (GLASS_GREEN, GLASS_BLUE), 0.30) + gap + [("basket", 0.105, apples)]
              + gap + [("crock", 0.108, WHITE, BLUE, 0.32), ("crock", 0.098, WHITE, BLUE, 0.25)] + gap + jams(3, PLUM) + gap + [("sack", 0.16, 0xCBB98E, 0.38, RED), ("sack", 0.15, 0xE0D4B6, 0.34, GREEN)]
              + gap + bottles(4, (GLASS_BLUE, WHITE, GLASS_GREEN), 0.28) + gap + [("basket", 0.105, eggs)] + gap + jams(3, 0xC4472E) + gap + [("crock", 0.106, TEAL, WHITE, 0.30)], -2.72, 0.107, 3)
    with on_wall(m, "e", 5.95, 1.88, 4.0):
        shelf(m, 5.5, 0.20, brackets=6)
        goods(m, [("crock", 0.108, BLUE, WHITE, 0.33), ("crock", 0.10, WHITE, BLUE, 0.27)] + gap + bottles(4, (GLASS_BLUE, GLASS_GREEN, 0x6C4A7E), 0.32) + gap + [("basket", 0.105, onions)] + gap + jams(4, 0x55803F, 0.13)
              + gap + [("sack", 0.17, 0xE0D4B6, 0.40, TEAL)] + gap + jams(3, BERRY) + gap + [("crock", 0.106, TEAL, WHITE, 0.31), ("crock", 0.095, WHITE, TEAL, 0.24)] + gap + [("basket", 0.105, apples)]
              + gap + bottles(4, (GLASS_GREEN, WHITE), 0.3) + gap + jams(3, 0x7E3A66, 0.13), -2.72, 0.107, 8)
    # Tea towels dry on a line under them, down the stairs' side.
    with on_wall(m, "e", 5.9, 1.0, 4.0, 0.012):
        m.tube("canvas", [(-2.75, 0.0, 0.02), (-0.9, -0.02, 0.02), (0.9, -0.015, 0.02), (2.75, 0.0, 0.02)], 0.004, 3, (0, 0, 1), STRING)
        for x, w, h, a, b in ((-2.3, 0.44, 0.50, WHITE, BLUE), (-1.55, 0.40, 0.42, 0x7FA7A4, WHITE), (-0.75, 0.46, 0.52, WHITE, RED), (0.1, 0.40, 0.44, BLUE, WHITE), (0.95, 0.46, 0.50, WHITE, GREEN), (1.85, 0.42, 0.44, 0xA9BFD0, NAVY)):
            with m.at((x, -0.008, 0.02)):
                towel(m, w, h, a, b)
    # West wall: the blue and white crockery, with the copper under it.
    with on_wall(m, "w", 2.42, 1.86, 0.05):
        shelf(m, 3.1, 0.17, 0xAD763C, brackets=4)
        for i, x in enumerate(np.linspace(-1.36, 1.36, 7)):
            r = (0.155, 0.125)[i % 2]
            with m.at((x, 0.0005, 0.035), pitch=-0.13):
                L.dish(m, r, *((WHITE, 0xDCE7EE, BLUE), (BLUE, WHITE, NAVY), (WHITE, WHITE, RED))[i % 3])
        # A rail for the pans.
        m.tube("copper", [(-1.42, -0.17, 0.08), (0, -0.17, 0.08), (1.42, -0.17, 0.08)], 0.007, 6, (0, 0, 1), None, caps=False)
        for x, r, d, key, tint, long in ((-1.2, 0.15, 0.07, "copper", None, 0.17), (-0.82, 0.12, 0.06, "enamel", BLUE, 0.16), (-0.48, 0.10, 0.05, "copper", None, 0.15), (0.38, 0.17, 0.09, "copper", None, 0.13), (0.82, 0.12, 0.055, "enamel", WHITE, 0.17), (1.17, 0.14, 0.07, "copper", None, 0.16)):
            with m.at((x, -0.175, 0.045)):
                L.pan(m, r, d, key, tint, long)
        for x, k in ((-0.22, 0), (-0.09, 1), (0.05, 2)):  # ladle, whisk and spoon
            with m.at((x, -0.175, 0.08)):
                m.box("oak" if k == 2 else "copper", (0, -0.13, 0), (0.014, 0.27, 0.008), 0, 1, 0xD9B27C if k == 2 else None)
                m.lathe("copper" if k == 0 else "copper" if k == 1 else "oak", (0, -0.31, 0), [(-0.05, 0.0), (-0.02, 0.036), (0.025, 0.034), (0.05, 0.0)], 7, 1, 0xD9B27C if k == 2 else None, squash=(0.4, 1))
    # West wall between the doors: an apron on its hook, and a sieve.
    with on_wall(m, "w", 6.55, 1.86, 0.05):
        m.lathe("copper", (0, 0, 0), [(0, 0.013), (0.055, 0.009), (0.06, 0)], 5, 2)
        apron(m)
    with on_wall(m, "w", 5.93, 1.60, 0.05):
        m.lathe("oak", (0, 0, 0), [(0, 0.19), (0.075, 0.19), (0.03, 0.178), (0.03, 0)], 16, 2, 0xD9B27C, 40)
        m.lathe("copper", (0, 0, 0), [(0, 0.012), (0.09, 0.006), (0.092, 0)], 6, 2)
    with on_wall(m, "w", 5.86, 1.02, 0.05, 0.012):
        towel(m, 0.36, 0.50, WHITE, TEAL)
    # South wall: the scales beside the cheese safe, and lavender high over it. A cat on the safe reaches 1.9 m.
    with on_wall(m, "s", 3.69, 2.04, 0.0, 0.012):
        scales(m)
    for x, h, tints, tips in ((2.30, 0.36, (SAGE, 0x8FA870), 0x7A66A8), (2.75, 0.36, (SAGE, 0x8FA870), 0x7A66A8), (3.15, 0.36, (GREEN, MOSS), None)):
        with on_wall(m, "s", x, 2.37, 0.0, 0.07):
            L.bunch(m, h, 0.065, tints, tips, int(x * 10), 14)
    # East wall by the safe: the jelly bag still drips, the big jam pans are washed.
    with on_wall(m, "e", 1.65, 1.95, 4.0):
        m.box("oak", (0, 0, 0.012), (1.9, 0.07, 0.024), 0, 0, DARK, "-z")
        for x in (-0.75, -0.28, 0.22, 0.72):
            m.lathe("copper", (x, 0, 0.024), [(0, 0.013), (0.055, 0.009), (0.06, 0)], 5, 2)
        with m.at((-0.70, -0.02, 0.035)):
            L.pan(m, 0.215, 0.12)
        with m.at((0.72, -0.02, 0.035)):
            L.pan(m, 0.19, 0.11)
        with m.at((-0.02, -0.02, 0.10)):
            jelly_bag(m)
    # North wall: braids of onions and garlic round a shelf of baskets.
    with on_wall(m, "n", 2.35, 1.72, 10.0):
        shelf(m, 1.5, 0.20, brackets=3)
        for x, r, h, load in ((-0.55, 0.10, 0.16, eggs), (-0.28, 0.095, 0.14, None), (0.05, 0.10, 0.17, apples), (0.52, 0.10, 0.15, onions)):
            with m.at((x, 0.001, 0.105)):
                L.basket(m, r, h, 0xA9763E if load is None else 0xC79A5C, load is None)
                if load is not None:
                    L.heap(m, h * 0.9, r * 0.62, 0.038, load, 6, int(r * 1000) + int(h * 100))
        with m.at((0.29, 0.001, 0.10)):
            L.bottle(m, 0.34, 0.04, GLASS_GREEN, label=CREAM)
    for x, tints, h in ((3.38, (0xC98A4A, 0xB56B3C, 0x8E3B5A), 0.78), (3.66, (0xF3EADA, 0xE6D8C4), 0.66)):
        with on_wall(m, "n", x, 2.12, 10.0, 0.065):
            L.braid(m, h, 0.045, tints, int(x * 10), 8)
    # From the joists, over everybody's head.
    joist = lambda i: 10 * i / 9
    herbs = ((GREEN, MOSS, 0x4C7D45), (SAGE, 0x93AB74), (0x4F7F6B, 0x6B9680))
    for n, (i, x, kind) in enumerate(((1, 0.95, 0), (1, 2.45, 1), (2, 0.8, "o"), (2, 1.05, 2), (2, 2.3, 0), (3, 0.9, 1), (3, 2.5, "g"), (4, 2.3, 2), (5, 0.95, 0), (5, 2.35, 1), (6, 1.0, 0), (6, 2.35, "o"),
                                      (6, 2.62, 2), (7, 1.05, 1), (7, 2.5, 0), (8, 0.9, 0), (8, 2.3, 1), (8, 2.75, 0))):
        with m.at((x, 2.47, joist(i) + (0.0 if n % 2 else 0.02)), yaw=n * 1.1):
            if kind == "o":
                L.braid(m, 0.38, 0.045, (0xC98A4A, 0x8E3B5A, 0xB56B3C), n, 8)
            elif kind == "g":
                L.braid(m, 0.36, 0.036, (0xF3EADA, 0xE6D8C4), n, 8)
            else:
                L.bunch(m, 0.30 + 0.05 * (n % 3), 0.13, herbs[kind], 0x7A66A8 if kind == 1 else 0xD8C84E if kind == 2 and n % 2 else None, n, 12)
    # The racks: a paper edge along every board, and a tag at the end.
    for z in (1.2, 5.7):
        for top, far in ((0.459, 2.4), (0.919, 1.8), (1.899, 2.4)):
            for x in (1.3955, 1.9045):
                gingham(m, z + 0.042, z + far - 0.042 * (far > 2), x, top, (BLUE, WHITE))
    if not low:
        for z, tint in ((1.196, BERRY), (3.604, PLUM), (5.696, 0x55803F), (8.104, BERRY)):
            s = -1 if z in (1.196, 5.696) else 1
            with m.at((1.65, 0.418, z), yaw=0 if s > 0 else PI):
                m.box("paint", (0, 0.008, 0.004), (0.15, 0.088, 0.003), 0, 0, WHITE)
                berries(m, 0, 0.008, 0.0072, tint, 1.05)
    flour(m)
    return m


def towel(m, w, h, tint, stripe):
    """A tea towel over the line, with two stripes near its hem."""
    rows = [0, 0.3, 0.62, 0.70, 0.76, 0.84, 0.90, 1.0]
    x = np.linspace(-0.5, 0.5, 2 if m.low else 5)
    if m.low:
        rows = [0, 0.7, 0.9, 1.0]
    for i, (a, b) in enumerate(zip(rows, rows[1:])):
        P = np.array([np.stack([x * w * (1 - 0.05 * t), np.full(len(x), -h * t), 0.012 + 0.016 * t * np.cos(x * 15 + w * 40)], -1) for t in (a, b)])
        m.grid("paint", P, (0, 0, 1), None, stripe if i in ((1,) if m.low else (3, 5)) else tint)


def apron(m):
    """A striped apron: the loop, the bib and the skirt with a pocket."""
    n = 3 if m.low else 14
    for (y0, y1, w0, w1, d) in ((-0.10, -0.32, 0.20, 0.25, 0.035), (-0.32, -0.80, 0.44, 0.52, 0.05)):
        for i in range(8 if y1 < -0.5 else 4):
            k = 8 if y1 < -0.5 else 4
            a = np.linspace(i / k, (i + 1) / k, 2 if m.low else 3) - 0.5
            rows = []
            for t in np.linspace(0, 1, 2 if m.low else 3):
                w = w0 + (w1 - w0) * t
                rows.append(np.stack([a * w, np.full(len(a), y0 + (y1 - y0) * t), d + 0.012 * t * np.sin(a * 19) - 0.05 * np.abs(a) ** 2], -1))
            m.grid("paint", np.array(rows), (0, 0, 1), None, (NAVY, WHITE)[i % 2])
    m.tube("paint", [(-0.09, -0.11, 0.03), (-0.03, 0.0, 0.045), (0.03, 0.0, 0.045), (0.09, -0.11, 0.03)], 0.006, 5, (0, 0, 1), NAVY)
    m.box("paint", (0, -0.52, 0.0665), (0.2, 0.13, 0.008), 0.002, 0, 0x9DB3C9, "-z")
    if not m.low:  # jam on it
        plate(m, "paint", oval(0.05, -0.41, 0.026, 0.018, 8, 0.5), 0.0745, BERRY)
        plate(m, "paint", oval(0.075, -0.44, 0.010, n=6), 0.0745, BERRY)


def jelly_bag(m):
    """A cloth full of cooked berries, dripping dark into an enamel bowl on a little board."""
    m.lathe("paint", (0, 0, 0), [(-0.355, 0.0865), (-0.27, 0.088), (-0.13, 0.022), (-0.02, 0.03)], 10, 1, 0xB98AA0, 60)
    m.lathe("paint", (0, 0, 0), [(-0.4705, 0), (-0.44, 0.045), (-0.355, 0.0865)], 10, 1, BERRY, 60)
    m.lathe("enamel", (0, -0.52, 0), [(-0.018, 0), (0, 0.007), (0.02, 0)], 6, 1, BERRY)
    m.lathe("enamel", (0, -0.79, 0), [(0, 0.05), (0.03, 0.075), (0.105, 0.097), (0.075, 0.08)], 12, 1, WHITE, 50)
    m.lathe("enamel", (0, -0.79, 0), [(0.0755, 0.082), (0.0755, 0)], 12, 1, BERRY, 50)
    m.box("oak", (0, -0.804, 0.005), (0.30, 0.026, 0.205), 0.004, 0, 0xB67E42)


def flour(m):
    """Flour has run out of a sack, and somebody walked through it."""
    white, soft = 0xF4EBDC, 0xE9D3B4
    for i, (x, z, a, b, turn) in enumerate(((1.86, 0.84, 0.36, 0.20, 0.2), (1.62, 1.02, 0.20, 0.11, 0.9), (2.28, 0.98, 0.20, 0.10, -0.5))):
        on_floor(m, "paint", blob(x, z, a * 1.12, b * 1.16, i + 3, 16, turn), 0.0035 + i * 0.0004, soft)
        on_floor(m, "paint", blob(x, z, a, b, i + 3, 16, turn), 0.0055 + i * 0.0004, white)
    if m.low:
        return
    rng = np.random.default_rng(4)
    for i in range(10):
        a = rng.uniform(0.1, PI - 0.1)
        q = rng.uniform(0.3, 0.75)
        on_floor(m, "paint", blob(1.95 + q * 1.1 * math.cos(a), 0.86 + q * 0.7 * math.sin(a), *(rng.uniform(0.012, 0.035) * np.array([1, 0.7])), i, 7, a), 0.0072, white)
    pale = [white, white, 0xEEDCC4, 0xE6C9A6, 0xDFBB92, 0xD8AE82]
    for i in range(8):  # shoes, fainter with every step, north along the racks
        shoe(m, 2.16 + (0.09 if i % 2 else -0.09), 1.30 + 0.37 * i, 0.06 * (-1) ** i, 0.0045, pale[min(i // 2, 5)], 1.05)


def shoe(m, x, z, turn, h, tint, size=1.0, sole=True):
    """The print of a grown-up's shoe, its toe towards +z."""
    c, s = math.cos(turn), math.sin(turn)
    place = lambda q: [(x + (u * c + v * s) * size, z + (v * c - u * s) * size) for u, v in q]
    on_floor(m, "paint", place([(-0.036, 0.0), (-0.045, 0.07), (-0.038, 0.125), (-0.012, 0.155), (0.018, 0.15), (0.04, 0.115), (0.044, 0.06), (0.032, 0.0)]), h, tint)
    on_floor(m, "paint", place([(-0.031, -0.025), (0.029, -0.025), (0.031, -0.08), (0.018, -0.105), (-0.016, -0.105), (-0.032, -0.08)]), h, tint)


# ---- the hall

def sea(put):
    put(rect(0, 0, 1, 1), 0x9CC7D6)
    put(oval(0.76, 0.74, 0.10, 0.13), 0xF2D9A0)
    put(rect(0, 0, 1, 0.36), 0x2F6C86)
    put([(0.22, 0.34), (0.68, 0.34), (0.60, 0.22), (0.30, 0.22)], RED)
    put([(0.44, 0.38), (0.44, 0.84), (0.20, 0.40)], WHITE)
    put([(0.48, 0.38), (0.70, 0.42), (0.48, 0.74)], 0xEBD9B8, True)


def hills(put):
    put(rect(0, 0, 1, 1), 0xF0D8A8)
    put(oval(0.24, 0.70, 0.07, 0.12), 0xD8663A)
    put([(0.35, 0), (1, 0), (1, 0.52), (0.78, 0.76)], 0x8FA9B4)
    put([(0, 0), (0.62, 0), (0.30, 0.60), (0, 0.42)], 0x6F9480)
    put(rect(0, 0, 1, 0.24), 0x3F6B4C)
    for x in (0.12, 0.2, 0.72, 0.86):
        put([(x - 0.035, 0.18), (x + 0.035, 0.18), (x, 0.48)], 0x274C38, True)


def sitter(fur, coat, ground, ears="cat", extra=None):
    """A portrait of one of the family."""
    def scene(put):
        put(rect(0, 0, 1, 1), ground)
        put([(0.14, 0), (0.86, 0), (0.72, 0.30), (0.5, 0.38), (0.28, 0.30)], coat)
        for s in (-1, 1):
            if ears == "cat":
                put([(0.5 + s * 0.30, 0.90), (0.5 + s * 0.06, 0.76), (0.5 + s * 0.28, 0.60)], fur)
            else:
                put(oval(0.5 + s * 0.25, 0.80, 0.17, 0.15), fur)
                put(oval(0.5 + s * 0.25, 0.80, 0.10, 0.09), 0xE6A79C, True)
        put(oval(0.5, 0.56, 0.28, 0.24), fur)
        for s in (-1, 1):
            put(oval(0.5 + s * 0.11, 0.60, 0.032, 0.036, 8), 0x2A2320, True)
        put(oval(0.5, 0.50, 0.045, 0.028, 8), 0xC9625C, True)
        if extra:
            extra(put)
    return scene


def spectacles(put):
    for s in (-1, 1):
        put(oval(0.5 + s * 0.12, 0.60, 0.085, 0.075, 10), 0xE8C15A, True)
        put(oval(0.5 + s * 0.12, 0.60, 0.065, 0.057, 10), 0xF6F1E4, True)
        put(oval(0.5 + s * 0.12, 0.60, 0.030, 0.032, 8), 0x2A2320, True)


def bow(put):
    for s in (-1, 1):
        put([(0.5, 0.31), (0.5 + s * 0.17, 0.40), (0.5 + s * 0.17, 0.22)], RED, True)


def lemon(put):
    put(rect(0, 0, 1, 1), 0xDCE6DF)
    put([(0.30, 0.06), (0.70, 0.06), (0.76, 0.30), (0.24, 0.30)], 0xC46A42)
    for x, y in ((0.5, 0.90), (0.20, 0.64), (0.80, 0.64), (0.32, 0.82), (0.68, 0.82)):
        dx, dy = x - 0.5, y - 0.3
        n = 0.075 / math.hypot(dx, dy)
        mx, my = 0.5 + 0.6 * dx, 0.3 + 0.6 * dy
        put([(0.5, 0.3), (mx + dy * n, my - dx * n), (x, y), (mx - dy * n, my + dx * n)], GREEN)


def wardrobe_top(m):
    """Cases and a parcel that came with the post, on the wardrobe."""
    y = 2.2005
    with m.at((5.52, y, 3.66), yaw=0.05):
        m.box("leather", (0, 0.085, 0), (0.62, 0.17, 0.36), 0.02, 0, 0x9A5A34, "-y")
        for x in (-0.18, 0.18):
            m.box("leather", (x, 0.087, 0), (0.035, 0.178, 0.366), 0.004, 1, 0x5A3420, "-y")
        m.tube("leather", [(-0.07, 0.10, -0.18), (-0.05, 0.12, -0.212), (0.05, 0.12, -0.212), (0.07, 0.10, -0.18)], 0.009, 6, (0, 1, 0), 0x5A3420)
    with m.at((5.50, y + 0.1715 + 0.0035, 3.67), yaw=-0.09):
        m.box("linen", (0, 0.065, 0), (0.46, 0.13, 0.30), 0.016, 0, 0x4F7F8A, "-y")
        for s in (-1, 1):
            m.box("leather", (s * 0.207, 0.066, 0), (0.05, 0.134, 0.306), 0.006, 0, 0x7A4A2C, "-y")
    # The parcel: brown paper, red string, a label.
    with m.at((6.10, y, 3.62), yaw=-0.12):
        m.box("paint", (0, 0.13, 0), (0.36, 0.26, 0.30), 0.006, 0, 0xC79A62, "-y")
        m.box("linen", (0, 0.1315, 0), (0.014, 0.266, 0.306), 0, 1, RED, "-y")
        m.box("linen", (0, 0.1312, 0), (0.366, 0.265, 0.014), 0, 0, RED, "-y")
        with m.at((0.09, 0.17, -0.1505), yaw=PI):
            L.envelope(m, 0.12, 0.08, WHITE, RED, flap=False)
    # A hat box.
    with m.at((6.55, y, 3.64)):
        m.lathe("linen", (0, 0, 0), [(0, 0.19), (0.17, 0.19)], 22, 1, 0xE7B7B0)
        m.lathe("linen", (0, 0, 0), [(0.165, 0.198), (0.215, 0.198), (0.22, 0.19), (0.22, 0)], 22, 1, 0x3F7F7C, 40)


def ship(m):
    """The model ship on the bookcase, bow to the west."""
    n, k = (6, 3) if m.low else (14, 5)
    t, a = np.meshgrid(np.linspace(0, 1, n + 1), np.linspace(0, PI, k * 2 + 1))
    half = 0.075 * np.sin(np.clip(t * 1.15 + 0.12, 0, 1) * PI) ** 0.6 * (t < 0.999)
    deck = 0.12 + 0.05 * (2 * t - 1) ** 2
    P = np.stack([-0.36 + 0.72 * t, deck - np.sin(a) ** 0.7 * (deck - 0.03) * (0.55 + 0.45 * np.sin(PI * np.clip(t + 0.08, 0, 1))), np.cos(a) * half], -1)
    m.grid("oak", P, np.stack([0 * a, -np.sin(a) - 0.05, np.cos(a)], -1), None, 0x8A4B2A)
    top = np.stack([P[0], P[-1]])
    m.grid("oak", top - (0, 0.012, 0), (0, 1, 0), None, 0xD5A76B)
    for x in (-0.2, 0.2):
        m.box("oak", (x, 0.03, 0), (0.03, 0.06, 0.13), 0.004, 2, 0x5A3420)
    for x, h, w in ((-0.19, 0.46, 0.20), (0.02, 0.56, 0.26), (0.20, 0.42, 0.18)):
        m.lathe("oak", (x, 0.11, 0), [(0, 0.008), (h, 0.004), (h, 0)], 6, 1, 0x7A4C28)
        for y0, y1, s in ((0.10, 0.62, 1.0), (0.66, 0.94, 0.72)):
            u, v = np.meshgrid(np.linspace(-1, 1, 3 if m.low else 7), np.linspace(0, 1, 2 if m.low else 5))
            z = u * w / 2 * s * (1 - 0.18 * v)
            Q = np.stack([x - 0.012 - 0.05 * np.sin(PI * v * 0.9 + 0.2) * (1 - 0.5 * u * u), 0.11 + h * (y0 + (y1 - y0) * v), z * 0.72], -1)
            for out in (-1, 1):
                m.grid("linen", Q + (0.0008 * out, 0, 0), (out, 0, 0), None, (0xF1E8D4, 0xF1E8D4)[out > 0])
    m.tube("oak", [(-0.33, 0.165, 0), (-0.46, 0.23, 0)], 0.006, 5, (0, 1, 0), 0x7A4C28)
    plate(m, "linen", [(-0.17, 0.60), (-0.29, 0.585), (-0.17, 0.555)], 0.001, RED)
    m.add("linen", [(-0.17, 0.60, -0.001), (-0.29, 0.585, -0.001), (-0.17, 0.555, -0.001)], [(0, 1, 2)], [(0, 0), (0.1, 0), (0, 0.05)], (0, 0, -1), RED)


def pegs(m, length, xs, tint=0x8A5630):
    m.box("oak", (0, 0, 0.012), (length, 0.085, 0.024), 0.006, 0, tint, "-z")
    for x in xs:
        m.lathe("brass", (x, 0.0, 0.024), [(0, 0.013), (0.042, 0.007), (0.05, 0.014), (0.057, 0.012), (0.06, 0)], 9, 2)


def satchel(m):
    m.tube("leather", [(-0.115, -0.33, 0.045), (-0.09, -0.12, 0.05), (0, 0.0, 0.052), (0.09, -0.12, 0.05), (0.115, -0.33, 0.045)], 0.010, 6, (0, 0, 1), 0x5A3420, flat=0.4)
    m.box("leather", (0, -0.42, 0.055), (0.28, 0.21, 0.085), 0.018, 0, 0x8A4F2A)
    m.box("leather", (0, -0.385, 0.101), (0.286, 0.145, 0.010), 0.004, 0, 0x74401F)
    for x in (-0.07, 0.07):
        m.box("brass", (x, -0.455, 0.108), (0.024, 0.03, 0.008), 0.002, 1)


def hall(low):
    """Somebody has just come in from the rain with the post."""
    m = kit.Mesh(low)
    # The coat stand in the corner.
    with m.at((0.35, 1.66, 0.40), yaw=PI * 0.27):
        with m.at((0, 0, 0.045)):
            L.coat(m, 0.36, 0.60, 0.15, BLUE, buttons=0xE8C15A, collar=NAVY, seed=2, pocket=NAVY)
        with m.at((0.05, 0.03, 0.10)):
            L.scarf(m, 0.10, 0.36, 0.46, (RED, 0xF1E6CF), 0.095, bands=10)
        with m.at((0, 0.15, 0.0), pitch=0.12, roll=0.1):
            L.hat(m, 0.15, 0.13, 0x3B4A3C, 0xC79A3A)
    # Pegs along the wall towards the living room, up to the settle: a cat on it reaches 1.52 m.
    with on_wall(m, "s", 1.33, 1.80, 0.05):
        pegs(m, 1.14, (-0.41, 0.09, 0.48))
        with m.at((-0.41, 0.0, 0.03)):
            L.coat(m, 0.44, 0.71, 0.14, 0x4C7A54, buttons=0x3A2A1C, seed=5, pocket=0x36593D)
        with m.at((0.09, 0.0, 0.03)):
            L.coat(m, 0.32, 0.50, 0.13, MUSTARD, "linen", lining=0xF1E6CF, buttons=WHITE, seed=7)
        with m.at((0.485, 0.03, 0.055)):
            L.umbrella(m, 0.80, 0x7B3B63)
    with on_wall(m, "s", 2.46, 2.12, 0.05):
        pegs(m, 0.62, (-0.17, 0.17))
        with m.at((-0.17, 0.0, 0.03)):
            L.scarf(m, 0.10, 0.52, 0.40, (TEAL, 0xF1E6CF, MUSTARD), 0.045, bands=12)
        with m.at((0.17, -0.10, 0.02), pitch=PI / 2 - 0.12):
            L.hat(m, 0.17, 0.10, 0xE2C27E, RED, key="linen")
    # By the garden door: keys on their board, and a picture over the mice's roof.
    with on_wall(m, "w", 1.33, 1.70, 0.05):
        pegs(m, 0.16, (0.0,))
        with m.at((0, 0, 0.03)):
            satchel(m)
    with on_wall(m, "w", 0.97, 1.66, 0.05):
        m.box("oak", (0, 0, 0.010), (0.36, 0.20, 0.020), 0.006, 0, 0x8A5630, "-z")
        for i, x in enumerate((-0.12, -0.04, 0.04, 0.12)):
            m.lathe("brass", (x, 0.03, 0.02), [(0, 0.006), (0.022, 0.004), (0.026, 0)], 6, 2)
            if i == 2:
                continue  # the front door's own is in use
            y = -0.02 - 0.012 * i
            m.lathe("brass", (x, y, 0.028), [(0, 0.021), (0.005, 0.021), (0.005, 0.012), (0, 0.012)], 9, 2)
            m.box("brass", (x, y - 0.055, 0.0325), (0.007, 0.075, 0.005), 0, 1)
            m.box("brass", (x + 0.010, y - 0.083, 0.0305), (0.016, 0.014, 0.005), 0, 0)
    pictures = [("w", 3.22, 1.62, 0.05, 0.62, 0.48, hills, 0x7A4C28)]
    # The family, along the south wall on both sides of the mirror.
    pictures += [("s", 4.55, 1.78, 0.05, 0.40, 0.50, sitter(0xD98A3D, NAVY, 0x9DB7A0, extra=bow), 0x7A4C28),
                 ("s", 5.02, 1.92, 0.05, 0.36, 0.28, sea, 0xC79A3A), ("s", 5.02, 1.55, 0.05, 0.30, 0.36, sitter(0xB9A79B, 0x8E2440, 0xD9C08A, "mouse"), 0x8A5630),
                 ("s", 5.46, 1.76, 0.05, 0.38, 0.48, sitter(0x6E6A72, 0x4C7A54, 0xE3C9A0, extra=spectacles), 0x7A4C28),
                 ("s", 8.98, 1.76, 0.05, 0.40, 0.50, lemon, 0x8A5630), ("s", 9.48, 1.90, 0.05, 0.40, 0.30, hills, 0xC79A3A), ("s", 9.48, 1.54, 0.05, 0.32, 0.30, sitter(0xC9BDB0, 0xE0A92E, 0x6F9480, "mouse"), 0x7A4C28)]
    # A long view of the sea over the bench, and the lemon tree by the pantry.
    pictures += [("n", 11.45, 1.68, 3.95, 1.30, 0.66, sea, 0x7A4C28), ("n", 12.42, 1.70, 3.95, 0.40, 0.50, sitter(0xE8DCCB, 0x2F6C86, 0xC98A6A, extra=bow), 0xC79A3A),
                 ("e", 0.62, 1.70, 13.95, 0.62, 0.78, lemon, 0x8A5630)]
    for side, along, y, face, w, h, scene, frame in pictures:
        with on_wall(m, side, along, y, face, 0.012):
            L.picture(m, w, h, frame, WHITE, scene)
    # Hats and the children's coats over the shoe rack, out of reach of a cat on the book there (1.5 m).
    with on_wall(m, "n", 1.18, 2.34, 4.0):
        shelf(m, 1.25, 0.21, 0x8A5630, brackets=3)
        with m.at((-0.42, 0.012, 0.115)):
            L.hat(m, 0.105, 0.13, 0x7B3B63, 0xE8C15A, key="wool")
        with m.at((-0.12, 0.012, 0.11), yaw=0.4):
            L.hat(m, 0.10, 0.10, 0xC46A42, 0xF1E6CF)
        m.box("linen", (0.36, 0.071, 0.11), (0.42, 0.14, 0.19), 0.012, 0, 0x9DB7A0, "-y")
        m.box("linen", (0.36, 0.158, 0.11), (0.434, 0.036, 0.200), 0.008, 0, 0xF1E6CF, "-y")
    with on_wall(m, "n", 1.18, 2.12, 4.0):
        for x in (-0.42, 0.0, 0.42):
            m.lathe("brass", (x, 0, 0), [(0, 0.016), (0.042, 0.007), (0.05, 0.014), (0.057, 0.012), (0.06, 0)], 9, 2)
        with m.at((-0.42, 0.0, 0.03)):
            L.coat(m, 0.36, 0.53, 0.13, 0xB5442F, collar=0x7E2A20, buttons=WHITE, seed=9)
        with m.at((0.0, 0.0, 0.055)):
            L.umbrella(m, 0.60, 0x2F6C86)
        with m.at((0.42, 0.0, 0.03)):
            L.coat(m, 0.34, 0.50, 0.13, 0x5B7FA6, "linen", lining=WHITE, collar=WHITE, seed=11)
    # The letter rack beside the front door.
    with on_wall(m, "n", 4.42, 1.45, 4.0):
        m.box("oak", (0, 0, 0.008), (0.40, 0.46, 0.016), 0.005, 1, 0x8A5630, "-z")
        for i, y in enumerate((0.06, -0.17)):
            m.box("oak", (0, y, 0.062), (0.38, 0.11, 0.012), 0.004, 0, 0xA9713F)
            m.box("oak", (0, y - 0.05, 0.036), (0.372, 0.012, 0.044), 0, 0, 0xA9713F)
            for k in range(2 if low else 4):
                with m.at((-0.11 + k * 0.072, y + 0.075 + 0.014 * (k % 2), 0.024 + 0.007 * k), roll=0.09 * (-1) ** (k + i)):
                    L.envelope(m, 0.15, 0.10, (WHITE, 0xB9CFDC, 0xF1D9A8, 0xE7B7B0)[(k + i) % 4], RED)
    wardrobe_top(m)
    with m.at((12.75, 1.9015, 0.31)):
        ship(m)
    # The post on the floor under the slot, some of it already picked up.
    for i, (x, z, turn, w, tint) in enumerate(((2.86, 3.56, 0.3, 0.24, WHITE), (3.20, 3.30, -0.5, 0.21, 0xB9CFDC), (2.92, 3.12, 1.2, 0.23, 0xF1D9A8), (3.40, 3.60, 0.9, 0.20, 0xE7B7B0), (2.58, 3.24, -0.15, 0.20, WHITE))):
        with m.at((x, 0.0015 + 0.0003 * i, z), yaw=turn, pitch=-PI / 2):
            L.envelope(m, w, w * 0.66, tint, (RED, NAVY, GREEN, NAVY, RED)[i], flap=i % 2 == 0, stripes=(RED, NAVY) if i == 1 else None)
    # Wet shoes went from the door to the coat stand.
    wet = 0x8A5426
    path = [(2.55, 3.05, -1.9), (2.22, 2.76, -2.0), (1.86, 2.62, -1.8), (1.50, 2.46, -2.1), (1.22, 2.14, -2.5), (1.02, 1.78, -2.7), (0.86, 1.42, -2.7), (0.74, 1.06, -2.8), (0.62, 0.80, -2.9)]
    for i, (x, z, turn) in enumerate(path):
        s = 0.075 * (-1) ** i
        shoe(m, x + s * math.cos(turn), z - s * math.sin(turn), turn, 0.0055, wet, 1.12)
    for i, (x, z, a, b) in enumerate(((0.56, 0.52, 0.13, 0.08), (0.80, 0.42, 0.05, 0.035), (2.48, 0.34, 0.10, 0.055))):
        on_floor(m, "paint", blob(x, z, a, b, i + 20, 14), 0.0045, 0x9A6430)
    return m


ROOMS = {"life-pantry": pantry, "life-hall": hall}

if __name__ == "__main__":
    names = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else list(ROOMS)
    for name in names:
        kit.export("life/" + name, {name: ROOMS[name]}, reach=0.16, ground=False, darkest=0.5, snap=True)
