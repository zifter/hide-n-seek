"""How the cat and the mouse move: every clip of the game, on the joints of characters.py (motion.py has the tools).

    blender -b --factory-startup --python-exit-code 1 -P assets/blender/performance.py -- [cat|mouse] [--dir DIR]

puts new clips into finished models without sculpting and painting them again.

The game plays `walk` at 1.6 m/s, `run` at 3 m/s and `carry` at 2.25 m/s, faster and slower with the real speed. The clips
stay in place, so a planted foot goes backwards at exactly that speed. The net comes down on the clock of the server:
its way up ends at 150 ms, its way down at 400 ms.
"""
import math
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from motion import TAU, Act, curve, euler, frame, unit  # noqa: E402
from skin import animate, skeleton_of  # noqa: E402

SIDES = (1, -1)
SCALE = dict(cat=0.001, mouse=0.00036)
# From the grip to the middle of the hoop, as characters.py makes them.
STICK = 612.0


def soft(x):
    x = np.clip(x, 0, 1)
    return x * x * (3 - 2 * x)


class Player(Act):
    """An act of one of the two, with the words of its body."""

    def __init__(self, kind, skeleton, name, seconds, **more):
        super().__init__(skeleton, name, seconds, STAND[kind], **more)
        self.kind, self.cat = kind, kind == "cat"
        self.k = 1.0 if self.cat else 0.82

    def mid(self, bone):
        return self.at[bone]

    def foot(self, s, x=0, y=0, z=0, pitch=0, yaw=0, out=0.12, roll=None):
        """The ankle, from where it is when the character stands. `roll`: how far the toes bend against the foot."""
        n = str(s)
        goal = self.at["foot" + n] + self._rows(x, y, z)
        yaw = np.broadcast_to(np.asarray(yaw, float), self.t.shape) - s * 0.1
        pitch = np.broadcast_to(np.asarray(pitch, float), self.t.shape)
        if roll is not None:
            self.turn("toes" + n, roll)
        pole = np.stack([-np.sin(yaw) * 1.0 + s * out, np.zeros_like(yaw), -np.cos(yaw)], -1)
        self.limb("leg" + n, "shin" + n, "foot" + n, goal, pole, (0, 0, -1), euler(self._rows(pitch, yaw, 0)))

    def hand(self, s, at, pole=(0.45, -0.55, 0.7), net=None, bag=None, turn=(0, 0, 0), long=1.0, room=False):
        """The wrist, in the frame of the chest as it stands in the bind pose, or in the `room`; x counts outwards. `net`, `bag`: where the
        stick points and where the bag hangs, for the paw with the net."""
        n = str(s)
        R, P = self.world()
        out = np.array([s, 1, 1])
        at = np.broadcast_to(np.asarray(at, float), (len(self.t), 3)) * out
        goal = at if room else P["chest"] + np.einsum("tij,tj->ti", R["chest"], at - self.at["chest"])
        pole = (self._rows(*pole) if isinstance(pole, tuple) else pole) * out
        facing = None
        if net is not None:
            z = -unit(np.broadcast_to(np.asarray(net, float), (len(self.t), 3)))
            y = np.broadcast_to(np.asarray(bag, float), z.shape)
            y = unit(y - z * (y * z).sum(1, keepdims=True))
            facing = R["chest"] @ np.stack([np.cross(y, z), y, z], -1)
        self.limb("arm" + n, "forearm" + n, "hand" + n, goal, np.einsum("tij,tj->ti", R["chest"], pole), (0, 0, 1), facing, long)
        if net is None:
            self.turn("hand" + n, *turn)

    def land(self, hoop, wrist, k):
        """Bends the swing of the right paw to where the net has to be in the room, by `k` (0..1): the middle of the hoop and
        the wrist, both in the frame of the model. The stick stretches between them, the bag stays on top."""
        R, P = self.world()
        tip, was = self.at["grip"] - self.at["hand1"], self.fixed["hand1"]
        turn, at = R["hand1"], P["hand1"]
        net = tip + np.array([0, 0, -STICK])
        now = at + np.einsum("tij,j->ti", turn, net)
        hoop, wrist = now + (hoop - now) * k[:, None], at + (wrist - at) * k[:, None]
        top = turn[:, :, 1] + (np.array([0, 1.0, 0]) - turn[:, :, 1]) * k[:, None]
        facing, longer = turn, np.zeros(len(self.t))
        for _ in range(6):
            way = hoop - wrist - np.einsum("tij,j->ti", facing, tip)
            longer = np.linalg.norm(way, axis=1) - STICK
            z = -unit(way)
            y = unit(top - z * (top * z).sum(1, keepdims=True))
            facing = np.stack([np.cross(y, z), y, z], -1)
        reach = np.linalg.norm(wrist - P["arm1"], axis=1) / (0.99 * sum(np.linalg.norm(self.at[b] - self.at[a]) for a, b in (("arm1", "forearm1"), ("forearm1", "hand1"))))
        pole = P["forearm1"] - (P["arm1"] + at) / 2
        for b in ("forearm1", "hand1"):
            self.moves[b][:] = 0
        self.limb("arm1", "forearm1", "hand1", wrist, pole, (0, 0, 1), facing, np.maximum(1, reach))
        self.move("hoop", 0, 0, -longer)

    def face(self, open=1.0, squint=0.0, brow=0.0, cross=0.0, jaw=0.0, look=(0, 0), wry=0.0):
        """open: 0 shut, 1 as it stands, 1.8 wide with fright; squint lifts the lower lids; brow lifts the brows, cross turns
        them down to the nose; wry does more on the left; jaw drops the mouth; look turns the eyes (right, up)."""
        shut, own = (-0.2, self.turns["lid1"][0, 0])
        low = self.turns["low1"][0, 0]
        for s in SIDES:
            n = str(s)
            o = np.asarray(open, float) + (wry * 0.35 if s < 0 else -wry * 0.2)
            self.turn("lid" + n, shut + (own - shut) * o - own)
            self.turn("low" + n, (0.2 - low) * np.clip(1 - o, 0, 1) + squint)
            up = np.asarray(brow, float) + (wry if s < 0 else -0.3 * wry)
            # The forehead of the mouse slopes back: a raised brow slides up along it.
            self.move("brow" + n, 0, 34 * up, -4 * np.abs(up) if self.cat else 42 * np.maximum(up, 0) - 4 * np.maximum(-up, 0))
            self.turn("brow" + n, 0 if self.cat else 0.6 * np.maximum(up, 0), 0, s * np.asarray(cross, float))
            self.turn("eye" + n, look[1], -np.asarray(look[0], float))
        self.turn("jaw", -np.asarray(jaw, float))

    def blinks(self, *times):
        k = 1.0
        for at in times:
            k = k - self.bump(at, 0.12, 1.2)
        return np.clip(k, 0, 1)

    def hang(self, wind=0.0, push=(0, 0, 0), stiff=1.0):
        """Everything loose follows. `wind`: how hard the air pushes backwards."""
        push = np.broadcast_to(np.asarray(push, float), (len(self.t), 3)) + self._rows(0, 0, wind)
        light = push * 1.0
        # A scarf end on the chest cannot go straight back: the wind takes it round the side.
        flap = self._rows(wind * 1.1, wind * 0.9, wind * 0.2)
        if self.cat:
            self.swing(["cap", "cap2", "cap3"], (-262, 948, 80), (4.6, 3.2, 2.7), (0.42, 0.3, 0.24), light, most=0.75)
            self.swing(["scarf1"], (-60, 452, 176), 2.6, 0.24, light * 0.8, most=0.9)
            self.swing(["scarf-1"], (56, 520, 176), 3.0, 0.24, light * 0.8, most=0.9)
            self.swing(["bag"], self.at["bag"] + np.array([0, 210, 0]), 2.7, 0.24, light * 0.6, most=0.6)
            tail = (3.2, 2.7, 2.4, 2.6)
            tip = (0, 612, 262)
        else:
            self.swing(["scarf1"], (110, 400, -170), 3.0, 0.22, light * 1.5 + flap, most=1.4)
            self.swing(["scarf-1"], (62, 440, -170), 3.5, 0.22, light * 1.5 + flap * 1.2, most=1.4)
            self.swing(["pack"], (0, 330, 200), 5.0, 0.3, push * 0.25, most=0.32)
            tail = (3.4, 2.8, 2.6, 2.8)
            tip = (0, 646, 425)
        for s in SIDES:
            self.swing([f"ear{s}"], self.at[f"ear{s}"] + (np.array([s * 34, 150, 0]) if self.cat else np.array([s * 60, 150, 0])), 6.5 if self.cat else 5.0, 0.3, light * (1.6 if self.cat else 3.2), most=0.75)
        self.swing(["tail", "tail2", "tail3", "tip"], tip, np.array(tail) * stiff, 0.42, light * 0.5, most=0.5)


