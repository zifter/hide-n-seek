"""Small painted pictures for the walls: portraits, children's drawings, maps, notes.

    sheet = Sheet(1024, 512)
    p = sheet.page(0, 0, 180, 220, 0x2F8580)   # a corner of the sheet, y up, drawn in pixels
    p.disc(90, 120, 40, 50, 0xF2C9A0)
    p.uv                                       # its place, for life.picture()

Everything is drawn here from polygons and brush noise, so a sheet comes out the same every time.
"""
import math
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from static_mesh import webp  # noqa: E402

SS = 3  # samples per pixel and side


def rgb(c):
    return np.array([c >> 16 & 255, c >> 8 & 255, c & 255], float)


def shade(c, k):
    """The colour made darker (k < 1) or lighter."""
    return sum(int(min(255, v * k)) << s for v, s in zip(rgb(c), (16, 8, 0)))


def curve(points, n=8, closed=False):
    """A smooth line through the points."""
    p = np.asarray(points, float)
    k = len(p)
    q = p[[-1, *range(k), 0, 1]] if closed else np.concatenate([[2 * p[0] - p[1]], p, [2 * p[-1] - p[-2]]])
    t = np.linspace(0, 1, n, endpoint=False)[:, None]
    out = [0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t**2 + (3 * b - a - 3 * c + d) * t**3) for a, b, c, d in zip(q, q[1:], q[2:], q[3:])]
    return np.concatenate(out if closed else [*out, p[-1:]])


class Page:
    def __init__(self, sheet, x, y, w, h):
        self.sheet, self.w, self.h = sheet, w, h
        self.px = sheet.px[y * SS:(y + h) * SS, x * SS:(x + w) * SS]
        W, H = sheet.w, sheet.h
        e = 0.75  # stay off the neighbours
        self.uv = ((x + e) / W, (y + e) / H, (x + w - e) / W, (y + h - e) / H)
        self.rng = np.random.default_rng(x * 7919 + y * 104729 + w)

    def _paint(self, i0, j0, mask, colour, alpha):
        part = self.px[j0:j0 + mask.shape[0], i0:i0 + mask.shape[1]]
        a = mask[..., None] * alpha
        part[:] = part * (1 - a) + rgb(colour) * a

    def _grid(self, lo, hi):
        i0, i1 = max(0, int(lo[0] * SS) - 1), min(self.w * SS, int(hi[0] * SS) + 2)
        j0, j1 = max(0, int((self.h - hi[1]) * SS) - 1), min(self.h * SS, int((self.h - lo[1]) * SS) + 2)
        if i0 >= i1 or j0 >= j1:
            return None
        x, y = np.meshgrid((np.arange(i0, i1) + 0.5) / SS, self.h - (np.arange(j0, j1) + 0.5) / SS)
        return i0, j0, x, y

    def poly(self, points, colour, alpha=1.0):
        p = np.asarray(points, float)
        g = self._grid(p.min(0), p.max(0))
        if not g:
            return
        i0, j0, x, y = g
        inside = np.zeros(x.shape, bool)
        for (ax, ay), (bx, by) in zip(p, np.roll(p, -1, 0)):
            if ay != by:
                inside ^= ((ay > y) != (by > y)) & (x < (bx - ax) * (y - ay) / (by - ay) + ax)
        self._paint(i0, j0, inside.astype(float), colour, alpha)

    def rect(self, x0, y0, x1, y1, colour, alpha=1.0):
        self.poly([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], colour, alpha)

    def blob(self, points, colour, alpha=1.0):
        """A closed smooth shape."""
        self.poly(curve(points, 8, True), colour, alpha)

    def disc(self, cx, cy, rx, ry=None, colour=0, alpha=1.0, roll=0.0):
        a = np.linspace(0, 2 * math.pi, 40, endpoint=False)
        x, y = np.cos(a) * rx, np.sin(a) * (rx if ry is None else ry)
        c, s = math.cos(roll), math.sin(roll)
        self.poly(np.stack([cx + x * c - y * s, cy + x * s + y * c], -1), colour, alpha)

    def line(self, points, width, colour, alpha=1.0, smooth=True, wobble=0.0):
        p = np.asarray(points, float)
        if smooth and len(p) > 2:
            p = curve(p)
        if wobble:
            p = p + self.rng.normal(0, wobble, p.shape)
        g = self._grid(p.min(0) - width, p.max(0) + width)
        if not g:
            return
        i0, j0, x, y = g
        near = np.full(x.shape, np.inf)
        for a, b in zip(p, p[1:]):
            d = b - a
            t = np.clip(((x - a[0]) * d[0] + (y - a[1]) * d[1]) / max(d @ d, 1e-9), 0, 1)
            near = np.minimum(near, np.hypot(x - a[0] - t * d[0], y - a[1] - t * d[1]))
        self._paint(i0, j0, (near < width / 2).astype(float), colour, alpha)

    def fill(self, colour):
        self.px[:] = rgb(colour)

    def brush(self, amount=0.05, size=9, along=3.0):
        """Uneven strokes over all that is painted so far."""
        h, w = self.px.shape[:2]
        n = self.rng.normal(0, 1, (int(h / SS / size) + 3, int(w / SS / size / along) + 3))
        y, x = np.linspace(0, n.shape[0] - 1.001, h), np.linspace(0, n.shape[1] - 1.001, w)
        i, j = y.astype(int), x.astype(int)
        s = lambda t: t * t * (3 - 2 * t)
        fy, fx = s(y - i)[:, None], s(x - j)[None]
        v = (n[i][:, j] * (1 - fx) + n[i][:, j + 1] * fx) * (1 - fy) + (n[i + 1][:, j] * (1 - fx) + n[i + 1][:, j + 1] * fx) * fy
        self.px *= 1 + np.clip(v, -2, 2)[..., None] * amount

    def text(self, x, y, size, string, colour, width=None):
        """Plain hand lettering: capitals and digits from strokes."""
        for ch in string.upper():
            for stroke in GLYPHS.get(ch, ()):
                self.line([(x + a * size * 0.6, y + b * size) for a, b in stroke], width or size * 0.14, colour, smooth=False)
            x += size * (0.34 if ch in " .I1" else 0.8)
        return x


