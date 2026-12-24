"""The ginger cat with the net and the grey mouse with the backpack.

    blender -b --factory-startup --python-exit-code 1 -P assets/blender/characters.py -- [cat|mouse] [--draft] [--out DIR]

Shapes and paint of both. sculpt.py explains the frame and the units, skin.py writes the file, performance.py
moves them.
"""
import math
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from sculpt import Air, Ball, Box, F, Sculpt, Tube, dome, linear, mix, model, noise, smooth, spun, strands, unit, unwrap  # noqa: E402
from skin import Look, write  # noqa: E402

SIDES = (1, -1)
CREAM, ROSE, INK, WHITE = linear(0xFFEFD6), linear(0xF08C8C), linear(0x241722), linear(0xFFFDF8)


def lerp(a, b, t):
    return a + (b - a) * np.asarray(t)[:, None]


def flat(p, c):
    return np.broadcast_to(np.asarray(c, F), (len(p), 3)).copy()


def spot(p, at, r):
    """0 in the middle of an ellipsoid, 1 on its surface."""
    return np.linalg.norm((p - np.array(at, F)) / np.array(r, F), axis=1)


def dots(p, x, y, z):
    """The three spots the whiskers grow from."""
    out = np.zeros(len(p), F)
    for dx, dy in ((0, 4), (17, -5), (24, 13)):
        out = np.maximum(out, (1 - smooth(np.hypot(p[:, 0] - x - dx, p[:, 1] - y - dy), 3.2, 5.4)) * (p[:, 2] < z + 60))
    return out


# ---- materials

class Fur(Look):
    """Hair along the flow of the sculpture. dye(p, c, comb) -> colour, where comb moves a point along the hair by up to its length."""

    def __init__(self, solid, dye, hair=5.0, length=42.0, depth=1.5, bare=None, rough=0.8, **more):
        super().__init__(self.dyed, self.raised, self.ready, rough=rough, **more)
        self.solid, self.dye, self.hair, self.length, self.depth, self.bare = solid, dye, hair, length, depth, bare

    def ready(self, p, c):
        f = self.solid.flow(p)
        f = f - c.n * (f * c.n).sum(1, keepdims=True)
        # Hair is never quite straight.
        f = unit(f + 0.45 * (np.stack([noise(p, 38, k) for k in (1, 2, 3)], 1) - 0.5))
        c.flow = unit(f - c.n * (f * c.n).sum(1, keepdims=True))
        c.bare = self.bare(p, c) if self.bare else np.zeros(len(p), F)

    def raised(self, p, c):
        h = strands(p, c.flow, self.hair, self.length, 0) + 0.7 * strands(p, c.flow, self.hair * 2.6, self.length * 2, 4)
        return h * self.depth * (1 - 0.88 * c.bare)

    def dyed(self, p, c):
        s = strands(p, c.flow, self.hair, self.length, 0)
        clump = strands(p, c.flow, self.hair * 2.6, self.length * 2, 4)
        comb = p + c.flow * ((s - 0.5) * self.length * 0.5 + (clump - 0.5) * self.length * 0.6)[:, None]
        rgb = self.dye(comb, c, p)
        k = (1 - 0.8 * c.bare) * 0.5
        rgb = rgb * (1 + k * (0.62 * (s - 0.5) + 0.42 * (clump - 0.5)))[:, None]
        c.rough = mix(self.rough, 0.62, c.bare) - 0.1 * (s - 0.5)
        return rgb


class Knit(Look):
    """Knitted wool. grid(p) -> (stitches along the row, rows, ...), as numbers that count them."""

    def __init__(self, grid, dye, depth=2.4, **more):
        super().__init__(self.dyed, self.raised, grid=grid, rough=0.92, **more)
        self.dye, self.depth = dye, depth

    @staticmethod
    def stitch(at):
        u, v = at[:2]
        x = u - np.floor(u) - 0.5
        # Two legs of a V in every stitch.
        y = v + 1.1 * np.abs(x)
        y = y - np.floor(y) - 0.5
        leg = np.abs(np.abs(x) - 0.25) / 0.25
        return np.sqrt(np.clip(1 - 0.85 * leg**2, 0, 1)) * (0.45 + 0.55 * np.sqrt(np.clip(1 - (2 * y) ** 2, 0, 1)))

    def raised(self, at, c):
        return self.depth * self.stitch(at)

    def dyed(self, p, c):
        k = self.stitch(c.at)
        fuzz = noise(p, 3, 8) - 0.5
        return self.dye(p, c) * (0.62 + 0.46 * k + 0.14 * fuzz)[:, None]


def weave(p, size):
    return np.sin(p[:, 0] * TAU / size) * np.sin(p[:, 1] * TAU / size) + 0.6 * np.sin((p[:, 2] + p[:, 1]) * TAU / size)


TAU = 2 * math.pi


class Cloth(Look):
    """Canvas."""

    def __init__(self, dye, size=6.0, depth=0.5, **more):
        super().__init__(lambda p, c: dye(p, c) * (1 + 0.07 * weave(p, size) + 0.12 * (noise(p, 26, 3) - 0.5))[:, None],
                         lambda p, c: depth * weave(p, size) + 1.2 * noise(p, 30, 2), rough=0.88, **more)


class Leather(Look):
    def __init__(self, colour, stitch=None, **more):
        rgb = linear(colour)

        def dye(p, c):
            worn = noise(p, 22, 6) * 0.5 + noise(p, 7, 7) * 0.5
            c.rough = 0.5 + 0.25 * worn
            out = flat(p, rgb) * (0.72 + 0.6 * worn)[:, None]
            if stitch:
                out = lerp(out, linear(0xF3DDAA), stitch(p))
            return out

        super().__init__(dye, lambda p, c: 1.1 * noise(p, 5, 7) + 1.5 * noise(p, 16, 6) + (2.0 * stitch(p) if stitch else 0), rough=0.6, **more)


def gloss(colour, rough=0.12, metal=0.0, **more):
    rgb = linear(colour) if isinstance(colour, int) else colour
    return Look(lambda p, c: flat(p, rgb), rough=rough, metal=metal, **more)


def brass(**more):
    def dye(p, c):
        c.rough = 0.26 + 0.2 * noise(p, 14, 3)
        return flat(p, linear(0xF2B33A)) * (0.85 + 0.3 * noise(p, 20, 2))[:, None]
    return Look(dye, lambda p, c: 0.5 * noise(p, 9, 2), rough=0.3, metal=0.85, **more)


# ---- parts both have

ARM_DOWN = np.array([0.64, -0.768, 0.0])


def limbs(b, cat):
    """Arms, legs and hands on a body sculpture; returns the frame of the hands."""
    k = 1.0
    if cat:
        shoulder, upper, fore, r = np.array([126, 602, -4]), 138, 128, (62, 55, 47, 50, 41)
    else:
        shoulder, upper, fore, r = np.array([102, 510, -2]), 108, 98, (50, 43, 37, 39, 31)
    elbow = shoulder + ARM_DOWN * upper + np.array([0, 0, 6])
    d = unit(ARM_DOWN + np.array([0, 0, -0.16]))
    wrist = elbow + d * fore
    b.add(Tube([(*(shoulder - ARM_DOWN * 34), r[0] * 0.9), (*(shoulder + ARM_DOWN * 14), r[0]), (*mix(shoulder, elbow, 0.55), r[1]),
                (*elbow, r[2]), (*mix(elbow, wrist, 0.45), r[3]), (*wrist, r[4])]),
          [{"chest": 0.75, "arm1": 0.25}, "arm1", "arm1", {"arm1": 1, "forearm1": 1}, "forearm1", {"forearm1": 3, "hand1": 1}], k=46 if cat else 34, tag="arm")
    # The palm looks at the body, and the fingers close round something that runs along z.
    palm = np.array([d[1], -d[0], 0]) / math.hypot(d[0], d[1])
    s = 1.0 if cat else 0.8
    middle = wrist + d * (44 * s)
    bare = "paw"
    turn = (0, 0, math.atan2(d[1], d[0]) + math.pi / 2)
    b.add(Ball(middle, (43 * s, 52 * s, 55 * s), turn, flow=d), "hand1", k=16 * s, tag=bare)
    hold = middle + palm * 47 * s + d * 16 * s
    for i, z in enumerate((-37, 0, 37) if cat else (-39, -13, 13, 39)):
        fat, reach = (25, 1.0 - 0.1 * abs(i - 1)) if cat else (17.5, 1.12 - 0.09 * abs(i - 1.5))
        a = middle + np.array([0, 0, z * s])
        b.add(Tube([(*(a + d * 30 * s), fat * s), (*(a + d * 62 * s * reach + palm * 14 * s), fat * s * 1.05),
                    (*(a + d * 63 * s * reach + palm * 56 * s), fat * s), (*(a + d * 34 * s * reach + palm * 84 * s), fat * s * 0.86)]),
              ["hand1", {"hand1": 1, "fingers1": 1}, "fingers1", "fingers1"], k=9 * s, tag=bare)
    b.add(Tube([(*(middle - d * 14 * s + np.array([0, 0, -34 * s])), 24 * s), (*(middle - d * 2 * s + palm * 26 * s + np.array([0, 0, -58 * s])), 23 * s),
                (*(middle + d * 14 * s + palm * 48 * s + np.array([0, 0, -58 * s])), 19 * s)]), ["hand1", "hand1", "hand1"], k=14 * s, tag=bare)
    return dict(shoulder=shoulder, elbow=elbow, wrist=wrist, middle=middle, hold=hold, palm=palm, d=d)