# How each of them stands: turns about x, y and z.
STAND = dict(
    cat={"lid1": (0.45, 0, 0), "lid-1": (0.45, 0, 0), "low1": (-0.25, 0, 0), "low-1": (-0.25, 0, 0), "jaw": (0.06, 0, 0), "fingers-1": (0, 0, -0.12),
         "tail": (0.05, 0.55, 0), "tail2": (0.1, 0.5, 0), "tail3": (0, 0.1, 0.5)},
    mouse={"lid1": (1.0, 0, 0), "lid-1": (1.0, 0, 0), "low1": (-0.35, 0, 0), "low-1": (-0.35, 0, 0), "jaw": (0.02, 0, 0), "fingers1": (0, 0, 0.75), "fingers-1": (0, 0, -0.75),
           "tail": (0.1, -0.5, 0), "tail2": (0.2, -0.6, 0), "tail3": (0, 0.2, 0.3)},
)

# ---- standing


def cat_idle(kind, bones):
    """Weight on one hip, the free paw on the other, the net up like a sceptre. Bored, but nothing escapes him."""
    a = Player(kind, bones, "idle", 6.0)
    breath = a.wave(2)
    sway = a.wave(1, 0.1)
    glance = a.key((0, 0), (1.1, 0), (1.45, 1), (2.6, 1), (2.95, 0), (3.6, 0), (3.9, -0.8), (4.7, -0.8), (5.1, 0))
    a.move("pose", 16 + 7 * sway, -10 - 2 * breath, 0)
    a.turn("pose", 0, 0.05, 0.05 + 0.02 * sway)
    a.turn("torso", 0.05 + 0.012 * breath, -0.02 + 0.05 * glance, -0.045 - 0.02 * sway)
    a.turn("chest", 0.03 - 0.022 * breath, 0.05 * glance, -0.05 - 0.012 * sway)
    a.move("chest", 0, 3 * breath)
    a.turn("head", 0.0 + 0.015 * a.wave(2, 0.12), 0.34 * glance, 0.07 + 0.05 * a.key((0, 0), (1.2, 0), (1.6, 1), (2.7, 0.8), (3.2, 0)))
    for s in SIDES:
        a.foot(s, x=s * (4 if s > 0 else 22), z=-6 if s > 0 else -44, yaw=0.0 if s > 0 else 0.42)
    tap = a.bump(3.3, 0.16) + a.bump(3.62, 0.16)
    a.hand(1, a._rows(228 + 3 * breath, 498 + 5 * breath - 12 * tap, -112), net=a._rows(0.2 + 0.05 * a.wave(2, 0.2), 1, -0.16 + 0.05 * a.wave(1, 0.3)), bag=(-0.12, 0.1, 1))
    a.hand(-1, a._rows(196, 446 + 2 * breath, -52), pole=(1, -0.1, 0.75), turn=(0.2, 0.1, 0.55))
    a.turn("tail", 0.05 * a.wave(1, 0.3), 0.22 * a.wave(2, 0.1))
    a.turn("tail3", 0, 0, 0.25 * a.wave(2, 0.35))
    a.turn("tip", 0.2 * a.bump(2.2, 0.3), 0.6 * (a.bump(0.7, 0.25) - a.bump(1.0, 0.25) + a.bump(4.2, 0.25) - a.bump(4.5, 0.25)))
    a.turn("ear1", 0, -0.5 * a.bump(1.2, 0.35), -0.12 * a.bump(1.2, 0.35))
    a.turn("ear-1", 0.2 * a.bump(3.75, 0.14), 0.55 * a.bump(3.8, 0.35), 0.2 * a.bump(3.75, 0.14))
    a.face(open=a.blinks(0.5, 2.8, 3.15, 5.2) * (1 + 0.35 * np.clip(np.abs(glance), 0, 1)), wry=0.25 + 0.5 * np.clip(glance, 0, 1), brow=0.15 * np.abs(glance), jaw=-0.03, look=(0.3 * glance, 0))
    a.hang()
    return a


