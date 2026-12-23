"""Signs of life in the boiler room, the vault and the winter garden: these rooms were good already, so only a little.

    blender -b --factory-startup --python-exit-code 1 -P assets/blender/life_cellar.py -- [life-boiler ...]

The origin is the room's corner with the smallest x and z, on the floor. See life_ground.py.
"""
import math
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit  # noqa: E402
import life_shapes as L  # noqa: E402
from life_ground import BERRY, BLUE, CORAL, CREAM, DARK, GREEN, MINT, MOSS, MUSTARD, NAVY, RED, SAGE, TEAL, WHITE, shelf, shoe  # noqa: E402
from life_shapes import STRING, blob, on_floor, on_wall, oval, plate, rect, strip  # noqa: E402

PI, TAU = math.pi, 2 * math.pi
STEEL, COAL, SOOT = 0xC3CBD4, 0x1E1B1C, 0x3A2620
CLAY = 0xC06A3E


def peg(m, x, y, z=0.0):
    m.lathe("oak", (x, y, z), [(0, 0.010), (0.045, 0.008), (0.05, 0)], 6, 2, DARK)


# ---- the boiler room

def sock(m, tint, band, s=1, size=1.0):
    """A sock pegged by its cuff, toe to one side."""
    k = size
    path = np.array([(0, -0.005, 0), (0, -0.12, 0), (0, -0.21, 0), (s * 0.03, -0.27, 0), (s * 0.09, -0.295, 0), (s * 0.145, -0.29, 0)]) * k
    m.tube("wool", path, np.array([0.042, 0.040, 0.040, 0.046, 0.042, 0.024]) * k, 7, (0, 0, 1), tint, caps=True, flat=0.5)
    if m.low:
        return
    for y, h in ((-0.012, 0.030), (-0.10, 0.016), (-0.14, 0.016)):
        m.lathe("wool", (0, y * k, 0), [(-h * k, 0.0435 * k), (h * 0.4 * k, 0.0445 * k)], 7, 1, band, squash=(0.56, 1.0))
    m.box("oak", (0, 0.004, 0), (0.012, 0.05, 0.030), 0, 1, 0xD9B27C)


def tools(m):
    """The board over the workbench: every tool has its painted place, and one is out in use."""
    m.box("oak", (0, 0, 0.007), (1.70, 0.86, 0.014), 0.004, 0, 0x2F6E6A, "-z")
    z = 0.0156
    shade = 0x1E4B49
    # Saw.
    with m.at((-0.55, 0.20, 0)):
        blade = [(-0.24, -0.02), (0.16, -0.07), (0.16, 0.06), (-0.24, 0.03)]
        plate(m, "paint", np.array(blade) * 1.06, z, shade)
        m.box("oak", (0.20, 0.0, 0.022), (0.10, 0.13, 0.018), 0.005, 1, RED, "-z")
        plate(m, "paint", blade, 0.0195, STEEL)
    # Hammer and mallet.
    for x, head, tint in ((-0.12, STEEL, MUSTARD), (0.10, 0x9A5A34, 0xD5A76B)):
        m.box("oak", (x, 0.10, 0.024), (0.026, 0.34, 0.018), 0.004, 1, tint, "-z")
        m.box("paint" if head == STEEL else "oak", (x, 0.285, 0.026), (0.13, 0.055 if head == STEEL else 0.08, 0.024), 0.005, 0, head, "-z")
    # Spanners, from big to small; the third is missing.
    for i in range(5):
        x, h = 0.32 + i * 0.105, 0.36 - i * 0.045
        shape = [(-0.013, -h / 2), (0.013, -h / 2), (0.013, h / 2), (-0.013, h / 2)]
        for poly in (shape, oval(0, h / 2, 0.033, n=8), oval(0, -h / 2, 0.028, n=8)):
            with m.at((x, 0.16, 0)):
                if i == 2:
                    plate(m, "paint", poly, z + (0.0017 if len(poly) > 4 else 0), 0xE9DFC0)
                else:
                    plate(m, "paint", poly, z + (0.0040 if len(poly) > 4 else 0.0022), STEEL)
    # Screwdrivers along the lower edge, pliers beside them.
    for i in range(3 if m.low else 6):
        x = -0.74 + i * 0.10
        m.lathe("paint", (x, -0.13, 0.028), [(0, 0.008), (0.03, 0.015), (0.10, 0.015), (0.11, 0)], 6, 1, (RED, MUSTARD, BLUE)[i % 3])
        m.box("paint", (x, -0.21, 0.028), (0.008, 0.16, 0.008), 0, 1, STEEL)
    for s in (-1, 1):
        m.tube("paint", [(0.10 - s * 0.012, -0.10, 0.026 + s * 0.003), (0.10 + s * 0.012, -0.17, 0.026 + s * 0.003), (0.10 + s * 0.035, -0.24, 0.026 + s * 0.003), (0.10 + s * 0.022, -0.33, 0.026 + s * 0.003)], 0.010, 5, (0, 0, 1), RED)
    # A coil of rope.
    t = np.linspace(0, 3 * TAU, 12 if m.low else 40)
    m.tube("canvas", np.stack([0.52 + np.cos(t) * (0.105 + 0.0042 * t), -0.21 + np.sin(t) * (0.105 + 0.0042 * t), 0.030 + 0.012 * np.sin(t * 0.37)], -1), 0.011, 5, (0, 0, 1), 0xD8C29A)


