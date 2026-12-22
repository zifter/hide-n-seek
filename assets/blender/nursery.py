"""Furniture of the nursery: sunny yellow, toy colours, the dollhouse the mice live in.

    blender -b --factory-startup --python-exit-code 1 -P assets/blender/nursery.py -- [dollhouse ...]

Sizes and collision boxes: assets/HOUSE.md.
"""
import math
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit  # noqa: E402
from joinery import cushion, flat, leg, mould, panelled, slab  # noqa: E402

PI, TAU = math.pi, 2 * math.pi
YELLOW, CREAM, RED, BLUE, GREEN, WHITE = 0xF0BE4A, 0xF3E6C8, 0xD2553C, 0x4F8FC0, 0x6DA765, 0xF5F0E2
OAK = 0xC99C62


def dollhouse(low):
    """The landmark. Three storeys open to the front; what stands in the rooms is flat on the back wall."""
    m = kit.Mesh(low)
    # Back: a thick board, papered room by room.
    zb = -0.28
    with m.at((0, 0, -0.4), yaw=PI):
        panelled(m, "paint", 2.0, 1.36, [(-0.94, -0.5, 0.06, 1.3), (-0.46, -0.02, 0.06, 1.3), (0.02, 0.46, 0.06, 1.3), (0.5, 0.94, 0.06, 1.3)], RED, 0xDB6A50, 0.01)
    for s in (-1, 1):  # the back board's own ends beside the open ground floor
        with m.at((s * 1.0, 0, -0.34), yaw=s * PI / 2):
            flat(m, "paint", -0.06, 0.06, 0, 0.42, 0, 1, RED)
    papers = {(0, -1): (0xF6DDA0, 0xF2D189), (0, 1): (0xBFD9D2, 0xB1CFC8), (1, -1): (0xF3C9B8, 0xEFBBA8), (1, 1): (0xF3C9B8, 0xEFBBA8),
              (2, -1): (0xC7D6EA, 0xB9CBE3), (2, 1): (0xD5E3BE, 0xC9DAAE)}
    floors = (0.0, 0.46, 0.92)
    tops = (0.42, 0.88, 1.36)
    for (f, s), tints in papers.items():
        # Where a floor has its opening the wall runs on behind it; the paper covers it all the same.
        a, b = sorted((s * 0.03, s * (0.96 if f else 1.0)))
        y0, y1 = floors[f] if f else 0.0, tops[f]
        if f == 0 and s < 0:
            y1 = 0.42
        n = 4 if low else 12
        for i in range(n):  # striped paper
            xa, xb = a + (b - a) * i / n, a + (b - a) * (i + 1) / n
            flat(m, "paint", xa, xb, y0, y1, zb, 1, tints[i % 2])
    # The strips of back wall in the two floor openings.
    flat(m, "paint", -0.96, -0.45, 0.42, 0.46, zb, 0, WHITE)
    flat(m, "paint", 0.45, 0.96, 0.88, 0.92, zb, 0, WHITE)
    # Sides, middle wall, floors, roof.
    for s in (-1, 1):
        with m.at((s, 0.42, 0.0), yaw=s * PI / 2):
            panelled(m, "paint", 0.8, 0.94, [(-0.33, -0.03, 0.10, 0.40), (0.03, 0.33, 0.10, 0.40), (-0.33, -0.03, 0.54, 0.86), (0.03, 0.33, 0.54, 0.86)], YELLOW, 0x8FB9D6, 0.012, raised=False)
            for x in (-0.18, 0.18):  # window bars
                for y, h in ((0.25, 0.30), (0.70, 0.32)):
                    m.box("paint", (x, y, -0.006), (0.014, h, 0.01), 0, 1, WHITE, "-z")
                    m.box("paint", (x, y, -0.0065), (0.3, 0.014, 0.01), 0, 0, WHITE, "-z")
        with m.at((s * 0.96, 0, 0.06), yaw=-s * PI / 2):
            flat(m, "paint", -0.34, 0.34, 0.46 if s > 0 else 0.42, 0.88, 0, 1, CREAM)
            flat(m, "paint", -0.34, 0.34, 0.88 if s > 0 else 0.92, 1.36, 0, 1, CREAM)
        m.box("paint", (s * 0.98, 0.89, 0.4), (0.0402, 0.94, 0.012), 0.002, 1, WHITE, "-z-y")
        with m.at((s * 0.98, 0.42, 0.0), pitch=PI / 2):  # head of the side door
            flat(m, "paint", -0.02, 0.02, -0.4, 0.4, 0, 1, WHITE)
    m.box("paint", (0, 0.68, -0.13), (0.06, 1.36, 0.3), 0.004, 1, WHITE, "-z")
    m.box("oak", (0.255, 0.44, 0.06), (1.41, 0.04, 0.68), 0.005, 0, OAK, "+x-z")
    m.box("oak", (-0.255, 0.90, 0.06), (1.41, 0.04, 0.68), 0.005, 0, OAK, "-x-z")
    slab(m, "paint", -1, 1, -0.4, 0.4, 1.36, 1.4, RED, 0.008)
    n = 10 if low else 25  # a scalloped edge painted on the roof board
    for i in range(n):
        if i % 2 == 0:
            m.box("paint", (-0.96 + i * 1.92 / (n - 1), 1.38, 0.402), (0.05, 0.022, 0.006), 0, 0, CREAM, "-z")

    def item(x, y, w, h, tint, d=0.006, key="paint", bevel=0.002):
        m.box(key, (x, y + h / 2, zb + d / 2), (w, h, d), bevel, 1 if h > w else 0, tint, "-z-y" if y in (0, 0.42, 0.46, 0.92) else "-z")

    def window(x, y):
        item(x, y, 0.2, 0.2, WHITE)
        for dx in (-0.045, 0.045):
            for dy in (0.015, 0.105):
                item(x + dx, y + dy, 0.08, 0.08, 0x9CCBE8, 0.0075, bevel=0)
        for s in (-1, 1):
            item(x + s * 0.115, y - 0.015, 0.045, 0.235, RED if y > 0.9 else GREEN, 0.0085)

    def picture(x, y, w, h, tint):
        item(x, y, w, h, OAK, 0.006, "oak")
        item(x, y + 0.012, w - 0.024, h - 0.024, tint, 0.0075, bevel=0)

    # Ground floor: a stove and shelf in the kitchen, a door and coats in the hall.
    item(-0.62, 0, 0.24, 0.2, BLUE)
    item(-0.62, 0.02, 0.16, 0.1, 0x27333F, 0.008)
    item(-0.62, 0.2, 0.26, 0.018, WHITE, 0.009)
    item(-0.62, 0.218, 0.06, 0.2, BLUE)
    window(-0.27, 0.15)
    item(0.34, 0, 0.18, 0.33, GREEN)
    item(0.34, 0.18, 0.11, 0.11, 0xF6E3A6, 0.008)
    m.lathe("brass", (0.4, 0.15, zb + 0.006), [(0, 0.01), (0.003, 0.007), (0.0035, 0)], 10, 2)
    item(0.72, 0.27, 0.3, 0.022, OAK, 0.009, "oak")
    for i, t in enumerate((RED, BLUE, YELLOW)):
        item(0.62 + i * 0.1, 0.12, 0.06, 0.15, t, 0.0075)
    # First floor: a parlour with a fireplace and a clock.
    item(0.5, 0.46, 0.26, 0.2, WHITE)
    item(0.5, 0.46, 0.15, 0.13, 0x3A2A24, 0.0075)
    item(0.5, 0.47, 0.07, 0.07, 0xF08A32, 0.0085)
    item(0.5, 0.66, 0.31, 0.02, OAK, 0.009, "oak")
    m.lathe("brass", (0.5, 0.765, zb), [(0, 0.05), (0.005, 0.048), (0.007, 0.04), (0.007, 0)], 20, 2)
    window(0.2, 0.6)
    picture(0.8, 0.64, 0.14, 0.12, 0x7FB0C9)
    item(-0.62, 0.42, 0.3, 0.36, OAK, 0.006, "oak")  # a tall bookcase beside the opening
    for r in range(3):
        item(-0.62, 0.445 + r * 0.11, 0.26, 0.085, 0x5B3B24, 0.0072, bevel=0)
        for i in range(3 if low else 8):
            item(-0.735 + i * 0.031 * (2.4 if low else 1), 0.446 + r * 0.11, 0.022, 0.055 + 0.02 * ((i * 7 + r * 3) % 3) / 2, (RED, BLUE, YELLOW, GREEN, CREAM)[(i * 3 + r) % 5], 0.009, bevel=0)
    window(-0.24, 0.6)
    # Second floor: a bed under the stars, a wash stand.
    item(-0.66, 0.92, 0.36, 0.12, BLUE)
    item(-0.66, 0.96, 0.32, 0.1, WHITE, 0.0085)
    item(-0.84, 0.92, 0.024, 0.24, OAK, 0.009, "oak")
    item(-0.48, 0.92, 0.024, 0.18, OAK, 0.009, "oak")
    window(-0.26, 1.06)
    picture(-0.66, 1.16, 0.16, 0.12, YELLOW)
    window(0.26, 1.06)
    item(0.68, 0.98, 0.26, 0.24, YELLOW)  # a wardrobe above the opening
    item(0.625, 1.0, 0.1, 0.2, CREAM, 0.0078)
    item(0.735, 1.0, 0.1, 0.2, CREAM, 0.0078)
    return m


