"""The two locked doors of the house, for doorways that are shut in a round.

    blender -b --factory-startup --python-exit-code 1 -P assets/blender/doors.py -- [door-locked] [gate-locked]

Both sides are alike. They must read as locked at a glance: boards nailed across, an iron strap with a
big padlock, and no gap at the floor.
"""
import math
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit  # noqa: E402

DOOR, PANEL, BOARDS = 0x6C8F88, 0x60827B, (0xA9824F, 0x946C3F)
STEEL = 0x4A3B2A  # darkened brass


def leaf(m, x0, x1):
    """Frame and panel, 6 cm thick, from the floor up."""
    w, c, st = x1 - x0, (x0 + x1) / 2, 0.115
    m.box("paint", (c, 1.05, 0), (w - 0.02, 2.08, 0.034), grain=1, tint=PANEL, skip="-y+y-x+x")
    for x in (x0 + st / 2, x1 - st / 2):
        m.box("paint", (x, 1.05, 0), (st, 2.1, 0.06), 0.005, 1, DOOR, "-y+y")
    for lo, hi in ((0, 0.24), (0.96, 1.16), (1.97, 2.1)):
        m.box("paint", (c, (lo + hi) / 2, 0), (w - 2 * st, hi - lo, 0.0592), 0.004, 0, DOOR, "-x+x-y" if not lo else "-x+x")
    for lo, hi in ((0.24, 0.96), (1.16, 1.97)):
        m.box("paint", (c, (lo + hi) / 2, 0), (0.09, hi - lo, 0.0584), 0.004, 1, DOOR, "-y+y")
        if m.low:
            continue
        for s in (-1, 1):  # raised fields in the panels
            half = (w - 2 * st - 0.09) / 2
            for x in (c - 0.045 - half / 2, c + 0.045 + half / 2):
                m.box("paint", (x, (lo + hi) / 2, s * 0.0185), (half - 0.07, hi - lo - 0.07, 0.013), 0.006, 1, DOOR,
                      "-z" if s > 0 else "+z")


def side(m, w):
    """Boards, strap and padlock on the +z side."""
    ends = [-w / 2 + 0.055, w / 2 - 0.055]
    for (y, roll), tint in zip(((0.64, 0.8 / w), (1.44, -0.9 / w)), BOARDS):
        roll = math.radians(roll)
        m.box("oak", (0, y, 0.0495), (w - 0.004, 0.166, 0.039), 0.005, 0, tint, "-z", roll=roll)
        for x in ends + ([0.0] if w > 1.5 else []):
            for k, dy in enumerate((-0.046, 0.043)):
                xx = x + 0.014 * (-1) ** k
                m.lathe("brass", (xx, y + dy + xx * roll, 0.0685), [(0, 0.011), (0.0035, 0.0095), (0.0055, 0)], 8, 2, STEEL)
    # The strap, its staple, and the padlock hanging in it.
    m.box("brass", (0, 1.145, 0.0335), (w - 0.03, 0.05, 0.009), 0.002, 0, STEEL, "-z")
    for x in ends + [-0.16, 0.16]:
        m.lathe("brass", (x, 1.145, 0.0365), [(0, 0.012), (0.0025, 0.01), (0.004, 0)], 8, 2, STEEL)
    m.box("brass", (0, 1.145, 0.046), (0.075, 0.072, 0.018), 0.004, 0, STEEL, "-z")
    z = 0.0655
    a = np.linspace(0, math.pi, 5 if m.low else 13)
    arch = [(-0.05, 1.05, z)] + [(-0.05 * math.cos(t), 1.128 + 0.05 * math.sin(t), z) for t in a] + [(0.05, 1.05, z)]
    m.tube("brass", arch, 0.0105, 10, (0, 0, 1), 0x8C8377)
    m.box("brass", (0, 0.997, z), (0.184, 0.146, 0.043), 0.012, 0)
    m.box("brass", (0, 1.052, z), (0.19, 0.016, 0.047), 0.004, 0, 0xB98B3F)
    m.box("brass", (0, 0.94, z), (0.19, 0.014, 0.047), 0.004, 0, 0xB98B3F)
    # Keyhole: a dark plate drop with a round top.
    f = z + 0.0215
    m.lathe("brass", (0, 1.004, f - 0.001), [(0, 0.026), (0.002, 0.0245), (0.002, 0)], 16, 2, 0xB98B3F)
    m.lathe("brass", (0, 1.010, f + 0.0005), [(0, 0.0085), (0.0012, 0.008), (0.0012, 0)], 10, 2, 0x17120D)
    m.box("brass", (0, 0.996, f + 0.0009), (0.0075, 0.024, 0.0014), 0, 1, 0x17120D, "-z")


def door(low, w=1.0):
    m = kit.Mesh(low)
    if w < 1.5:
        leaf(m, -0.5, 0.5)
    else:
        leaf(m, -1.0, -0.002)
        leaf(m, 0.002, 1.0)
    side(m, w)
    with m.at(yaw=math.pi):
        side(m, w)
    return m


MODELS = {"door-locked": lambda low: door(low), "gate-locked": lambda low: door(low, 2.0)}

if __name__ == "__main__":
    asked = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    for name in asked or MODELS:
        kit.export("furniture/" + name, {name: MODELS[name]}, reach=0.12)