def boiler(low):
    """Washing day at the boiler: somebody stoked it, hung up the socks and is mending something with a spanner."""
    m = L.Room(low)
    # The line of socks on the wall over the stoker's things: anywhere else a cat jumping off the boiler gets into it.
    x, y = 0.105, 2.46
    m.tube("canvas", [(x, y + d, z) for z, d in ((1.3, 0.02), (4.0, -0.03), (6.6, 0.02))], 0.004, 4, (0, 1, 0), STRING)
    for z in (1.3, 4.0, 6.6):
        m.box("oak", (0.078, y - 0.005, z), (0.056, 0.03, 0.03), 0.004, 0, DARK, "-x")
    pairs = ((CORAL, WHITE, 1.0), (MUSTARD, NAVY, 0.9), (0x4E8DB0, WHITE, 1.05), (WHITE, RED, 0.72), (0x5E8F58, MUSTARD, 1.0), (0x9A7BB0, WHITE, 0.72), (RED, WHITE, 1.05), (TEAL, MUSTARD, 0.9))
    z = 6.35
    for i, (a, b, k) in enumerate(pairs):
        for j in range(2 if i != 5 else 1):  # one is still looked for
            with m.at((x, y - 0.012, z), yaw=PI / 2 + 0.10 * math.sin(i * 2 + j)):
                sock(m, a, b, 1, k)
            z -= 0.235 * k + 0.02
        z -= 0.10
    # The board over the workbench.
    with on_wall(m, "n", 4.80, 1.83, 6.95, 0.010):
        tools(m)
    # What the stoker needs, by the wood.
    with on_wall(m, "w", 2.95, 1.72, 0.05, 0.010):
        m.box("oak", (0, 0, 0.010), (1.05, 0.08, 0.020), 0.004, 0, DARK, "-z")
        for x in (-0.38, 0.0, 0.38):
            peg(m, x, 0, 0.02)
        # Shovel.
        m.lathe("oak", (-0.38, 0, 0.045), [(-0.86, 0.014), (-0.02, 0.013), (0.0, 0)], 6, 1, 0xD5A76B)
        m.box("oak", (-0.38, 0.0, 0.045), (0.12, 0.028, 0.026), 0.004, 0, 0xD5A76B)
        m.add("paint", [(-0.47, -0.86, 0.045), (-0.29, -0.86, 0.045), (-0.275, -1.16, 0.075), (-0.38, -1.20, 0.08), (-0.485, -1.16, 0.075)], [(0, 1, 2), (0, 2, 4), (4, 2, 3)], [(0, 0), (0.18, 0), (0.2, 0.3), (0.1, 0.34), (0, 0.3)], (0, 0, 1), STEEL)
        # Bellows.
        for d, tint in ((0.022, 0x9A5A34), (0.075, 0xB5442F)):
            body = np.concatenate([oval(0, -0.36, 0.135, 0.155, 10, start=PI, sweep=PI), [(0.10, -0.16), (0.035, -0.12), (-0.035, -0.12), (-0.10, -0.16)]])
            plate(m, "oak", body[::1], d, tint)
        rim = np.concatenate([oval(0, -0.36, 0.135, 0.155, 10, start=PI, sweep=PI), [(0.10, -0.16), (0.035, -0.12), (-0.035, -0.12), (-0.10, -0.16), (-0.135, -0.36)]])
        P = np.stack([np.concatenate([rim * (1 if k != 1 else 0.93) + ((0, 0) if k != 1 else (0, -0.02)), np.full((len(rim), 1), d)], 1) for k, d in enumerate((0.012, 0.045, 0.0745))])
        m.grid("canvas", P, P - np.array([0, -0.32, 0.045]), None, 0x7A4A2C)
        m.box("oak", (0, -0.60, 0.045), (0.035, 0.17, 0.03), 0.004, 1, 0xD5A76B)
        m.box("oak", (0, -0.075, 0.045), (0.03, 0.12, 0.03), 0.004, 1, 0xD5A76B)
        # A poker with a brass knob and a pair of old gloves.
        m.lathe("paint", (0.34, 0, 0.04), [(-0.92, 0.004), (-0.90, 0.008), (-0.03, 0.008)], 5, 1, STEEL)
        m.lathe("paint", (0.34, -0.02, 0.04), [(-0.02, 0), (0, 0.02), (0.02, 0)], 7, 1, MUSTARD)
        for i, x in enumerate((0.43, 0.49)):
            m.tube("canvas", [(x, -0.02, 0.04 + 0.02 * i), (x, -0.14, 0.04 + 0.02 * i), (x + 0.01, -0.24, 0.04 + 0.02 * i), (x + 0.012, -0.29, 0.04 + 0.02 * i)], [0.036, 0.045, 0.045, 0.024], 7, (0, 0, 1), 0xC79A5C, caps=True, flat=0.4)
    # The shelf over the washing machine: soap, soda, starch. A cat on the machine reaches 1.85 m.
    with on_wall(m, "s", 6.0, 2.14, 0.0, 0.005):
        shelf(m, 1.5, 0.20, 0x8A5630, brackets=3)
        for x, w, h, a, b in ((-0.58, 0.19, 0.30, 0x4E8DB0, WHITE), (-0.36, 0.17, 0.26, CORAL, MUSTARD), (0.12, 0.20, 0.24, WHITE, TEAL)):
            m.box("paint", (x, h / 2 + 0.001, 0.10), (w, h, 0.11), 0.003, 1, a, "-y-z")
            plate(m, "paint", oval(x, h * 0.55, w * 0.36, h * 0.24, 12), 0.1566, b)
            if not low:
                plate(m, "paint", oval(x, h * 0.55, w * 0.18, h * 0.12, 8), 0.1583, a)
        for i, x in enumerate((-0.14, -0.06)):
            m.box("paint", (x, 0.026, 0.11), (0.07, 0.05, 0.10), 0.006, 2, (0xF2E3B8, 0xB9D3C2)[i])
        with m.at((0.48, 0.001, 0.105)):
            L.basket(m, 0.10, 0.15)
            for i in range(2 if low else 5):  # clothes pegs
                m.box("oak", (0.045 * math.cos(i * 1.3), 0.155, 0.045 * math.sin(i * 1.3)), (0.012, 0.075, 0.012), 0, 1, 0xD9B27C, roll=0.5 * math.sin(i * 2.2))
    # The floor: coal by the bin, soot in front of it, and black shoes.
    for i, (x, z, a, b, t) in enumerate(((2.70, 2.36, 0.40, 0.20, 0.1), (1.24, 1.06, 0.20, 0.28, 0.2))):
        on_floor(m, "paint", blob(x, z, a, b, i + 60, 18, t), 0.0045, SOOT)
        if not low:
            on_floor(m, "paint", blob(x + 0.03, z - 0.02, a * 0.55, b * 0.5, i + 64, 14, t), 0.0064, 0x2A1C18)
    if not low:
        r = np.random.default_rng(3)
        for i in range(5):  # beside the bin only: a trail looks like a clue
            t = i / 16
            on_floor(m, "paint", blob(1.35 + 1.1 * t + r.uniform(-0.03, 0.03), 1.18 + 0.95 * t + r.uniform(-0.12, 0.12), *(r.uniform(0.014, 0.030) * np.array([1, 0.75])), i, 6, r.uniform(0, 3)), 0.0084, COAL)
    for i in range(7):
        t = i / 6
        shoe(m, 3.02 + 1.25 * t + 0.05 * (-1) ** i, 2.62 + 2.9 * t ** 1.2 + 0.05 * (-1) ** i, 0.42, 0.0066 if i % 2 else 0.0083, (0x2E1F1A, 0x38251E, 0x452C22, 0x4F3226, 0x5A392A, 0x643F2D, 0x6C4430)[i], 1.08)
    # Water drips from the first sheet.
    for i, (x, z, a, b) in enumerate(((5.42, 3.30, 0.15, 0.34), (5.50, 4.02, 0.08, 0.13), (5.24, 2.72, 0.06, 0.10))):
        on_floor(m, "paint", blob(x, z, a, b, i + 70, 16), 0.0045, 0x4A3A3C)
        if not low:
            on_floor(m, "paint", blob(x + 0.02, z + 0.02, a * 0.72, b * 0.74, i + 70, 14), 0.0062, 0x6A6468)
    return m