def mouse_idle(kind, bones):
    """On springs: a thumb behind the strap, weight on the toes, the nose at work. A look over the shoulder, a small hop."""
    a = Player(kind, bones, "idle", 4.8)
    breath = a.wave(3)
    rock = a.wave(1.0, 0.05)
    hop = a.key((0, 0), (3.02, 0), (3.12, -0.7), (3.24, 1), (3.36, -0.5), (3.52, 0.12), (3.7, 0))
    look = a.key((0, 0), (0.9, 0), (1.12, -1), (1.95, -1), (2.2, 0.7), (2.8, 0.7), (3.02, 0))
    sniff = a.bump(0.35, 0.09) + a.bump(0.55, 0.09) + a.bump(0.75, 0.09) + a.bump(4.2, 0.09) + a.bump(4.4, 0.09)
    up = np.maximum(hop, 0)
    a.move("pose", -8 + 7 * rock, -12 + 34 * hop - 3 * breath, 0)
    a.turn("pose", -0.02, -0.06 + 0.07 * look, -0.03 - 0.02 * rock)
    a.turn("torso", 0.07 - 0.02 * breath, 0.1 * look, 0.02 + 0.02 * rock)
    a.turn("chest", -0.02 + 0.03 * breath, 0.12 * look, 0.02)
    a.move("chest", 0, 4 * breath)
    a.turn("head", -0.05 + 0.05 * sniff - 0.08 * hop, 0.5 * look, -0.07 + 0.1 * look + 0.03 * a.wave(1, 0.2))
    a.move("head", 0, 6 * up)
    for s in SIDES:
        a.foot(s, x=s * (12 if s > 0 else 6), y=30 * up, z=-34 if s > 0 else 4, pitch=-0.5 * up, yaw=-0.25 if s > 0 else 0.12, roll=0.4 * up)
    a.hand(-1, a._rows(98, 470 + 3 * breath, -132), pole=(1, -0.55, 0.25), turn=(0.3, 0.6, 0.9))
    a.hand(1, a._rows(182 + 10 * up, 356 + 4 * breath + 60 * up, -34 - 20 * up), pole=(0.6, -0.2, 0.9), turn=(0.15, 0.2, 0.1 + 0.3 * up))
    a.turn("tail", 0.06 * a.wave(1, 0.2), 0.3 * a.wave(2, 0.1))
    a.turn("tail3", 0.1 * a.wave(2, 0.3), 0.3 * a.wave(2, 0.3))
    a.turn("ear1", 0, -0.35 * a.bump(1.6, 0.5), -0.16 * a.bump(2.3, 0.2))
    a.turn("ear-1", 0, 0.4 * a.bump(1.0, 0.45), 0.2 * a.bump(4.3, 0.18))
    a.face(open=a.blinks(0.2, 2.05, 4.1) * (1 + 0.15 * np.abs(look)), brow=0.25 + 0.35 * np.abs(look) + 0.4 * up, wry=0.18, squint=0.1 * sniff, look=(0.35 * look, 0), jaw=0.05 * up)
    a.hang()
    return a


