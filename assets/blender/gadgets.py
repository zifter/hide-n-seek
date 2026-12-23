"""What the cat buys for a round (OpenSpec room-economy): the mousetrap and the popper.

    blender -b --factory-startup --python-exit-code 1 -P assets/blender/gadgets.py

The mousetrap is a toy: a board with cat's ears and a padded hoop that folds over the feet of a mouse. Origin on the
floor under its hinge, +z is where it snaps to. `hoop` stands at its hinge and turns over it, `pedal` goes down.
The popper is a paper cone on a weighted ball, so it can lie at any tilt and stands up by itself. Its origin is the
middle of the ball. `lid` stands on the mouth of `tube` and flies off, `confetti` opens from the same place.
Everything is nooks/paint. Numbers the game needs too are in src/client/scene/gadgets.ts.
"""
import math
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit  # noqa: E402
from life_shapes import oval, plate  # noqa: E402
from light_cord import rounded  # noqa: E402
from shell import prism  # noqa: E402

PI, TAU = math.pi, 2 * math.pi
CREAM, CORAL, TEAL, DEEP, BRASS, SUN, INK, BLUE = 0xFBF1D8, 0xE0503C, 0x2F8A80, 0x1F5C58, 0xD9A53C, 0xFFD24A, 0x2B2A33, 0x4E8DB0

HINGE = (0, 0.064, 0)
PEDAL = (0, 0.036, 0.078)


def flat(m, x=0.0, y=0.0, z=0.0, turn=0.0):
    """A frame that lies on the floor: what faces +z there faces up, and its y is -z of the model."""
    return m.at((x, y, z), yaw=turn, pitch=-PI / 2)


def base(low):
    m = kit.Mesh(low)
    n = 2 if low else 5
    with flat(m):
        prism(m, "paint", rounded(-0.230, -0.200, 0.230, 0.200, 0.055, n), 0.0, 0.020, CREAM)
        prism(m, "paint", rounded(-0.208, -0.178, 0.208, 0.178, 0.042, n), 0.020, 0.036, TEAL)
        for s in (-1, 1):
            ear = [(s * 0.215, 0.170), (s * 0.190, 0.285), (s * 0.075, 0.190)]
            prism(m, "paint", ear if s < 0 else ear, 0.0, 0.017, CREAM)
            q = np.array(ear)
            plate(m, "paint", (q - q.mean(0)) * 0.52 + q.mean(0) + (0, 0.012), 0.0190, CORAL)
    for s in (-1, 1):
        m.box("paint", (s * 0.196, 0.055, 0), (0.026, 0.042, 0.050), 0.006, 1, BRASS, "-y")
        # The spring.
        if low:
            m.tube("paint", [(s * 0.062, 0.062, 0), (s * 0.142, 0.062, 0)], 0.016, 5, (0, 1, 0), BRASS)
        else:
            t = np.linspace(0, 1, 16)
            m.tube("paint", np.stack([s * (0.062 + 0.080 * t), 0.062 + 0.015 * np.cos(t * TAU * 4), 0.015 * np.sin(t * TAU * 4)], -1), 0.0042, 4, (1, 0, 0), BRASS)
    m.tube("paint", [(-0.186, 0.062, 0), (0.186, 0.062, 0)], 0.007, 5, (0, 1, 0), INK)
    return m


def hoop(low):
    """Lies to the back when armed; soft rolls of cloth in two colours."""
    m = kit.Mesh(low)
    a, b, r = 0.160, 0.150, 0.060
    way = [(-a, 0.0)]
    for cx, s in ((-a + r, PI), (a - r, PI * 1.5)):
        way += [(cx + r * math.cos(s + t), -b + r + r * math.sin(s + t)) for t in np.linspace(0, PI / 2, 9)]
    way.append((a, 0.0))
    way = np.array(way)
    d = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(way, axis=0).T))])
    k = 11
    for i in range(k):
        t = np.linspace(d[-1] * i / k, d[-1] * (i + 1) / k, 2 if low else 4)
        p = np.stack([np.interp(t, d, way[:, 0]), 0 * t, np.interp(t, d, way[:, 1])], -1)
        m.tube("paint", p, 0.0235 if i % 2 == 0 else 0.0205, 5 if low else 9, (0, 1, 0), CORAL if i % 2 == 0 else CREAM, caps=True)
    return m


