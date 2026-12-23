"""The shared furniture materials: tiling base colour, normal and ORM maps, made here from nothing.

    blender -b --factory-startup --python-exit-code 1 -P assets/blender/materials.py -- [key ...]

Writes public/assets/material/<key>-{base,normal,orm}.webp and assets/blender/materials.json (tile
size and average look, read by kit.py). Every map repeats in both directions. Rows run down V, columns
along U; wood grain and brushing run along U. Materials meant for tinting are near white.
"""
import json
import math
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from static_mesh import webp  # noqa: E402

OUT = os.path.join(HERE, "../../public/assets/material")
INDEX = os.path.join(HERE, "materials.json")
TAU = 2 * math.pi


def smooth(x, a=0.0, b=1.0):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def noise(h, w, sy, sx, seed):
    """Periodic Gaussian noise with feature size (sy, sx) pixels, unit variance."""
    r = np.random.default_rng(seed)
    fy, fx = np.fft.fftfreq(h)[:, None], np.fft.fftfreq(w)[None, :]
    k = np.exp(-2 * math.pi**2 * ((fy * sy) ** 2 + (fx * sx) ** 2))
    n = np.real(np.fft.ifft2(np.fft.fft2(r.normal(size=(h, w))) * k))
    return (n - n.mean()) / n.std()


def cells(h, w, n, seed, jitter=0.9):
    """Periodic Voronoi with n x n cells: distance to the nearest and second nearest point, and its id."""
    r = np.random.default_rng(seed)
    px, py = (0.5 + jitter * (r.random((2, n, n)) - 0.5))
    y, x = np.mgrid[0:h, 0:w].astype(float)
    x, y = (x + 0.5) / w * n, (y + 0.5) / h * n
    i, j = np.floor(x).astype(int), np.floor(y).astype(int)
    d1, d2, who = np.full(x.shape, 9.0), np.full(x.shape, 9.0), np.zeros(x.shape, int)
    for dj in (-1, 0, 1):
        for di in (-1, 0, 1):
            a, b = (i + di) % n, (j + dj) % n
            d = np.hypot(i + di + px[b, a] - x, j + dj + py[b, a] - y)
            near = d < d1
            d2 = np.where(near, d1, np.minimum(d2, d))
            who = np.where(near, b * n + a, who)
            d1 = np.where(near, d, d1)
    return d1, d2, who


def srgb(hexv):
    return np.array([hexv >> 16 & 255, hexv >> 8 & 255, hexv & 255]) / 255.0