def block(m, x0, x1, y0, y1, z0, z1, tint, skip=""):
    g = 0.0015
    m.box("paint", ((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), (x1 - x0 - g, y1 - y0 - g * 0.5, z1 - z0 - g), 0.007, None, tint, skip)


CORE = 0x4A3B32


def block_castle(low):
    """Building blocks: four steps, and a bridge to hide under."""
    m = kit.Mesh(low)
    tints = (RED, YELLOW, BLUE, GREEN, CREAM)
    k = 0
    for i, top in enumerate((0.12, 0.24, 0.36, 0.46)):
        x0 = -0.9 + i * 0.3
        rows = i + 1
        for r in range(rows):
            y0, y1 = top * r / rows, top * (r + 1) / rows
            cuts = (-0.3, 0.0, 0.3) if (r + i) % 2 else (-0.3, -0.15, 0.15, 0.3)
            for z0, z1 in zip(cuts, cuts[1:]):
                hide = "-y" + ("+y" if r < rows - 1 else "") + ("-x" if r < rows - 1 and i else "")
                block(m, x0, x0 + 0.3, y0, y1, z0, z1, tints[k % 5], hide)
                k += 1
    for z0, z1, t in ((-0.3, 0.0, CREAM), (0.0, 0.3, RED)):
        block(m, 0.3, 0.9, 0.42, 0.46, z0, z1, t)
    for r in range(3):
        block(m, 0.8, 0.9, 0.14 * r, 0.14 * (r + 1), -0.3, 0.3, (BLUE, YELLOW, GREEN)[r], "-y+y")
    # A dark core, so nobody sees through the joints.
    e, below = 0.008, 0.0
    for i, top in enumerate((0.12, 0.24, 0.36, 0.46)):
        x0 = -0.9 + i * 0.3 + e
        m.box("paint", ((x0 + 0.292) / 2, (below + top - e) / 2, 0), (0.292 - x0, top - e - below, 0.6 - 2 * e), 0, 0, CORE, "-y")
        below = top - e
    m.box("paint", (0.592, 0.44, 0), (0.6, 0.024, 0.6 - 2 * e), 0, 0, CORE)
    m.box("paint", (0.85, 0.214, 0), (0.084, 0.428, 0.6 - 2 * e), 0, 1, CORE, "-y+y")
    # Shapes painted on the front faces.
    for x, y, t in ((-0.45, 0.18, WHITE), (-0.15, 0.06, WHITE), (0.15, 0.29, WHITE), (-0.15, 0.30, RED), (0.15, 0.06, YELLOW)):
        m.lathe("paint", (x, y, 0.2992), [(0, 0.036), (0.002, 0.034), (0.002, 0)], 18, 2, t)
    return m


def play_table(low):
    m = kit.Mesh(low)
    for i, (sx, sz) in enumerate(((-1, -1), (1, -1), (-1, 1), (1, 1))):
        m.box("paint", (sx * 0.47, 0.211, sz * 0.37), (0.058, 0.422, 0.058), 0.012, 1, (RED, BLUE, GREEN, YELLOW)[i])
    slab(m, "oak", -0.5, 0.5, -0.4, 0.4, 0.42, 0.459, OAK, 0.012)
    # A board game painted on the top.
    n, a = (8, 0.09)
    with m.at((0, 0.4598, 0), pitch=-PI / 2):
        for i in range(n):
            for j in range(6):
                edge = i in (0, n - 1) or j in (0, 5)
                if edge or (not low and (i + j) % 2 == 0):
                    t = (RED, YELLOW, BLUE, GREEN)[(i + j) % 4] if edge else CREAM
                    x, y = (i - n / 2) * a, (j - 3) * a
                    flat(m, "paint", x + 0.003, x + a - 0.003, y + 0.003, y + a - 0.003, 0, 0, t)
    return m


def toy_box(low):
    m = kit.Mesh(low)
    x, z, y0, y1 = 0.43, 0.33, 0.04, 0.455
    for s in (-1, 1):
        with m.at((0, y0, s * z), yaw=0 if s > 0 else PI):
            panelled(m, "paint", 2 * x, y1 - y0, [(-0.38, -0.01, 0.05, 0.365), (0.01, 0.38, 0.05, 0.365)], BLUE, CREAM, 0.012, raised=False)
            for k, t in ((-1, RED), (1, YELLOW)):  # a ball and a sun
                m.lathe("paint", (k * 0.195, 0.2075, -0.012), [(0, 0.1), (0.006, 0.096), (0.009, 0.07), (0.009, 0)], 26, 2, t)
                if k < 0:
                    for a in range(3):
                        with m.at((k * 0.195, 0.2075, -0.0024), roll=a * PI / 3):
                            flat(m, "paint", -0.093, 0.093, -0.008, 0.008, 0.0004 * a, 0, WHITE)
                else:
                    for a in range(8):
                        with m.at((k * 0.195, 0.2075, -0.0105), roll=a * PI / 4):
                            P = np.array([[0.106, -0.016, 0], [0.142, 0, 0], [0.106, 0.016, 0]])
                            m.add("paint", P, [(0, 1, 2)], P[:, :2], (0, 0, 1), YELLOW, (0, 0, 1))
        with m.at((s * x, y0, 0), yaw=s * PI / 2):
            panelled(m, "paint", 2 * z, y1 - y0, [(-0.28, 0.28, 0.05, 0.365)], BLUE, 0x6BA3CD, 0.012)
            t = np.linspace(0, PI, 5 if low else 13)
            m.tube("canvas", np.stack([-np.cos(t) * 0.075, 0.27 - np.sin(t) * 0.06, 0.004 + 0.012 * np.sin(t)], -1), 0.009, 7, (0, 0, 1), 0xD9C08E)
    mould(m, "paint", -x, x, -z, z, [(0.016, 0), (0.016, 0.028), (0.009, 0.036), (0, y0)], RED)
    slab(m, "paint", -0.45, 0.45, -0.35, 0.35, y1, 0.5, RED, 0.012)
    return m


def cot(low):
    """A low bed with a patchwork quilt, free underneath."""
    m = kit.Mesh(low)
    for sx in (-1, 1):
        for sz in (-1, 1):
            leg(m, "paint", sx * 0.67, sz * 0.37, 0.424, 0.058, WHITE)
    for s in (-1, 1):
        m.box("paint", (0, 0.4825, s * 0.385), (1.4, 0.125, 0.03), 0.008, 0, WHITE)
        m.box("paint", (s * 0.685, 0.4825, 0), (0.03, 0.125, 0.739), 0.008, 2, WHITE)
        for x in (-0.45, -0.15, 0.15, 0.45):
            m.lathe("paint", (x, 0.4825, s * 0.4), [(-0.004, 0.026), (0.003, 0.025), (0.004, 0)], 14, 2, (RED, YELLOW, BLUE, GREEN)[round((x + 0.45) / 0.3)]) if s > 0 else None
    with m.at((0, 0.424, 0), pitch=PI / 2):
        flat(m, "paint", -0.67, 0.67, -0.37, 0.37, 0, 0, 0xD9CDB2)
    m.box("linen", (0, 0.506, 0), (1.36, 0.148, 0.76), 0.012, 0, WHITE, "-y")  # the mattress
    # Patches, each a little pad.
    w, d = 0.95 / 5, 0.72 / 4
    for i in range(5):
        for j in range(4):
            x0, z0 = -0.30 + i * w, -0.36 + j * d
            cushion(m, "wool", x0 + 0.001, x0 + w - 0.001, z0 + 0.001, z0 + d - 0.001, 0.565, 0.60, (YELLOW, 0x86B3D1, 0xE9785C, CREAM, 0x8FBF86)[(i + 2 * j) % 5], 0.014, 0.012, (5, 5))
    cushion(m, "linen", -0.665, -0.305, -0.36, 0.36, 0.545, 0.605, WHITE, 0.028, 0.06, (9, 12), ("linen", RED), 0.0045, [], 0.01, None, 0.003)
    return m


MODELS = {"dollhouse": dollhouse, "block-castle": block_castle, "play-table": play_table, "toy-box": toy_box, "cot": cot}

if __name__ == "__main__":
    asked = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    for name in asked or MODELS:
        kit.export("furniture/" + name, {name: MODELS[name]}, reach=0.07 if name == "dollhouse" else 0.2)