# ---- the vault

def lantern(m):
    """A stable lantern on its chain, hanging from y = 0; its glass is only pale, it gives no light."""
    n = 4 if m.low else 7
    for i in range(n):
        y = -0.012 - 0.022 * i * (7 / n)
        m.lathe("copper", (0, y, 0), [(-0.014, 0.004), (0, 0.009 if i % 2 else 0.0065), (0.014, 0.003)], 4, 1, 0x5A4A42, start=i * PI / 4)
    m.tube("copper", [(-0.085, -0.30, 0), (-0.075, -0.21, 0), (0, -0.165, 0), (0.075, -0.21, 0), (0.085, -0.30, 0)], 0.005, 5, (0, 0, 1), 0x5A4A42)
    m.lathe("copper", (0, 0, 0), [(-0.265, 0.082), (-0.24, 0.07), (-0.215, 0.035), (-0.19, 0.03), (-0.185, 0)], 14, 1, 0xA9783C)
    m.lathe("enamel", (0, 0, 0), [(-0.405, 0.052), (-0.35, 0.070), (-0.30, 0.064), (-0.265, 0.050)], 12, 1, 0xF7DFA0)
    m.lathe("copper", (0, 0, 0), [(-0.47, 0), (-0.47, 0.082), (-0.45, 0.085), (-0.42, 0.075), (-0.405, 0.05)], 14, 1, 0xA9783C)
    for i in range(4):
        a = PI / 4 + i * PI / 2
        c, s = math.cos(a) * 0.078, math.sin(a) * 0.078
        m.tube("copper", [(c, -0.42, s), (c, -0.265, s)], 0.0035, 4, (c, 0, s), 0x5A4A42)