def eye(pieces, bones, at, r, iris, lid, turn, low=0.45):
    """Both eyes: a glossy ball, two lids that turn about its middle, and a glint on each side of its own."""
    turn_in = (0, turn, 0)
    ball = Look(iris, rough=0.06, reach=26, shade=0.75)
    pieces.append(spun("eye", at, dome(r, 0, math.pi * 0.62, 7), "eye1", bones, ball, n=18, turn=turn_in, mirror=True, density=2.1, low=low))
    for name, top in (("lid1", True), ("low1", False)):
        far = 1.42 if top else 1.15
        a, shell = np.linspace(0, far, 5), r * 1.085
        rows = [(shell * math.sin(x), -shell * math.cos(x)) for x in a]
        # The edge turns in to the ball.
        rows += [(r * 1.05 * math.sin(far + 0.075), -r * 1.05 * math.cos(far + 0.075)), (r * 0.985 * math.sin(far + 0.03), -r * 0.985 * math.cos(far + 0.03))]
        pole = (math.pi / 2, 0, 0) if top else (-math.pi / 2, 0, 0)
        pieces.append(spun(name, at, rows, name, bones, lid(top), n=14, turn=pole, mirror=True, density=1.0, low=low))


def glints(pieces, bones, at, r, turn, size=1.0):
    """The light of the window in both eyes, on the same side of each."""
    look = Look(lambda p, c: flat(p, (1, 1, 1)), rough=0.3, shade=0)
    for s in SIDES:
        for (ax, ay, k) in ((-0.32, 0.42, 0.215), (0.34, -0.32, 0.09)):
            v = unit(np.array([math.sin(ax + 0.0) * math.cos(ay), math.sin(ay), -math.cos(ax) * math.cos(ay)]))
            place = np.array([at[0] * s, at[1], at[2]]) + v * r * 0.985
            pieces.append(spun("glint", place, [(0, -r * 0.055), (r * k * 0.7 * size, -r * 0.046), (r * k * size, -r * 0.012)], f"eye{s}" if s == 1 else "eye-1", bones, look,
                               n=12, turn=(math.asin(v[1]), -math.atan2(v[0], -v[2]), 0), density=0.8, keep_low=k > 0.2, low=1))


def whiskers(pieces, bones, roots, look):
    for i, (a, b, c) in enumerate(roots):
        t = Tube([(*a, 2.6), (*b, 1.9), (*c, 0.6)], fine=3)
        P, T, N = [], [], []
        for j, (q, r, d) in enumerate(zip(t.P, t.R, t.along)):
            u = unit(np.cross(d, (0, 1, 0)))
            w = np.cross(d, u)
            for k in range(3):
                n = u * math.cos(k * TAU / 3) + w * math.sin(k * TAU / 3)
                P.append(q + n * r)
                N.append(n)
                if j:
                    e, f = 3 * j + k, 3 * j + (k + 1) % 3
                    T += [(e, f, f - 3), (e, f - 3, e - 3)]
        from sculpt import Piece
        P, N, T = np.array(P, F), np.array(N, F), np.array(T)
        n = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])
        if (n * N[T].sum(1)).sum() < 0:
            T = T[:, ::-1]
        W = np.zeros((len(P), len(bones)), F)
        W[:, bones.index("head")] = 1
        uv = np.column_stack([np.tile([0, 2.0, 4.0], len(t.P)), np.repeat(np.arange(len(t.P)) * 3.0, 3)]).astype(F)
        pieces.append(Piece(f"whisker{i}", P, T, N, W, look, True, uv=uv, density=0.3, keep_low=False))


def brow(pieces, bones, rows, colour, solid=None):
    s = Sculpt()
    s.add(Tube(rows, flat=0.55, face=(0, 0.2, -1)), "brow1")
    rgb = linear(colour)
    look = Look(lambda p, c: flat(p, rgb) * (0.7 + 0.6 * strands(p, np.array([1, 0.1, 0], F), 4, 30))[:, None],
                lambda p, c: 2.2 * strands(p, np.array([1, 0.1, 0], F), 5, 34), rough=0.75, reach=20, shade=0.5)
    x = [r[0] for r in rows]
    y = [r[1] for r in rows]
    z = [r[2] for r in rows]
    pieces.append(model(s, "brow", (0, min(y) - 40, min(z) - 40), (max(x) + 40, max(y) + 40, max(z) + 40), 2.5, 220, bones, look, density=0.9, low=0.5, labels=lambda p, n: (n[:, 2] > 0).astype(int)))


def around(tube, back):
    """Where a tube is cut open: the angle about its path, measured from the side away from `back`."""
    def angle(p):
        _, i, t = tube._near(p)
        a = unit(tube.P[-1] - tube.P[0])
        v = p - tube.P[i] - t[:, None] * (tube.P[i + 1] - tube.P[i])
        n = -unit(np.array(back) - a * (np.array(back) @ a))
        return np.arctan2(v @ np.cross(a, n), v @ n)
    return angle


# ---- the cat

ORANGE, RUST, AMBER = linear(0xF4892E), linear(0xA9431A), linear(0xFFB45C)


