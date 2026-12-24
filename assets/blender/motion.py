"""Move a skeleton: forward and inverse kinematics, keyed curves, and springs for everything that hangs.

An `Act` is one clip, computed at once for all its moments (240 a second). Curves are keyed in the frame of the
model: y up, the character looks to -z, +x is its right, a unit is a thousandth of its height. Feet and hands are
put where they have to be and the joints follow, so a planted foot holds still. Tails, ears, caps, scarves and bags
are not keyed: they swing after the body on springs.
"""
import math

import numpy as np

TAU = 2 * math.pi
RATE = 240


def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


def euler(e):
    """Turns about z, then x, then y."""
    e = np.asarray(e, float)
    (cx, cy, cz), (sx, sy, sz) = np.moveaxis(np.cos(e), -1, 0), np.moveaxis(np.sin(e), -1, 0)
    m = np.empty(e.shape[:-1] + (3, 3))
    m[..., 0, 0], m[..., 0, 1], m[..., 0, 2] = cy * cz + sy * sx * sz, -cy * sz + sy * sx * cz, sy * cx
    m[..., 1, 0], m[..., 1, 1], m[..., 1, 2] = cx * sz, cx * cz, -sx
    m[..., 2, 0], m[..., 2, 1], m[..., 2, 2] = -sy * cz + cy * sx * sz, sy * sz + cy * sx * cz, cy * cx
    return m


def frame(y, z):
    """The turn whose y axis is `y`, with its z axis as near to `z` as can be."""
    y = unit(y)
    x = unit(np.cross(y, z))
    return np.stack([x, y, np.cross(x, y)], -1)


def back(m):
    return np.swapaxes(m, -1, -2)


def put(m, v):
    return np.einsum("...ij,...j->...i", m, v)


def quaternion(m):
    """xyzw, each on the same side as the one before."""
    t = np.stack([1 + m[:, 0, 0] - m[:, 1, 1] - m[:, 2, 2], 1 - m[:, 0, 0] + m[:, 1, 1] - m[:, 2, 2], 1 - m[:, 0, 0] - m[:, 1, 1] + m[:, 2, 2], 1 + m[:, 0, 0] + m[:, 1, 1] + m[:, 2, 2]], -1)
    k = t.argmax(-1)
    a, b, c = m[:, 2, 1] - m[:, 1, 2], m[:, 0, 2] - m[:, 2, 0], m[:, 1, 0] - m[:, 0, 1]
    d, e, f = m[:, 0, 1] + m[:, 1, 0], m[:, 0, 2] + m[:, 2, 0], m[:, 1, 2] + m[:, 2, 1]
    rows = np.stack([np.stack([t[:, 0], d, e, a], -1), np.stack([d, t[:, 1], f, b], -1), np.stack([e, f, t[:, 2], c], -1), np.stack([a, b, c, t[:, 3]], -1)], 1)
    q = unit(rows[np.arange(len(m)), k])
    flip = np.cumprod(np.concatenate([[1.0], np.where((q[1:] * q[:-1]).sum(-1) < 0, -1.0, 1.0)]))
    return q * flip[:, None]


def matrix(q):
    x, y, z, w = np.moveaxis(unit(q), -1, 0)
    return np.stack([np.stack([1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], -1),
                     np.stack([2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], -1),
                     np.stack([2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)], -1)], -2)


def between(a, b, k):
    """Turns from a to b by k."""
    p, q = quaternion(a), quaternion(b)
    q = q * np.where((p * q).sum(-1, keepdims=True) < 0, -1, 1)
    return matrix(p + (q - p) * k[:, None])


def curve(t, keys, period=None, ends=None):
    """A soft line through (time, value) keys that never passes beyond them; values are numbers or tuples.
    `period`: it goes round. `ends`: the slopes at both ends, where they are not flat."""
    x = np.array([k[0] for k in keys], float)
    v = np.array([np.atleast_1d(k[1]) for k in keys], float)
    if period:
        x, v = np.concatenate([x[-2:] - period, x, x[:2] + period]), np.concatenate([v[-2:], v, v[:2]])
        t = np.mod(t - x[2], period) + x[2]
    h, d = np.diff(x)[:, None], np.diff(v, axis=0) / np.diff(x)[:, None]
    m = np.zeros_like(v)
    a, b = d[:-1], d[1:]
    w1, w2 = 2 * h[1:] + h[:-1], h[1:] + 2 * h[:-1]
    same = a * b > 0
    with np.errstate(divide="ignore", invalid="ignore"):
        m[1:-1] = np.where(same, (w1 + w2) / (w1 / np.where(same, a, 1) + w2 / np.where(same, b, 1)), 0)
    if ends:
        m[0], m[-1] = ends
    i = np.clip(np.searchsorted(x, t, side="right") - 1, 0, len(x) - 2)
    s = np.clip((t - x[i]) / h[i, 0], 0, 1)[:, None]
    s2, s3 = s * s, s * s * s
    out = (2 * s3 - 3 * s2 + 1) * v[i] + (s3 - 2 * s2 + s) * h[i] * m[i] + (3 * s2 - 2 * s3) * v[i + 1] + (s3 - s2) * h[i] * m[i + 1]
    return out[:, 0] if out.shape[1] == 1 else out


