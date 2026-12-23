"""The home of the mice: a tiny house front on the wall round the hole where they bring the cheese.

    blender -b --factory-startup --python-exit-code 1 -P assets/blender/mouse_home.py

The wall is the plane z = 0 and the floor y = 0. The front stands 2 cm off the wall, over skirtings and
panels; nothing lower than a mouse's head sticks out further than 5 cm, and the piece has no collision. The
lower half of the door is shut: the hole is a place to bring cheese to, not a way through the wall. No other
hole has a roof, a sign or light in it.
"""
import math
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit  # noqa: E402
from shell import prism  # noqa: E402
from static_mesh import webp  # noqa: E402

kit.MATERIALS["home"] = {"size": [1, 1], "color": [0, 0, 0], "metallic": 0, "roughness": 1}
PI = math.pi
FRONT, RED, DARK_RED, TEAL, DEEP = 0xFFF4DC, 0xC8402C, 0x9E2F22, 0x2F8580, 0x24686A
CHEESE, RIND, PIT, STRAP = 0xF7C531, 0xFFE07A, 0xC98A1C, 0x5A4730
STONE = (0xB07A4A, 0xC08A56, 0xA26C40)
W, EAVES, PEAK = 0.185, 0.50, 0.67  # half the width, and the heights of the gable
R, SPRING, SILL = 0.128, 0.235, 0.15  # the arch of the door; the top of its shut half
LAMP = 0.75  # the picture of the glow: the room left of this, the glass of the lanterns right of it


def room():
    """What is seen through the open half of the door, over black: a lamplit room with cheese on a shelf."""
    h, w = 192, 256
    y, x = np.mgrid[0:h, 0:w]
    x, y = (x + 0.5) / (w * LAMP), 1 - (y + 0.5) / h  # 0..1 over the room, y up
    far = np.hypot((x - 0.5) * 1.15, y - 0.74)
    ramp = np.array([[255, 236, 170], [255, 196, 96], [240, 140, 48], [178, 84, 26]], float)
    c = np.stack([np.interp(far, [0.04, 0.26, 0.55, 0.95], ramp[:, k]) for k in range(3)], -1)

    def put(mask, colour, soft=1.0):
        c[mask] = c[mask] * (1 - soft) + np.array(colour, float) * soft

    put(np.abs((x * 7) % 1 - 0.5) > 0.47, (200, 104, 34), 0.35)  # boards of the back wall
    # A shelf with a wedge of cheese and two jars.
    put((np.abs(y - 0.30) < 0.018) & (x > 0.12) & (x < 0.88), (112, 48, 16))
    put((y > 0.318) & (y < 0.318 + (x - 0.30) * 0.85) & (x > 0.30) & (x < 0.60), (255, 214, 62))
    for px, py, r in ((0.52, 0.40, 0.028), (0.44, 0.355, 0.02), (0.56, 0.47, 0.02)):
        put(np.hypot(x - px, (y - py) * 0.75) < r, (206, 132, 24))
    for px, col in ((0.70, (176, 52, 30)), (0.80, (60, 112, 92)), (0.20, (150, 66, 30))):
        put((np.abs(x - px) < 0.036) & (y > 0.318) & (y < 0.44), col)
        put((np.abs(x - px) < 0.028) & (y >= 0.44) & (y < 0.465), (255, 226, 160))
    # The lamp.
    put((np.abs(x - 0.5) < 0.006) & (y > 0.86), (90, 40, 14))
    put(np.hypot(x - 0.5, (y - 0.79) * 0.8) < 0.062, (255, 250, 226))
    c[x > 1] = (255, 205, 112)
    return webp(c, 88)


def arch(r, y, a, b, n):
    t = np.linspace(a, b, n)
    return [(r * math.cos(k), y + r * math.sin(k)) for k in t]


def lantern(m, x, y):
    z = 0.052
    g, u = 0.014, LAMP + (1 - LAMP) / 2
    for d, n in (((g, 0), (0, 0, 1)), ((0, g), (1, 0, 0)), ((0, -g), (-1, 0, 0))):  # glass to the front and the sides
        a = (g, 0) if d[0] else (0, g)
        m.add("home", [(x + n[0] * g + a[0] * i, y + 0.02 * j, z + n[2] * g + a[1] * i) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))],
              [(0, 1, 2, 3)], [(u, 0.5)] * 4, n, None, n, shift=False)
    for s in (-1, 1):
        for d in (-1, 1):
            m.box("brass", (x + s * 0.0145, y, z + d * 0.0145), (0.005, 0.044, 0.005), 0, 1, STRAP, "-y+y")
    m.box("brass", (x, y - 0.0235, z), (0.040, 0.007, 0.040), 0, 0, STRAP)
    m.lathe("brass", (x, y + 0.020, z), [(0, 0.028), (0.004, 0.028), (0.020, 0.008), (0.026, 0.004)], 8, 1, STRAP)
    m.box("brass", (x, y + 0.045, 0.036), (0.006, 0.006, 0.040), 0, 2, STRAP)