def cat(draft):
    bones = [("pose", "", (0, 0, 0)), ("torso", "pose", (0, 330, 0)), ("chest", "torso", (0, 520, -4)), ("head", "chest", (0, 716, -24)), ("jaw", "head", (0, 792, -92)),
             ("cap", "head", (-20, 985, -30)), ("cap2", "cap", (-122, 1088, 26)), ("cap3", "cap2", (-240, 1040, 66))]
    for s, n in ((1, "1"), (-1, "-1")):
        bones += [("ear" + n, "head", (s * 128, 950, -24)), ("eye" + n, "head", (s * 84, 872, -136)), ("lid" + n, "head", (s * 84, 872, -136)), ("low" + n, "head", (s * 84, 872, -136)),
                  ("brow" + n, "head", (s * 86, 946, -176)),
                  ("leg" + n, "pose", (s * 96, 324, 0)), ("shin" + n, "leg" + n, (s * 96, 186, -20)), ("foot" + n, "shin" + n, (s * 96, 62, 0)), ("toes" + n, "foot" + n, (s * 100, 26, -84))]
    b = Sculpt()
    # A pear: heavy below, with a small chest.
    b.add(Ball((0, 318, 14), (172, 108, 150), flow=(0, -1, 0.3)), {"pose": 0.5, "torso": 0.5}, tag="torso")
    b.add(Ball((0, 398, -26), (202, 150, 184), flow=(0, -1, 0.15)), "torso", k=60, tag="torso")
    b.add(Ball((0, 566, -4), (134, 118, 116), flow=(0, -1, 0)), "chest", k=110, tag="torso")
    b.add(Tube([(0, 628, -12, 84), (0, 700, -26, 72), (0, 760, -36, 84)]), ["chest", {"chest": 1, "head": 1}, "head"], k=50, tag="neck")
    hand = limbs(b, True)
    # Haunches that run into the body, a knee, an ankle.
    leg = b.add(Tube([(84, 352, 12, 84), (96, 286, 4, 90), (100, 222, -10, 70), (99, 180, -18, 57), (98, 122, -6, 49), (98, 74, 4, 49)]),
                [{"torso": 0.6, "leg1": 0.4}, "leg1", "leg1", {"leg1": 1, "shin1": 1}, "shin1", {"shin1": 2, "foot1": 1}], k=44, tag="leg", soft=False)
    b.add(Ball((99, 48, 20), (54, 48, 54), flow=(0, -0.3, -1)), "foot1", k=26, tag="foot")
    b.add(Ball((102, 44, -48), (66, 46, 86), (0, -0.1, 0), flow=(0, -0.2, -1)), {"foot1": 0.75, "toes1": 0.25}, k=30, tag="foot")
    for x, z, r in ((52, -112, 32), (104, -126, 35), (154, -106, 31)):
        b.add(Ball((x, 34, z), (r, 34, 42), (0.12, -0.1, 0), flow=(0, -0.3, -1)), "toes1", k=11, tag="foot")
    # A tail like a question mark.
    tail = b.add(Tube([(0, 306, 96, 50), (0, 280, 176, 47), (0, 292, 266, 49), (0, 352, 336, 49), (0, 438, 368, 48), (0, 524, 362, 47), (0, 588, 326, 42), (0, 606, 284, 30)]),
                 [{"pose": 0.6, "tail": 0.4}, "tail", {"tail": 1, "tail2": 1}, "tail2", {"tail2": 1, "tail3": 1}, "tail3", {"tail3": 1, "tip": 2}, "tip"], k=34, tag="tail")
    bones += [("tail", "pose", (0, 300, 118)), ("tail2", "tail", (0, 292, 262)), ("tail3", "tail2", (0, 438, 368)), ("tip", "tail3", (0, 560, 346))]

    # The head: a broad skull with full cheeks.
    out = (0, 850, -170)
    b.add(Ball((0, 862, -28), (212, 150, 172), away=out), "head", k=40, tag="head")
    b.add(Ball((106, 802, -56), (122, 98, 120), away=out), "head", k=70, tag="head", soft=True)
    b.add(Ball((0, 764, -98), (124, 58, 100), away=out), {"head": 0.6, "jaw": 0.4}, k=50, tag="head")
    b.add(Ball((86, 922, -138), (72, 28, 44), (0, -0.3, -0.12), away=out), "head", k=34, tag="head")
    # Tufts grow back from the cheeks.
    for row in ([(182, 800, -40, 52), (218, 782, -26, 35), (244, 772, -12, 13)],):
        b.add(Tube(row), "head", k=30, tag="head")
    b.add(Ball((0, 856, -176), (44, 44, 40), away=(0, 850, -100)), "head", k=30, tag="head")
    b.add(Ball((46, 814, -198), (66, 43, 56), (0, 0, -0.06), away=(0, 838, -200)), "head", k=9, tag="muzzle", soft=False)
    b.add(Ball((0, 760, -172), (62, 31, 54), away=(0, 838, -200)), "jaw", k=10, tag="muzzle")
    smile = b.cut(Tube(b.on([(0, 796, -244, 6), (18, 780, -240, 8), (42, 776, -230, 8), (68, 786, -210, 7), (90, 806, -186, 5), (102, 826, -168, 2)])), k=6, tag="mouth")
    gape = b.cut(Ball((0, 776, -206), (32, 11, 48), (0.1, 0, 0)), k=6)
    b.cut(Ball((84, 872, -136), 75), k=12)
    # Ears: thick, hollow, bent a little outwards.
    ear = b.add(Tube([(132, 924, -20, 78), (152, 980, -22, 64), (178, 1030, -18, 42), (200, 1062, -12, 20), (208, 1074, -9, 9)], flat=[0.62, 0.46, 0.44, 0.5, 0.7], face=(0.22, 0.05, -1)),
                ["head", {"head": 1, "ear1": 2}, "ear1", "ear1", "ear1"], k=16, tag="ear")
    hollow = Tube([(136, 948, -66, 52), (156, 990, -56, 42), (180, 1030, -42, 24), (194, 1050, -32, 8)], flat=[0.6, 0.6, 0.55, 0.5], face=(0.22, 0.05, -1))
    b.cut(hollow, k=8)

    names = None
    pieces = []

    def cream(p, q, c):
        """Where the coat is cream; p has been combed."""
        front = smooth(-q[:, 2], 10, 70)
        belly = 1 - smooth(spot(p, (0, 424, -150), (138, 186, 400)), 0.86, 1.05)
        tight = front * belly * (np.abs(q[:, 0]) < 160)
        face = 1 - smooth(np.minimum.reduce([spot(p, (46, 802, -200), (76, 60, 84)), spot(p, (0, 762, -170), (100, 52, 110)), spot(p, (0, 846, -225), (24, 52, 50))]), 0.88, 1.06)
        paws = np.maximum(smooth(((p - hand["wrist"]) @ hand["d"]), -26, -8) * ((c.tag == "arm") | (c.tag == "paw")), smooth(-p[:, 1], -92, -78) * (q[:, 2] < 90))
        end = smooth(tail.param(p)[0], 508, 522) * (q[:, 2] > 150)
        return np.clip(tight + face + paws + end, 0, 1)

    def stripes(p, q, c):
        x, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]
        out = np.zeros(len(p), F)
        body = (q[:, 1] < 650) & (q[:, 0] < 215)
        # Bands from the spine round the sides, each a wedge that runs out.
        round_ = np.arctan2(x, np.maximum(z + 40, -300))
        for y0, wide, far in ((604, 19, 1.6), (522, 23, 1.95), (438, 25, 2.05), (356, 22, 1.9)):
            half = wide * (1 - smooth(round_, 0.2, far))
            out = np.maximum(out, body * smooth(half, 3, 9) * (1 - smooth(np.abs(y - y0 + 26 * round_**2 * 0.5) - half, -4, 4)) * (round_ < far))
        spine = body * (1 - smooth(np.abs(x) - 13, -5, 5)) * (z > 0) * (y > 330)
        out = np.maximum(out, spine)
        limb = (q[:, 0] > 150) & (q[:, 1] > 330) & (q[:, 1] < 640) & (c.tag == "arm")
        t = (p - hand["shoulder"]) @ ARM_DOWN
        side = smooth(unit(c.n) @ unit(np.array([0.7, 0.5, 0.35])), -0.35, 0.3)
        for t0 in (44, 118, 190):
            out = np.maximum(out, limb * smooth(side, 0.2, 0.5) * (1 - smooth(np.abs(t - t0) - 14 * side, -5, 4)) * (side > 0.05))
        low = c.tag == "leg"
        side = smooth(unit(c.n) @ unit(np.array([0.8, 0, 0.6])), -0.3, 0.35)
        for y0 in (240, 158):
            out = np.maximum(out, low * smooth(side, 0.2, 0.5) * (1 - smooth(np.abs(y - y0 + 12 * (1 - side)) - 14 * side, -5, 4)) * (side > 0.05))
        s = tail.param(p)[0]
        on = c.tag == "tail"
        for s0 in (150, 250, 350, 446):
            out = np.maximum(out, on * (1 - smooth(np.abs(s - s0) - 22, -5, 5)))
        head = (c.tag == "head") | (c.tag == "muzzle")
        # Three strokes on the brow, two on each cheek, bars down the back of the head.
        up = head & (z < 0) & (y > 890)
        for x0, lean, w in ((0, 0, 11), (42, 0.32, 10)):
            out = np.maximum(out, up * (1 - smooth(np.abs(x - x0 - lean * (y - 930)) - w * smooth(y, 888, 936), -3, 4)))
        for y0, rise in ((846, 0.10), (806, -0.12)):
            half = 13 * smooth(x, 128, 186)
            out = np.maximum(out, head * smooth(half, 2, 6) * (z < 60) * (1 - smooth(np.abs(y - y0 - rise * (x - 150)) - half, -4, 4)) * (x > 128))
        rear = head & (q[:, 2] > 20)
        for y0 in (900, 842, 784):
            half = 14 * (1 - smooth(x, 60, 190))
            out = np.maximum(out, rear * smooth(half, 2, 6) * (1 - smooth(np.abs(y - y0 + 0.0016 * x * x) - half, -5, 5)) * (x < 185))
        return out

    def dye(p, c, q):
        light = cream(p, q, c)
        up = smooth(q[:, 1], 80, 700)
        rgb = lerp(flat(p, mix(ORANGE, AMBER, 0.12)), mix(ORANGE, RUST, 0.2), 0.75 * smooth(c.n[:, 2], -0.2, 0.9) * (0.6 + 0.4 * up))
        rgb = lerp(rgb, AMBER, 0.45 * smooth(-c.n[:, 1], 0.1, 0.9) + 0.25 * smooth(spot(q, (0, 830, -200), (190, 130, 110)), 1.2, 0.7))
        rgb = lerp(rgb, RUST, 0.93 * stripes(p, q, c))
        rgb = lerp(rgb, CREAM, light)
        # Pink inside the ears and under the paws, dark in the mouth.
        rgb = lerp(rgb, ROSE, c.pink)
        rgb = lerp(rgb, RUST, dots(q, 46, 816, -254))
        rgb = lerp(rgb, linear(0x5A1A20), c.mouth)
        rgb = lerp(rgb, INK, 0.9 * c.rim)
        return rgb

    def bare(p, c):
        c.tag = b.tags(p)
        c.pink = smooth(-hollow(p), -7, 3) * (p[:, 1] > 935)
        pads = np.zeros(len(p), F)
        inner = (hand["palm"] @ c.n.T > 0.2)
        at = hand["middle"] + hand["palm"] * 40
        pads = np.maximum(pads, inner * (1 - smooth(spot(p, at, (34, 34, 30)), 0.85, 1.0)))
        under = c.n[:, 1] < -0.55
        for x, z, r in ((52, -122, 17), (104, -138, 19), (154, -116, 17), (101, -48, 36)):
            pads = np.maximum(pads, under * (p[:, 1] < 30) * (1 - smooth(np.hypot(p[:, 0] - x, p[:, 2] - z) / r, 0.85, 1.05)))
        c.pink = np.maximum(c.pink, pads)
        c.mouth = np.maximum(smooth(-smile(p), -4, 1), smooth(-gape(p), -4, 1))
        c.rim = 1 - smooth(np.linalg.norm(p - np.array([84, 872, -136], F), axis=1), 75, 80)
        return np.maximum.reduce([c.pink, c.mouth, c.rim])

    label = {"torso": 0, "neck": 0, "arm": 1, "paw": 2, "leg": 0, "foot": 4, "tail": 5, "head": 6, "muzzle": 6, "ear": 7}

    def labels(p, n):
        t = b.tags(p)
        out = np.array([label[x] for x in t])
        out[(out == 7) & (n[:, 2] > 0.0)] = 8
        out[(out == 2) & (n @ hand["palm"].astype(F) > 0.15)] = 3
        out[(out == 4) & (n[:, 1] < -0.5)] = 9
        out[(out == 6) & (n[:, 2] > 0.25) & (p[:, 2] > -10)] = 10
        out[(t == "leg") & (p[:, 1] < 300)] = 11
        out[t == "tail"] = 20 + (tail.param(p[t == "tail"])[0] / 190).astype(int)
        return out

    arm = [o[1] for o in b.ops if o[4] == "arm"][0]
    cut_arm, cut_leg = around(arm, (-1, -0.4, 0.3)), around(leg, (-1, 0, 0.2))

    def seams(p):
        t = b.tags(p)
        out = np.zeros(len(p), F)
        out[t == "arm"] = cut_arm(p[t == "arm"])
        low = (t == "leg") & (p[:, 1] < 300)
        out[low] = cut_leg(p[low])
        return out

    def detail(p):
        """Where triangles are kept."""
        face = (p[:, 1] > 740) & (p[:, 2] < -60)
        paws = b.tags(p)
        return np.where(face, 0.9, np.where((paws == "paw") | (paws == "ear") | (paws == "foot"), 0.62, 0.35))

    # What hangs on him has bones of its own.
    bones += hand_bones(hand)
    bones += [("scarf1", "chest", (-42, 640, 128)), ("scarf-1", "chest", (26, 650, 122))]
    grip = np.array(hand["hold"])
    # The stick can stretch: `hoop` sits at its end, and the paint of the wood between follows by its weight.
    bones += [("grip", "hand1", tuple(grip)), ("hoop", "grip", tuple(grip + np.array([0, 0, -404]))), ("bag", "hoop", tuple(grip + np.array([0, 20, -600])))]
    names = [x[0] for x in bones]
    d = 2.0 if draft else 1.0
    pieces.append(model(b, "body", (0, -8, -300), (440, 1100, 440), 3.4 * d, 8000, names, Fur(b, dye, bare=bare), keep=detail, labels=labels, seams=seams,
                        density=lambda l: {6: 1.5, 7: 1.0, 9: 0.55, 3: 0.8, 8: 0.75, 10: 0.85}.get(l, 1.0), low=0.27))

    # ---- eyes, nose and mouth
    centre, r = (84, 872, -136), 71
    look_at = 0.12

    def iris(p, c):
        v = (p - np.array(centre, F)) / r
        v = v @ np.array([[math.cos(look_at), 0, math.sin(look_at)], [0, 1, 0], [-math.sin(look_at), 0, math.cos(look_at)]], F).T
        x, y = v[:, 0] + 0.10, v[:, 1] - 0.02
        far = np.hypot(x, y)
        rgb = lerp(flat(p, linear(0xB6E34A)), linear(0x5FA52B), smooth(v[:, 1], -0.35, 0.75))
        ray = noise(np.column_stack([np.arctan2(y, x) * 14, far * 3, 0 * x]).astype(F), 1.0, 2)
        rgb *= (0.88 + 0.24 * ray)[:, None]
        rgb = lerp(rgb, linear(0xE9F59A), 0.7 * (1 - smooth(np.abs(np.hypot(x / 0.30, y / 0.52) - 1.12), 0.02, 0.2)))
        rgb = lerp(rgb, linear(0x20391A), smooth(np.hypot(v[:, 0], v[:, 1]), 0.80, 0.93))
        return lerp(rgb, linear(0x120C14), 1 - smooth(np.hypot(x / 0.27, y / 0.50), 0.95, 1.05))

    def lid(top):
        def paint(p, c):
            rgb = flat(p, mix(ORANGE, RUST, 0.12 if top else 0.0))
            far = np.abs(p[:, 1] - centre[1])
            edge = 1 - smooth(far, 4, 13) if top else 1 - smooth(np.abs(far - 0.4 * r), 0, 9)
            return lerp(rgb, linear(0x33161A), edge * (0.95 if top else 0.6))
        return Look(paint, lambda p, c: 1.2 * strands(p, np.array([0.3, 1, 0], F), 5, 30), rough=0.7, reach=24, shade=0.5)

    eye(pieces, names, centre, r, iris, lid, look_at)
    glints(pieces, names, centre, r, look_at)
    brow(pieces, names, [(34, 940, -200, 9), (62, 954, -202, 16), (100, 965, -188, 18), (138, 961, -160, 12), (162, 950, -136, 5)], 0x5E2413)

    nose = Sculpt()
    nose.add(Ball((0, 846, -240), (33, 17, 20)), "head")
    nose.add(Ball((0, 832, -240), (17, 17, 17)), "head", k=16)
    nose.crease(Ball((0, 815, -262), (1.5, 16, 14)), 4, 4)
    pieces.append(model(nose, "nose", (0, 800, -280), (60, 880, -200), 2.0, 260, names, Look(lambda p, c: lerp(flat(p, linear(0x3A1D25)), linear(0x7A4650), smooth(p[:, 1], 838, 866)), lambda p, c: 0.5 * noise(p, 4, 1), rough=0.22, shade=0.4), low=0.4, density=1.2))
    tongue = Sculpt()
    tongue.add(Ball((0, 768, -204), (26, 8, 34), (0.12, 0, 0)), "jaw")
    pieces.append(model(tongue, "tongue", (0, 750, -250), (50, 800, -140), 2.5, 80, names, gloss(0xF2787E, 0.35, shade=0.6), keep_low=False, density=0.7))
    ink = gloss(0x3A2026, 0.5, shade=0)
    whiskers(pieces, names, [((82, 812 + k * 13, -226), (170, 816 + k * 26, -206), (268, 806 + k * 46 - 10 * abs(k), -160)) for k in (-1, 0, 1)], ink)

    # ---- nightcap
    caps = Sculpt(mirror=False)
    path = caps.add(Tube([(0, 968, -38, 138), (-10, 1014, -28, 134), (-32, 1056, -10, 114), (-78, 1086, 14, 94), (-132, 1096, 36, 78), (-184, 1082, 56, 65), (-228, 1044, 70, 53), (-254, 990, 76, 42), (-264, 938, 74, 30), (-266, 906, 72, 24)], flat=[0.96] * 10, face=(0.3, 0.9, -0.2)),
                    ["head", {"head": 1, "cap": 1}, "cap", "cap", {"cap": 1, "cap2": 1}, "cap2", {"cap2": 1, "cap3": 1}, "cap3", "cap3", "cap3"])

    def folds(p):
        s, a, _ = path.param(p)
        fall = smooth(s, 150, 230) * (1 - smooth(s, 330, 420))
        return 7 * fall * np.sin(s / 13.5 + 1.2 * np.sin(a)) * (0.5 - 0.5 * np.cos(a - 2.6)) + 4 * np.sin(3 * a + s / 40) * smooth(s, 20, 90)

    caps.bend(folds)
    blue, pale = linear(0x2E4FB0), linear(0xFFF0D2)

    def bands(p, c):
        s = c.at[2] + 2.5 * (noise(p, 5, 3) - 0.5)
        k = np.mod(s - 58, 92) / 92
        return lerp(flat(p, blue), pale, smooth(np.abs(k - 0.5), 0.30, 0.33))

    pieces.append(model(caps, "cap", (-340, 850, -200), (170, 1190, 180), 4 * d, 1400, names, Knit(lambda p: (lambda s, a: (a * 60 / TAU, s / 11, s))(path.way(p), path.param(p)[1]), bands), density=0.8, low=0.27,
                        seams=lambda p: path.param(p)[1], labels=lambda p, n: (path.param(p)[0] < 6).astype(int)))
    cuff = Sculpt(mirror=False)
    ring = [(150 * math.sin(a), 950 + 9 * math.cos(a) - 10 * math.sin(a), -36 - 134 * math.cos(a), 33) for a in np.linspace(0, TAU, 17)]
    loop = cuff.add(Tube(ring, flat=0.74, face=(0, 1, 0), closed=True, fine=2), "head")

    def rib(p):
        s, a, _ = loop.param(p)
        return 4.5 * np.abs(np.sin(s * TAU / 58)) ** 0.7

    cuff.bend(rib)
    wool = lambda p, c: flat(p, pale)
    pieces.append(model(cuff, "cuff", (-210, 890, -230), (210, 1010, 160), 3.6 * d, 860, names, Knit(lambda p: (lambda s, a, _: (s / 14.5, a * 4))(*loop.param(p)), wool, 2.0), density=0.7, low=0.3,
                        seams=lambda p: np.where(np.abs(loop.param(p)[1]) > 0, loop.param(p)[1], 0), labels=lambda p, n: (loop.param(p)[2] > 8).astype(int)))
    pom = Sculpt(mirror=False)
    heart = np.array([-267, 872, 72], F)
    pom.add(Ball(heart, 52), "cap3")
    pom.bend(lambda p: 11 * (noise(unit(p - heart) * 100, 26, 4) - 0.5) + 6 * (noise(unit(p - heart) * 100, 12, 5) - 0.5))
    pieces.append(model(pom, "pompom", (-345, 795, -5), (-190, 950, 150), 3.6, 420, names, Look(lambda p, c: flat(p, pale) * (0.7 + 0.45 * noise(unit(p - heart) * 100, 8, 6) + 0.1 * noise(p, 3, 2))[:, None], lambda p, c: 5 * noise(unit(p - heart) * 100, 8, 6), rough=0.95), density=0.7, low=0.35))

    # ---- the collar: a woollen scarf in the player's colour, the bell in front, both ends down the back
    wrap = Sculpt(mirror=False)
    def hoop(y, rx, rz, r, tilt, roll, z0=-22):
        return [(rx * math.sin(a), y + tilt * math.cos(a) + roll * math.sin(a), z0 - rz * math.cos(a), r * (1 + 0.1 * math.sin(2 * a + roll))) for a in np.linspace(0, TAU, 17)]
    low_ring = wrap.add(Tube(hoop(655, 118, 112, 39, -13, 9), closed=True, fine=2), "chest")
    top_ring = wrap.add(Tube(hoop(697, 104, 100, 34, -8, -10), closed=True, fine=2), {"chest": 0.6, "head": 0.4}, k=5)
    knot = wrap.add(Ball((-8, 664, 112), (40, 34, 30), (0, 0, 0.25)), "chest", k=8)
    end_a = wrap.add(Tube([(-18, 664, 118, 24), (-44, 628, 144, 34), (-60, 566, 160, 43), (-70, 500, 172, 48), (-76, 440, 182, 51)], flat=[0.7, 0.36, 0.27, 0.24, 0.24], face=(-0.15, 0.25, 1), square=3), ["chest", {"chest": 1, "scarf1": 1}, "scarf1", "scarf1", "scarf1"], k=8)
    end_b = wrap.add(Tube([(6, 662, 118, 22), (26, 622, 140, 32), (38, 572, 150, 38), (46, 524, 162, 41)], flat=[0.7, 0.36, 0.28, 0.26], face=(0.2, 0.25, 1), square=3), ["chest", {"chest": 1, "scarf-1": 1}, "scarf-1", "scarf-1"], k=5)

    def gathers(p):
        out = 0
        for t, seed in ((low_ring, 0.0), (top_ring, 1.7)):
            d, s, a = t.both(p)
            near = np.exp(-np.abs(d) / 9)
            out = out + near * (4.5 * np.sin(2.6 * a + s / 34 + seed) + 3 * np.sin(4 * a - s / 25 + 2 * seed))
        return out

    wrap.bend(gathers)
    tubes = [low_ring, top_ring, end_a, end_b]

    def threads(p):
        D = np.stack([t(p) for t in tubes], 1).argmin(1)
        s, a = np.zeros(len(p), F), np.zeros(len(p), F)
        for i, t in enumerate(tubes):
            on = D == i
            if on.any():
                q = t.param(p[on])
                s[on] = q[0]
                a[on] = q[1] * 39 if i < 2 else (p[on] @ np.array([1, 0, 0], F))
        return s, a, D

    def wool_player(p, c):
        s, D = c.at[2], c.at[3]
        edge = np.zeros(len(p), F)
        for i, t in ((2, end_a), (3, end_b)):
            total = t.S[-1]
            edge = np.where((D == i) & (np.abs(s - total + 34) < 8), 1, edge)
            edge = np.where((D == i) & (np.abs(s - total + 60) < 4), 1, edge)
        # A dark edge below each turn: without it an orange scarf is lost on the ginger fur.
        round_ = np.arctan2(p[:, 0], -(p[:, 2] + 22))
        for i, (y, r, tilt, roll) in enumerate(((655, 39, -13, 9), (697, 34, -8, -10))):
            below = (y + tilt * np.cos(round_) + roll * np.sin(round_) - p[:, 1]) / r
            edge = np.where((D == i) & (below > 0.4), 1, edge)
        return lerp(flat(p, (0.93, 0.93, 0.93)), (0.36, 0.36, 0.36), edge)

    knit = Knit(lambda p: (lambda s, a, D: (a / 13, s / 11, s, D))(*threads(p)), wool_player, 2.4)
    pieces.append(model(wrap, "scarf", (-190, 380, -190), (190, 750, 240), 3.6 * d, 1800, names, knit, material="player", density=0.85, low=0.3, reach=10,
                        labels=lambda p, n: scarf_label(threads(p)[2], n, [t.param(p)[2] for t in tubes[:2]]), seams=lambda p: np.where(threads(p)[2] < 2, np.where(threads(p)[2] == 0, low_ring.param(p)[1], top_ring.param(p)[1]), 0)))
    fringe(pieces, names, [((-76, 440, 182), (1, -0.05, 0.1), 46, "scarf1", 7), ((46, 524, 162), (1, 0.1, 0), 36, "scarf-1", 6)])

    bell = Sculpt()
    bell.add(Ball((0, 626, -160), 34), "chest")
    bell.add(Tube([(40 * math.sin(a), 628, -160 - 40 * math.cos(a), 4) for a in np.linspace(0, TAU, 13)], closed=True, fine=2), "chest", k=4)
    bell.cut(Box((0, 604, -186), (17, 2.6, 20), 1.5), k=1)
    bell.cut(Ball((0, 606, -190), (6.5, 6.5, 14)), k=1)
    bell.add(Tube([(0, 664, -160, 5), (9, 672, -160, 5), (0, 682, -158, 5)]), "chest", k=2)
    pieces.append(model(bell, "bell", (0, 580, -215), (60, 700, -100), 2.0, 420, names, brass(), low=0.3, density=0.9))

    pieces += net(names, grip)
    solids = [b, caps, cuff, pom, wrap]
    return bones, pieces, Air(solids, (-350, -10, -320), (450, 1190, 450), 14.0 if draft else 8.0), hand