def ham(m, size, tint, seed):
    k = size
    m.lathe("paint", (0, 0, 0), [(-0.40 * k, 0), (-0.38 * k, 0.055 * k), (-0.30 * k, 0.095 * k), (-0.20 * k, 0.085 * k), (-0.10 * k, 0.04 * k), (-0.05 * k, 0.022 * k), (-0.02 * k, 0.026 * k), (0, 0)], 11, 1, tint, 60, squash=(0.72, 1))
    if m.low:
        return
    m.lathe("paint", (0, 0, 0), [(-0.401 * k, 0), (-0.384 * k, 0.052 * k), (-0.355 * k, 0.076 * k)], 11, 1, 0xE9C7B0, 60, squash=(0.74, 1.02))
    m.tube("canvas", [(0, -0.05 * k, 0), (0, 0.07, 0)], 0.004, 4, (0, 0, 1), STRING)


def sausages(m, n, tint):
    for i in range(n):
        for s in (-1, 1):
            y = -0.03 - 0.125 * i
            pts = [(s * 0.010, y, 0), (s * 0.045, y - 0.03, 0), (s * 0.045, y - 0.085, 0), (s * 0.010, y - 0.115, 0)]
            m.tube("paint", pts, [0.008, 0.021, 0.021, 0.008], 6, (0, 0, 1), tint, caps=True)
    m.tube("canvas", [(0, -0.03, 0), (0, 0.05, 0)], 0.004, 3, (0, 0, 1), STRING)


def demijohn(m, r, tint):
    """A round bottle in a wicker coat."""
    h = r * 2.5
    m.lathe("canvas", (0, 0, 0), [(0, r * 0.8), (h * 0.12, r), (h * 0.42, r), (h * 0.5, r * 0.94)], 12, 1, 0xBD8C52)
    m.lathe("enamel", (0, 0, 0), [(h * 0.48, r * 0.92), (h * 0.62, r * 0.72), (h * 0.74, r * 0.28), (h * 0.93, r * 0.22), (h * 0.94, r * 0.29), (h * 0.98, r * 0.29)], 12, 1, tint)
    m.lathe("oak", (0, 0, 0), [(h * 0.98, r * 0.2), (h * 1.06, r * 0.22), (h * 1.06, 0)], 7, 1, 0xB98A55)


def candle(m, h):
    m.lathe("copper", (0, 0, 0), [(0, 0.06), (0.008, 0.062), (0.012, 0.03), (0.035, 0.022), (0.035, 0)], 12, 1)
    m.lathe("enamel", (0, 0.035, 0), [(0, 0.015), (h - 0.01, 0.015), (h, 0.008), (h, 0)], 8, 1, 0xF6EBD0)