GLYPHS = {
    "0": [[(0.2, 0), (0, 0.25), (0, 0.75), (0.2, 1), (0.8, 1), (1, 0.75), (1, 0.25), (0.8, 0), (0.2, 0)]], "1": [[(0, 0.75), (0.3, 1), (0.3, 0)]],
    "2": [[(0, 0.8), (0.3, 1), (0.8, 1), (1, 0.75), (0, 0), (1, 0)]], "3": [[(0, 1), (1, 1), (0.45, 0.58), (1, 0.4), (0.8, 0), (0, 0)]],
    "4": [[(0.75, 0), (0.75, 1), (0, 0.3), (1, 0.3)]], "5": [[(1, 1), (0.1, 1), (0, 0.55), (0.8, 0.6), (1, 0.3), (0.7, 0), (0, 0)]],
    "6": [[(0.9, 1), (0.1, 0.5), (0, 0.2), (0.3, 0), (0.8, 0), (1, 0.3), (0.7, 0.55), (0.1, 0.45)]], "7": [[(0, 1), (1, 1), (0.35, 0)]],
    "8": [[(0.5, 0.55), (0.1, 0.8), (0.5, 1), (0.9, 0.8), (0.5, 0.55), (0, 0.25), (0.5, 0), (1, 0.25), (0.5, 0.55)]],
    "9": [[(0.1, 0), (0.9, 0.5), (1, 0.8), (0.7, 1), (0.2, 1), (0, 0.7), (0.3, 0.45), (0.9, 0.55)]],
    "A": [[(0, 0), (0.5, 1), (1, 0)], [(0.2, 0.4), (0.8, 0.4)]], "B": [[(0, 0), (0, 1), (0.7, 1), (0.9, 0.8), (0.7, 0.55), (0, 0.55)], [(0.7, 0.55), (1, 0.3), (0.7, 0), (0, 0)]],
    "C": [[(1, 0.85), (0.6, 1), (0, 0.7), (0, 0.3), (0.6, 0), (1, 0.15)]], "D": [[(0, 0), (0, 1), (0.6, 1), (1, 0.7), (1, 0.3), (0.6, 0), (0, 0)]],
    "E": [[(1, 1), (0, 1), (0, 0), (1, 0)], [(0, 0.5), (0.7, 0.5)]], "F": [[(1, 1), (0, 1), (0, 0)], [(0, 0.5), (0.7, 0.5)]],
    "G": [[(1, 0.85), (0.6, 1), (0, 0.7), (0, 0.3), (0.6, 0), (1, 0.2), (1, 0.45), (0.6, 0.45)]], "H": [[(0, 0), (0, 1)], [(1, 0), (1, 1)], [(0, 0.5), (1, 0.5)]],
    "I": [[(0.2, 0), (0.2, 1)]], "K": [[(0, 0), (0, 1)], [(1, 1), (0, 0.45), (1, 0)]], "L": [[(0, 1), (0, 0), (0.9, 0)]],
    "M": [[(0, 0), (0, 1), (0.5, 0.4), (1, 1), (1, 0)]], "N": [[(0, 0), (0, 1), (1, 0), (1, 1)]], "O": [[(0.3, 0), (0, 0.3), (0, 0.7), (0.3, 1), (0.7, 1), (1, 0.7), (1, 0.3), (0.7, 0), (0.3, 0)]],
    "P": [[(0, 0), (0, 1), (0.8, 1), (1, 0.75), (0.8, 0.5), (0, 0.5)]], "R": [[(0, 0), (0, 1), (0.8, 1), (1, 0.75), (0.8, 0.5), (0, 0.5)], [(0.5, 0.5), (1, 0)]],
    "S": [[(1, 0.85), (0.6, 1), (0.1, 0.85), (0.1, 0.6), (0.9, 0.4), (0.9, 0.15), (0.5, 0), (0, 0.15)]], "T": [[(0, 1), (1, 1)], [(0.5, 1), (0.5, 0)]],
    "U": [[(0, 1), (0, 0.25), (0.3, 0), (0.7, 0), (1, 0.25), (1, 1)]], "V": [[(0, 1), (0.5, 0), (1, 1)]], "W": [[(0, 1), (0.25, 0), (0.5, 0.6), (0.75, 0), (1, 1)]],
    "X": [[(0, 0), (1, 1)], [(0, 1), (1, 0)]], "Y": [[(0, 1), (0.5, 0.5), (1, 1)], [(0.5, 0.5), (0.5, 0)]], "Z": [[(0, 1), (1, 1), (0, 0), (1, 0)]],
    "-": [[(0.1, 0.5), (0.9, 0.5)]], ".": [[(0.1, 0), (0.1, 0.06)]],
}


