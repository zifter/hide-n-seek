"""What shuts the small ways of the house in a round: lids on floor holes and a board on mouse holes.

    blender -b --factory-startup --python-exit-code 1 -P assets/blender/lids.py -- [lid-attic] [hole-locked ...]

They speak the language of the locked doors (doors.py): old boards, nailed on, alike from both sides. A lid
fills the hole of a floor or a ceiling. Its boards lie 3 mm lower than the floor and reach 4 mm into the
slab around them, so that nothing shines through at the rim and no plane is shared with the floor.
"""
import math
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit  # noqa: E402
from doors import BOARDS, DOOR, PANEL, STEEL  # noqa: E402

OLD = (0x8E6B43, 0x7F5E3A, 0x9A7549, 0x86643E)  # greyer than the floors
THICK, SINK, RIM = 0.14, 0.003, 0.004
LIDS = {"lid-attic": (5, 1.1), "lid-cellar": (6, 1.4), "lid-pantry": (1, 6), "lid-shaft": (0.44, 0.45)}


def nail(m, x, y, z, axis, out):
    r = 0.009
    m.lathe("brass", (x, y, z), [(0, r), (0.002 * out, r * 0.7), (0.002 * out, 0)][:: out], 6, axis, STEEL)


HIDDEN = ("lid-attic", "lid-cellar")  # behind the shut stairs in every round so far: no nails, no rounded edges


def lid(low, w, d, plain=False):
    """Boards across the short way, held by battens along the long way."""
    m = kit.Mesh(low or plain)
    long, short = max(w, d) + 2 * RIM, min(w, d) + 2 * RIM
    rng = np.random.default_rng(round(w * 100))
    n = max(3, round(long / 0.19))
    cuts = np.linspace(-long / 2, long / 2, n + 1)
    cuts[1:-1] += rng.uniform(-0.02, 0.02, n - 1)
    small = long < 1
    lines = [0.0] if small else [-short / 2 + 0.17, short / 2 - 0.17]
    with m.at(yaw=math.pi / 2 if d > w else 0.0):
        for s in (1, -1):
            hidden = "-y" if s > 0 else "+y"
            mid, face = THICK / 2, THICK / 2 - SINK
            # The dark between the boards.
            m.box("oak", (0, mid + s * (face - 0.018), 0), (long, 0.002, short), 0, 0, 0x1E150D, hidden + "-x+x-z+z")
            for i, (a, b) in enumerate(zip(cuts[:-1], cuts[1:])):
                m.box("oak", ((a + b) / 2, mid + s * (face - 0.01), 0), (b - a - 0.007, 0.02, short), 0.004, 2, OLD[rng.integers(4)], hidden + "-z+z")
            for k, z in enumerate(lines):
                # Battens in lengths of about two metres, each a little askew.
                parts = max(1, round(long / 2))
                for i in range(parts):
                    size = long / parts - (0.10 if small else 0.05)
                    x, yaw = -long / 2 + long * (i + 0.5) / parts, math.radians(rng.uniform(-1, 1) * (4 if small else 0.7))
                    m.box("oak", (x, mid + s * (face + 0.0045), z), (size, 0.011, 0.10), 0.003, 0, BOARDS[(i + k) % 2], hidden, yaw=yaw)
                    for c in [] if plain else np.linspace(-size / 2 + 0.05, size / 2 - 0.05, max(2, round(size / 0.75))):
                        for dz in (-0.026,) if low else (-0.026, 0.026):
                            nail(m, x + c * math.cos(yaw) + dz * math.sin(yaw), mid + s * (face + 0.0098), z - c * math.sin(yaw) + dz * math.cos(yaw), 1, s)
    return m


def hole(low):
    """Upright boards in the hole, and two nailed across on each side.

    The way under the main stairs is 0.50 m wide, the others 0.42 m: there the ends vanish in the wall, or
    lie on the thin front of a chimney or a chute.
    """
    m = kit.Mesh(low)
    edge = 0.25 + 0.003
    for a, b, tint in ((-edge, -0.066, DOOR), (-0.066, 0.078, PANEL), (0.078, edge, DOOR)):
        m.box("paint", ((a + b) / 2, 0.2115, 0), (b - a - 0.004, 0.423, 0.044), 0.004, 1, tint, "-y+y")
    m.box("paint", (0, 0.2115, 0), (2 * edge, 0.423, 0.032), 0, 1, 0x2B302C, "-y+y-x+x")
    for turned in (0, math.pi):
        with m.at(yaw=turned):
            for y, roll, tint in ((0.115, 3.0, BOARDS[0]), (0.292, -4.0, BOARDS[1])):
                roll = math.radians(roll)
                m.box("oak", (0, y, 0.033), (0.488, 0.105, 0.024), 0.004, 0, tint, "-z", roll=roll)
                for x in (-0.172, 0.172):
                    for dy in (-0.024, 0.024):
                        nail(m, x, y + x * roll + dy, 0.0448, 2, 1)
    return m


MODELS = {**{name: (lambda low, s=size, plain=name in HIDDEN: lid(low, *s, plain)) for name, size in LIDS.items()}, "hole-locked": hole}

if __name__ == "__main__":
    asked = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    for name in asked or MODELS:
        kit.export("furniture/" + name, {name: MODELS[name]}, reach=0.05, ground=False)