def scarf_label(who, n, rows):
    out = who.astype(int) * 10
    for i in (0, 1):
        out += np.where(who == i, (rows[i] / 5.34).astype(int), 0)
    return out + np.where(who > 1, (n[:, 2] > 0).astype(int), 0)


def fringe(pieces, names, ends, half=1.0):
    dark = Look(lambda p, c: flat(p, (0.42, 0.42, 0.42)) * (0.8 + 0.4 * noise(p, 4, 3))[:, None], rough=0.95, shade=0.6)
    for (at, side, wide, bone, count) in ends:
        at, side = np.array(at, F), unit(np.array(side))
        for k in range(count):
            x = (k / (count - 1) - 0.5) * 2 * wide * 0.86
            q = at + side * x + np.array([0, -4, 0])
            rows = [(0.5, 34 + 6 * math.sin(k * 2.1)), (7.5, 26), (6.4, 10), (4.6, -4)]
            pieces.append(spun("fringe", q, [(r * half, z * half) for r, z in rows], bone, names, dark, n=5, turn=(math.pi / 2, 0, 0.06 * math.sin(k * 3)), material="player", density=0.35, low=0.6))


def hand_bones(h):
    out = []
    for s, n in ((1, "1"), (-1, "-1")):
        m = np.array([s, 1, 1])
        out += [("arm" + n, "chest", tuple(h["shoulder"] * m)), ("forearm" + n, "arm" + n, tuple(h["elbow"] * m)), ("hand" + n, "forearm" + n, tuple(h["wrist"] * m)),
                ("fingers" + n, "hand" + n, tuple((h["middle"] + h["d"] * 46) * m))]
    return out