class Sheet:
    def __init__(self, w=1024, h=512, base=0xE9DDC4):
        self.w, self.h = w, h
        self.px = np.empty((h * SS, w * SS, 3))
        self.px[:] = rgb(base)
        self.used = []

    def page(self, x, y, w, h, colour=None):
        for a, b, c, d in self.used:
            assert x >= a + c or a >= x + w or y >= b + d or b >= y + h, f"page {x},{y} covers {a},{b}"
        assert x + w <= self.w and y + h <= self.h, "page off the sheet"
        self.used.append((x, y, w, h))
        p = Page(self, x, y, w, h)
        if colour is not None:
            p.fill(colour)
        return p

    def white(self, size=12):
        """A white spot where no page is; returns the middle of it in uv. For what is only painted."""
        free = np.ones((self.h, self.w), bool)
        for x, y, w, h in self.used:
            free[max(0, y - 2):y + h + 2, max(0, x - 2):x + w + 2] = False
        full = np.pad(free.astype(int).cumsum(0).cumsum(1), ((1, 0), (1, 0)))
        spots = np.argwhere(full[size:, size:] - full[:-size, size:] - full[size:, :-size] + full[:-size, :-size] == size * size)
        assert len(spots), "no room for a white spot on the sheet"
        r, c = spots[-1]
        self.px[r * SS:(r + size) * SS, c * SS:(c + size) * SS] = 255
        return np.array([(c + size / 2) / self.w, (r + size / 2) / self.h])

    def image(self):
        """The colours at one sample per pixel, 0..255."""
        return np.clip(self.px, 0, 255).reshape(self.h, SS, self.w, SS, 3).mean((1, 3))

    def webp(self, quality=74):
        return webp(self.image(), quality)