class Act:
    def __init__(self, skeleton, name, seconds, stand, loop=True, every=8, keep=()):
        """`every`: one moment of so many goes into the file, and those of `keep` for sure, s."""
        self.names = [b[0] for b in skeleton]
        self.parent = {b: p for b, p, _ in skeleton}
        self.at = {b: np.array(p, float) for b, _, p in skeleton}
        self.name, self.seconds, self.loop, self.every, self.keep = name, seconds, loop, every, list(keep)
        n = max(1, round(seconds * RATE / every)) * every
        self.t = np.linspace(0, seconds, n + 1)
        self.f = self.t / seconds
        self.dt = seconds / n
        one = np.ones((n + 1, 1))
        self.turns = {b: one * np.array(stand.get(b, (0, 0, 0)), float) for b in self.names}
        self.moves = {b: np.zeros((n + 1, 3)) for b in self.names}
        self.sizes, self.fixed = {}, {}

    # ---- keyed

    def _rows(self, x, y, z):
        return np.stack([np.broadcast_to(np.asarray(v, float), self.t.shape) for v in (x, y, z)], -1)

    def turn(self, bone, x=0, y=0, z=0):
        self.turns[bone] = self.turns[bone] + self._rows(x, y, z)

    def move(self, bone, x=0, y=0, z=0):
        self.moves[bone] = self.moves[bone] + self._rows(x, y, z)

    def size(self, bone, x=1, y=1, z=1):
        self.sizes[bone] = self.sizes.get(bone, 1) * self._rows(x, y, z)

    def key(self, *keys):
        """A curve through (seconds, value) keys."""
        return curve(self.t, keys, self.seconds if self.loop else None)

    def wave(self, times=1, late=0.0):
        """A sine that goes round `times` in the clip, `late` turns behind."""
        return np.sin(TAU * (times * self.f - late))

    def bump(self, at, wide, sharp=2):
        """0, up to 1 at `at` seconds and back within `wide`."""
        d = np.abs(self.t - at)
        if self.loop:
            d = np.minimum(d, self.seconds - d)
        return np.cos(np.clip(d / wide, 0, 1) * math.pi / 2) ** sharp

    # ---- where things are

    def local(self, b):
        return self.fixed[b] if b in self.fixed else euler(self.turns[b])

    def world(self):
        R, P = {}, {}
        for b in self.names:
            p = self.parent[b]
            offset = self.at[b] - (self.at[p] if p else 0) + self.moves[b]
            R[b] = R[p] @ self.local(b) if p else self.local(b)
            P[b] = P[p] + put(R[p], offset) if p else offset
        return R, P

    def on(self, bone, point):
        """A point, given where it is in the bind pose, carried along by a bone."""
        R, P = self.world()
        return P[bone] + put(R[bone], np.asarray(point, float) - self.at[bone])

    def limb(self, upper, lower, end, goal, pole, bind_pole, facing=None, long=1.0):
        """Puts `end` at `goal`, with the joint between towards `pole`. `facing`: the turn of the end itself. `long`: how far
        the limb stretches, as only a toy's can."""
        R, P = self.world()
        A, B, C = self.at[upper], self.at[lower], self.at[end]
        long = np.broadcast_to(np.asarray(long, float), self.t.shape)[:, None]
        a, b = np.linalg.norm(B - A) * long, np.linalg.norm(C - B) * long
        self.moves[lower] = self.moves[lower] + (B - A) * (long - 1)
        self.moves[end] = self.moves[end] + (C - B) * (long - 1)
        H = P[upper]
        way = np.asarray(goal, float) - H
        d = np.linalg.norm(way, axis=1, keepdims=True)
        u = way / np.maximum(d, 1e-6)
        d = np.clip(d, abs(a - b) + 0.12 * (a + b), 0.9985 * (a + b))
        pole = np.broadcast_to(np.asarray(pole, float), H.shape)
        p = unit(pole - u * (u * pole).sum(1, keepdims=True))
        c = np.clip((a * a + d * d - b * b) / (2 * a * d), -1, 1)
        K = H + u * a * c + p * a * np.sqrt(1 - c * c)
        W = H + u * d
        bind_pole = np.asarray(bind_pole, float)
        up = frame(K - H, p) @ frame(B - A, bind_pole).T
        low = frame(W - K, p) @ frame(C - B, bind_pole).T
        self.fixed[upper] = back(R[self.parent[upper]]) @ up
        self.fixed[lower] = back(up) @ low
        if facing is not None:
            self.fixed[end] = back(low) @ facing

    # ---- what hangs

    def swing(self, chain, tip, beat, damp, push=(0, 0, 0), most=1.0, turns=3):
        """Lets a chain of bones swing after the body. `beat`: its own swings a second, one or one per bone; `damp`: 1 stops
        without a swing; `push`: a steady or changing force (wind, a jump), in units/s2; `most`: the widest angle from its place."""
        n = len(self.t) - 1
        beat, damp = np.broadcast_to(np.asarray(beat, float), len(chain)), np.broadcast_to(np.asarray(damp, float), len(chain))
        push = np.broadcast_to(np.asarray(push, float), (n + 1, 3))
        for i, b in enumerate(chain):
            R, P = self.world()
            end = np.asarray(tip if i == len(chain) - 1 else self.at[chain[i + 1]], float) - self.at[b]
            length = np.linalg.norm(end)
            want = put(R[b], end)
            w, h = TAU * beat[i], self.dt / 2
            x, v = P[b][0] + want[0], np.zeros(3)
            out = np.empty((n + 1, 3))
            stiff, slow, cap = w * w, 2 * damp[i] * w, math.cos(most)
            for lap in range(turns if self.loop else 1):
                for k in range(n + 1):
                    if k == 0 and lap:
                        # The last moment of a loop is its first.
                        out[0] = out[n]
                        continue
                    goal = P[b][k] + want[k]
                    for _ in range(2):
                        v += ((goal - x) * stiff - v * slow + push[k]) * h
                        x = x + v * h
                    way = x - P[b][k]
                    way = way / max(math.sqrt(way @ way), 1e-6)
                    aim = want[k] / length
                    c = way @ aim
                    if c < cap:
                        side = way - aim * c
                        way = aim * cap + side / max(math.sqrt(side @ side), 1e-6) * math.sqrt(1 - cap * cap)
                    y = P[b][k] + way * length
                    v += (y - x) / self.dt * 0.5
                    x = y
                    out[k] = way
            aim = want / length
            axis = np.cross(aim, out)
            c = (aim * out).sum(1)
            q = np.concatenate([axis, (1 + c)[:, None]], 1)
            p = self.parent[b]
            self.fixed[b] = back(R[p]) @ matrix(q) @ R[b]

    # ---- the end

    def arrive(self, start, other):
        """From `start` seconds on, glides into the first moment of another act."""
        k = np.clip((self.t - start) / (self.seconds - start), 0, 1)
        k = k * k * (3 - 2 * k)
        for b in self.names:
            goal = np.broadcast_to(other.local(b)[0], (len(self.t), 3, 3))
            self.fixed[b] = between(self.local(b), goal, k)
            self.moves[b] = self.moves[b] + (other.moves[b][0] - self.moves[b]) * k[:, None]

    def clip(self, scale, bones):
        n = len(self.t) - 1
        pick = sorted({*range(0, n + 1, self.every), *(min(n, max(0, round(t / self.dt))) for t in self.keep)})
        tracks = {}
        for b in self.names:
            q = quaternion(self.local(b))[pick]
            if b in bones["turn"]:
                tracks[f"{b}:rotation"] = q
            if b in bones["move"]:
                p = self.parent[b]
                tracks[f"{b}:translation"] = (self.at[b] - (self.at[p] if p else 0) + self.moves[b][pick]) * scale
            if b in self.sizes:
                tracks[f"{b}:scale"] = self.sizes[b][pick]
        if self.loop:
            for v in tracks.values():
                v[-1] = v[0]
        return {"name": self.name, "times": self.t[pick], "tracks": tracks, "keep": self.keep}