# ---- gaits


def steps(a, speed, ground, lift, beat=1, reach=0.8, kick=1.0, wide=0.0, heel=1.0, late=0.0):
    """Two feet that run on the spot. `speed` in m/s; `ground`: the way a foot stays down; `lift`: how high it goes; `beat`: steps of each
    foot in the clip. The right foot is in the middle of its stand a quarter into each step."""
    lap = a.seconds / beat
    travel = speed / SCALE[a.kind] * lap
    down = ground / travel
    for s in SIDES:
        # A stand is short: these moments make it straight.
        middle = 0.25 if s > 0 else 0.75
        a.keep += [(turn + middle + down * k) / beat * a.seconds for turn in range(beat) for k in (-0.5, -0.3, -0.1, 0.1, 0.3, 0.5)]
        q = np.mod(a.f * beat - (0.25 if s > 0 else 0.75) + 0.5, 1) - 0.5
        on = np.abs(q) <= down / 2
        u = np.mod(q - down / 2, 1) / (1 - down)
        slope = travel * (1 - down)
        g = ground
        rows = [(0, (g / 2, 0, 0, 0)), (0.1, (g * 0.5 + 0.1 * min(slope, 5 * g) * 0.55, 0.3 * lift, -0.75 * heel, 0.5)), (0.3, (g * 0.45 * kick, lift, -1.15 * heel, 0.1)),
                (0.55, (-g * 0.25, 0.78 * lift, -0.5 * heel, 0)), (0.8, (-g * reach, 0.3 * lift, 0.22, -0.1)), (0.93, (-g * (reach * 0.55 + 0.25), 0.07 * lift, 0.14, -0.12)), (1, (-g / 2, 0, 0, 0))]
        end = np.array([min(slope, 6 * g), 0, 0, 0])
        air = curve(u, rows, ends=(end, end))
        z = np.where(on, q * travel, air[:, 0])
        y, pitch, roll = (np.where(on, 0, air[:, i]) for i in (1, 2, 3))
        a.foot(s, x=-s * wide, y=y, z=z + late, pitch=pitch, yaw=0, out=0.2, roll=roll)
    return down


def cat_run(kind, bones, walk=False):
    """A heavy hunter at full tilt: low, leaning in, the net up and ready, the free paw pumping."""
    seconds = 0.46 if walk else 0.44
    a = Player(kind, bones, "walk" if walk else "run", seconds, every=4)
    speed = 1.6 if walk else 3.0
    f = a.f
    beat2, side = np.cos(2 * TAU * (f - 0.25)), np.cos(TAU * (f - 0.25))
    fore = np.cos(TAU * (f - 0.06))
    k = 0.5 if walk else 1.0
    a.move("pose", 10 * side, (-62 if walk else -64) - (10 if walk else 24) * np.cos(2 * TAU * (f - 0.27)), -10 * k)
    a.turn("pose", -0.1 * k, (0.16 if walk else 0.24) * fore, 0.06 * side)
    a.turn("torso", (-0.06 if walk else -0.2) - 0.05 * k * beat2, -0.22 * k * fore, -0.07 * side)
    a.turn("chest", (-0.02 if walk else -0.1) - 0.05 * k * np.cos(2 * TAU * (f - 0.32)), -0.26 * k * fore, -0.04 * side)
    a.turn("head", (0.08 if walk else 0.34) + 0.07 * k * np.cos(2 * TAU * (f - 0.36)), 0.24 * k * fore, 0.05 * side)
    steps(a, speed, 312, 105 if walk else 150, reach=0.62 if walk else 0.86, kick=0.9 if walk else 1.35, wide=22, heel=0.7 if walk else 1)
    bounce = np.cos(2 * TAU * (f - 0.36))
    a.hand(1, a._rows(246 + 8 * side, 540 - 22 * k * bounce, -128 - 40 * k * fore), net=a._rows(0.36 + 0.06 * side, 1, (-0.12 if walk else 0.02) - 0.12 * k * bounce), bag=(-0.15, 0.4, 1))
    pump = -fore
    a.hand(-1, a._rows(200 - 34 * np.maximum(pump, 0), 432 + (60 if walk else 92) * np.maximum(pump, 0) + 26 * np.maximum(-pump, 0), -46 - (90 if walk else 150) * pump), pole=(0.55, -0.35, 1), turn=(0.3 * pump, 0, 0.2))
    a.turn("tail", -0.12 * k + 0.1 * beat2, -0.3 + 0.24 * k * fore)
    a.turn("tail2", 0.1, -0.35 + 0.2 * side)
    a.turn("tip", 0, 0.3 * np.cos(TAU * (f - 0.45)))
    a.face(open=1.0 if walk else 1.25, cross=0.05 if walk else 0.2, brow=-0.1, wry=0.15, jaw=0.0 if walk else 0.1 + 0.05 * beat2)
    a.hang(wind=1500 if walk else 9000, stiff=1.6)
    return a