def vault(low):
    """Somebody has just drawn wine from the big cask, counted the bottles in chalk and left the lantern hanging."""
    m = L.Room(low)
    with m.at((6.60, 2.60, 4.20), yaw=0.3):
        lantern(m)
    # A pole of hams and sausages under the arches, on the way to the root cellar.
    with m.at((8.00, 2.485, 4.40)):
        m.lathe("oak", (0, 0, 0), [(-0.85, 0.018), (0.85, 0.018)], 7, 0, DARK)
        for x in (-0.72, 0.72):
            m.tube("canvas", [(x, 0, 0), (x, 0.115, 0)], 0.006, 4, (0, 0, 1), STRING)
        for i, (x, k, tint) in enumerate(((-0.56, 1.05, 0xA8563A), (-0.02, 0.95, 0xB8664A), (0.60, 1.05, 0x9A4A34))):
            with m.at((x, -0.055, 0), yaw=0.4 * i):
                ham(m, k, tint, i)
        for x, n, tint in ((-0.30, 3, 0x8E3B2C), (0.28, 3, 0xA84A30)):
            with m.at((x, -0.04, 0)):
                sausages(m, n, tint)
    # The long wall: a shelf of demijohns and bottles beside the barrels, over a cat that jumps off a crate.
    with on_wall(m, "s", 6.28, 2.22, 3.05, 0.012):
        shelf(m, 2.95, 0.20, 0xB67E42, brackets=4)
        for x, r, tint in ((-1.30, 0.100, 0x8FBF9A), (-1.06, 0.100, 0xD9A24A), (0.22, 0.102, 0x8FBF9A), (1.28, 0.100, 0x6FA7C0)):
            with m.at((x, 0.001, 0.104)):
                demijohn(m, r, tint)
        for i, x in enumerate((-0.80, -0.69, -0.58, -0.47, 0.50, 0.61, 0.72)):
            with m.at((x, 0.001, 0.10)):
                L.bottle(m, 0.33 + 0.02 * (i % 2), 0.045, (0x3F7A52, 0x7A2C3A, 0x4E8DB0)[i % 3], label=CREAM)
        for x, h in ((-0.22, 0.17), (-0.05, 0.11), (0.95, 0.15)):
            with m.at((x, 0.001, 0.10)):
                candle(m, h)
    # A narrow rack over the barrels, no deeper than what a cat beside the wall brushes.
    for y, x0, n in ((1.42, -0.95, 12), (1.92, -0.78, 10)):
        with on_wall(m, "s", 4.02, y, 3.05, 0.006):
            shelf(m, 2.1, 0.095, 0xB67E42, brackets=3)
            for i in range(n):
                if i in (4, 9):
                    continue  # drunk
                with m.at((x0 + 0.172 * i, 0.001, 0.050)):
                    L.bottle(m, 0.31 + 0.025 * (i * 5 % 3), 0.042, (0x3F7A52, 0x7A2C3A, 0x4E8DB0, 0xB8863C)[(i * 3 + n) % 4], label=CREAM)
    # Hoops for the barrels, and the slate where the bottles are counted.
    for x, y, r in ((1.55, 2.22, 0.27), (1.72, 2.20, 0.22), (2.38, 2.24, 0.25)):
        with on_wall(m, "s", x, y, 3.05, 0.014 + 0.012 * (x == 1.72)):
            t = np.arange(14 if low else 24) * TAU / (14 if low else 24)
            m.tube("copper", np.stack([np.cos(t) * r, np.sin(t) * r, 0 * t + 0.008], -1), 0.012, 4, (0, 0, 1), 0x6A5A50, closed=True, flat=0.5)
    with on_wall(m, "s", 0.68, 1.70, 3.05, 0.012):
        m.box("oak", (0, 0, 0.008), (0.66, 0.50, 0.016), 0.004, 0, 0xB67E42, "-z")
        plate(m, "paint", rect(-0.29, -0.21, 0.29, 0.21), 0.0178, 0x2E3B3A)
        for row in range(1 if low else 3):  # fives: four strokes and one across
            y = 0.12 - row * 0.12
            for g in range((3, 2, 3)[row]):
                x = -0.22 + g * 0.17
                n = 4 if (row, g) != (2, 2) else 2
                for i in range(n):
                    plate(m, "paint", rect(x + i * 0.026, y - 0.035, x + i * 0.026 + 0.007, y + 0.035), 0.0195, 0xE9EDE4)
                if n == 4:
                    plate(m, "paint", [(x - 0.014, y - 0.026), (x - 0.010, y - 0.033), (x + 0.100, y + 0.026), (x + 0.096, y + 0.033)], 0.0212, 0xE9EDE4)
    # The passage: braids by the mouse hole, and what a child drew in chalk at the height of a mouse.
    for z, tints, h in ((0.62, (0xC98A4A, 0xB56B3C, 0x8E3B5A), 0.72), (2.18, (0xF3EADA, 0xE6D8C4), 0.62), (2.46, (0xC98A4A, 0x8E3B5A, 0xD6A263), 0.74)):
        with on_wall(m, "e", z, 1.95, 7.95, 0.05):
            m.tube("canvas", [(0, 0.02, 0), (0, 0.06, -0.035)], 0.005, 3, (0, 0, 1), STRING)
            L.braid(m, h, 0.033, tints, int(z * 10), 10)
    with on_wall(m, "s", 7.10, 0.40, 0.05, 0.0165):
        chalk(m)
    # The tap leaks: a stain down the head of the cask and its cradle, wine on the floor, and rings where the bucket stood.
    wine, dark, old = 0x86253C, 0x4A1526, 0x8E8078
    with m.at((4.4795, 0, 5.0), yaw=PI / 2):
        plate(m, "canvas", [(-0.030, 0.745), (0.028, 0.745), (0.040, 0.63), (0.022, 0.525), (-0.018, 0.515), (-0.044, 0.60)][::-1], 0.0, dark)
    with m.at((4.5275, 0, 5.0), yaw=PI / 2):
        plate(m, "canvas", [(-0.050, 0.489), (0.045, 0.489), (0.026, 0.43), (-0.022, 0.428)][::-1], 0.0, dark)
    on_floor(m, "canvas", blob(4.80, 5.02, 0.29, 0.21, 80, 18, 0.3), 0.0045, dark)
    on_floor(m, "canvas", blob(4.81, 5.03, 0.23, 0.155, 81, 16, 0.3), 0.0064, wine)
    if not low:
        for r0, r1, x, z, sweep, tint in ((0.158, 0.134, 5.16, 4.58, 0.86, wine), (0.158, 0.138, 5.30, 5.12, 0.94, old)):
            t = np.linspace(0.6, 0.6 + TAU * sweep, 26)
            ring = [np.stack([x + np.cos(t) * q, np.full(26, 0.0088), z + np.sin(t) * q], -1) for q in (r0, r1)]
            m.grid("paint", np.stack(ring), (0, 1, 0), None, tint, (0, 1, 0))
    # On the lowest shelf by the door: the sacking that wiped it up, folded flat, and rings of jars that were taken.
    sack, seam, y = 0xD2BD8E, 0xA88F60, 0.4595
    for z0, z1, h, tint in ((1.06, 1.66, 0.0, seam), (1.08, 1.64, 0.0025, sack), (1.10, 1.36, 0.0050, seam), (1.10, 1.35, 0.0075, 0xDCC99C)):
        on_floor(m, "canvas", [(5.17, z0), (5.5065, z0), (5.5065, z1), (5.17, z1)], y + h, tint)
    with m.at((5.5065, 0, 1.36), yaw=PI / 2):  # its hem over the edge
        plate(m, "canvas", rect(-0.28, 0.420, 0.28, y + 0.0025), 0.0, sack)
    on_floor(m, "canvas", blob(5.36, 1.50, 0.105, 0.085, 82, 14), y + 0.0045, wine)
    if not low:
        for z in (1.92, 2.13):
            t = np.linspace(0, TAU, 19)
            ring = [np.stack([5.32 + np.cos(t) * q, np.full(19, y + 0.001), z + np.sin(t) * q], -1) for q in (0.085, 0.072)]
            m.grid("canvas", np.stack(ring), (0, 1, 0), None, old, (0, 1, 0))
    return m