# ---- people

SKIN = (0xF3CBA4, 0xE3AE80, 0xC98F62, 0x9A6846)


def portrait(p, wall, shirt, skin=0, hair=0x5A3A24, style="short", age=1.0, collar=0xF6EFDD, glasses=False, seed=0):
    """A child in a picture book's manner, from the chest up. age 0 is a baby, 1 about twelve."""
    w, h = p.w, p.h
    face, blush = SKIN[skin], (0xE98B74, 0xD97F62, 0xB0603F, 0x84452F)[skin]
    p.fill(wall)
    p.disc(w * 0.5, h * 0.56, w * 0.46, h * 0.44, shade(wall, 1.12), 0.5)
    p.brush(0.06)
    cx, r = w * 0.5, w * (0.27 - 0.035 * age)
    cy = h * (0.52 + 0.06 * age)
    ry = r * (1.02 + 0.12 * age)
    if style in ("long", "braids"):
        p.blob([(cx - r * 1.12, cy + r * 0.3), (cx, cy + ry * 1.25), (cx + r * 1.12, cy + r * 0.3), (cx + r * 1.1, cy - ry * (1.3 if style == "long" else 0.5)), (cx - r * 1.1, cy - ry * (1.3 if style == "long" else 0.5))], hair)
    if style == "curls":
        for a in np.linspace(-0.5, math.pi + 0.5, 11):
            p.disc(cx + math.cos(a) * r * 1.02, cy + math.sin(a) * ry * 1.0, r * 0.36, None, hair)
    # Shoulders, collar and neck.
    s = r * (1.35 + 0.35 * age)
    top = cy - ry * (1.02 + 0.10 * age)
    p.blob([(cx - s, -h * 0.1), (cx - s * 0.96, top - r * 0.62), (cx - s * 0.4, top - r * 0.05), (cx + s * 0.4, top - r * 0.05), (cx + s * 0.96, top - r * 0.62), (cx + s, -h * 0.1)], shirt)
    p.rect(cx - r * 0.3, top - r * 0.2, cx + r * 0.3, cy, shade(face, 0.9))
    for k in (-1, 1):
        p.poly([(cx, top - r * 0.52), (cx + k * r * 0.62, top - r * 0.22), (cx + k * r * 0.34, top + r * 0.10), (cx, top - r * 0.16)], collar)
    # The head.
    for k in (-1, 1):
        p.disc(cx + k * r * 0.98, cy - ry * 0.08, r * 0.17, r * 0.22, shade(face, 0.94))
    p.disc(cx, cy, r, ry, face)
    p.disc(cx, cy - ry * 0.1, r * 0.8, ry * 0.75, shade(face, 1.05), 0.5)
    for k in (-1, 1):
        p.disc(cx + k * r * 0.55, cy - ry * 0.30, r * 0.21, r * 0.16, blush, 0.45)
        p.disc(cx + k * r * 0.37, cy - ry * 0.02, r * 0.085, r * 0.115, 0x2B211C)
        p.disc(cx + k * r * 0.37 + r * 0.03, cy + ry * 0.03, r * 0.03, None, 0xFFFFFF)
        p.line([(cx + k * r * 0.22, cy + ry * 0.21), (cx + k * r * 0.38, cy + ry * 0.27), (cx + k * r * 0.54, cy + ry * 0.20)], r * 0.065, shade(hair, 0.85))
        if glasses:
            a = np.linspace(0, 2 * math.pi, 24)
            p.line(np.stack([cx + k * r * 0.38 + np.cos(a) * r * 0.27, cy - ry * 0.02 + np.sin(a) * r * 0.25], -1), r * 0.055, 0x7A3E22, smooth=False)
    if glasses:
        p.line([(cx - r * 0.12, cy), (cx + r * 0.12, cy)], r * 0.055, 0x7A3E22)
    p.line([(cx - r * 0.02, cy - ry * 0.13), (cx + r * 0.08, cy - ry * 0.25), (cx - r * 0.04, cy - ry * 0.27)], r * 0.05, shade(face, 0.75))
    p.line([(cx - r * 0.28, cy - ry * 0.45), (cx, cy - ry * 0.56), (cx + r * 0.28, cy - ry * 0.45)], r * 0.07, 0x9E3F33)
    # The hair in front.
    if style == "baby":
        p.line([(cx - r * 0.05, cy + ry * 0.95), (cx + r * 0.12, cy + ry * 1.2), (cx - r * 0.12, cy + ry * 1.25)], r * 0.10, hair)
    elif style == "bun":
        p.disc(cx, cy + ry * 1.18, r * 0.42, r * 0.38, hair)
    if style != "baby":
        low = 0.42 if style != "short" else 0.5
        p.blob([(cx - r * 1.05, cy + ry * 0.05), (cx - r * 0.92, cy + ry * 0.75), (cx, cy + ry * 1.14), (cx + r * 0.92, cy + ry * 0.75), (cx + r * 1.05, cy + ry * 0.05), (cx + r * 0.72, cy + ry * low), (cx + r * 0.2, cy + ry * (low + 0.12)), (cx - r * 0.35, cy + ry * (low + 0.02)), (cx - r * 0.8, cy + ry * (low - 0.08))], hair)
        p.line([(cx - r * 0.5, cy + ry * 0.75), (cx, cy + ry * 0.96), (cx + r * 0.45, cy + ry * 0.82)], r * 0.08, shade(hair, 1.4), 0.7)
    if style == "braids":
        for k in (-1, 1):
            for i in range(4):
                p.disc(cx + k * r * (1.16 + 0.05 * i), cy - ry * (0.35 + 0.33 * i), r * 0.22, r * 0.21, shade(hair, 1.0 + 0.12 * (i % 2)))
            p.disc(cx + k * r * 1.33, cy - ry * 1.62, r * 0.17, r * 0.12, 0xC8402C)
    p.brush(0.035, 5, 2)
    for i in range(5):  # the light falls from the left
        p.rect(0, 0, w * 0.02 * (5 - i), h, 0x000000, 0.03)