def mouse_run(kind, bones, walk=False):
    """All legs: a low scurry, the arms going like pistons, ears and scarf flat in the wind."""
    seconds = 0.25 if walk else 0.275
    a = Player(kind, bones, "walk" if walk else "run", seconds, every=4)
    speed = 1.6 if walk else 3.0
    f = a.f
    k = 0.5 if walk else 1.0
    beat2, side, fore = np.cos(2 * TAU * (f - 0.25)), np.cos(TAU * (f - 0.25)), np.cos(TAU * (f - 0.06))
    a.move("pose", 8 * side, (-50 if walk else -68) - (13 if walk else 22) * np.cos(2 * TAU * (f - 0.27)), -16 * k)
    a.turn("pose", -0.1 * k, 0.22 * k * fore, 0.05 * side)
    a.turn("torso", (-0.1 if walk else -0.24) - 0.04 * beat2, -0.26 * k * fore, -0.06 * side)
    a.turn("chest", (-0.02 if walk else -0.08) - 0.05 * k * np.cos(2 * TAU * (f - 0.33)), -0.28 * k * fore, -0.04 * side)
    a.turn("head", (0.1 if walk else 0.36) + 0.06 * k * np.cos(2 * TAU * (f - 0.38)), 0.26 * k * fore, 0.05 * side)
    steps(a, speed, 280 if walk else 312, 95 if walk else 165, reach=0.62 if walk else 0.85, kick=0.8 if walk else 1.35, wide=16, heel=0.8 if walk else 1)
    for s in SIDES:
        pump = -s * fore
        ahead, behind = np.maximum(pump, 0), np.maximum(-pump, 0)
        a.hand(s, a._rows(160 - 44 * ahead + 6 * behind, 392 + (50 if walk else 92) * ahead + (20 if walk else 44) * behind, -58 - (70 if walk else 124) * pump), pole=(0.6, -0.3, 1), turn=(0.3 * pump, 0, 0.3))
        a.turn(f"fingers{s}", 0, 0, -s * 0.45)
    a.turn("tail", (-0.05 if walk else -0.22) + 0.1 * beat2, 0.45 + 0.2 * k * fore)
    a.turn("tail2", 0.12, 0.4 + 0.2 * side)
    a.turn("tail3", 0, 0.3 * np.cos(TAU * (f - 0.45)))
    a.face(open=1.1 if walk else 1.25, brow=0.2 if walk else 0.45, cross=-0.05 if walk else -0.12, jaw=0.0 if walk else 0.1)
    a.hang(wind=2500 if walk else 14000, stiff=1.5)
    return a


def mouse_carry(kind, bones, moving):
    """Both hands stay under the cheese, which the game holds at one height, and the mouse goes up and down under it."""
    a = Player(kind, bones, "carry" if moving else "carryIdle", 0.5 if moving else 2.0, every=4 if moving else 8)
    beat = 2
    f = a.f * beat
    if moving:
        beat2, side, fore = np.cos(2 * TAU * (f - 0.25)), np.cos(TAU * (f - 0.25)), np.cos(TAU * (f - 0.06))
        a.move("pose", 12 * side, -56 - 15 * np.cos(2 * TAU * (f - 0.27)), 0)
        a.turn("pose", -0.02, 0.12 * fore, 0.06 * side)
        a.turn("torso", 0.02 - 0.03 * beat2, -0.1 * fore, -0.09 * side)
        a.turn("chest", 0.04, -0.05 * fore, -0.05 * side)
        a.turn("head", 0.2 + 0.05 * np.cos(2 * TAU * (f - 0.4)), 0.05 * fore, 0.09 * side)
        steps(a, 2.25, 290, 104, beat=2, reach=0.68, kick=0.9, wide=6)
    else:
        lean = a.wave(1)
        a.move("pose", 9 * lean, -26 - 5 * a.wave(2), 0)
        a.turn("pose", 0, 0, 0.035 * lean)
        a.turn("torso", 0.05 + 0.015 * a.wave(2), 0, -0.04 * lean)
        a.turn("chest", 0.05, 0, -0.03 * lean)
        a.turn("head", 0.2 + 0.03 * a.wave(2, 0.2), 0.12 * a.wave(1, 0.3), 0.06 * lean)
        for s in SIDES:
            a.foot(s, x=s * 24, z=-8 * s, yaw=-s * 0.2, out=0.4)
    for s in SIDES:
        a.hand(s, (290, 1022, -75), pole=(1, -0.25, -0.5), turn=(0, 0, -s * 0.9), long=3.2, room=True)
    a.turn("tail", -0.15, 0.5 + 0.25 * np.sin(TAU * f / (1 if moving else 2)))
    a.turn("tail2", 0.1, 0.4)
    for s in SIDES:
        a.turn(f"ear{s}", 0.45, 0, -s * 0.25)
    a.face(open=(1.1 if moving else a.blinks(0.9)), brow=0.5, cross=-0.2, squint=0.16, jaw=0.04 if moving else 0, look=(0, 0.12))
    a.hang(wind=5000 if moving else 0)
    return a