def net(names, grip):
    """The butterfly net, lying forward out of the fist: its bag goes up here and hangs behind the hoop once the paw is raised."""
    out = []
    s = Sculpt(mirror=False)
    z0 = grip[2]
    x, y = grip[0], grip[1]
    s.add(Tube([(x, y, z0 + 92, 17), (x, y, z0 + 60, 15), (x, y, z0 - 95, 14), (x, y, z0 - 404, 12)], fine=2), ["grip", "grip", "grip", "hoop"])
    s.add(Tube([(x, y, z0 + 104, 21), (x, y, z0 + 84, 21)], fine=1), "grip", k=4)
    s.add(Tube([(x, y, z0 - 392, 19), (x, y, z0 - 418, 21)], fine=1), "hoop", k=4)

    def ends(p):
        return ((p[:, 2] > z0 + 74) | (p[:, 2] < z0 - 384)).astype(F)

    def wood(p, c):
        e = ends(p)
        wrapped = ((p[:, 2] < z0 + 74) & (p[:, 2] > z0 - 84)).astype(F)
        grain = strands(p, np.array([0, 0, 1], F), 4, 90, 3)
        rgb = flat(p, linear(0xA85A32)) * (0.62 + 0.65 * grain)[:, None]
        rgb = lerp(rgb, linear(0xD9A24E) * 0.9, wrapped)
        a = np.arctan2(p[:, 1] - y, p[:, 0] - x)
        turn = np.abs(np.sin((p[:, 2] + a * 7) * math.pi / 14))
        rgb *= (1 - 0.5 * wrapped * (1 - smooth(turn, 0.05, 0.4)))[:, None]
        rgb = lerp(rgb, linear(0xF2B33A), e)
        c.rough, c.metal = mix(0.5, 0.28, e), 0.85 * e
        return rgb

    def turns(p, c):
        a = np.arctan2(p[:, 1] - y, p[:, 0] - x)
        wrapped = (p[:, 2] < z0 + 74) & (p[:, 2] > z0 - 84)
        return 2.4 * wrapped * np.abs(np.sin((p[:, 2] + a * 7) * math.pi / 14)) + 0.8 * strands(p, np.array([0, 0, 1], F), 4, 90, 3)

    out.append(model(s, "handle", (x - 30, y - 30, z0 - 450), (x + 30, y + 30, z0 + 135), 2.6, 420, names, Look(wood, turns, rough=0.5), low=0.35, density=0.5, seams=lambda p: np.arctan2(p[:, 1] - y, p[:, 0] - x)))
    # As wide as it catches: NET.hoop in src/shared/constants.ts.
    middle, R = np.array([x, y, z0 - 612], F), 170.0
    out += hoop_pieces(names, middle, R)
    return out


def hoop_pieces(names, middle, R):
    from sculpt import Piece
    out = []
    bone = lambda n, *w: np.stack([sum(np.eye(len(names), dtype=F)[names.index(b)] * k[i] for b, k in w) for i in range(n)])
    quarter = 9
    P, N, uv, T = [], [], [], []
    red = linear(0xC23B22)
    # The rim, one eighth of it in the map.
    m, k = 40, 8
    for q in range(8):
        base = len(P)
        for i in range(m // 8 + 1):
            a = TAU * (q * (m // 8) + i) / m
            radial = np.array([math.sin(a), 0, -math.cos(a)])
            for j in range(k + 1):
                b = TAU * j / k
                n = radial * math.cos(b) + np.array([0, 1, 0]) * math.sin(b)
                P.append(middle + radial * R + n * 14.5)
                N.append(n)
                uv.append((i * 31.0, j * 11.5))
        for i in range(m // 8):
            for j in range(k):
                a, b = base + i * (k + 1) + j, base + (i + 1) * (k + 1) + j
                T += [(a, b, b + 1), (a, b + 1, a + 1)]
    P, N, T = np.array(P, F), np.array(N, F), np.array(T)
    n = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])
    if (n * N[T].sum(1)).sum() < 0:
        T = T[:, ::-1]

    def lacquer(p, c):
        a = np.arctan2(p[:, 0] - middle[0], -(p[:, 2] - middle[2]))
        t = np.mod(a / (TAU / 16) + 0.5, 1) - 0.5
        band = (np.abs(t) < 0.16).astype(F)
        c.metal, c.rough = 0.8 * band, mix(0.32, 0.3, band)
        return lerp(flat(p, red) * (0.85 + 0.3 * noise(p, 18, 2))[:, None], linear(0xF2B33A) * 1.0, band)

    def bands(p, c):
        a = np.arctan2(p[:, 0] - middle[0], -(p[:, 2] - middle[2]))
        t = np.mod(a / (TAU / 16) + 0.5, 1) - 0.5
        return 3.0 * (np.abs(t) < 0.16) * (0.6 + 0.4 * np.abs(np.sin(t * 6 * math.pi / 0.32)))

    out.append(Piece("hoop", P, T, N, bone(len(P), ("hoop", np.ones(len(P)))), Look(lacquer, bands, rough=0.3, shade=0), uv=np.array(uv, F), low=0.45, density=0.8, repeat=8))

    # The bag, both sides, one quarter of it in the map.
    rows = [(0.985, 0), (0.955, 62), (0.87, 128), (0.71, 190), (0.47, 236), (0.2, 258), (0.0, 262)]
    P, N, uv, T, W = [], [], [], [], []
    per = 5
    for out_side in (1, -1):
        for q in range(4):
            base = len(P)
            for j, (f, h) in enumerate(rows):
                for i in range(per + 1):
                    a = TAU * (q * per + i) / (4 * per)
                    P.append(middle + np.array([math.sin(a) * R * f, h, -math.cos(a) * R * f + 0.22 * h]))
                    N.append(np.array([math.sin(a), 0.45 + j * 0.2, -math.cos(a)]) * out_side)
                    uv.append((i * 62.0, j * 48.0))
                    W.append(min(1, h / 190))
            for j in range(len(rows) - 1):
                for i in range(per):
                    a, b = base + j * (per + 1) + i, base + (j + 1) * (per + 1) + i
                    T += [(a, b, b + 1), (a, b + 1, a + 1)] if out_side == 1 else [(a, b + 1, b), (a, a + 1, b + 1)]
    P, N, T, W = np.array(P, F), unit(np.array(N)), np.array(T), np.array(W, F)
    keep = np.linalg.norm(np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]), axis=1) > 1e-2
    T = T[keep]
    n = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])
    wrong = (n * N[T].sum(1)).sum(1) < 0
    T[wrong] = T[wrong][:, ::-1]

    def cords(p, c):
        v = p - middle
        depth = v[:, 1]
        a = np.arctan2(v[:, 0], -(v[:, 2] - 0.22 * depth)) / TAU * 20
        # How far down the bag, along its cloth.
        f = np.interp(depth, [r[1] for r in rows], np.arange(len(rows))) * 0.8
        near = np.maximum(np.abs(np.mod(a + f, 1) - 0.5), np.abs(np.mod(a - f, 1) - 0.5))
        c.alpha = (near > 0.41).astype(F)
        c.alpha = np.maximum(c.alpha, (f < 0.12).astype(F))
        return flat(p, linear(0xF6E3B4)) * (0.75 + 0.4 * smooth(near, 0.38, 0.5))[:, None]

    out.append(Piece("bag", P, T, N, bone(len(P), ("hoop", 1 - W), ("bag", W)), Look(cords, rough=0.9, shade=0), uv=np.array(uv, F), low=1, density=0.9, repeat=8))
    return out