def chalk(m):
    """A cat after a mouse, in chalk lines on the stone."""
    if m.low:
        return
    pale, pink, sky = 0xDDE3E6, 0xE7A7A0, 0x9CC7D6

    def line(points, tint, w=0.0055, closed=False, z=0.0):
        p = np.asarray(points, float)
        d = (np.roll(p, -1, 0) - np.roll(p, 1, 0)) if closed else np.gradient(p, axis=0)
        n = np.stack([-d[:, 1], d[:, 0]], -1) / np.hypot(*d.T)[:, None] * w
        k = np.arange(len(p) + closed) % len(p)
        P = np.stack([np.concatenate([q[k], np.full((len(k), 1), z)], 1) for q in (p - n, p + n)], 1)
        m.grid("paint", P, (0, 0, 1), None, tint, (0, 0, 1))

    line(oval(-0.18, 0.02, 0.17, 0.095, 18), pale, closed=True)  # the body of the cat
    line(oval(0.075, 0.105, 0.072, 0.066, 14), pale, closed=True, z=0.0017)
    for s in (-1, 1):
        line([(0.075 + s * 0.062, 0.150), (0.075 + s * 0.058, 0.215), (0.075 + s * 0.018, 0.181)], pale, z=0.0034)
        plate(m, "paint", oval(0.075 + s * 0.026, 0.115, 0.008, n=6), 0.0, sky)
    for x in (-0.28, -0.20, -0.12, -0.05):
        line([(x, -0.075 + 0.012 * (x < -0.25)), (x + 0.03, -0.17)], pale, z=0.0017)
    line([(-0.355, 0.05), (-0.42, 0.12), (-0.42, 0.20), (-0.37, 0.23)], pale, z=0.0017)
    line(oval(0.42, -0.085, 0.082, 0.052, 14), pink, closed=True)  # the mouse
    line(oval(0.505, -0.015, 0.034, 0.034, 10), pink, closed=True, z=0.0017)
    line([(0.336, -0.09), (0.28, -0.075), (0.25, -0.105), (0.21, -0.09)], pink, 0.004, z=0.0017)
    line([(-0.45, -0.19), (0.0, -0.183), (0.55, -0.19)], sky)


# ---- the winter garden

def fern(m, r, h, tints, flowers=None, seed=1, n=26):
    """A basket on three cords with a plant hanging over its rim; y = 0 is the rim."""
    rng = np.random.default_rng(seed)
    m.lathe("canvas", (0, 0, 0), [(-h * 0.62, 0), (-h * 0.60, r * 0.45), (-h * 0.35, r * 0.85), (0, r), (0.012, r * 0.98), (-0.02, 0)], 13, 1, 0xA9763E)
    k = 9 if m.low else n
    for i in range(k):
        a = i * 2.4 + rng.uniform(-0.2, 0.2)
        out, up = (1.0, 0.5) if i % 3 else (0.45, 1.2)
        c, s = math.cos(a), math.sin(a)
        size = r * rng.uniform(0.95, 1.35) * (1.25 if m.low else 1)
        first = np.array([c * r * 0.45, -0.01, s * r * 0.45])
        way = np.array([c * out, up, s * out])
        L.leaves(m, "paint", first, way, size, tints[i % len(tints)], np.array([c * 0.6, 0.8, s * 0.6]), 0.4, 0.5)
        if i % 3 and not m.low:
            tip = first + way / np.linalg.norm(way) * size * 0.94
            L.leaves(m, "paint", tip, np.array([c * 0.5, -1, s * 0.5]), size * 0.85, tints[(i + 1) % len(tints)], np.array([c, 0.4, s]), 0.4, 0.45)
        if flowers is not None and i % 4 == 0 and not m.low:
            at = first + way / np.linalg.norm(way) * size * 0.8 + (0, 0.03, 0)
            m.lathe("paint", at, [(-0.02, 0), (0.0, 0.032), (0.014, 0.030), (0.004, 0)], 7, 1, flowers)


def hanging(m, x, z, top, rim, r, *plant, **more):
    with m.at((x, rim, z)):
        for i in range(3):
            a = i * TAU / 3 + 0.4
            m.tube("canvas", [(math.cos(a) * r * 0.97, 0.0, math.sin(a) * r * 0.97), (0, min(0.42, (top - rim) * 0.8), 0)], 0.004, 3, (0, 0, 1) if abs(math.cos(a)) > 0.5 else (1, 0, 0), STRING)
        m.tube("canvas", [(0, min(0.42, (top - rim) * 0.8) - 0.01, 0), (0, top - rim, 0)], 0.005, 4, (0, 0, 1), STRING)
        fern(m, r, *plant, **more)