# ---- once


def jump(kind, bones):
    """Off the toes with everything stretched, knees up on top, feet ahead for the landing. The game moves it up and down."""
    cat = kind == "cat"
    a = Player(kind, bones, "jump", 0.64, loop=False, every=4)
    tuck = a.key((0, 0), (0.06, -0.15), (0.26, 1), (0.42, 0.72), (0.64, 0.05))
    land = a.key((0, 0), (0.3, 0), (0.58, 1), (0.64, 1))
    off = a.key((0, 1), (0.05, 1), (0.22, 0), (0.64, 0))
    a.move("pose", 0, 16 * off + 10 * tuck)
    a.turn("pose", -0.22 * off + 0.08 * tuck - 0.04 * land, 0.14 * tuck, 0.06 * tuck)
    a.turn("torso", 0.12 * off - 0.3 * tuck - 0.1 * land, 0.05 * tuck, 0)
    a.turn("chest", 0.12 * off - 0.12 * tuck, 0.08 * tuck, 0)
    a.turn("head", 0.12 * off + 0.12 * tuck - 0.2 * land, -0.12 * tuck, 0)
    for s in SIDES:
        lead = 1 if s > 0 else 0
        a.foot(s, x=s * (10 * tuck), y=-30 * off + (196 if lead else 150) * tuck + 6 * land, z=(110 if lead else 60) * off + (-96 if lead else 34) * tuck - (92 if lead else 40) * land,
               pitch=-0.85 * off + (-0.15 if lead else -0.75) * tuck + 0.32 * land, out=0.4, roll=0.3 * off)
    if cat:
        a.hand(1, a._rows(236 + 20 * tuck, 540 + 70 * tuck - 20 * land, -128 - 30 * land), net=a._rows(0.3 + 0.2 * tuck, 1, -0.3 + 0.35 * off - 0.35 * land), bag=(-0.1, 0.2, 1))
        a.hand(-1, a._rows(226 + 40 * tuck, 440 + 190 * tuck - 30 * land + 40 * off, 40 * off - 70 * tuck - 60 * land), pole=(0.6, -0.6, 0.6), turn=(0, 0, -0.3 * tuck))
    else:
        for s in SIDES:
            a.hand(s, a._rows(176 + 60 * tuck + 24 * land, 400 + 190 * tuck + 40 * land + (90 if s > 0 else -10) * off, (-90 if s > 0 else 60) * off - 20 * tuck - 60 * land), pole=(0.6, -0.6, 0.6), turn=(0, 0, -0.4 * tuck))
    a.turn("tail", -0.35 * tuck + 0.1 * land, (0.0 if cat else 0.5) * 1.0)
    a.face(open=1.35 + 0.3 * tuck, brow=0.5 * tuck + 0.2, cross=0.1 if cat else -0.15, jaw=0.05 + 0.16 * tuck, look=(0, -0.15 * land))
    fall = a.key((0, -26000), (0.07, -20000), (0.16, 0), (0.4, 9000), (0.64, 15000))
    a.hang(wind=2500, push=a._rows(0, fall * (1 if cat else 1.4), 0))
    return a


