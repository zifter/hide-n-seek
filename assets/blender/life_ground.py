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
from life_shapes import STRING, blob, on_floor, on_wall, oval, plate, rect, strip  # noqa: E402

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
    m = L.Room(low)
    caps = (RED, WHITE, BLUE)
    jams = lambda n, tint, h=0.12: [("jam", 0.066, tint, caps[i % 3] if tint != BERRY else (WHITE, BLUE)[i % 2], h * 1.3) for i in range(n)]
    bottles = lambda n, tints, h: [("bottle", 0.057, tints[i % len(tints)], h * 1.22 + 0.03 * (i % 2), CREAM) for i in range(n)]
    gap = [("none", 0.05)]
    apples, eggs, onions = (0x9DB64A, 0xC4483A, 0xB7C25A), (0xF1E3CB, 0xE4C9A2, 0xF6EFE0), (0xC98A4A, 0x8E3B5A, 0xD6A263)
    # East wall, over the stairs: two long shelves.
    with on_wall(m, "e", 5.95, 1.32, 4.0):
        shelf(m, 5.5, 0.115, brackets=6)
        with m.close_to("e", 4.0):
            goods(m, jams(4, BERRY) + gap + [("sack", 0.17, 0xD9CBA8, 0.42, BLUE)] + gap + bottles(4, (GLASS_GREEN, GLASS_BLUE), 0.30) + gap + [("basket", 0.105, apples)]
                  + gap + [("crock", 0.108, WHITE, BLUE, 0.32), ("crock", 0.098, WHITE, BLUE, 0.25)] + gap + jams(3, PLUM) + gap + [("sack", 0.16, 0xCBB98E, 0.38, RED), ("sack", 0.15, 0xE0D4B6, 0.34, GREEN)]
                  + gap + bottles(4, (GLASS_BLUE, WHITE, GLASS_GREEN), 0.28) + gap + [("basket", 0.105, eggs)] + gap + jams(3, 0xC4472E) + gap + [("crock", 0.106, TEAL, WHITE, 0.30)], -2.72, 0.004, 3)
    with on_wall(m, "e", 5.95, 1.88, 4.0):
        shelf(m, 5.5, 0.115, brackets=6)
        with m.close_to("e", 4.0):
            goods(m, [("crock", 0.108, BLUE, WHITE, 0.33), ("crock", 0.10, WHITE, BLUE, 0.27)] + gap + bottles(4, (GLASS_BLUE, GLASS_GREEN, 0x6C4A7E), 0.32) + gap + [("basket", 0.105, onions)] + gap + jams(4, 0x55803F, 0.13)
                  + gap + [("sack", 0.17, 0xE0D4B6, 0.40, TEAL)] + gap + jams(3, BERRY) + gap + [("crock", 0.106, TEAL, WHITE, 0.31), ("crock", 0.095, WHITE, TEAL, 0.24)] + gap + [("basket", 0.105, apples)]
                  + gap + bottles(4, (GLASS_GREEN, WHITE), 0.3) + gap + jams(3, 0x7E3A66, 0.13), -2.72, 0.004, 8)
    # Tea towels dry on a line under them, down the stairs' side.
    with on_wall(m, "e", 5.9, 1.0, 4.0, 0.012):
        m.tube("canvas", [(-2.75, 0.0, 0.02), (-0.9, -0.02, 0.02), (0.9, -0.015, 0.02), (2.75, 0.0, 0.02)], 0.004, 3, (0, 0, 1), STRING)
        for x, w, h, a, b in ((-2.3, 0.44, 0.50, WHITE, BLUE), (-1.55, 0.40, 0.42, 0x7FA7A4, WHITE), (-0.75, 0.46, 0.52, WHITE, RED), (0.1, 0.40, 0.44, BLUE, WHITE), (0.95, 0.46, 0.50, WHITE, GREEN), (1.85, 0.42, 0.44, 0xA9BFD0, NAVY)):
            with m.at((x, -0.008, 0.02)):
                towel(m, w, h, a, b)
    # West wall: the blue and white crockery, with the copper under it.
    with on_wall(m, "w", 2.42, 1.86, 0.05):
        shelf(m, 3.1, 0.115, 0xAD763C, brackets=4)
        for i, x in enumerate(np.linspace(-1.36, 1.36, 7)):
            r = (0.155, 0.125)[i % 2]
            with m.at((x, 0.0005, 0.028), pitch=-0.09):
                L.dish(m, r, *((WHITE, 0xDCE7EE, BLUE), (BLUE, WHITE, NAVY), (WHITE, WHITE, RED))[i % 3])
        # A rail for the pans.
        m.tube("copper", [(-1.42, -0.17, 0.08), (0, -0.17, 0.08), (1.42, -0.17, 0.08)], 0.007, 6, (0, 0, 1), None, caps=False)
        for x, r, d, key, tint, long in ((-1.2, 0.15, 0.07, "copper", None, 0.17), (-0.82, 0.12, 0.06, "enamel", BLUE, 0.16), (-0.48, 0.10, 0.05, "copper", None, 0.15), (0.38, 0.17, 0.07, "copper", None, 0.13), (0.82, 0.12, 0.055, "enamel", WHITE, 0.17), (1.17, 0.14, 0.07, "copper", None, 0.16)):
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
    with m.close_to("s", 0.0, 0.55):
        with on_wall(m, "s", 3.69, 2.04, 0.0, 0.012):
            scales(m)
    with m.close_to("s", 0.0, 0.6):
        for x, h, tints, tips in ((2.30, 0.36, (SAGE, 0x8FA870), 0x7A66A8), (2.75, 0.36, (SAGE, 0x8FA870), 0x7A66A8), (3.15, 0.36, (GREEN, MOSS), None)):
            with on_wall(m, "s", x, 2.37, 0.0, 0.055):
                L.bunch(m, h, 0.065, tints, tips, int(x * 10), 14)
    # East wall by the safe: the jelly bag still drips, the big jam pans are washed.
    with m.close_to("e", 4.0, 0.55):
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
        shelf(m, 1.5, 0.115, brackets=3)
        with m.close_to("n", 10.0):
            for x, r, h, load in ((-0.55, 0.10, 0.16, eggs), (-0.28, 0.095, 0.14, None), (0.05, 0.10, 0.17, apples), (0.52, 0.10, 0.15, onions)):
                with m.at((x, 0.001, 0.004)):
                    L.basket(m, r, h, 0xA9763E if load is None else 0xC79A5C, load is None)
                    if load is not None:
                        L.heap(m, h * 0.9, r * 0.62, 0.038, load, 6, int(r * 1000) + int(h * 100))
            with m.at((0.29, 0.001, 0.004)):
                L.bottle(m, 0.34, 0.04, GLASS_GREEN, label=CREAM)
    for x, tints, h in ((3.38, (0xC98A4A, 0xB56B3C, 0x8E3B5A), 0.78), (3.66, (0xF3EADA, 0xE6D8C4), 0.66)):
        with on_wall(m, "n", x, 2.12, 10.0, 0.052):
            L.braid(m, h, 0.034, tints, int(x * 10), 8)
    # From the joists, over everybody's head.
    joist = lambda i: 10 * i / 9
    herbs = ((GREEN, MOSS, 0x4C7D45), (SAGE, 0x93AB74), (0x4F7F6B, 0x6B9680))
    for n, (i, x, kind) in enumerate(((1, 0.95, 0), (1, 2.45, 1), (2, 0.68, "o"), (2, 1.05, 2), (2, 2.3, 0), (3, 0.9, 1), (3, 2.5, "g"), (4, 2.3, 2), (5, 0.95, 0), (5, 2.35, 1), (6, 1.0, 0), (6, 2.20, "o"),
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
    """Flour has run out of a sack, and somebody stepped into it."""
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
    for i in range(2):  # one step out of it
        shoe(m, 2.16 + (0.09 if i % 2 else -0.09), 1.30 + 0.37 * i, 0.06 * (-1) ** i, 0.0045, (white, 0xE6C9A6)[i], 1.05)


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
    m = L.Room(low, "wool")
    # The coat stand in the corner.
    with m.at((0.35, 1.66, 0.40), yaw=PI * 0.27):
        with m.at((0, 0, 0.045)):
            L.coat(m, 0.36, 0.60, 0.15, BLUE, buttons=0xE8C15A, collar=NAVY, seed=2, pocket=NAVY)
        with m.at((0.05, 0.03, 0.10)):
            L.scarf(m, 0.10, 0.36, 0.46, (RED, 0xF1E6CF), 0.095, bands=10)
        with m.at((0, 0.15, 0.0), pitch=0.12, roll=0.1):
            L.hat(m, 0.15, 0.13, 0x3B4A3C, 0xC79A3A)
    # Pegs along the wall towards the living room, up to the settle: a cat on it reaches 1.52 m.
    with m.close_to("s", 0.05, 0.64):
        with on_wall(m, "s", 1.33, 1.80, 0.05):
            pegs(m, 1.14, (-0.41, 0.09, 0.48))
            with m.at((-0.41, 0.0, 0.03)):
                L.coat(m, 0.44, 0.71, 0.14, 0x4C7A54, buttons=0x3A2A1C, seed=5, pocket=0x36593D)
            with m.at((0.09, 0.0, 0.03)):
                L.coat(m, 0.32, 0.50, 0.13, MUSTARD, "linen", lining=0xF1E6CF, buttons=WHITE, seed=7)
            with m.at((0.485, 0.03, 0.055)):
                L.umbrella(m, 0.80, 0x7B3B63)
    with m.close_to("s", 0.05, 0.9):
        with on_wall(m, "s", 2.46, 2.12, 0.05):
            pegs(m, 0.62, (-0.17, 0.17))
            with m.at((-0.17, 0.0, 0.03)):
                L.scarf(m, 0.10, 0.52, 0.40, (TEAL, 0xF1E6CF, MUSTARD), 0.045, bands=12)
            with m.at((0.17, -0.10, 0.02), pitch=PI / 2 - 0.12):
                L.hat(m, 0.17, 0.10, 0xE2C27E, RED, key="linen")
    # By the garden door: keys on their board, and a picture over the mice's roof.
    with m.close_to("w", 0.05, 0.8):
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
    with m.close_to("n", 4.0, 0.74):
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


# ---- the living room

CORAL, MINT, LILAC, INK = 0xD9614A, 0x7FB59A, 0x9A7BB0, 0x3A3F55


def embroidery(m, r=0.44):
    """A big hoop with a cat asleep under the moon; the right half is still only drawn."""
    m.lathe("oak", (0, 0, 0), [(0, r + 0.022), (0.026, r + 0.022), (0.032, r + 0.012), (0.026, r), (0.012, r)], 34, 2, 0xD5A76B, 40)
    m.lathe("linen", (0, 0, 0), [(0.012, r), (0.012, 0)], 34, 2, 0xF3EBDA)
    m.box("brass", (0, r + 0.045, 0.014), (0.03, 0.05, 0.016), 0.003, 1)
    z = [0.013]

    def sew(poly, tint):
        z[0] += 0.0017
        plate(m, "wool", poly, z[0], tint)

    def drawn(points, closed=False):
        """A pencil line: short dashes."""
        if m.low:
            return
        q = np.asarray(points, float)
        if closed:
            q = np.concatenate([q, q[:1]])
        for a, b in zip(q, q[1:]):
            d = b - a
            n = np.array([-d[1], d[0]]) / np.hypot(*d) * 0.0022
            a2, b2 = a + d * 0.12, b - d * 0.18
            plate(m, "paint", [a2 - n, b2 - n, b2 + n, a2 + n], 0.0145, 0x7C87A0)

    arc = lambda a, b, n: oval(0, 0, r * 0.97, n=n, start=a, sweep=b - a)
    # The night, sewn from the left up to the middle.
    left = arc(PI * 0.56, PI * 1.36, 14)
    sew(left, 0x3F6FA3)
    sew(arc(PI * 1.06, PI * 1.36, 8), 0x3E6B3A)
    for x, y in ((-0.30, 0.10), (-0.17, 0.27), (-0.24, 0.20), (-0.11, 0.14), (-0.35, -0.02)):
        sew([(x, y - 0.016), (x + 0.011, y), (x, y + 0.016), (x - 0.011, y)], 0xF2D9A0)
    sew(oval(0.05, 0.22, 0.085, n=16), 0xF2D06A)
    # The cat: its body is done, its head is not.
    sew(oval(-0.06, -0.13, 0.20, 0.115, 16), 0xD98A3D)
    for x in (-0.17, -0.10, -0.03):
        sew([(x - 0.012, -0.03 + abs(x + 0.06) * -0.2), (x + 0.012, -0.03 + abs(x + 0.06) * -0.2), (x + 0.02, -0.12), (x + 0.004, -0.12)], 0xA8562A)
    drawn(oval(0.17, -0.10, 0.092, 0.080, 12), True)
    for s in (-1, 1):
        drawn([(0.17 + s * 0.08, -0.05), (0.17 + s * 0.075, 0.035), (0.17 + s * 0.02, -0.022)])
    drawn(oval(0.17, -0.31, 0.22, 0.07, 9, start=0.2, sweep=PI * 0.8))
    for x, y in ((0.30, 0.12), (0.22, 0.30), (0.34, 0.0)):
        drawn([(x, y - 0.016), (x + 0.011, y), (x, y + 0.016), (x - 0.011, y)], True)
    # The needle waits in the cloth.
    m.tube("brass", [(0.10, -0.05, 0.030), (0.15, -0.015, 0.024)], 0.0022, 4)


def throw(m, path, z0, z1, tints, n):
    """A knitted throw over a piece of furniture, no thicker than a drawing; its path has the furniture on its left."""
    L.drape(m, "wool", path, z0, z1, [(i / n, (i + 1) / n, tints[i % len(tints)]) for i in range(n)])
    if m.low:
        return
    (x, y), k = path[0], int((z1 - z0) / 0.045)
    for i in range(k):
        m.box("wool", (x - 0.001, y - 0.025, z0 + (z1 - z0) * (i + 0.5) / k), (0.004, 0.055, 0.012), 0, 1, tints[1], "+y")


def living(low):
    """An afternoon of needlework: dyed wool dries over the room, the big hoop is half done, its thread hangs down to the floor."""
    m = L.Room(low, "wool")
    # The cord across the room.
    a, b = np.array([4.62, 2.50, 5.94]), np.array([5.86, 2.50, 0.02])
    cord = lambda t: a + (b - a) * t - np.array([0, 0.07 * math.sin(PI * t), 0])
    m.tube("linen", [cord(t) for t in np.linspace(0, 1, 3 if low else 9)], 0.004, 4, (0, 1, 0), STRING)
    yaw = math.atan2(*(b - a)[[0, 2]])
    dyes = (CORAL, CORAL, MUSTARD, TEAL, 0xF1E6CF, PLUM, MINT, MUSTARD, 0x3F6FA3, CORAL, 0xF1E6CF, LILAC, TEAL, MUSTARD, 0x3F6FA3)
    for i, tint in enumerate(dyes):
        t = 0.09 + 0.82 * (i + 0.25 * math.sin(i * 2.1)) / (len(dyes) - 1)
        with m.at(cord(t), yaw=yaw + PI / 2 + 0.35 * math.sin(i * 1.7)):
            L.skein(m, tint, 0.36 + 0.03 * math.sin(i * 1.3), 0.115, i)
    # The hoop on the wall by the armchair, a rack of spools and the pattern beside it.
    with on_wall(m, "e", 2.62, 1.66, 7.95, 0.010):
        embroidery(m)
    with on_wall(m, "e", 3.46, 1.70, 7.95, 0.010):
        m.box("oak", (0, 0, 0.008), (0.42, 0.50, 0.016), 0.004, 0, 0x8A5630, "-z")
        for i in range(12):
            x, y = -0.135 + 0.09 * (i % 4), 0.15 - 0.15 * (i // 4)
            tint = (CORAL, 0x3F6FA3, MUSTARD, TEAL, PLUM, MINT, 0x3E6B3A, 0xF1E6CF, LILAC, 0xD98A3D, 0x3F6FA3, BERRY)[i]
            m.lathe("wool", (x, y, 0.045), [(-0.036, 0.024), (0.036, 0.024)], 8, 1, tint)
            if not low:
                for h in (-0.042, 0.036):
                    m.lathe("oak", (x, y, 0.045), [(h, 0), (h, 0.029), (h + 0.006, 0.029), (h + 0.006, 0)], 8, 1, 0xD5A76B)
    with on_wall(m, "e", 2.02, 1.95, 7.95, 0.012):
        with m.at(roll=0.05):
            plate(m, "paint", rect(-0.09, -0.13, 0.09, 0.13), 0.001, WHITE)
            if not low:
                for i in range(6):
                    for k in range(5):
                        if (i * 3 + k * 5) % 7 < 4:
                            plate(m, "paint", rect(-0.07 + k * 0.028, -0.10 + i * 0.034, -0.046 + k * 0.028, -0.07 + i * 0.034), 0.0027, (CORAL, 0x3F6FA3, MUSTARD)[(i + k) % 3])
                plate(m, "paint", rect(-0.035, 0.115, 0.035, 0.14), 0.0027, MUSTARD)
    # The thread: down from the needle, and its end on the floor beside the wall, no longer than a hand: a long one looks like a tail.
    m.tube("wool", [(7.905, 1.61, 2.52), (7.915, 1.0, 2.50), (7.915, 0.55, 2.47), (7.915, 0.012, 2.44)], 0.005, 4, (-1, 0, 0), 0x7CC4E8)
    t = np.linspace(0, 1, 5 if low else 12)
    x = 7.90 - 0.16 * np.sin(t * 2.2)
    z = 2.44 - 0.24 * t
    strip(m, "wool", np.stack([x, z], -1), 0.017, 0.0075, 0x7CC4E8)
    # The sofa and the coffee table: flat, for mice run there.
    throw(m, [(4.4085, 0.14), (4.4085, 0.652), (4.402, 0.6585), (4.198, 0.6585), (4.1915, 0.652), (4.1915, 0.4585), (3.50, 0.4585)], 0.36, 0.93, (MUSTARD, 0xF1E6CF, CORAL, 0xF1E6CF), 9 if low else 18)
    throw(m, [(6.4585, 0.26), (6.4585, 0.95), (6.45, 0.9585), (6.27, 0.9585)], 3.10, 3.68, (0x3F6FA3, 0xF1E6CF, MUSTARD, 0xF1E6CF), 6 if low else 13)
    with m.at((2.92, 0.4505, 1.92), yaw=0.22):
        on_floor(m, "paint", [(-0.17, -0.12), (0.17, -0.12), (0.17, 0.12), (-0.17, 0.12)], 0.002, WHITE)
        if not low:
            on_floor(m, "paint", [(-0.15, -0.10), (0.0, -0.10), (0.0, 0.10), (-0.15, 0.10)], 0.0037, 0xB9CFDC)
            on_floor(m, "paint", oval(0.085, 0.02, 0.045, n=10), 0.0037, 0xD98A3D)
            for i in range(3):
                on_floor(m, "paint", [(0.03, -0.06 - 0.016 * i), (0.14, -0.06 - 0.016 * i), (0.14, -0.054 - 0.016 * i), (0.03, -0.054 - 0.016 * i)], 0.0037, INK)
    if not low:
        with m.at((3.62, 0.4505, 1.76), yaw=-0.7):  # scissors
            for s in (-1, 1):
                on_floor(m, "brass", [(s * 0.004, -0.01), (s * 0.012 + 0.006, 0.0), (-s * 0.012, 0.10), (-s * 0.016, 0.098)], 0.0035 + 0.0017 * (s > 0), None)
                ring = oval(s * 0.022, -0.045, 0.021, 0.028, 10)
                hole = oval(s * 0.022, -0.045, 0.012, 0.018, 10)
                P = np.stack([np.stack([q[:, 0], np.full(10, 0.0055), q[:, 1]], -1)[np.arange(11) % 10] for q in (ring, hole)])
                m.grid("paint", P, (0, 1, 0), None, CORAL, (0, 1, 0))
        ring = [np.stack([3.66 + np.cos(t) * r, np.full(19, 0.4535), 2.06 + np.sin(t) * r], -1) for t in (np.linspace(0.5, TAU, 19),) for r in (0.055, 0.047)]
        m.grid("paint", np.stack(ring), (0, 1, 0), None, 0xE2B988, (0, 1, 0))  # where a cup stood
    # The family beside the garden door.
    for x, y, w, h, scene, frame in ((0.55, 1.82, 0.40, 0.50, sitter(0xD98A3D, TEAL, 0xE3C9A0, extra=spectacles), 0x7A4C28), (1.02, 1.95, 0.36, 0.28, hills, 0xC79A3A),
                                     (1.02, 1.58, 0.36, 0.36, sitter(0xC9BDB0, CORAL, 0x9DB7A0, "mouse", bow), 0x8A5630), (1.45, 1.80, 0.34, 0.44, sitter(0xF1E8DC, NAVY, 0xC98A6A), 0x7A4C28)):
        with on_wall(m, "s", x, y, 0.0, 0.012):
            L.picture(m, w, h, frame, WHITE, scene)
    # On the bookcase: the radio, and dried flowers in a tall vase.
    with m.at((7.66, 1.9012, 5.42), yaw=-PI / 2 + 0.12):
        radio(m)
    with m.at((7.64, 1.9012, 4.50)):
        m.lathe("paint", (0, 0, 0), [(0, 0.055), (0.05, 0.085), (0.13, 0.07), (0.20, 0.035), (0.24, 0.045), (0.235, 0)], 14, 1, 0x3F6FA3)
        for i in range(4 if low else 11):
            a, q = i * 2.4, 0.4 + 0.6 * (i % 3) / 2
            tip = np.array([math.cos(a) * 0.13 * q, 0.24 + 0.33 * (1.15 - 0.35 * q), math.sin(a) * 0.13 * q])
            m.tube("linen", [(0, 0.22, 0), tip], 0.0025, 3, (1, 0, 0), SAGE)
            m.lathe("wool", tip, [(-0.022, 0), (0, 0.026), (0.022, 0.018), (0.03, 0)], 6, 1, (CORAL, MUSTARD, 0xF1E6CF)[i % 3])
    m.box("linen", (7.63, 1.9012 + 0.055, 4.93), (0.27, 0.108, 0.36), 0.014, 2, LILAC, "-y")
    m.box("linen", (7.63, 1.9012 + 0.124, 4.93), (0.286, 0.034, 0.376), 0.008, 2, 0xF1E6CF, "-y")
    return m


def radio(m):
    """An old radio, its front towards +z."""
    m.box("oak", (0, 0.135, 0), (0.46, 0.27, 0.19), 0.03, 0, 0x8A4B2A, "-y")
    plate(m, "linen", rect(-0.20, 0.04, 0.03, 0.235), 0.0965, 0xD9C08A)
    if m.low:
        return
    for i in range(5):
        x = -0.17 + i * 0.043
        m.box("oak", (x, 0.1375, 0.098), (0.010, 0.195, 0.006), 0, 1, 0x5A3420, "-z")
    plate(m, "paint", rect(0.06, 0.15, 0.20, 0.235), 0.0965, 0xF2D9A0)
    plate(m, "paint", rect(0.142, 0.155, 0.147, 0.23), 0.0985, RED)
    for x in (0.09, 0.17):
        m.lathe("brass", (x, 0.085, 0.0955), [(0, 0.024), (0.018, 0.021), (0.02, 0)], 12, 2)


# ---- the kitchen

def tablecloth(m):
    """A checked runner over the table, laid for a breakfast somebody has just left."""
    y = 0.7712
    n, k = (8, 3) if m.low else (16, 6)
    xs, zs = np.linspace(10.0, 11.6, n + 1), np.linspace(2.18, 2.82, k + 1)
    for i in range(n):
        for j in range(k):
            tint = (WHITE, 0x9DB3C9, 0x5B86B5)[(i % 2) + (j % 2)]
            m.grid("paint", [[(xs[i], y, zs[j]), (xs[i + 1], y, zs[j])], [(xs[i], y, zs[j + 1]), (xs[i + 1], y, zs[j + 1])]], (0, 1, 0), None, tint, (0, 1, 0))
    for x, s in ((9.991, -1), (11.609, 1)):
        for j in range(k):
            m.grid("paint", [[(x, y, zs[j]), (x, y, zs[j + 1])], [(x, 0.722, zs[j]), (x, 0.722, zs[j + 1])]], (s, 0, 0), None, (WHITE, 0x9DB3C9, 0x5B86B5)[j % 2 + (x > 11)], (s, 0, 0))
            m.grid("paint", [[(x, y, zs[j]), (x, y, zs[j + 1])], [(x - s * 0.009, y, zs[j]), (x - s * 0.009, y, zs[j + 1])]], (0, 1, 0), None, WHITE, (0, 1, 0))
    # Two plates, a board with bread, a knife, all as flat as a drawing.
    for x, z, tint in ((10.27, 2.52, 0xE7B7B0), (11.36, 2.58, MINT)):
        on_floor(m, "enamel", oval(x, z, 0.125, n=20), y + 0.0017, tint)
        on_floor(m, "enamel", oval(x, z, 0.085, n=18), y + 0.0034, WHITE)
    with m.at((10.84, y, 2.60), yaw=0.16):
        on_floor(m, "oak", [(-0.24, -0.13), (0.24, -0.13), (0.24, 0.13), (-0.24, 0.13)], 0.0017, 0xD5A76B)
        on_floor(m, "oak", oval(0.27, 0, 0.055, 0.04, 10), 0.0012, 0xD5A76B)
        for x, turn, jam in ((-0.13, 0.2, True), (0.04, -0.3, False)):
            with m.at((x, 0, 0.0), yaw=turn):
                crust = [(-0.06, -0.075), (0.06, -0.075), (0.070, 0.0), (0.075, 0.055), (0.045, 0.082), (-0.045, 0.082), (-0.075, 0.055), (-0.070, 0.0)]
                on_floor(m, "paint", crust, 0.0036, 0x9A5F2C)
                on_floor(m, "paint", np.array(crust) * 0.86, 0.0053, 0xE8CFA0)
                if jam:
                    on_floor(m, "enamel", blob(0.0, 0.01, 0.045, 0.042, 5, 11), 0.0070, BERRY)
        if not m.low:
            for i in range(4):  # cuts of the knife
                on_floor(m, "paint", [(0.12 + i * 0.022, -0.08), (0.123 + i * 0.022, -0.08), (0.128 + i * 0.022, 0.07), (0.125 + i * 0.022, 0.07)], 0.0034, 0x9A6A3C)
            on_floor(m, "copper", [(-0.018, -0.118), (0.13, -0.126), (0.145, -0.115), (0.13, -0.108), (-0.018, -0.110)], 0.0070, 0xB9A79B)
            on_floor(m, "oak", [(-0.13, -0.122), (-0.02, -0.122), (-0.02, -0.108), (-0.13, -0.108)], 0.0070, 0x5A3420)
    if not m.low:
        r = np.random.default_rng(12)
        for i in range(16):  # crumbs, dark and flat
            on_floor(m, "paint", blob(10.62 + 0.028 * i, 2.33 + r.uniform(-0.08, 0.08), 0.007, 0.005, i, 5), y + 0.0018, 0x7A4A22)


def airer(m):
    """The clothes airer, pulled up right under the ceiling, over every head, with the kitchen's towels."""
    for x in (12.50, 12.70, 12.90):
        m.lathe("oak", (x, 2.572, 1.35), [(0, 0.011), (2.55, 0.011)], 6, 2, 0xD5A76B)
    for z in (1.50, 3.75):
        m.box("oak", (12.70, 2.576, z), (0.50, 0.036, 0.022), 0, 0, 0x8A5630)
    for x, z, w, a, b in ((12.50, 1.95, 0.42, WHITE, RED), (12.50, 2.62, 0.46, 0x5B86B5, WHITE), (12.50, 3.28, 0.40, WHITE, 0x3F7F7C), (12.70, 2.28, 0.40, MUSTARD, WHITE), (12.70, 3.02, 0.42, WHITE, BLUE), (12.90, 1.85, 0.42, 0x9DB7A0, WHITE), (12.90, 2.70, 0.44, WHITE, CORAL)):
        for s in (-1, 1):
            with m.at((x + s * 0.004, 2.583, z), yaw=s * PI / 2):
                towel(m, w, 0.42 if s < 0 else 0.34, a, b)


def drawing(m, w, h, scene, magnet, roll=0.0):
    """A child's picture held by a magnet."""
    with m.at(roll=roll):
        plate(m, "paint", rect(-w / 2, -h / 2, w / 2, h / 2), 0.0012, WHITE)
        if m.low:
            return
        z = [0.0012]

        def put(poly, tint, detail=False):
            z[0] += 0.0008 * 2
            plate(m, "paint", (np.asarray(poly, float) - 0.5) * (w * 0.88, h * 0.88), z[0], tint)
        scene(put)
        plate(m, "enamel", oval(0, h / 2 - 0.018, 0.013, n=8), 0.0094, magnet)


def house_and_sun(put):
    put(rect(0, 0, 1, 0.14), 0x7FB55A)
    put(rect(0.18, 0.12, 0.62, 0.52), CORAL)
    put([(0.10, 0.50), (0.70, 0.50), (0.40, 0.84)], 0x3F6FA3)
    put(oval(0.86, 0.84, 0.10, n=9), MUSTARD)


def mouse_drawn(put):
    put(oval(0.5, 0.36, 0.30, 0.26, 12), 0x9A9FB0)
    put(oval(0.28, 0.72, 0.16, 0.16, 10), 0x9A9FB0)
    put(oval(0.72, 0.72, 0.16, 0.16, 10), 0x9A9FB0)
    put(oval(0.5, 0.36, 0.05, 0.05, 7), CORAL)


def list_of(tints):
    def scene(put):
        for i, tint in enumerate(tints):
            y = 0.86 - i * 0.17
            put([(0.22, y - 0.03), (0.92 - 0.13 * (i % 3), y - 0.03), (0.92 - 0.13 * (i % 3), y + 0.03), (0.22, y + 0.03)], INK)
    return scene


def kitchen(low):
    """A real morning: breakfast is left half eaten, milk ran off the table, and the towel that should stop it is soaked."""
    m = L.Room(low, "enamel", ("enamel",))
    with m.at((-8, 0, 0)):  # written in the coordinates of the house
        breakfast(m, low)
    return m


def breakfast(m, low):
    airer(m)
    tablecloth(m)
    # On top of the wall cupboards: what is only taken down for feasts.
    row = ((0.28, "tureen"), (0.72, "bowls"), (1.15, "pot"), (1.62, "jug"), (2.05, "cake"), (2.52, "basket"), (2.98, "pot2"), (3.42, "jug2"), (3.76, "bowls2"))
    for z, kind in row:
        with m.at((13.80, 2.2012, z)):
            if kind == "tureen":
                L.crock(m, 0.24, 0.155, WHITE, BLUE)
            elif kind.startswith("bowls"):
                for i in range(1 if low else 3):
                    m.lathe("enamel", (0, 0.055 * i, 0), [(0, 0.07), (0.03, 0.125), (0.085, 0.15), (0.07, 0.13), (0.045, 0)], 14, 1, ((MINT, WHITE, CORAL), (0x5B86B5, WHITE, MUSTARD))[kind == "bowls2"][i])
            elif kind.startswith("pot"):
                big = 0.16 if kind == "pot" else 0.13
                m.lathe("copper", (0, 0, 0), [(0, big * 0.95), (0.18, big), (0.185, big * 1.05), (0.20, big), (0.235, big * 0.3), (0.26, big * 0.16), (0.27, 0)], 16, 1)
                m.tube("copper", [(0, 0.13, -big), (0, 0.135, -big - 0.045), (0, 0.10, -big - 0.05), (0, 0.09, -big)], 0.008, 4, (1, 0, 0), 0x5A4A42)
                m.tube("copper", [(0, 0.13, big), (0, 0.135, big + 0.045), (0, 0.10, big + 0.05), (0, 0.09, big)], 0.008, 4, (1, 0, 0), 0x5A4A42)
            elif kind.startswith("jug"):
                tint, h = ((0xF1E6CF, 0.33), (0x3F7F7C, 0.30))[kind == "jug2"]
                m.lathe("enamel", (0, 0, 0), [(0, 0.08), (h * 0.12, 0.11), (h * 0.4, 0.115), (h * 0.72, 0.065), (h * 0.95, 0.08), (h, 0.085), (h * 0.9, 0.06), (h * 0.8, 0)], 14, 1, tint)
                m.tube("enamel", [(0, h * 0.9, 0.07), (0, h * 0.86, 0.14), (0, h * 0.55, 0.155), (0, h * 0.35, 0.11)], 0.011, 5, (1, 0, 0), tint)
            elif kind == "cake":
                m.lathe("paint", (0, 0, 0), [(0, 0.155), (0.14, 0.155), (0.145, 0.162), (0.185, 0.162), (0.19, 0.15), (0.19, 0)], 18, 1, CORAL, 40)
                if not low:
                    m.lathe("paint", (0, 0, 0), [(0.05, 0.157), (0.09, 0.157)], 18, 1, WHITE)
            else:
                L.basket(m, 0.16, 0.19, 0xBD8C52, True)
    # On the fridge: bread in a basket and a bowl of apples; on its sides the family's papers.
    with m.at((8.40, 1.8012, 4.74)):
        L.basket(m, 0.17, 0.13)
        for i, (x, z, yaw) in enumerate(((-0.05, 0.0, 0.3), (0.06, 0.01, -0.2), (0.0, 0.05, 0.05))):
            with m.at((x, 0.16 + 0.025 * i, z), yaw=yaw, pitch=0.28):
                m.lathe("paint", (0, 0, 0), [(-0.20, 0), (-0.17, 0.028), (-0.05, 0.042), (0.08, 0.042), (0.18, 0.028), (0.21, 0)], 8, 2, (0xC98A45, 0xB87434, 0xD29A55)[i])
    with m.at((8.42, 1.8012, 5.12)):
        m.lathe("enamel", (0, 0, 0), [(0, 0.06), (0.03, 0.11), (0.09, 0.145), (0.095, 0.135), (0.06, 0.11), (0.06, 0)], 16, 1, WHITE)
        L.heap(m, 0.085, 0.085, 0.045, (0x9DB64A, 0xC4483A, 0xB7C25A), 6, 4)
    for x, y, w, h, scene, magnet, roll in ((8.27, 1.50, 0.20, 0.25, house_and_sun, RED, 0.05), (8.55, 1.42, 0.17, 0.22, mouse_drawn, BLUE, -0.07), (8.29, 1.14, 0.15, 0.24, list_of((1, 2, 3, 4, 5)), MUSTARD, -0.03), (8.54, 1.08, 0.21, 0.17, house_and_sun, 0x3F7F7C, 0.06)):
        with m.at((x, y, 4.4995), yaw=PI):
            drawing(m, w, h, scene, magnet, roll)
    # Towels on the oven and the cupboard.
    for z, w, h, a, b in ((2.40, 0.34, 0.36, WHITE, RED), (3.30, 0.26, 0.32, 0x9DB3C9, WHITE)):
        with m.at((13.1985, 0.74, z), yaw=-PI / 2):
            flat_towel(m, w, h, a, b)
    # The wall between the doors: the big clock, plates, and an apron.
    with on_wall(m, "w", 2.42, 1.78, 8.05, 0.012):
        m.lathe("paint", (0, 0, 0), [(0, 0.24), (0.035, 0.235), (0.045, 0.21), (0.03, 0.20)], 26, 2, CORAL, 40)
        m.lathe("paint", (0, 0, 0), [(0.03, 0.202), (0.03, 0)], 26, 2, WHITE, 40)
        for i in range(0, 12, 3 if low else 1):
            a = TAU * i / 12
            c, s = math.cos(a), math.sin(a)
            r0 = 0.155 if i % 3 else 0.14
            plate(m, "paint", [(c * r0 - s * 0.005, s * r0 + c * 0.005), (c * 0.185 - s * 0.005, s * 0.185 + c * 0.005), (c * 0.185 + s * 0.005, s * 0.185 - c * 0.005), (c * r0 + s * 0.005, s * r0 - c * 0.005)], 0.0318, INK)
        for a, r, w, z in ((PI / 2 - TAU * 7.6 / 12, 0.10, 0.009, 0.0335), (PI / 2 - TAU * 0.6, 0.15, 0.006, 0.0352)):
            c, s = math.cos(a), math.sin(a)
            plate(m, "paint", [(-c * 0.03 - s * w, -s * 0.03 + c * w), (c * r, s * r), (-c * 0.03 + s * w, -s * 0.03 - c * w)], z, INK)
    for z, y, r, kind in ((3.02, 1.86, 0.13, 0), (3.02, 1.52, 0.11, 1), (3.34, 1.70, 0.12, 2)):
        with on_wall(m, "w", z, y - r, 8.05, 0.006):
            L.dish(m, r, *((WHITE, 0xDCE7EE, BLUE), (CORAL, WHITE, RED), (MINT, WHITE, 0x3F7F7C))[kind])
    with on_wall(m, "w", 3.92, 1.80, 8.05):
        m.lathe("copper", (0, 0, 0), [(0, 0.013), (0.055, 0.009), (0.06, 0)], 5, 2)
        apron(m)
    # By the door to the hall: how the children grew.
    if not low:
        for i, (y, tint) in enumerate(((0.31, CORAL), (0.42, 0x3F6FA3), (0.50, CORAL), (0.61, 0x3F6FA3), (0.72, CORAL), (0.80, MUSTARD), (0.97, 0x3F6FA3))):
            with on_wall(m, "n", 11.24, y, 5.95, 0.0135):
                plate(m, "paint", rect(-0.075 + 0.01 * (i % 2), -0.004, 0.05, 0.004), 0.0, tint)
                plate(m, "paint", oval(0.075, 0.0, 0.014, n=7), 0.0, tint)
    # A blackboard with the week's fish, and the broom on its nail.
    with on_wall(m, "n", 13.02, 1.70, 5.95, 0.010):
        blackboard(m)
    with on_wall(m, "n", 13.62, 1.50, 5.95, 0.010):
        m.lathe("oak", (0, 0, 0.03), [(-1.12, 0.012), (0.06, 0.010), (0.07, 0)], 6, 1, 0x5B86B5)
        m.box("oak", (0, -1.14, 0.035), (0.24, 0.05, 0.05), 0.008, 0, 0x5B86B5)
        for i in range(3 if low else 9):
            x = (i / (2 if low else 8) - 0.5)
            m.add("canvas", [(x * 0.22 - 0.013, -1.16, 0.045), (x * 0.22 + 0.013, -1.16, 0.045), (x * 0.27 + 0.016, -1.34, 0.055), (x * 0.27 - 0.016, -1.34, 0.055)], [(0, 1, 2, 3)], [(0, 0), (0.03, 0), (0.03, 0.18), (0, 0.18)], (0, 0, 1), 0xD8B56A)
    # Boards hang over the counter.
    for z, w, h, tint in ((3.18, 0.20, 0.32, 0xD5A76B), (3.40, 0.15, 0.26, 0x8A5630)):
        with on_wall(m, "e", z, 1.43, 13.95, 0.010):
            m.box("oak", (0, -0.05 - h / 2, 0.009), (w, h, 0.018), 0.006, 1, tint, "-z")
            m.box("oak", (0, -0.03, 0.009), (0.045, 0.05, 0.0145), 0, 1, tint, "-z")
    spilled(m)
    # The feet of the chairs.
    if not low:
        for x, z, turn in ((9.36, 2.32, 0.10), (9.36, 2.68, 0.13), (12.24, 2.32, -0.08), (12.24, 2.68, -0.13)):
            s = -1 if x < 10 else 1
            t = np.linspace(0, 1, 6)
            strip(m, "paint", np.stack([x + s * 0.34 * t, z + turn * t * t], -1), 0.013 * (1.2 - t), 0.004, 0x5F8F86)


def spilled(m):
    """Milk ran over the edge of the table: a towel is thrown over it, wet to the hem, and the puddle lies right under it."""
    milk, rim, blue = 0xF8F3E6, 0x86B8A6, 0x3F6FA3
    x, w, top, edge, hem = 11.0, 0.40, 0.7712, 3.0, 0.52
    on_floor(m, "enamel", blob(x + 0.03, 2.885, 0.31, 0.085, 41, 16), top + 0.0017, milk)
    # On the table, over the edge, and down; the back of what hangs is seen from under the table.
    rows = [(2.79, top + 0.0036, blue), (2.84, top + 0.0036, WHITE), (2.87, top + 0.0036, blue), (edge + 0.010, top + 0.0036, blue), (edge + 0.012, 0.61, milk), (edge + 0.014, hem, None)]
    for (z0, y0, tint), (z1, y1, _) in zip(rows, rows[1:]):
        flat = y0 == y1
        for out in ((1,) if flat else (1, -1)):
            d = 0 if out > 0 else -0.004
            n = (0, 1, 0) if flat else (0, 0, out)
            m.grid("paint", [[(x - w / 2, y0, z0 + d), (x + w / 2, y0, z0 + d)], [(x - w / 2, y1, z1 + d), (x + w / 2, y1, z1 + d)]], n, None, tint, n)
        for side in () if flat else (-1, 1):
            q = x + side * w / 2
            m.grid("paint", [[(q, y0, z0 - 0.004), (q, y0, z0)], [(q, y1, z1 - 0.004), (q, y1, z1)]], (side, 0, 0), None, tint, (side, 0, 0))
    m.grid("paint", [[(x - w / 2, hem, edge + 0.010), (x + w / 2, hem, edge + 0.010)], [(x - w / 2, hem, edge + 0.014), (x + w / 2, hem, edge + 0.014)]], (0, -1, 0), None, milk, (0, -1, 0))
    with m.at((x, 0, edge + 0.0155)):  # milk has climbed higher in the middle
        plate(m, "paint", [(-0.17, 0.609), (0.18, 0.609), (0.12, 0.642), (0.03, 0.668), (-0.06, 0.660), (-0.13, 0.633)], 0.0, milk)
    for px, pz, a, b, turn, i in ((x, 3.19, 0.33, 0.165, 0.1, 1), (x + 0.36, 3.33, 0.10, 0.055, -0.5, 2)):
        on_floor(m, "paint", blob(px, pz, a + 0.016, b + 0.016, i + 40, 18, turn), 0.0037 + 0.0008 * i, rim)
        on_floor(m, "enamel", blob(px, pz, a, b, i + 40, 18, turn), 0.0054 + 0.0008 * i, milk)


def flat_towel(m, w, h, tint, stripe):
    """A towel pressed against a front: no thicker than paper."""
    for a, b, t in ((0, 0.72, tint), (0.72, 0.78, stripe), (0.78, 0.86, tint), (0.86, 0.92, stripe), (0.92, 1, tint)):
        plate(m, "paint", rect(-w / 2, -h * b, w / 2, -h * a), 0.0075, t)
    m.box("paint", (0, 0.0, 0.003), (w, 0.012, 0.0085), 0, 0, tint, "-z")


def blackboard(m):
    m.box("oak", (0, 0, 0.008), (0.56, 0.70, 0.016), 0.005, 1, 0xB67E42, "-z")
    plate(m, "paint", rect(-0.245, -0.315, 0.245, 0.315), 0.0178, 0x2E3B3A)
    if m.low:
        return
    chalk = 0xE9EDE4
    fish = oval(-0.03, 0.17, 0.12, 0.055, 14)
    plate(m, "paint", fish, 0.0195, chalk)
    plate(m, "paint", oval(-0.03, 0.17, 0.108, 0.045, 14), 0.0212, 0x2E3B3A)
    plate(m, "paint", [(0.085, 0.17), (0.16, 0.225), (0.16, 0.115)], 0.0212, chalk)
    plate(m, "paint", oval(-0.10, 0.18, 0.009, n=6), 0.0229, chalk)
    for i in range(4):
        w = (0.30, 0.22, 0.34, 0.17)[i]
        y = 0.03 - i * 0.075
        plate(m, "paint", rect(-0.13, y - 0.006, -0.13 + w, y + 0.006), 0.0195, (chalk, chalk, 0xF2D06A, chalk)[i])
        plate(m, "paint", oval(-0.18, y, 0.013, n=6), 0.0195, (CORAL, 0xF2D06A, MINT, chalk)[i])


ROOMS = {"life-pantry": pantry, "life-hall": hall, "life-living": living, "life-kitchen": kitchen}

if __name__ == "__main__":
    names = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else list(ROOMS)
    for name in names:
        kit.export("life/" + name, {name: ROOMS[name]}, reach=0.16, ground=False, darkest=0.5, snap=True)