def watering_can(m):
    """Hung up by its handle, the rose down to the right."""
    tint, dark = 0x3F7FA0, 0x2C5F7C
    m.lathe("enamel", (0, -0.34, 0.10), [(0, 0.092), (0.17, 0.082), (0.18, 0.086), (0.18, 0.074), (0.15, 0.070), (0.15, 0)], 14, 1, tint, squash=(0.6, 1))
    m.tube("enamel", [(-0.075, -0.19, 0.10), (-0.06, -0.05, 0.10), (0, -0.0, 0.10), (0.06, -0.05, 0.10), (0.075, -0.19, 0.10)], 0.009, 6, (0, 0, 1), dark)
    m.tube("enamel", [(0.075, -0.30, 0.10), (0.16, -0.24, 0.10), (0.27, -0.13, 0.10)], [0.022, 0.014, 0.012], 7, (0, 0, 1), tint)
    with m.at((0.27, -0.13, 0.10), roll=-0.75):
        m.lathe("copper", (0, 0, 0), [(-0.01, 0.012), (0.04, 0.040), (0.05, 0.040), (0.054, 0)], 11, 1)


def garden(low):
    """The gardener has watered, potted and hung up the can; soil and wet spots are still on the tiles."""
    m = L.Room(low)
    fresh = (GREEN, 0x5C9A4C, SAGE, 0x4C8A44)
    # Baskets and paper lanterns high under the glass at the end without a balcony, over every jump.
    hanging(m, 1.35, 1.10, 5.40, 3.42, 0.26, 0.42, fresh, 0xE2607A, seed=11, n=32)
    hanging(m, 2.35, 0.75, 5.40, 3.85, 0.22, 0.38, (0x6FA85A, SAGE, 0x8FBF6A), 0xF2B84A, seed=5, n=26)
    hanging(m, 3.35, 1.15, 5.40, 3.50, 0.24, 0.40, (0x6FA85A, GREEN, 0x8FBF6A), 0xF6F1E4, seed=14, n=32)
    # The gardener's rail on the white wall between the mouse hole and the rain barrel.
    with on_wall(m, "e", 5.55, 1.72, 4.45, 0.010):
        m.box("oak", (0, 0, 0.011), (1.20, 0.08, 0.022), 0.005, 0, 0x8A5630, "-z")
        for x in (-0.46, -0.16, 0.0, 0.16, 0.44):
            peg(m, x, 0, 0.022)
        with m.at((-0.44, 0.005, -0.048)):
            watering_can(m)
        for x, kind in ((0.0, 0), (0.16, 1)):  # a trowel and a small fork
            with m.at((x, 0, 0.04)):
                m.lathe("oak", (0, 0, 0), [(-0.15, 0.011), (-0.10, 0.015), (-0.01, 0.012), (0, 0)], 7, 1, (CORAL, MUSTARD)[kind])
                m.box("copper", (0, -0.18, 0), (0.010, 0.07, 0.008), 0, 1, 0x8D7A6C)
                if kind == 0:
                    plate(m, "copper", [(-0.032, -0.21), (-0.030, -0.29), (0, -0.345), (0.030, -0.29), (0.032, -0.21)][::-1], 0.002, 0xB9A79B)
                else:
                    for s in (-1, 0, 1):
                        m.box("copper", (s * 0.024, -0.265, 0), (0.008, 0.11, 0.007), 0, 1, 0xB9A79B)
                    m.box("copper", (0, -0.212, 0), (0.058, 0.010, 0.0085), 0, 0, 0xB9A79B)
        with m.at((0.44, 0.01, 0.026), pitch=PI / 2 - 0.04):
            L.hat(m, 0.19, 0.07, 0xE2C27E, None, key="canvas")
    # Seeds in a rack over it.
    with on_wall(m, "e", 5.55, 2.16, 4.45, 0.010):
        for row, y in enumerate((0.0, 0.24)):
            m.box("oak", (0, y - 0.085, 0.030), (1.10, 0.014, 0.05), 0, 0, 0xB67E42)
            for i in range(4 if low else 8):
                x = (-0.47 + 0.134 * i) if not low else (-0.4 + 0.27 * i)
                with m.at((x, y, 0.018), roll=0.05 * math.sin(i * 2.3 + row)):
                    tint = (0xF6F1E4, 0xF2D06A, 0xB9D3C2, 0xE7B7B0)[(i + row) % 4]
                    m.box("paint", (0, 0, 0.003), (0.10, 0.145, 0.006), 0, 1, tint, "-z")
                    if not low:
                        flower = (0xE2607A, CORAL, 0x7A66A8, MUSTARD, RED)[(i * 2 + row) % 5]
                        plate(m, "paint", rect(-0.003, -0.05, 0.003, 0.02), 0.0077, GREEN)
                        for k in range(5):
                            a = k * TAU / 5
                            plate(m, "paint", oval(0.021 * math.cos(a), 0.022 + 0.021 * math.sin(a), 0.0095, n=5), 0.0094, flower)
    # The shelf over the potting table, no deeper than what a cat beside a wall brushes.
    with on_wall(m, "n", 2.90, 2.33, 10.0, 0.012):
        shelf(m, 1.5, 0.10, 0xB67E42, brackets=3)
        for x, n in ((-0.60, 4), (-0.38, 3), (0.60, 5)):  # nests of empty pots, lying down
            for i in range(n):
                with m.at((x + 0.030 * i - 0.05, 0.049, 0.052)):
                    m.lathe("paint", (0, 0, 0), [(0, 0.032), (0.056, 0.042), (0.056, 0.048), (0.076, 0.048), (0.076, 0.039), (0.02, 0.029)], 11, 0, (CLAY, 0xCB7A4C, 0xB25F36)[i % 3])
        m.box("oak", (0.12, 0.05, 0.052), (0.42, 0.10, 0.09), 0.004, 0, 0xD5A76B, "-y")
        m.box("paint", (0.12, 0.094, 0.052), (0.38, 0.018, 0.07), 0, 0, 0x4A3222, "-y")
        for i in range(5 if low else 12):  # seedlings
            x, z = 0.12 - 0.16 + 0.064 * (i % 6), 0.038 + 0.026 * (i // 6)
            L.leaves(m, "paint", np.array([x, 0.10, z]), np.array([0.4 * math.sin(i), 1, 0.0]), 0.07, (0x6FA85A, 0x8FBF6A)[i % 2], None, 0.3, 0.7)
    m.tube("canvas", [(0.05, 5.30, 1.62), (1.1, 5.23, 1.62), (2.25, 5.21, 1.62), (3.4, 5.23, 1.62), (4.44, 5.30, 1.62)], 0.004, 4, (0, 1, 0), STRING)
    for i, tint in enumerate((CORAL, 0xF2D06A, MINT, 0xF6F1E4, 0x9CC7D6, 0xF2D06A, CORAL)):
        t = (i + 0.7) / 7.4
        x, y = 0.05 + 4.39 * t, 5.30 - 0.09 * math.sin(PI * t)
        m.lathe("paint", (x, y, 1.62), [(-0.245, 0.035), (-0.21, 0.085), (-0.14, 0.115), (-0.07, 0.085), (-0.03, 0.035), (-0.005, 0.0)], 13, 1, tint, 60)
    # The gardener's apron by the balcony door.
    with on_wall(m, "e", 8.42, 2.88 + 1.92, 4.45):
        peg(m, 0, 0)
        for (y0, y1, w0, w1) in ((-0.10, -0.32, 0.20, 0.25), (-0.32, -0.80, 0.44, 0.52)):
            x = np.linspace(-0.5, 0.5, 3 if low else 7)
            P = np.array([np.stack([x * (w0 + (w1 - w0) * t), np.full(len(x), y0 + (y1 - y0) * t), 0.045 + 0.010 * t * np.sin(x * 19) - 0.05 * np.abs(x) ** 2], -1) for t in ((0, 1) if low else (0, 0.5, 1))])
            m.grid("canvas", P, (0, 0, 1), None, 0x6F9A6A)
        m.tube("canvas", [(-0.09, -0.11, 0.035), (-0.03, 0.0, 0.042), (0.03, 0.0, 0.042), (0.09, -0.11, 0.035)], 0.006, 5, (0, 0, 1), 0x4C6F48)
        m.box("canvas", (0, -0.55, 0.0615), (0.26, 0.14, 0.008), 0.002, 0, 0x4C6F48, "-z")
    # On the tiles: soil by the first bed, the ring of a pot, and shoes.
    soil = 0x5A3E28
    for i, (x, z, a, b, t) in enumerate(((2.52, 4.22, 0.27, 0.15, 0.4), (2.20, 4.05, 0.10, 0.06, 0.1), (2.88, 4.36, 0.09, 0.05, 0.8))):
        on_floor(m, "paint", blob(x, z, a, b, i + 90, 16, t), 0.0045 + 0.0017 * (i > 0), soil)
    if not low:
        r = np.random.default_rng(6)
        for i in range(4):
            a = i * TAU / 4 + 0.5
            on_floor(m, "paint", blob(2.52 + 0.42 * math.cos(a) * r.uniform(0.9, 1.3), 4.24 + 0.27 * math.sin(a) * r.uniform(0.95, 1.3), 0.034, 0.022, i, 7, a), 0.0084, soil)
        t = np.linspace(0.4, TAU * 0.93, 26)
        ring = [np.stack([3.02 + np.cos(t) * q, np.full(26, 0.0045), 4.72 + np.sin(t) * q], -1) for q in (0.115, 0.098)]
        m.grid("paint", np.stack(ring), (0, 1, 0), None, 0x8A5A3C, (0, 1, 0))
        for i in range(6):
            shoe(m, 2.62 + 0.24 * i + 0.05 * (-1) ** i, 4.62 + 0.42 * i, 0.50, 0.0064, (0x6A4A30, 0x74553A, 0x7E6246, 0x887054, 0x8E7A60, 0x93836A)[i], 1.0)
    return m


ROOMS = {"life-boiler": boiler, "life-vault": vault, "life-garden": garden}

if __name__ == "__main__":
    names = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else list(ROOMS)
    for name in names:
        kit.export("life/" + name, {name: ROOMS[name]}, reach=0.16, ground=False, darkest=0.5, snap=True)
