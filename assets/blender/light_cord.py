"""What puts out the lights (OpenSpec lights-out): the cord with its switch, one in every room, and the old fuse box.

    blender -b --factory-startup --python-exit-code 1 -P assets/blender/light_cord.py

The wall is the plane z = 0 and the floor y = 0. Neither has collision, so both stay within 12 cm of the wall,
also while they move. Each has one part that moves, a mesh of its own: `pull`, the cord with its grip, goes down
6 cm; `lever` turns about its own origin in the plane of the wall, clockwise from up (on) to down (off).
Everything is nooks/paint, and the grips are pale, so that they are found in a dark room.
"""
import math
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit  # noqa: E402
from life_shapes import oval, plate, rect  # noqa: E402
from shell import prism  # noqa: E402

PI, TAU = math.pi, 2 * math.pi
WOOD, WOOD_DARK, CREAM, SHADE, BRASS, CORD = 0x8A5630, 0x5E3820, 0xF6EBD0, 0xD9C8A2, 0xD9A53C, 0xE9D9B4
RED, SUN, INK, GREEN, DEEP, IRON = 0xD2452F, 0xFFD24A, 0x2B2A33, 0x3E7A6C, 0x2A574E, 0x565B66


def rounded(x0, y0, x1, y1, r, n=4):
    """A rectangle with round corners, for prism()."""
    out = []
    for cx, cy, a in ((x1 - r, y1 - r, 0), (x0 + r, y1 - r, PI / 2), (x0 + r, y0 + r, PI), (x1 - r, y0 + r, 3 * PI / 2)):
        out += [(cx + r * math.cos(a + t), cy + r * math.sin(a + t)) for t in np.linspace(0, PI / 2, n)]
    return out


def switch(low):
    m = kit.Mesh(low)
    n = 2 if low else 5
    # A wooden rose on the wall, on it the cream box with a sun on its front.
    prism(m, "paint", rounded(-0.105, 1.225, 0.105, 1.505, 0.045, n), 0.0, 0.024, WOOD)
    prism(m, "paint", rounded(-0.080, 1.250, 0.080, 1.480, 0.034, n), 0.024, 0.066, CREAM)
    m.lathe("paint", (0, 1.385, 0.066), [(0, 0.036), (0.008, 0.034), (0.013, 0.022), (0.015, 0)], 16, 2, SUN)
    if not low:
        for i in range(8):
            a = i * TAU / 8
            c, s = math.cos(a), math.sin(a)
            plate(m, "paint", [(c * 0.043 + s * 0.007, 1.385 + s * 0.043 - c * 0.007), (c * 0.062, 1.385 + s * 0.062), (c * 0.043 - s * 0.007, 1.385 + s * 0.043 + c * 0.007)], 0.0680, BRASS)
        for y in (1.238, 1.492):
            m.lathe("paint", (0, y, 0.024), [(0, 0.007), (0.003, 0.006), (0.004, 0)], 8, 2, BRASS)
    # The mouth the cord runs out of.
    m.lathe("paint", (0, 1.196, 0.050), [(0, 0.019), (0.012, 0.021), (0.056, 0.015), (0.060, 0.015)], 12, 1, BRASS)
    return m


def pull(low):
    m = kit.Mesh(low)
    z = 0.050
    m.tube("paint", [(0, 1.27, z), (0, 0.85, z), (0, 0.43, z)], 0.0065, 6, (0, 0, 1), CORD)
    m.lathe("paint", (0, 0.80, z), [(-0.020, 0.0), (-0.014, 0.015), (0, 0.021), (0.014, 0.015), (0.020, 0)], 10, 1, RED)
    # The grip, big enough for two paws.
    m.lathe("paint", (0, 0, z), [(0.300, 0), (0.302, 0.022), (0.318, 0.040), (0.345, 0.048), (0.372, 0.046)], 16, 1, CREAM, 50)
    m.lathe("paint", (0, 0, z), [(0.372, 0.046), (0.376, 0.049), (0.392, 0.046), (0.396, 0.041)], 16, 1, RED, 50)
    m.lathe("paint", (0, 0, z), [(0.396, 0.041), (0.420, 0.030), (0.440, 0.016), (0.450, 0.013), (0.452, 0)], 16, 1, CREAM, 50)
    return m


W, Y0, Y1, D = 0.31, 0.42, 1.44, 0.088  # half the width of the box, its foot and top, its depth
PIVOT = (0.365, 0.86, 0.060)