def home(low):
    m = kit.Mesh(low)
    # The front: a gable of painted boards.
    prism(m, "paint", [(-W, 0), (W, 0), (W, EAVES + 0.020), (0, PEAK + 0.020), (-W, EAVES + 0.020)], 0.0, 0.020, FRONT, along=(0, 1))
    if not low:
        for x in (-0.114, -0.038, 0.038, 0.114):
            m.box("paint", (x, 0.505, 0.0201), (0.003, 0.11, 0.0012), 0, 1, 0xCDBB95, "-z")
    # What shines through the open half of the door.
    n = 7 if low else 13
    q = np.array([(-R, SILL - 0.01), (R, SILL - 0.01), *arch(R, SPRING, 0, PI, n)])
    P = np.concatenate([q, np.full((len(q), 1), 0.0215)], 1)
    uv = np.stack([(q[:, 0] + R) / (2 * R) * LAMP, 1 - (q[:, 1] - SILL + 0.01) / (SPRING + R - SILL + 0.01)], -1)
    mid = np.array([[0, SPRING, 0.0215]])
    uvm = np.array([[LAMP / 2, 1 - (SPRING - SILL + 0.01) / (SPRING + R - SILL + 0.01)]])
    k = len(q)
    m.add("home", np.concatenate([P, mid]), [(i, (i + 1) % k, k) for i in range(k)], np.concatenate([uv, uvm]), (0, 0, 1), None, (0, 0, 1), shift=False)
    # The shut half: boards, a strap, a ledge and a knob.
    cuts = np.linspace(-R, R, 5)
    for i, (a, b) in enumerate(zip(cuts[:-1], cuts[1:])):
        m.box("paint", ((a + b) / 2, SILL / 2, 0.026), (b - a - 0.002, SILL, 0.014), 0.003, 1, TEAL if i % 2 else DEEP, "-z-y-x+x+y")
    m.box("brass", (0, 0.045, 0.034), (2 * R - 0.02, 0.016, 0.004), 0, 0, STRAP, "-z")
    m.box("paint", (0, SILL + 0.006, 0.034), (2 * R, 0.014, 0.030), 0.003, 0, RED, "-z")
    m.lathe("brass", (0.088, 0.100, 0.033), [(0, 0.005), (0.004, 0.005), (0.006, 0.010), (0.012, 0.011), (0.016, 0.007), (0.017, 0)], 10, 2)
    # Stones round the door.
    r1, z0, z1 = R + 0.045, 0.018, 0.046
    for s in (-1, 1):
        for i in range(3):
            a, b = SPRING * i / 3, SPRING * (i + 1) / 3
            m.box("paint", (s * (R + 0.0225), (a + b) / 2, (z0 + z1) / 2), (0.045, b - a - 0.004, z1 - z0), 0.006, 0, STONE[(i + (s > 0)) % 3], "-z-y+y")
    for i in range(7):
        a, b = PI * i / 7 + 0.014, PI * (i + 1) / 7 - 0.014
        prism(m, "paint", arch(R, SPRING, a, b, 2) + arch(r1, SPRING, b, a, 2 if low else 3), z0, z1 + (0.004 if i == 3 else 0), STONE[(i + 1) % 3])
    # The sign: a wedge of cheese under the gable.
    y = 0.452
    prism(m, "paint", [(-0.095, y), (0.085, y), (0.085, y + 0.072), (-0.095, y + 0.030)], 0.018, 0.040, CHEESE)
    prism(m, "paint", [(-0.095, y + 0.030), (0.085, y + 0.072), (0.028, y + 0.104)], 0.018, 0.036, RIND)
    for x, dy, r in ((0.052, 0.036, 0.016), (0.004, 0.022, 0.012), (-0.040, 0.026, 0.009), (0.020, 0.048, 0.007)):
        m.lathe("paint", (x, y + dy, 0.0404), [(0, r), (0.0006, 0)], 12, 2, PIT)
    # The roof: two slopes of shingles, over the heads of the mice.
    slope = math.atan2(PEAK - EAVES, W)
    for s in (-1, 1):
        rows = 2 if low else 4
        long = math.hypot(PEAK - EAVES, W) + 0.004
        for i in range(rows):
            t = long * (i + 0.5) / rows
            lift, deep = 0.014, 0.096 - 0.0015 * i  # no two fronts in one plane
            x, h = s * (t * math.cos(slope)), PEAK - t * math.sin(slope)
            with m.at((x + s * lift * math.sin(slope), h + lift * math.cos(slope), deep / 2), roll=-s * slope):
                with m.at(roll=-s * 0.09):
                    m.box("paint", (0, 0, 0), (long / rows + 0.008, 0.014, deep), 0, 2, (RED, DARK_RED)[i % 2] if not low else RED, "-z")
    m.box("paint", (0, PEAK + 0.020, 0.050), (0.030, 0.022, 0.104), 0.004, 2, DARK_RED, "-z")
    for s in (-1, 1):
        lantern(m, s * 0.165, 0.405)
    # The doormat.
    stripes = [(0.056, 0.076, RED), (0.076, 0.094, 0xF2DFA8), (0.094, 0.206, TEAL), (0.206, 0.224, 0xF2DFA8), (0.224, 0.244, RED)]
    for a, b, tint in stripes:
        m.box("wool", (0, 0.0045, (a + b) / 2), (0.30, 0.009, b - a), 0, 0, tint, "-y" + ("" if a == 0.056 else "-z") + ("" if b == 0.244 else "+z"))
    return m


if __name__ == "__main__":
    kit.export("furniture/mouse-home", {"mouse-home": home}, reach=0.05, darkest=0.45, glow={"home": {"image": room(), "strength": 2.0}})