# ---- children's drawings on paper

def crayon(p, points, colour, width=4.0, smooth=True):
    p.line(points, width, colour, 0.92, smooth, 0.5)


def scribble(p, x0, y0, x1, y1, colour, width=4.0, steps=9):
    """Crayon hatching that fills a box."""
    t = np.linspace(0, 1, steps * 2)
    x = np.where(np.arange(steps * 2) % 2, x1, x0) + p.rng.normal(0, 1.5, steps * 2)
    p.line(np.stack([x, y0 + (y1 - y0) * t], -1), width, colour, 0.85, False)


def whale(p, x, y, s, colour):
    """A whale that swims to the left, about five times s long."""
    p.blob([(x - 2.2 * s, y + 0.1 * s), (x - 1.2 * s, y + 0.75 * s), (x + 0.4 * s, y + 0.8 * s), (x + 1.7 * s, y + 0.3 * s), (x + 2.5 * s, y + 0.9 * s), (x + 2.3 * s, y + 0.2 * s), (x + 1.4 * s, y - 0.35 * s), (x - 0.4 * s, y - 0.65 * s), (x - 1.8 * s, y - 0.5 * s)], colour)
    p.poly([(x + 2.2 * s, y + 0.5 * s), (x + 3.1 * s, y + 1.3 * s), (x + 2.5 * s, y + 0.75 * s), (x + 2.2 * s, y + 1.5 * s)], colour)
    p.blob([(x - 2.0 * s, y - 0.25 * s), (x - 0.8 * s, y - 0.12 * s), (x + 0.6 * s, y - 0.28 * s), (x - 0.4 * s, y - 0.62 * s), (x - 1.7 * s, y - 0.48 * s)], 0xE6E2D2)
    p.disc(x - 1.35 * s, y + 0.12 * s, 0.09 * s, None, 0x1C1C22)
    for k in (-0.25, 0.05, 0.35):
        p.line([(x - 0.9 * s, y + 0.85 * s), (x - (0.9 - k) * s, y + 1.35 * s), (x - (0.9 - 2.4 * k) * s, y + 1.45 * s)], 0.10 * s, 0xE8F4F2)