def box(low):
    m = kit.Mesh(low)
    n = 2 if low else 4
    # The iron case with a frame round its open front.
    m.box("paint", (0, (Y0 + Y1) / 2, 0.012), (2 * W - 0.02, Y1 - Y0 - 0.02, 0.024), 0, 1, DEEP, "-z")
    for s in (-1, 1):
        m.box("paint", (s * (W - 0.022), (Y0 + Y1) / 2, D / 2), (0.044, Y1 - Y0, D), 0.008, 1, GREEN, "-z")
    for y in (Y0 + 0.022, Y1 - 0.022):
        m.box("paint", (0, y, D / 2 - 0.001), (2 * W - 0.080, 0.038, D - 0.002), 0.006, 0, GREEN, "-z-x+x")
    # A little roof against drips.
    m.box("paint", (0, Y1 + 0.014, 0.052), (2 * W + 0.07, 0.028, 0.104), 0.008, 0, DEEP, "-z")
    # The dial.
    y = 1.245
    m.lathe("paint", (-0.135, y, 0.024), [(0, 0.098), (0.040, 0.098), (0.046, 0.090), (0.040, 0.082), (0.033, 0.082)], 24, 2, BRASS, 40)
    m.lathe("paint", (-0.135, y, 0.024), [(0.034, 0.083), (0.034, 0)], 24, 2, CREAM)
    if not low:
        for i in range(7):
            a = PI * (0.12 + 0.76 * i / 6)
            c, s = math.cos(a), math.sin(a)
            plate(m, "paint", [(-0.135 + c * 0.055 - s * 0.003, y - 0.014 + s * 0.055 + c * 0.003), (-0.135 + c * 0.072 - s * 0.003, y - 0.014 + s * 0.072 + c * 0.003),
                               (-0.135 + c * 0.072 + s * 0.003, y - 0.014 + s * 0.072 - c * 0.003), (-0.135 + c * 0.055 + s * 0.003, y - 0.014 + s * 0.055 - c * 0.003)], 0.0600, INK)
    plate(m, "paint", [(-0.141, y - 0.018), (-0.131, y - 0.022), (-0.100, y + 0.040)], 0.0620, RED)
    # The sign: a flash on yellow.
    prism(m, "paint", rounded(0.025, y - 0.095, 0.235, y + 0.095, 0.02, n), 0.024, 0.040, SUN)
    f = np.array([(0.018, 0.075), (-0.046, -0.012), (-0.006, -0.008), (-0.022, -0.078), (0.046, 0.016), (0.006, 0.012)]) + (0.130, y)
    for part in ((0, 1, 2, 5), (5, 2, 3, 4)):
        plate(m, "paint", f[list(part)], 0.0420, INK)
    # Six china fuses in two rows, each with a coloured eye; between them runs the bar.
    m.box("paint", (0, 0.800, 0.032), (0.50, 0.022, 0.016), 0.003, 0, BRASS, "-z")
    for row, y in enumerate((0.950, 0.650)):
        for i, x in enumerate((-0.165, 0.0, 0.165)):
            m.box("paint", (x, y, 0.034), (0.125, 0.200, 0.020), 0.006, 1, SHADE, "-z")
            m.lathe("paint", (x, y, 0.044), [(0, 0.050), (0.022, 0.048), (0.030, 0.040), (0.036, 0.022)], 14, 2, CREAM, 45)
            m.lathe("paint", (x, y, 0.044), [(0.0345, 0.024), (0.040, 0.016), (0.041, 0)], 9, 2, (RED, SUN, 0x4E9A62)[(i + row) % 3])
            if not low:
                m.tube("paint", [(x, 0.800, 0.036), (x, 0.800 + (0.052 if row == 0 else -0.052), 0.036)], 0.008, 5, (0, 0, 1), BRASS)
    # Pipes to the ceiling, and one to the floor.
    for x in (-0.17, 0.17):
        m.lathe("paint", (x, 0, 0.034), [(Y1 + 0.02, 0.024), (2.599, 0.024)], 10, 1, IRON)
        for y in (Y1 + 0.05, 2.0):
            m.lathe("paint", (x, y, 0.034), [(-0.022, 0.024), (-0.020, 0.033), (0.020, 0.033), (0.022, 0.024)], 10, 1, BRASS)
    m.lathe("paint", (-0.17, 0, 0.034), [(0.0, 0.024), (Y0 + 0.01, 0.024)], 10, 1, IRON)
    m.lathe("paint", (-0.17, 0.21, 0.034), [(-0.022, 0.024), (-0.020, 0.033), (0.020, 0.033), (0.022, 0.024)], 10, 1, BRASS)
    # What the lever turns on, with marks for on and off.
    x, y, _ = PIVOT
    m.box("paint", (x - 0.012, y, 0.022), (0.110, 0.170, 0.044), 0.008, 1, IRON, "-z")
    return m


def lever(low):
    """Seen from its own origin, in the place for on."""
    m = kit.Mesh(low)
    m.lathe("paint", (0, 0, -0.018), [(0, 0.036), (0.032, 0.036), (0.038, 0.028), (0.040, 0)], 14, 2, BRASS, 40)
    m.box("paint", (0, 0.115, 0.004), (0.030, 0.200, 0.018), 0.004, 1, RED)
    m.lathe("paint", (0, 0.212, 0.004), [(0, 0.018), (0.008, 0.030), (0.030, 0.038), (0.054, 0.034), (0.070, 0.020), (0.074, 0)], 14, 1, CREAM, 50)
    return m


if __name__ == "__main__":
    kit.export("furniture/light-cord", {"switch": switch, "pull": pull}, reach=0.05, ground=False, darkest=0.5, snap=True)
    kit.export("furniture/fuse-box", {"box": box, "lever": lever}, reach=0.07, ground=False, darkest=0.5, snap=True, pivots={"lever": PIVOT})