def linear(c):
    c = np.asarray(c, float)
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def half(a):
    h, w = a.shape[:2]
    return a.reshape(h // 2, 2, w // 2, 2, *a.shape[2:]).mean(axis=(1, 3))


def save(key, base, height, rough, metal, size, quality=(76, 74, 70)):
    """Write one material.

    base: (h, w, 3) sRGB 0..1; height: (h, w) metres; rough, metal: (h, w) or a number;
    size: (metres along U, metres along V) that one tile covers.
    """
    h, w = height.shape
    base = np.clip(np.broadcast_to(base, (h, w, 3)), 0, 1)
    dx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) / (2 * size[0] / w)
    dy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) / (2 * size[1] / h)
    # glTF: green points up the image, and rows run down it.
    n = np.stack([-dx, dy, np.ones_like(dx)], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    # Occlusion inside the relief: how far a point lies below its surroundings.
    f = lambda s: np.real(np.fft.ifft2(np.fft.fft2(height) * np.exp(
        -2 * math.pi**2 * s * s * (np.fft.fftfreq(h)[:, None] ** 2 + np.fft.fftfreq(w)[None] ** 2))))
    pit = np.clip(f(6) - height, 0, None) / (6 * size[0] / w)
    orm = np.stack([1 - np.clip(pit * 0.9, 0, 0.6), np.broadcast_to(rough, (h, w)), np.broadcast_to(metal, (h, w))], -1)
    os.makedirs(OUT, exist_ok=True)
    total = []
    for name, img, q in zip(("base", "normal", "orm"), (base, n * 0.5 + 0.5, half(np.clip(orm, 0, 1))), quality):
        data = webp(img * 255 + 0.5, q)
        with open(f"{OUT}/{key}-{name}.webp", "wb") as file:
            file.write(data)
        total.append(len(data))
    index = json.load(open(INDEX)) if os.path.exists(INDEX) else {}
    index[key] = {
        "size": list(size),
        "color": [round(float(v), 4) for v in linear(base).mean((0, 1))],
        "roughness": round(float(np.mean(rough)), 3),
        "metallic": round(float(np.mean(metal)), 3),
    }
    with open(INDEX, "w") as file:
        file.write(json.dumps(dict(sorted(index.items())), indent=2) + "\n")
    print(f"{key:8} {w}x{h}", total, sum(total), index[key], flush=True)


def weave(h, w, nx, ny, seed, light, dark, fleck, fuzz_amount=1.0, gap=0.0, floor=0.63):
    """Plain weave, nx x ny yarns. Returns relief 0..1 and sRGB colour, both periodic."""
    y, x = np.mgrid[0:h, 0:w].astype(float)
    y += noise(h, w, 34, 34, seed + 1) * 2.0 * fuzz_amount + 0.5
    x += noise(h, w, 34, 34, seed + 2) * 2.0 * fuzz_amount + 0.5
    gx, gy = x / w * nx, y / h * ny
    fuzz = noise(h, w, 1.1, 1.1, seed + 3)

    def yarn(across, along, count, count_along, s):
        i = np.floor(across).astype(int) % count
        r = np.random.default_rng(s)
        width = np.clip(0.53 - gap + 0.035 * r.normal(size=count)[i], 0.46 - gap, 0.60)
        d = (across % 1 - 0.5) / width
        prof = np.sqrt(np.clip(1 - d * d, 0, 1))
        wave = np.cos(math.pi * (along - 0.5 + i))
        ply = np.sin(TAU * (along * 1.5 + np.arcsin(np.clip(d, -1, 1)) * 0.55) + i * 1.7)
        fine = np.sin(TAU * (along * 5.0 + d * 1.6) + i * 2.1 + fuzz * 0.9)
        relief = 0.62 * prof + 0.30 * wave * (prof > 0) + prof * (0.055 * ply + 0.03 * fine)
        tone = r.normal(size=count)[i]
        part = r.normal(size=(count, count_along))[i, np.floor(along).astype(int) % count_along]
        return relief, prof, ply, fine, tone, part

    a, b = yarn(gx, gy, nx, ny, seed + 11), yarn(gy, gx, ny, nx, seed + 12)
    top = a[0] >= b[0]
    relief, prof, ply, fine, tone, part = (np.where(top, p, q) for p, q in zip(a, b))
    relief = relief + 0.03 * fuzz * prof
    lo, hi = np.percentile(relief, [0.5, 99.8])
    relief = np.clip((relief - lo) / (hi - lo), 0, 1)
    shade = 1 + 0.05 * tone + 0.06 * part + 0.05 * ply + 0.05 * fine + 0.045 * fuzz
    shade *= floor + (1.03 - floor) * smooth(relief, 0.05, 0.85)
    col = np.where(top[..., None], srgb(light), srgb(dark)) * shade[..., None]
    for s, target, amount in ((21, fleck[0], 0.55), (22, fleck[1], 0.45)):
        k = noise(h, w, 9, 9, seed + s) + 0.35 * fuzz
        col = col + (srgb(target) - col) * (smooth(k, 1.75, 2.4) * amount)[..., None]
    return relief, np.clip(col, 0, 1)


def wool():
    relief, col = weave(2048, 2048, 80, 66, 0, 0xFCFBF8, 0xECE8E3, (0xFFFFFF, 0xA8A09A), floor=0.70)
    # Loose fibres lie across the yarns.
    for k, (sy, sx) in enumerate(((9, 0.8), (0.8, 9))):
        f = noise(2048, 2048, sy, sx, 40 + k)
        col = col * (1 + 0.16 * smooth(f, 1.0, 2.6) - 0.10 * smooth(-f, 1.2, 2.6))[..., None]
    save("wool", half(col), half(relief) * 0.0011, 0.92, 0, (0.28, 0.28), (62, 62, 50))


def linen():
    relief, col = weave(2048, 2048, 104, 96, 100, 0xF4F1EA, 0xE9E4DA, (0xFFFFFF, 0xCBC2B2), 0.7, 0.0, 0.76)
    # Slubs: thicker, lighter stretches of single threads.
    slub = np.maximum(noise(2048, 2048, 3, 60, 150), noise(2048, 2048, 60, 3, 151))
    col = col * (1 + 0.07 * smooth(slub, 1.4, 2.6))[..., None]
    relief = relief + 0.18 * smooth(slub, 1.4, 2.6)
    save("linen", half(col), half(relief) * 0.00055, 0.88, 0, (0.24, 0.24), (62, 60, 50))


def canvas():
    relief, col = weave(1024, 1024, 40, 38, 200, 0xE9DFC9, 0xDACDB1, (0xF6EEDC, 0xA8926C), 1.6, 0.07)
    save("canvas", half(col), half(relief) * 0.0013, 0.95, 0, (0.26, 0.26), (62, 62, 50))


def timber(seed, dark, light, pore, rings, pore_size, contrast):
    h, w = 512, 1024
    y, x = np.mgrid[0:h, 0:w].astype(float)
    bend = noise(h, w, 34, 260, seed) * 0.55 + noise(h, w, 90, 330, seed + 5) * 0.9 + noise(h, w, 5, 120, seed + 6) * 0.10
    phase = y / h * rings + bend
    # Growth rings: a slow light band that ends in a sharp dark line.
    band = phase % 1
    late = smooth(band, 0.10, 0.88) ** 1.6 * (1 - smooth(band, 0.88, 1.0))
    streak = noise(h, w, 1.2, 150, seed + 1)
    fibre = noise(h, w, 0.7, 26, seed + 2)
    p = noise(h, w, 0.75, pore_size, seed + 3) + 0.55 * (late - 0.4)
    pores = smooth(p, 1.45, 2.3)
    k = np.clip(0.80 - contrast * late + 0.09 * streak + 0.05 * fibre, 0, 1)[..., None]
    col = srgb(dark) * (1 - k) + srgb(light) * k
    col = col + (srgb(pore) - col) * (0.75 * pores)[..., None]
    col = col * (1 + 0.035 * noise(h, w, 50, 120, seed + 4))[..., None]
    relief = -0.00022 * pores - 0.00007 * late + 0.00002 * fibre
    rough = np.clip(0.50 + 0.16 * pores + 0.07 * late + 0.02 * streak, 0, 1)
    return col, relief, rough


def oak():
    col, relief, rough = timber(300, 0xA87443, 0xDDB27C, 0x7B4F2A, 17, 13, 0.42)
    save("oak", col, relief, rough + 0.06, 0, (1.1, 0.55), (80, 72, 60))


def walnut():
    col, relief, rough = timber(320, 0x55301C, 0xA06A42, 0x34190D, 14, 9, 0.52)
    save("walnut", col, relief, rough - 0.04, 0, (1.1, 0.55), (80, 72, 60))


def paint():
    h, w = 512, 512
    brush = noise(h, w, 1.3, 90, 341) + 0.5 * noise(h, w, 3.5, 160, 342)
    grain = smooth(noise(h, w, 1.0, 34, 343), 1.5, 2.6)
    col = srgb(0xF3F1EC) * (1 + 0.012 * brush - 0.05 * grain + 0.012 * noise(h, w, 40, 60, 344))[..., None]
    save("paint", col, 0.00004 * brush - 0.0001 * grain, 0.46 + 0.03 * brush + 0.12 * grain, 0, (0.6, 0.6), (80, 78, 60))


def brass():
    h, w = 512, 512
    line = noise(h, w, 0.7, 40, 361)
    tarnish = smooth(noise(h, w, 26, 34, 362) + 0.6 * noise(h, w, 5, 9, 363), -0.8, 3.2)
    col = srgb(0xE2B866) * (1 + 0.02 * line)[..., None]
    col = col + (srgb(0xA9793A) - col) * (0.40 * tarnish)[..., None]
    save("brass", col, 0.000012 * line, 0.27 + 0.03 * line + 0.22 * tarnish, 1.0, (0.4, 0.4), (80, 80, 65))


def copper():
    h, w = 512, 512
    a = noise(h, w, 24, 28, 381) + 0.5 * noise(h, w, 6, 7, 382)
    brown, green = smooth(a, -1.2, 3.0), smooth(noise(h, w, 15, 17, 383) + 0.8 * noise(h, w, 3, 4, 384), 1.6, 3.6)
    col = srgb(0xD98E68) * (1 + 0.02 * noise(h, w, 1, 20, 385))[..., None]
    col = col + (srgb(0x8A4D35) - col) * (0.75 * brown)[..., None]
    col = col + (srgb(0x7FAE9B) - col) * (0.6 * green)[..., None]
    rough = 0.33 + 0.2 * brown + 0.35 * green
    save("copper", col, 0.00006 * green + 0.00001 * a, rough, 1 - 0.9 * green, (0.4, 0.4), (80, 78, 65))


def iron():
    h, w = 512, 512
    sand = noise(h, w, 1.7, 1.7, 401) + 0.7 * noise(h, w, 4, 4, 402)
    rust = smooth(noise(h, w, 22, 22, 403) + 0.7 * noise(h, w, 3, 3, 404), 1.2, 4.0)
    col = srgb(0x4B4A4C) * (1 + 0.05 * sand)[..., None]
    col = col + (srgb(0x7A4B33) - col) * (0.5 * rust)[..., None]
    save("iron", col, 0.00009 * sand, 0.55 + 0.03 * sand + 0.25 * rust, 0.75 - 0.6 * rust, (0.4, 0.4), (80, 70, 60))


def enamel():
    h, w = 512, 512
    peel = noise(h, w, 9, 9, 421)
    speck = smooth(noise(h, w, 1.3, 1.3, 422), 3.4, 3.9)
    col = srgb(0xF7F6F2) * (1 + 0.006 * noise(h, w, 40, 40, 423) - 0.25 * speck)[..., None]
    save("enamel", col, 0.00003 * peel, 0.14 + 0.02 * noise(h, w, 30, 30, 424) + 0.2 * speck, 0, (0.4, 0.4), (80, 80, 60))


def stone():
    h, w = 1024, 1024
    cloud = noise(h, w, 70, 80, 441) + 0.6 * noise(h, w, 22, 24, 442)
    grit = noise(h, w, 1.6, 1.6, 443) + 0.6 * noise(h, w, 4, 4, 444)
    pit = smooth(noise(h, w, 4, 5, 445) + 0.25 * grit, 1.9, 2.8)
    shell = smooth(noise(h, w, 2, 11, 446), 2.1, 3.0)
    col = srgb(0xD8CDB8) * (1 + 0.045 * cloud + 0.022 * grit - 0.30 * pit)[..., None]
    col = col + (srgb(0xF0E8D8) - col) * (0.5 * shell)[..., None]
    save("stone", col, 0.00012 * grit + 0.0004 * cloud - 0.0011 * pit, 0.78 + 0.03 * grit + 0.1 * pit, 0, (0.9, 0.9), (68, 60, 50))


def leather():
    h, w = 1024, 1024
    d1, d2, who = cells(h, w, 128, 461)
    crease = smooth(d2 - d1, 0.0, 0.42)
    fold = noise(h, w, 9, 60, 462) + 0.7 * noise(h, w, 40, 14, 463)
    worn = smooth(noise(h, w, 60, 70, 464) + 0.3 * noise(h, w, 8, 8, 465), 0.3, 2.2)
    tone = np.random.default_rng(466).normal(size=128 * 128)[who]
    col = srgb(0xC98D5A) * (0.88 + 0.12 * crease + 0.02 * tone + 0.03 * fold)[..., None]
    col = col + (srgb(0xE3B688) - col) * (0.45 * worn * crease)[..., None]
    save("leather", col, 0.00012 * crease + 0.00008 * fold, 0.60 - 0.12 * crease + 0.08 * (1 - worn), 0, (0.26, 0.26), (66, 62, 50))


def brick():
    """Hand-made bricks in running bond: 4 to a course, 12 courses, mortar joints 11 mm wide."""
    h, w, W, H = 1024, 1024, 1.0, 0.96
    rows, cols, joint = 12, 4, 0.0055
    y, x = np.mgrid[0:h, 0:w].astype(float)
    x, y = (x + 0.5) / w * W + 0.0022 * noise(h, w, 26, 26, 481), (y + 0.5) / h * H + 0.0018 * noise(h, w, 26, 34, 482)
    bh, bw = H / rows, W / cols
    j = np.floor(y / bh).astype(int)
    u = x / bw + 0.5 * (j % 2)
    i = np.floor(u).astype(int) % cols
    j = j % rows
    # Distance to the joint, with rounded corners.
    dx, dy = bw / 2 - abs(u % 1 - 0.5) * bw - joint, bh / 2 - abs(y / bh % 1 - 0.5) * bh - joint
    r = 0.007
    d = r - np.hypot(np.clip(r - dx, 0, None), np.clip(r - dy, 0, None)) + np.clip(np.minimum(dx, dy) - r, 0, None)
    grit = noise(h, w, 1.4, 1.4, 483) + 0.6 * noise(h, w, 4, 4, 484)
    d = d + 0.0009 * noise(h, w, 5, 5, 485)
    face = smooth(d, 0.0, 0.0045)
    rng = np.random.default_rng(486)
    tone, hue = rng.normal(size=(rows, cols))[j, i], rng.random((rows, cols))[j, i]
    pit = smooth(noise(h, w, 3, 4, 487) + 0.25 * grit, 1.8, 2.8)
    soot = smooth(noise(h, w, 45, 60, 488), 0.2, 2.6)
    col = srgb(0xB4694C) * np.ones((h, w, 1))
    col = col + (srgb(0x8E4738) - col) * (0.75 * smooth(hue, 0.45, 0.9))[..., None]
    col = col + (srgb(0xC98A66) - col) * (0.7 * smooth(hue, 0.35, 0.05))[..., None]
    col = col * (1 + 0.05 * tone + 0.035 * grit + 0.05 * noise(h, w, 14, 22, 489) - 0.3 * pit)[..., None]
    mortar = srgb(0xC4B59E) * (0.90 + 0.05 * grit)[..., None]
    col = mortar + (col - mortar) * face[..., None]
    col = col * (1 - 0.16 * soot)[..., None]
    height = 0.0050 * face + 0.0010 * tone * face + 0.00014 * grit - 0.0011 * pit * face
    save("brick", col, height, 0.88 + 0.03 * grit, 0, (W, H), (62, 58, 45))


def tile():
    """The kitchen tile of the flat: mint glaze, cream joints, and a teal disc where four tiles meet. One tile."""
    n, k = 256, 4
    a = (np.arange(k * n) + 0.5) / (k * n)
    a = np.minimum(a, 1 - a)
    x, y = np.meshgrid(a, a)
    edge = np.minimum(x, y)
    mean = lambda q: q.reshape(n, k, n, k).mean(axis=(1, 3))
    joint, disc = mean(edge < 0.026), mean((np.hypot(x, y) < 0.19) & (edge >= 0.026))
    rgb = np.sqrt(np.stack([joint, disc, 1 - joint - disc], -1) @ np.array([srgb(0xF7EBC9), srgb(0x2D747B), srgb(0xA2D4C7)]) ** 2)
    save("tile", rgb, 0.0011 * mean(smooth(edge, 0.020, 0.040)), 0.32 + 0.30 * joint, 0, (0.375, 0.375), (84, 80, 70))


def plaster():
    """Walls and ceilings of the flat: smooth, with the faint diamond chain of its wallpaper. For tinting."""
    n = 512
    y, x = np.mgrid[0:n, 0:n] / n
    chain = np.cos(8 * math.pi * x) * np.cos(8 * math.pi * y)
    line = smooth(chain, 0.45, 0.62) * 0.017 + 0.009 * smooth(0.07 - abs(chain - 0.25), 0.0, 0.05)
    fine = noise(n, n, 1.2, 1.2, 520)
    col = srgb(0xFAF6EE) * (1 - line + 0.0035 * fine)[..., None]
    save("plaster", col, 0.00003 * fine - 0.00010 * smooth(chain, 0.45, 0.62), 0.62 + 0.02 * fine, 0, (0.36, 0.36), (72, 60, 50))


def rug():
    """The red kilim of the flat, one whole rug to a tile; what lays it gives each one its size."""
    h, w, k = 1024, 1024, 4
    x, y = np.meshgrid((np.arange(k * w) + 0.5) / (k * w), (np.arange(k * h) + 0.5) / (k * h))
    a, b = abs(x - 0.5), abs(y - 0.5)
    edge, diamond = 0.5 - np.maximum(a, b), a + b
    petals = np.minimum(abs(a - 0.29) + abs(b - 0.23), abs(a - 0.23) + abs(b - 0.29))
    along, count = np.where(a > b, y, x), np.where(a > b, 12, 16)
    lozenge = abs(((along - 0.068) / 0.864 * count + 0.5) % 1 - 0.5) / 0.37 + abs(edge - 0.068) / 0.026
    rgb = np.empty((*x.shape, 3), np.float32)
    rgb[:] = srgb(0xA6353C)
    for where, colour in ((petals < 0.05, 0xF2A04F), (petals < 0.022, 0xFFDD9D), (diamond < 0.32, 0xF6C57A), (diamond < 0.286, 0x993332),
                          (diamond < 0.25, 0xFFDD9D), (diamond < 0.238, 0x285A63), (diamond < 0.16, 0xDE6639), (diamond < 0.08, 0xF2C171),
                          (edge < 0.119, 0xFFD48F), (edge < 0.102, 0x204453), ((edge < 0.102) & (lozenge < 1), 0xFBC562),
                          (edge < 0.033, 0xFFD48F), (abs(edge - 0.018) < 0.003, 0x953430)):
        rgb[where] = srgb(colour)
    rgb = np.sqrt((rgb ** 2).reshape(h, k, w, k, 3).mean(axis=(1, 3)))
    v, u = np.mgrid[0:h, 0:w]
    save("rug", rgb, 0.00012 * np.sin((u + v) * math.pi / 2), 0.9, 0, (4.2, 2.92), (80, 40, 40))


MAKERS = dict(brick=brick, wool=wool, linen=linen, canvas=canvas, oak=oak, walnut=walnut, paint=paint, brass=brass, copper=copper,
              iron=iron, enamel=enamel, stone=stone, leather=leather, tile=tile, plaster=plaster, rug=rug)

if __name__ == "__main__":
    asked = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    for key in asked or MAKERS:
        MAKERS[key]()