def catch(kind, bones):
    """The net. Up behind the ear with a deep breath, far out and flat down on the floor with the whole back, a wobble, a pull
    towards the feet, and back. The hoop lands where a cat catches that looks at a mouse on the floor: 1.6 m from its eye at
    most (NET.reach). The game keeps the upper body level in this clip whatever the legs do (scene/characters.ts)."""
    a = Player(kind, bones, "catch", 0.83, loop=False, every=4, keep=(0.15, 0.4))
    wind = a.key((0, 0), (0.15, 1), (0.19, 1.04), (0.3, 0), (0.83, 0))
    hit = a.key((0, 0), (0.19, 0), (0.4, 1), (0.46, 1.08), (0.6, 0.96), (0.83, 0))
    shake = np.sin(TAU * 7 * (a.t - 0.4)) * np.exp(-np.clip(a.t - 0.4, 0, 1) * 11) * (a.t > 0.4)
    a.turn("torso", 0.05 + 0.16 * wind - 0.34 * hit + 0.02 * shake, -0.34 * wind + 0.32 * hit, 0.1 * wind - 0.08 * hit)
    a.turn("chest", 0.03 + 0.14 * wind - 0.26 * hit, -0.34 * wind + 0.34 * hit, 0.08 * wind - 0.06 * hit)
    a.move("chest", 0, 14 * wind - 8 * hit)
    a.turn("head", -0.08 * wind + 0.3 * hit, 0.6 * wind - 0.5 * hit, 0.07 - 0.12 * wind + 0.1 * hit)
    wrist = a.key((0, (230, 498, -112)), (0.15, (300, 700, 40)), (0.2, (304, 712, 30)), (0.29, (262, 690, -190)), (0.4, (96, 470, -262)), (0.48, (70, 440, -256)), (0.62, (86, 452, -250)), (0.83, (230, 498, -112)))
    stick = a.key((0, (0.2, 1, -0.16)), (0.15, (0.42, 0.62, 0.66)), (0.2, (0.42, 0.55, 0.75)), (0.29, (0.2, 0.62, -0.76)), (0.4, (0.0, 0.27, -0.96)), (0.48, (-0.05, 0.14, -0.98)), (0.62, (-0.02, 0.22, -0.97)), (0.83, (0.2, 1, -0.16)))
    bag = a.key((0, (-0.12, 0.1, 1)), (0.15, (-0.1, -0.75, 0.66)), (0.2, (-0.1, -0.78, 0.6)), (0.29, (-0.1, 0.72, 0.68)), (0.4, (0, 0.93, -0.36)), (0.62, (0, 0.92, -0.4)), (0.83, (-0.12, 0.1, 1)))
    stick = stick + a._rows(0.02 * shake, 0.1 * shake, 0)
    a.hand(1, wrist, pole=a.key((0, (0.45, -0.55, 0.7)), (0.15, (1, -0.2, 0.3)), (0.4, (0.8, -0.3, 0.5)), (0.83, (0.45, -0.55, 0.7))), net=stick, bag=bag)
    down = a.key((0, 0), (0.21, 0), (0.33, 1), (0.6, 1), (0.8, 0), (0.83, 0))
    hoop = a.key((0, (20, 1150, -800)), (0.24, (20, 1150, -800)), (0.33, (4, 600, -1230)), (0.4, (0, 78, -1310)), (0.48, (0, 70, -1290)), (0.6, (0, 78, -1080)), (0.7, (40, 420, -960)), (0.83, (60, 800, -700)))
    reach = a.key((0, (150, 640, -330)), (0.24, (150, 640, -330)), (0.33, (110, 470, -430)), (0.4, (70, 285, -440)), (0.48, (66, 272, -430)), (0.6, (80, 290, -330)), (0.7, (120, 380, -300)), (0.83, (200, 470, -200)))
    a.land(hoop + a._rows(0, 16 * np.abs(shake), 0), reach, down)
    free = a.key((0, (196, 446, -52)), (0.15, (170, 600, -190)), (0.2, (170, 610, -196)), (0.4, (250, 520, 120)), (0.5, (256, 540, 130)), (0.83, (196, 446, -52)))
    a.hand(-1, free, pole=a.key((0, (1, -0.1, 0.75)), (0.15, (0.7, -0.7, 0.3)), (0.4, (0.6, -0.2, 0.8)), (0.83, (1, -0.1, 0.75))), turn=(0.2, 0.1, a.key((0, 0.55), (0.15, 0), (0.6, 0), (0.83, 0.55))))
    a.face(open=1 + 0.7 * wind + 0.15 * hit, brow=0.7 * wind - 0.15 * hit, cross=0.12 * wind + 0.3 * hit, jaw=0.1 * wind + 0.26 * hit, squint=0.12 * hit, wry=0.2 * (1 - hit))
    for s in SIDES:
        a.turn(f"ear{s}", 0.35 * hit, 0, 0.0)
    a.hang()
    return a