def pedal(low):
    m = kit.Mesh(low)
    m.lathe("paint", (0, 0, 0), [(0.0, 0.060), (0.012, 0.060), (0.016, 0.055), (0.016, 0)], 10 if low else 20, 1, SUN, 40)
    with flat(m, 0, 0.0175, 0):  # a cat's paw
        plate(m, "paint", oval(0, -0.012, 0.024, 0.018, 7 if low else 12), 0, INK)
        for x, y in ((-0.031, 0.009), (-0.012, 0.027), (0.012, 0.027), (0.031, 0.009)):
            plate(m, "paint", oval(x, y, 0.0085, 0.0105, 5 if low else 8), 0, INK)
    return m


BALL, MOUTH = 0.065, 0.215


def tube(low):
    m = kit.Mesh(low)
    n = 12 if low else 22
    t = np.linspace(-PI / 2, 0.45, 4 if low else 8)
    m.lathe("paint", (0, 0, 0), [(BALL * math.sin(a), BALL * math.cos(a) if a > -PI / 2 else 0) for a in t], n, 1, TEAL, 60)
    m.lathe("paint", (0, 0, 0), [(0.026, 0.0600), (0.030, 0.0635), (0.042, 0.0635), (0.046, 0.0585)], n, 1, BRASS, 40)
    y = np.linspace(0.044, MOUTH, 6)
    r = np.linspace(0.0525, 0.0725, 6)
    for i in range(5):
        m.lathe("paint", (0, 0, 0), [(y[i], r[i]), (y[i + 1], r[i + 1])], n, 1, (CORAL, CREAM)[i % 2])
    m.lathe("paint", (0, 0, 0), [(MOUTH - 0.012, 0.0722), (MOUTH - 0.010, 0.0780), (MOUTH, 0.0780), (MOUTH, 0.0660), (MOUTH - 0.035, 0.0620), (MOUTH - 0.035, 0)], n, 1, SUN, 40)
    return m


def lid(low):
    m = kit.Mesh(low)
    n = 12 if low else 22
    m.lathe("paint", (0, 0, 0), [(-0.006, 0), (-0.006, 0.064), (0.002, 0.064), (0.002, 0.074), (0.009, 0.072), (0.020, 0.045), (0.024, 0)], n, 1, TEAL, 40)
    m.lathe("paint", (0, 0.034, 0), [(-0.014, 0), (-0.010, 0.010), (0, 0.015), (0.010, 0.010), (0.014, 0)], 8, 1, SUN)
    return m


def confetti(low):
    """Paper in the air as far as it goes; the game scales it up from nothing."""
    m = kit.Mesh(low)
    rng = np.random.default_rng(7)
    tints = (CORAL, SUN, TEAL, CREAM, BLUE)
    k = 14 if low else 32
    for i in range(k):
        up = (i + 0.5) / k * 0.92 + 0.06
        a, q = i * 2.39996, 0.62 * rng.uniform(0.45, 1.0)
        out = math.sqrt(1 - up * up)
        with m.at((q * out * math.cos(a), q * up, q * out * math.sin(a)), yaw=rng.uniform(0, TAU), pitch=rng.uniform(-1.2, 1.2), roll=rng.uniform(0, PI)):
            w, h = rng.uniform(0.013, 0.020), rng.uniform(0.018, 0.027)
            shape = [(-w, -h), (w, -h), (w, h), (-w, h)] if i % 3 else [(-w, -h), (w, -h), (0, h)]
            plate(m, "paint", shape, 0.0006, tints[i % 5])
            with m.at(yaw=PI):
                plate(m, "paint", shape, 0.0006, tints[i % 5])
    for i in range(5):  # curls of paper ribbon
        a = i * TAU / 5 + 0.3
        t = np.linspace(0, 1, 5 if low else 15)
        c, s = math.cos(a), math.sin(a)
        far = 0.10 + 0.34 * t
        x, y, z = far * c + 0.035 * np.cos(t * 9) * s, 0.10 + 0.52 * t - 0.24 * t * t, far * s - 0.035 * np.cos(t * 9) * c
        y = y + 0.035 * np.sin(t * 9)
        P = np.stack([np.stack([x + e * s, y, z - e * c], -1) for e in (-0.009, 0.009)], 1)
        for side in (1, -1):
            m.grid("paint", P + [0, side * 0.0006, 0], (0, side, 0), None, tints[i], None)
    return m


if __name__ == "__main__":
    kit.export("prop/mousetrap", {"base": base, "hoop": hoop, "pedal": pedal}, reach=0.05, darkest=0.6, snap=True, pivots={"hoop": HINGE, "pedal": PEDAL})
    kit.export("prop/popper", {"tube": tube, "lid": lid, "confetti": confetti}, reach=0.05, ground=False, darkest=0.6, snap=True, pivots={"lid": (0, MOUTH, 0), "confetti": (0, MOUTH, 0)})