# ---- the mouse

GREY, DUSK, PALE, PINK = linear(0xA39A97), linear(0x6E6468), linear(0xFBF0DF), linear(0xF29C9C)


def mouse(draft):
    bones = [("pose", "", (0, 0, 0)), ("torso", "pose", (0, 272, 0)), ("chest", "torso", (0, 420, -2)), ("head", "chest", (0, 622, -20)), ("jaw", "head", (0, 740, -110))]
    for s, n in ((1, "1"), (-1, "-1")):
        bones += [("ear" + n, "head", (s * 122, 908, -14)), ("eye" + n, "head", (s * 92, 832, -142)), ("lid" + n, "head", (s * 92, 832, -142)), ("low" + n, "head", (s * 92, 832, -142)),
                  ("brow" + n, "head", (s * 92, 918, -176)),
                  ("leg" + n, "pose", (s * 82, 256, 0)), ("shin" + n, "leg" + n, (s * 84, 146, -18)), ("foot" + n, "shin" + n, (s * 84, 48, 4)), ("toes" + n, "foot" + n, (s * 90, 20, -96))]
    b = Sculpt()
    # A bean on big feet.
    b.add(Ball((0, 252, 14), (138, 90, 126), flow=(0, -1, 0.3)), {"pose": 0.5, "torso": 0.5}, tag="torso")
    b.add(Ball((0, 326, -14), (160, 126, 150), flow=(0, -1, 0.1)), "torso", k=50, tag="torso")
    b.add(Ball((0, 466, -4), (112, 106, 98), flow=(0, -1, 0)), "chest", k=100, tag="torso")
    b.add(Tube([(0, 540, -8, 74), (0, 610, -20, 66), (0, 670, -32, 70)]), ["chest", {"chest": 1, "head": 1}, "head"], k=40, tag="neck")
    hand = limbs(b, False)
    leg = b.add(Tube([(74, 282, 14, 70), (88, 226, 8, 78), (90, 172, -8, 56), (88, 138, -16, 40), (86, 92, -4, 30), (86, 58, 8, 31)]),
                [{"torso": 0.6, "leg1": 0.4}, "leg1", "leg1", {"leg1": 1, "shin1": 1}, "shin1", {"shin1": 2, "foot1": 1}], k=36, tag="leg")
    b.add(Ball((86, 35, 26), (41, 36, 44), flow=(0, -0.3, -1)), "foot1", k=16, tag="foot")
    b.add(Ball((91, 35, -48), (55, 35, 94), (0, -0.12, 0), flow=(0, -0.2, -1)), {"foot1": 0.7, "toes1": 0.3}, k=24, tag="foot")
    for x, z in ((56, -130), (101, -148), (143, -126)):
        b.add(Ball((x, 27, z), (28, 27, 48), (0.1, -0.14, 0), flow=(0, -0.3, -1)), "toes1", k=10, tag="foot")
    tail = b.add(Tube([(0, 262, 86, 38), (0, 226, 150, 27), (0, 200, 240, 23), (0, 214, 336, 20), (0, 286, 404, 18), (0, 384, 420, 16), (0, 480, 396, 14), (0, 560, 380, 11), (0, 622, 400, 7), (0, 644, 420, 4)]),
                 [{"pose": 0.6, "tail": 0.4}, "tail", "tail", {"tail": 1, "tail2": 1}, "tail2", {"tail2": 1, "tail3": 1}, "tail3", {"tail3": 1, "tip": 1}, "tip", "tip"], k=16, tag="tail")
    bones += [("tail", "pose", (0, 246, 108)), ("tail2", "tail", (0, 214, 336)), ("tail3", "tail2", (0, 384, 420)), ("tip", "tail3", (0, 560, 380))]

    out = (0, 790, -200)
    b.add(Ball((0, 814, -28), (212, 170, 180), away=out), "head", k=40, tag="head")
    b.add(Ball((98, 764, -64), (126, 104, 122), away=out), "head", k=74, tag="head", soft=True)
    # The snout runs out to a point with the nose on it.
    b.add(Tube([(0, 772, -120, 104), (0, 768, -200, 74), (0, 774, -262, 44)], flat=[0.86, 0.84, 0.9], face=(0, 1, 0.1)), ["head", "head", "head"], k=56, tag="head")
    b.add(Ball((36, 748, -226), (50, 36, 52), (0.1, 0.1, -0.1), away=(0, 790, -250)), "head", k=12, tag="muzzle")
    b.add(Ball((0, 702, -178), (56, 26, 62), (-0.12, 0, 0), away=(0, 790, -250)), "jaw", k=14, tag="muzzle")
    smile = b.cut(Tube(b.on([(0, 722, -262, 9), (24, 724, -254, 9), (46, 734, -238, 7.5), (66, 748, -218, 6), (84, 768, -194, 2)])), k=6)
    gape = b.cut(Ball((0, 724, -222), (34, 12, 50), (0.05, 0, 0)), k=6)
    b.add(Ball((94, 894, -128), (64, 24, 40), (0, -0.35, -0.1), away=out), "head", k=30, tag="head")
    for row in ([(170, 752, -56, 54), (200, 732, -42, 36), (222, 720, -30, 15)],):
        b.add(Tube(row), "head", k=30, tag="head")
    b.cut(Ball((92, 832, -142), 78), k=12)
    # Ears like saucers: a thick rim and a deep cup.
    face = unit(np.array([0.26, 0.08, -1]))
    yaw = -math.atan2(0.26, 1)
    b.add(Ball((190, 1000, 2), (146, 150, 38), (0.08, yaw, -0.2), away=(130, 890, 0)), "ear1", k=22, tag="ear")
    b.add(Tube([(120, 880, -14, 46), (148, 930, -6, 40)]), ["head", {"head": 1, "ear1": 1}], k=26, tag="ear")
    hollow = b.cut(Ball((187, 998, -46), (114, 120, 58), (0.08, yaw, -0.2)), k=16)

    def cream(p, q):
        front = smooth(-q[:, 2], 6, 56)
        belly = (1 - smooth(spot(p, (0, 340, -120), (112, 170, 400)), 0.86, 1.06)) * front * (np.abs(q[:, 0]) < 130)
        snout = 1 - smooth(np.minimum.reduce([spot(p, (30, 740, -226), (92, 62, 104)), spot(p, (0, 712, -170), (96, 46, 110)), spot(p, (0, 806, -240), (26, 58, 80))]), 0.88, 1.06)
        # Light rings keep the eyes readable from afar.
        ring = 1 - smooth(np.linalg.norm((p - np.array([94, 832, -142], F)) / np.array([1.0, 1.04, 1.0], F), axis=1), 84, 97)
        return np.clip(belly + snout + 0.85 * ring, 0, 1)

    def dye(p, c, q):
        rgb = lerp(flat(p, GREY), mix(GREY, DUSK, 0.62), smooth(c.n[:, 2], -0.1, 0.9))
        # A darker line down the back and over the head.
        rgb = lerp(rgb, DUSK, 0.75 * (1 - smooth(np.abs(p[:, 0]), 14, 46)) * smooth(q[:, 2] + 0.6 * (q[:, 1] - 880) * (q[:, 1] > 880), -20, 30) * (c.tag != "tail"))
        rgb = lerp(rgb, linear(0xC9BDB6), 0.6 * smooth(-c.n[:, 1], 0.1, 0.9) + 0.5 * (1 - smooth(spot(q, (80, 770, -160), (150, 100, 110)), 0.6, 1.2)))
        rgb = lerp(rgb, PALE, cream(p, q))
        blush = 1 - smooth(spot(q, (138, 752, -136), (46, 32, 60)), 0.3, 1.1)
        rgb = lerp(rgb, linear(0xF59A8E), 0.6 * blush)
        skin = lerp(flat(p, PINK), linear(0xFFC4B4), 0.6 * smooth(c.n[:, 1], 0, 0.9))
        rgb = np.where(c.skin[:, None] > 0, rgb + (skin - rgb) * c.skin[:, None], rgb)
        # The cup of the ear is deeper pink towards its middle.
        deep = 1 - smooth(spot(q, (176, 972, -10), (110, 116, 120)), 0.15, 0.95)
        rgb = lerp(rgb, lerp(flat(p, linear(0xF7ABA4)), linear(0xE0716F), deep), c.cup)
        rgb = lerp(rgb, linear(0x9A5A4E), dots(q, 44, 754, -280))
        rgb = lerp(rgb, linear(0x5A1A20), c.mouth)
        return lerp(rgb, linear(0x33262B), 0.92 * c.rim)

    wrist_at, foot_top = hand["wrist"], 74

    def bare(p, c):
        c.tag = b.tags(p)
        edge = 10 * (noise(p, 12, 9) - 0.5)
        c.cup = smooth(-hollow(p), -9, 3) * (p[:, 1] > 860)
        hands = smooth((p - wrist_at) @ hand["d"] + edge, -8, 2) * ((c.tag == "arm") | (c.tag == "paw"))
        feet = smooth(foot_top - p[:, 1] + edge, -5, 5) * (p[:, 2] < 80) * (c.tag != "tail")
        s = tail.param(p)[0]
        c.skin = np.clip(hands + feet + (c.tag == "tail") * smooth(s + 2 * edge, 16, 60), 0, 1)
        c.mouth = np.maximum(smooth(-smile(p), -4, 1), smooth(-gape(p), -4, 1))
        c.rim = 1 - smooth(np.linalg.norm(p - np.array([92, 832, -142], F), axis=1), 78, 82)
        return np.maximum.reduce([c.cup, c.skin, c.mouth, c.rim])

    label = {"torso": 0, "neck": 0, "arm": 1, "paw": 2, "leg": 0, "foot": 4, "tail": 5, "head": 6, "muzzle": 6, "ear": 7}

    def labels(p, n):
        t = b.tags(p)
        out = np.array([label[x] for x in t])
        out[(out == 7) & (n @ -face.astype(F) > 0.1)] = 8
        out[(out == 2) & (n @ hand["palm"].astype(F) > 0.15)] = 3
        out[(out == 4) & (n[:, 1] < -0.5)] = 9
        out[(out == 6) & (n[:, 2] > 0.25) & (p[:, 2] > -10)] = 10
        out[(t == "leg") & (p[:, 1] < 236)] = 11
        out[t == "tail"] = 20 + (tail.param(p[t == "tail"])[0] / 170).astype(int)
        return out

    arm = [o[1] for o in b.ops if o[4] == "arm"][0]
    cut_arm, cut_leg = around(arm, (-1, -0.4, 0.3)), around(leg, (-1, 0, 0.2))

    def seams(p):
        t = b.tags(p)
        out = np.zeros(len(p), F)
        out[t == "arm"] = cut_arm(p[t == "arm"])
        low = (t == "leg") & (p[:, 1] < 236)
        out[low] = cut_leg(p[low])
        return out

    def detail(p):
        t = b.tags(p)
        face_ = (p[:, 1] > 680) & (p[:, 2] < -60) & (t != "ear")
        return np.where(face_, 0.9, np.where((t == "paw") | (t == "ear") | (t == "foot"), 0.62, 0.35))

    bones += hand_bones(hand)
    bones += [("scarf1", "chest", (96, 562, -128)), ("scarf-1", "chest", (70, 560, -136)), ("pack", "chest", (0, 540, 120))]
    names = [x[0] for x in bones]
    d = 2.0 if draft else 1.0
    pieces = [model(b, "body", (0, -8, -330), (380, 1180, 440), 3.4 * d, 8600, names, Fur(b, dye, bare=bare, hair=5.5, length=46, depth=1.6), keep=detail, labels=labels, seams=seams,
                    density=lambda l: {6: 1.5, 7: 0.95, 9: 0.55, 3: 0.8, 8: 0.7, 10: 0.85}.get(l, 0.8 if l >= 20 else 1.0), low=0.27)]

    centre, r = (92, 832, -142), 74
    look_at = 0.16

    def iris(p, c):
        v = (p - np.array(centre, F)) / r
        x, y = v[:, 0] + 0.07, v[:, 1]
        far = np.hypot(x, y)
        rgb = lerp(flat(p, linear(0xFFFAF0)), linear(0xE6D3CC), smooth(v[:, 1], 0.2, 0.8))
        brown = lerp(flat(p, linear(0x8A4E2C)), linear(0x3A1D16), smooth(y, -0.45, 0.35))
        rgb = lerp(rgb, brown, 1 - smooth(far, 0.655, 0.69))
        rgb = lerp(rgb, linear(0x1C0F12), smooth(far, 0.56, 0.63) * (1 - smooth(far, 0.67, 0.70)))
        return lerp(rgb, linear(0x100A0E), 1 - smooth(np.hypot(x, y - 0.02), 0.41, 0.45))

    def lid(top):
        def paint(p, c):
            rgb = flat(p, mix(GREY, linear(0xC9BDB6), 0.35))
            far = np.abs(p[:, 1] - centre[1])
            edge = 1 - smooth(far, 4, 13) if top else 1 - smooth(np.abs(far - 0.4 * r), 0, 9)
            return lerp(rgb, linear(0x33262B), edge * (0.95 if top else 0.55))
        return Look(paint, lambda p, c: 1.2 * strands(p, np.array([0.3, 1, 0], F), 5, 30), rough=0.75, reach=24, shade=0.5)

    eye(pieces, names, centre, r, iris, lid, look_at)
    glints(pieces, names, centre, r, look_at, 1.1)
    brow(pieces, names, [(54, 928, -200, 5), (76, 942, -194, 10), (106, 947, -178, 11), (134, 938, -152, 8), (150, 928, -136, 4)], 0x4B3F43)

    nose = Sculpt()
    nose.add(Ball((0, 792, -292), (38, 29, 27), (0.2, 0, 0)), "head")
    pieces.append(model(nose, "nose", (0, 750, -335), (60, 840, -250), 2.4, 240, names, Look(lambda p, c: lerp(flat(p, linear(0x33181F)), linear(0x80505A), smooth(p[:, 1], 796, 818)), lambda p, c: 0.5 * noise(p, 4, 1), rough=0.18, shade=0.4), low=0.4, density=1.1))
    teeth = Sculpt()
    teeth.add(Box((12.5, 719, -256), (11.5, 16, 6), 5, (0.12, 0, 0)), "head")
    pieces.append(model(teeth, "teeth", (0, 684, -275), (30, 740, -240), 1.8, 130, names, gloss(0xFFFDF2, 0.25, shade=0.4), low=0.5, density=0.8, labels=lambda p, n: (n[:, 2] > 0).astype(int)))
    tongue = Sculpt()
    tongue.add(Ball((0, 716, -204), (28, 8, 40), (-0.05, 0, 0)), "jaw")
    pieces.append(model(tongue, "tongue", (0, 695, -260), (50, 740, -150), 2.5, 80, names, gloss(0xF2787E, 0.35, shade=0.6), keep_low=False, density=0.7))
    whiskers(pieces, names, [((78, 752 + k * 12, -252), (166, 758 + k * 24, -232), (262, 752 + k * 48 - 8 * abs(k), -186)) for k in (-1, 0, 1)], gloss(0x46363B, 0.5, shade=0))

    # A cowlick: thin strands that rise from the crown and fall forwards, each its own way.
    lock = Sculpt(mirror=False)
    for x, lean, long, wide in ((-34, -0.62, 0.82, 11), (-20, -0.34, 1.02, 13), (-6, -0.12, 1.2, 14), (8, 0.14, 1.28, 14), (21, 0.4, 1.08, 13), (34, 0.72, 0.8, 11), (0, -0.5, 0.66, 10), (14, 0.62, 0.62, 10)):
        side = math.sin(lean)
        lock.add(Tube([(x * 0.7, 948, 14, wide * 0.8), (x + side * 26 * long, 948 + 46 * long, 2, wide), (x + side * 66 * long, 948 + 80 * long, -34 * long, wide * 0.78),
                       (x + side * 104 * long, 948 + 82 * long, -80 * long, wide * 0.42), (x + side * 124 * long, 948 + 64 * long, -112 * long, 1.8)], flat=0.62, face=(-side, 0.8, -0.6), fine=3), "head", k=2.5)
    pieces.append(model(lock, "lock", (-170, 925, -170), (170, 1080, 50), 2.2, 900, names, Fur(lock, lambda p, c, q: flat(p, mix(GREY, DUSK, 0.6)) * (0.75 + 0.5 * strands(q, c.flow, 4, 70, 3))[:, None], hair=3.6, length=70, depth=1.6), density=0.7, low=0.35, labels=lambda p, n: (n @ np.array([0, 0.8, -0.6], F) > 0).astype(int)))

    # ---- the scarf: two loose turns, a knot at the side and two ends over the chest
    wrap = Sculpt(mirror=False)

    def hoop(y, rx, rz, r, tilt, roll, z0=-14):
        return [(rx * math.sin(a), y + tilt * math.cos(a) + roll * math.sin(a), z0 - rz * math.cos(a), r * (1 + 0.1 * math.sin(2 * a + roll))) for a in np.linspace(0, TAU, 17)]
    low_ring = wrap.add(Tube(hoop(572, 122, 116, 42, -20, -8), closed=True, fine=2), "chest")
    top_ring = wrap.add(Tube(hoop(622, 104, 102, 37, -12, 10), closed=True, fine=2), {"chest": 0.6, "head": 0.4}, k=5)
    wrap.add(Ball((82, 560, -122), (38, 42, 30), (0, -0.6, 0.3)), "chest", k=8)
    end_a = wrap.add(Tube([(88, 552, -128, 24), (112, 512, -146, 35), (128, 452, -150, 43), (136, 388, -152, 47), (140, 330, -158, 50)], flat=[0.7, 0.38, 0.28, 0.25, 0.25], face=(0.35, 0.15, -1), square=3), ["chest", {"chest": 1, "scarf1": 1}, "scarf1", "scarf1", "scarf1"], k=8)
    end_b = wrap.add(Tube([(74, 548, -132, 22), (56, 506, -148, 32), (44, 456, -156, 38), (36, 404, -164, 41)], flat=[0.7, 0.38, 0.3, 0.27], face=(-0.1, 0.15, -1), square=3), ["chest", {"chest": 1, "scarf-1": 1}, "scarf-1", "scarf-1"], k=5)

    def gathers(p):
        out = 0
        for t, seed in ((low_ring, 0.4), (top_ring, 2.1)):
            d, s, a = t.both(p)
            near = np.exp(-np.abs(d) / 9)
            out = out + near * (5 * np.sin(2.6 * a + s / 34 + seed) + 3.4 * np.sin(4 * a - s / 25 + 2 * seed))
        return out

    wrap.bend(gathers)
    tubes = [low_ring, top_ring, end_a, end_b]

    def threads(p):
        D = np.stack([t(p) for t in tubes], 1).argmin(1)
        s, a = np.zeros(len(p), F), np.zeros(len(p), F)
        for i, t in enumerate(tubes):
            on = D == i
            if on.any():
                q = t.param(p[on])
                s[on] = q[0]
                a[on] = q[1] * 40 if i < 2 else (p[on] @ np.array([1, 0, 0], F))
        return s, a, D

    def wool_player(p, c):
        s, D = c.at[2], c.at[3]
        edge = np.zeros(len(p), F)
        for i, t in ((2, end_a), (3, end_b)):
            total = t.S[-1]
            edge = np.where((D == i) & (np.abs(s - total + 34) < 9), 1, edge)
            edge = np.where((D == i) & (np.abs(s - total + 62) < 5), 1, edge)
        return lerp(flat(p, (0.93, 0.93, 0.93)), (0.36, 0.36, 0.36), edge)

    knit = Knit(lambda p: (lambda s, a, D: (a / 15, s / 13, s, D))(*threads(p)), wool_player, 2.8)
    pieces.append(model(wrap, "scarf", (-190, 260, -230), (210, 690, 170), 3.6 * d, 1800, names, knit, material="player", density=0.9, low=0.3, reach=10,
                        labels=lambda p, n: scarf_label(threads(p)[2], n, [t.param(p)[2] for t in tubes[:2]]), seams=lambda p: np.where(threads(p)[2] < 2, np.where(threads(p)[2] == 0, low_ring.param(p)[1], top_ring.param(p)[1]), 0)))
    fringe(pieces, names, [((140, 330, -158), (1, 0.05, 0.3), 45, "scarf1", 7), ((36, 404, -164), (1, -0.05, 0), 36, "scarf-1", 6)])

    bag, solids = backpack(pieces, names, d, b)
    return bones, pieces, Air([b, wrap, *solids], (-360, -10, -340), (360, 1180, 450), 14.0 if draft else 8.0), hand