def caught(kind, bones, idle):
    """Got! Straight up with all four out, down on its bottom, a dizzy moment, and on its feet again."""
    a = Player(kind, bones, "caught", 0.8, loop=False, every=4)
    up = a.key((0, 0), (0.05, -0.25), (0.17, 1), (0.24, 1), (0.36, 0), (0.8, 0))
    star = a.key((0, 0), (0.05, 0), (0.13, 1), (0.27, 1), (0.36, 0.25), (0.5, 0), (0.8, 0))
    sit = a.key((0, 0), (0.24, 0), (0.355, 1), (0.6, 1), (0.8, 0))
    thud = np.exp(-np.clip(a.t - 0.355, 0, 1) * 16) * np.cos(TAU * 6 * (a.t - 0.355)) * (a.t > 0.355)
    dizzy = np.clip((a.t - 0.36) / 0.05, 0, 1) * np.clip((0.72 - a.t) / 0.1, 0, 1)
    turn = TAU * 2.4 * (a.t - 0.36)
    a.move("pose", 0, 215 * np.maximum(up, 0) + 60 * np.minimum(up, 0) - 176 * sit, 70 * sit)
    a.size("pose", 1 + 0.07 * thud - 0.05 * star, 1 - 0.13 * thud + 0.09 * star, 1 + 0.07 * thud - 0.05 * star)
    a.turn("pose", 0.2 * star * 0.6 + 0.1 * sit, 0.22 * star, 0.12 * star)
    a.turn("torso", 0.18 * star - 0.12 * sit, 0, 0.05 * dizzy * np.sin(turn))
    a.turn("chest", 0.12 * star - 0.12 * sit + 0.04 * dizzy * np.cos(turn), 0, 0.06 * dizzy * np.sin(turn))
    a.turn("head", 0.3 * star - 0.1 * sit + 0.16 * dizzy * np.cos(turn), 0, 0.22 * dizzy * np.sin(turn))
    for s in SIDES:
        a.foot(s, x=s * (150 * star + 58 * sit), y=215 * np.maximum(up, 0) + (70 + 24 * s) * star + 10 * sit, z=-30 * star - 176 * sit, pitch=0.3 * star + 1.05 * sit, yaw=-s * (0.5 * star + 0.25 * sit), out=0.9, roll=-0.2 * star)
        a.hand(s, a._rows(182 + 96 * star + 26 * sit, 380 + 330 * star - 50 * sit, -40 + 20 * star + 66 * sit), pole=(0.4, -0.7 + 0.5 * star, 0.7), turn=(0, 0, -0.7 * star))
        a.turn(f"ear{s}", 0, 0, s * (0.35 * star - 0.5 * dizzy))
    a.turn("tail", -0.75 * star - 0.25 * sit, 0.2 * star)
    a.turn("tail2", -0.5 * star, 0)
    a.face(open=1 + 0.8 * star - 0.5 * dizzy, brow=1.0 * star - 0.1 * dizzy, cross=-0.3 * star - 0.3 * dizzy, wry=0.5 * dizzy, jaw=0.42 * star + 0.12 * dizzy, look=(0.3 * dizzy * np.sin(turn), 0.3 * dizzy * np.cos(turn)))
    a.hang(push=a._rows(0, a.key((0, -40000), (0.12, -30000), (0.2, 0), (0.3, 30000), (0.36, 0), (0.8, 0)), 0))
    a.arrive(0.6, idle)
    return a


def change(kind, bones, back):
    """Into an object: a crouch, a twirl, and gone in a puff. Out of it: a pop, too large for a moment."""
    a = Player(kind, bones, "revert" if back else "transform", 0.3, loop=False, every=4)
    t = 0.3 - a.t if back else a.t
    f = t / 0.3
    fold = soft((f - 0.15) / 0.7)
    spin = f * f * 4.4
    big = curve(t, [(0, 1), (0.05, 1.05), (0.12, 0.96), (0.2, 0.62), (0.26, 0.26), (0.3, 0.045)] if not back else [(0, 1), (0.05, 0.97), (0.1, 1.09), (0.19, 0.74), (0.25, 0.32), (0.3, 0.045)])
    a.size("pose", big, big, big)
    a.move("pose", 0, 100 * np.sin(math.pi * np.clip(f, 0, 1)) - 14 * (1 - f))
    a.turn("pose", 0, -spin if back else spin, 0.15 * np.sin(math.pi * f))
    a.turn("torso", -0.5 * fold)
    a.turn("chest", -0.35 * fold)
    a.turn("head", -0.2 * fold)
    for s in SIDES:
        a.turn(f"leg{s}", 1.7 * fold)
        a.turn(f"shin{s}", -1.9 * fold)
        a.hand(s, a._rows(170 - 70 * fold, 390 + 90 * fold, -60 - 100 * fold), pole=(0.8, -0.5, 0.3), turn=(0, 0, 0.3))
        a.turn(f"ear{s}", 0.3 * fold, 0, -s * 0.5 * fold)
    a.face(open=1 - 1.0 * soft(f * 2), brow=0.4, squint=0.2 * fold)
    return a


def every_clip(kind, bones):
    if kind == "cat":
        return [cat_idle(kind, bones), cat_run(kind, bones, True), cat_run(kind, bones), jump(kind, bones), catch(kind, bones)]
    idle = mouse_idle(kind, bones)
    return [idle, mouse_run(kind, bones, True), mouse_run(kind, bones), jump(kind, bones), caught(kind, bones, idle), change(kind, bones, False), change(kind, bones, True),
            mouse_carry(kind, bones, True), mouse_carry(kind, bones, False)]


def perform(path):
    """Puts all clips into a model written by characters.py; it stands as its idle begins."""
    from motion import quaternion
    kind = "cat" if os.path.basename(path).startswith("cat") else "mouse"
    bones = skeleton_of(path)
    acts = every_clip(kind, bones)
    idle = acts[0]
    rest = {b: (quaternion(idle.local(b)[:1])[0], idle.moves[b][0]) for b, _, _ in bones}
    turned = {b for a in acts for b, _, _ in bones if np.abs(a.local(b) - idle.local(b)[0]).max() > 0.004}
    moved = {b for a in acts for b, _, _ in bones if np.abs(a.moves[b] - idle.moves[b][0]).max() > 0.5}
    animate(path, rest, [a.clip(SCALE[kind], dict(turn=turned, move=moved)) for a in acts], SCALE[kind])


if __name__ == "__main__":
    args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    home = args[args.index("--dir") + 1] if "--dir" in args else os.path.join(HERE, "../../public/assets/character")
    for name in [x for x in args if x in SCALE] or list(SCALE):
        perform(os.path.join(home, name + ".glb"))