def backpack(pieces, names, d, body):
    """Canvas in the player's colour, a flap with a strap and a buckle, leather straps over the shoulders."""
    z = 182
    sack = Sculpt()
    sack.add(Box((0, 424, z), (112, 122, 62), 44), "pack")
    sack.add(Ball((0, 372, z + 8), (118, 72, 66)), "pack", k=40)
    sack.add(Box((0, 372, z + 66), (74, 46, 22), 18), "pack", k=5)      # the pocket
    sack.add(Box((116, 380, z), (26, 56, 40), 20), "pack", k=5)         # and one on each side
    sack.crease(Box((0, 410, z + 66), (80, 3, 26), 2), 3.5, 5)

    def canvas(p, c):
        base = flat(p, (0.86, 0.86, 0.86))
        pocket = smooth(-Box((0, 372, z + 66), (76, 48, 24), 18)(p), -4, 2) * (p[:, 2] > z + 58)
        sides = (p[:, 0] > 108) * (p[:, 1] < 440)
        rgb = lerp(base, (0.6, 0.6, 0.6), np.maximum(pocket, sides))
        seam = 1 - smooth(np.abs(p[:, 1] - 310 - 0.0 * p[:, 0]), 2, 5)
        return lerp(rgb, (0.42, 0.42, 0.42), 0.7 * seam)

    pieces.append(model(sack, "sack", (0, 285, z - 80), (160, 560, z + 105), 3.4 * d, 900, names, Cloth(canvas), material="player", density=0.8, low=0.3,
                        labels=lambda p, n: np.where(n[:, 2] < -0.5, 1, np.where(n[:, 0] > 0.75, 2, 0))))
    lid = Sculpt()
    lid.add(Box((0, 528, z + 6), (122, 26, 72), 25), "pack")
    lid.add(Tube([(0, 520, z + 58, 116), (0, 486, z + 74, 114), (0, 446, z + 80, 104)], flat=[0.17, 0.14, 0.13], face=(0, 0.15, 1), square=4), "pack", k=20)
    lid.cut(Box((0, 654, z), (240, 100, 200), 1), k=14)

    def trim(p, c):
        edge = 1 - smooth(np.abs(p[:, 1] - 352 - 0.0014 * p[:, 0] ** 2), 0, 4)
        rim = smooth(np.abs(p[:, 0]), 100, 106) * (p[:, 1] < 500)
        stitch = (np.abs(np.abs(p[:, 0]) - 94) < 2.2) * (np.mod(p[:, 1], 15) < 9) * (p[:, 1] < 505) * (p[:, 2] > z + 60)
        rgb = flat(p, (0.4, 0.4, 0.4))
        rgb = lerp(rgb, (0.25, 0.25, 0.25), np.maximum(edge, rim) * 0.6)
        return lerp(rgb, (0.95, 0.95, 0.95), stitch)

    pieces.append(model(lid, "flap", (0, 320, z - 80), (150, 570, z + 115), 3.4 * d, 700, names, Cloth(trim), material="player", density=0.8, low=0.35,
                        labels=lambda p, n: np.where(n[:, 2] < -0.35, 1, 0)))
    brown = Sculpt()
    brown.add(Tube([(0, 520, z + 82, 21), (0, 470, z + 96, 21), (0, 420, z + 100, 21), (0, 380, z + 97, 20)], flat=0.28, face=(0, 0.1, 1), square=4), "pack")
    # A handle on top, straps over the shoulders and under the arms.
    brown.add(Tube([(34, 548, z - 26, 9), (30, 576, z - 26, 9), (0, 586, z - 26, 9)], flat=0.7), "pack", k=2)
    way = body.on([(66, 540, 118, 24), (76, 566, 60, 24), (82, 570, -4, 24), (86, 530, -84, 24), (92, 470, -126, 23), (112, 410, -136, 22), (150, 350, -96, 21), (160, 318, 10, 20), (120, 320, 110, 20)], 3)
    way[0, :3], way[-1, :3] = (66, 540, 122), (108, 328, 132)
    strap = brown.add(Tube(way, flat=0.3,
                           face=body.normal(way[:, :3]), square=4),
                      ["pack", {"pack": 1, "chest": 1}, "chest", "chest", "chest", {"chest": 1, "torso": 2}, "torso", "torso", {"pack": 1, "torso": 1}], k=1)

    def sewn(p):
        s, a, _ = strap.param(p)
        across = np.abs((p - 0)[:, 0] * 0)  # stitches along both edges, by the angle about the path
        on = np.abs(np.abs(a) - 1.15) < 0.12
        return (on & (np.mod(s, 16) < 9) & (strap(p) < 4)).astype(F) + across

    pieces.append(model(brown, "straps", (0, 300, -160), (180, 610, z + 125), 3.0 * d, 1000, names, Leather(0x8A4B26, sewn), density=0.75, low=0.3, reach=10,
                        labels=lambda p, n: np.where(strap(p) < 8, np.where(np.cos(strap.param(p)[1]) > 0, 0, 1), 2)))
    metal = Sculpt()
    buckle = [(27, 24), (27, -24)]
    metal.add(Tube([(0, 452, z + 109, 5.5), (28, 452, z + 108, 5.5), (28, 412, z + 108, 5.5), (0, 412, z + 109, 5.5)], fine=1), "pack")
    metal.add(Tube([(0, 454, z + 110, 4.5), (0, 408, z + 112, 4.5)], fine=1), "pack", k=2)
    metal.add(Ball((94, 520, z + 78), (9, 9, 7)), "pack", k=1)
    metal.add(Ball(tuple(way[4, :3] + body.normal(way[4:5, :3])[0] * 8), 10), "chest", k=1)
    pieces.append(model(metal, "buckle", (0, 390, -130), (125, 540, z + 125), 1.8, 420, names, brass(), density=0.7, low=0.35, labels=lambda p, n: (n[:, 2] > 0).astype(int) + 2 * (p[:, 0] > 60)))
    return brown, [sack, lid, brown]


def main():
    from performance import perform
    args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    draft = "--draft" in args
    out = args[args.index("--out") + 1] if "--out" in args else os.path.join(HERE, "../../public/assets/character")
    which = [a for a in args if a in ("cat", "mouse")] or ["cat", "mouse"]
    for name in which:
        bones, pieces, air, hand = (cat if name == "cat" else mouse)(draft)
        size = 512 if draft else 1024
        unwrap(pieces, size, shape="AABB" if draft else "CONCAVE")
        path = os.path.join(out, name + ".glb")
        pictures = write(path, name, pieces, bones, {}, size, air, 0.001 if name == "cat" else 0.00036, over=1 if draft else 2)
        perform(path)
        if "--maps" in args:
            import bpy
            for kind, m in zip(("base", "normal", "orm"), pictures):
                h, w, k = m.shape
                im = bpy.data.images.new(kind, w, h, alpha=True)
                px = np.ones((h, w, 4), np.float32)
                px[..., :k] = m
                im.pixels.foreach_set(px[::-1].ravel())
                im.filepath_raw = os.path.join(out, f"{name}-{kind}.png")
                im.file_format = "PNG"
                im.save()


if __name__ == "__main__":
    main()
