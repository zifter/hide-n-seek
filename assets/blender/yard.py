"""What one sees through the windows of the house (OpenSpec living-house D3): the yard and the town behind it.

    blender -b --factory-startup --python-exit-code 1 -P assets/blender/yard.py -- <near.png> <far.png>

Two rings around the house, each a third of a round and rolled out flat: the trees and fence of the yard, 16 m away, and the
town on its hill, 50 m away. src/client/scene/yard.ts puts them behind the glass. Glass of the town is the only blue thing
here: that is how the shader finds the windows that are lit at night. All of it is modelled here; there are no inputs.
"""
import math
import random
import sys

import bpy
from mathutils import Vector, noise

NEAR, FAR = 16.0, 50.0  # as in src/client/scene/yard.ts
SIZE = 1536, 384
PI = math.pi


def srgb(h):
    c = [((h >> s) & 255) / 255 for s in (16, 8, 0)]
    return [v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c] + [1]


mats = {}


def mat(tint):
    if tint not in mats:
        m = mats[tint] = bpy.data.materials.new(hex(tint))
        m.use_nodes = True
        b = m.node_tree.nodes["Principled BSDF"]
        b.inputs["Base Color"].default_value = srgb(tint)
        b.inputs["Roughness"].default_value = 0.9
        b.inputs["Specular IOR Level"].default_value = 0.1
    return mats[tint]


def mesh(points, faces, tint, width):
    """The mesh, and once more on either side when it reaches over an end: the ring closes."""
    me = bpy.data.meshes.new("m")
    me.from_pydata(points, [], faces)
    me.materials.append(mat(tint))
    xs = [p[0] for p in points]
    for d in (-width, 0, width):
        if max(xs) + d > -1 and min(xs) + d < width + 1:
            o = bpy.data.objects.new("o", me)
            o.location.x = d
            bpy.context.collection.objects.link(o)


# x along the ring, y away from the house, z up
def box(w, tint, x0, x1, y0, y1, z0, z1):
    p = [(x, y, z) for z in (z0, z1) for y in (y0, y1) for x in (x0, x1)]
    mesh(p, [(0, 1, 5, 4), (1, 3, 7, 5), (3, 2, 6, 7), (2, 0, 4, 6), (4, 5, 7, 6), (0, 2, 3, 1)], tint, w)


def roof(w, tint, x0, x1, y0, y1, z, h, turned):
    e = 0.05 * (x1 - x0)
    x0, x1, y0 = x0 - e, x1 + e, y0 - e
    if turned:  # the gable looks at us
        m = (x0 + x1) / 2
        p = [(x0, y0, z), (x1, y0, z), (m, y0, z + h), (x0, y1, z), (x1, y1, z), (m, y1, z + h)]
        mesh(p, [(0, 2, 5, 3), (1, 4, 5, 2)], tint, w)
    else:
        m = (y0 + y1) / 2
        p = [(x0, y0, z), (x1, y0, z), (x0 + e, m, z + h), (x1 - e, m, z + h), (x0, y1, z), (x1, y1, z)]
        mesh(p, [(0, 1, 3, 2), (4, 2, 3, 5), (0, 2, 4), (1, 5, 3)], tint, w)


def crown(w, tint, at, r, seed, tall=1.0, fine=4):
    """A ball of leaves: lumps on lumps."""
    import bmesh

    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=fine, radius=1)
    p = []
    for v in bm.verts:
        n = v.co.normalized()
        k = 1 + 0.20 * noise.noise(n * 2.1 + Vector((seed, 0, 0))) + 0.16 * abs(noise.noise(n * 5 + Vector((0, seed, 0)))) + 0.10 * noise.noise(n * 13 + Vector((0, 0, seed)))
        p.append((at[0] + n.x * r * k, at[1] + n.y * r * k, at[2] + n.z * r * k * tall))
    mesh(p, [[v.index for v in f.verts] for f in bm.faces], tint, w)
    bm.free()


def trunk(w, tint, x, y, z0, z1, r, lean=0.0):
    n = 8
    p = [(x + lean * k + r * (1 - 0.4 * k) * math.cos(a), y + r * math.sin(a), z0 + (z1 - z0) * k) for k in (0, 1) for a in [i * 2 * PI / n for i in range(n)]]
    mesh(p, [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], tint, w)


def near(w):
    rng = random.Random(4)
    # A hedge, and before it a fence of old boards with two gaps the neighbours' cat would know.
    for i in range(34):
        crown(w, rng.choice((0x4F8A4A, 0x5B9750, 0x467E46)), (w * i / 34, 1.2, 0.8 + 0.12 * math.sin(i * 1.9)), 0.95, i, 1.0, 3)
    for i in range(150):
        if i in (31, 32, 97):
            continue
        x = w * i / 150
        box(w, rng.choice((0xD9C7A3, 0xCDB98F, 0xE2D3B3)), x + 0.015, x + 0.205, 0, 0.03, 0, 1.02 + 0.05 * rng.random())
    box(w, 0xB89F74, -0.5, w + 0.5, 0.03, 0.08, 0.72, 0.82)
    # Trees: an apple tree, a row of poplars, birches and a big lime tree.
    for x, y, h, r, tints in ((4.2, 1.8, 4.1, 1.7, (0x6BA24C, 0x7DB457)), (19.3, 3.0, 4.6, 1.7, (0x4E8F4B, 0x5FA052)), (27.4, 2.4, 4.7, 1.55, (0x83B65A, 0x93C265))):
        trunk(w, 0x7A5A41, x, y, 0, h, 0.17, 0.2)
        for i in range(12):
            a = i * 2.4
            q = r * 0.66 * math.sqrt((i + 0.4) / 12)
            crown(w, tints[i % 2], (x + 0.2 + q * math.cos(a) * 1.2, y - 0.5 * (r - q), h + q * math.sin(a) * 0.85), r * (0.56 - 0.18 * q / r), 10 * x + i)
    for i in range(7):  # apples
        a = i * 2.1
        crown(w, 0xD8503C, (4.4 + (0.4 + 0.12 * i) * math.cos(a), 0.1, 4.0 + (0.3 + 0.1 * i) * math.sin(a)), 0.09, i, 1, 2)
    for i, (x, h) in enumerate(((9.6, 7.3), (10.9, 7.9), (12.1, 7.0))):
        crown(w, (0x3F7D50, 0x4A8A57)[i % 2], (x, 3.2, h / 2 + 0.3), 0.72, 50 + i, h / 2 / 0.86)
    for x, h, lean in ((22.6, 6.6, 0.3), (23.7, 5.8, -0.25)):
        trunk(w, 0xEDE8DC, x, 2, 0, h, 0.10, lean)
        for i in range(6):
            crown(w, (0xA4C763, 0xB4D274)[i % 2], (x + lean * 0.8 + 0.45 * math.cos(i * 2.2), 2 + 0.3 * math.sin(i * 2.2), h - 2.4 + i * 0.5), 0.55, 80 + i + x, 1.2)
    # A shed with a red door, and a bird house on a pole.
    box(w, 0xC98B5A, 13.9, 16.5, 1.0, 2.8, 0, 2.15)
    for i in range(9):
        box(w, 0xB67A4B, 13.9 + 0.29 * i, 13.93 + 0.29 * i, 0.98, 1.0, 0, 2.15)
    roof(w, 0x6E7F8D, 13.9, 16.5, 0.9, 2.9, 2.12, 0.95, True)
    mesh([(13.9, 0.99, 2.14), (16.5, 0.99, 2.14), (15.2, 0.99, 3.0)], [(0, 1, 2)], 0xC98B5A, w)
    box(w, 0xC2493D, 14.8, 15.6, 0.94, 0.99, 0, 1.8)
    trunk(w, 0x8A6A4C, 30.9, 0.6, 0, 3.1, 0.05)
    box(w, 0xE9B44C, 30.7, 31.1, 0.4, 0.8, 3.1, 3.55)
    roof(w, 0xC2493D, 30.7, 31.1, 0.38, 0.82, 3.53, 0.25, True)
    box(w, 0x5A3A2A, 30.85, 30.95, 0.385, 0.4, 3.27, 3.37)


def house(w, rng, x, y, z, width, high, wall, tile, turned):
    box(w, wall, x, x + width, y, y + 6, z - 14, z + high)
    h = width * (0.55 if turned else 0.42)
    roof(w, tile, x, x + width, y, y + 6, z + high, h, turned)
    if turned:
        mesh([(x, y, z + high), (x + width, y, z + high), (x + width / 2, y, z + high + h)], [(0, 1, 2)], wall, w)
    c = x + width * rng.choice((0.25, 0.72))
    box(w, 0xB5705A, c, c + 0.75, y + 1.8, y + 2.6, z + high, z + high + h + 0.9)
    box(w, 0xE9DFCB, c - 0.08, c + 0.83, y + 1.7, y + 2.7, z + high + h + 0.9, z + high + h + 1.1)
    n = max(2, round(width / 2.1))
    for row in range(int(high // 2.6)):
        for i in range(n):
            u, v = x + width * (i + 0.5) / n, z + high - 1.0 - 2.6 * row
            box(w, 0xF6EFDF, u - 0.55, u + 0.55, y - 0.06, y, v - 0.85, v + 0.75)
            box(w, 0x4E8FD0, u - 0.42, u + 0.42, y - 0.09, y, v - 0.72, v + 0.62)
    if turned:
        u, v = x + width / 2, z + high + h * 0.33
        box(w, 0x4E8FD0, u - 0.4, u + 0.4, y - 0.06, y, v - 0.45, v + 0.45)


def far(w):
    rng = random.Random(11)
    hill = lambda x: 7.5 + 3.2 * math.sin(2 * PI * x / w + 0.6) + 1.4 * math.sin(4 * PI * x / w)
    # Wooded hills behind the town.
    for i in range(46):
        crown(w, rng.choice((0x7FAF8B, 0x8DBA95, 0x76A684)), (w * i / 46, 34, hill(w * i / 46) + 3.0 + 1.3 * math.sin(i * 1.3)), 4.4, 200 + i, 1.0, 3)
    walls = (0xF6E3BD, 0xF1CFA6, 0xF7EFDC, 0xEFC4A8, 0xE8D9B5, 0xF3D98F)
    tiles = (0xC9603F, 0xB9523A, 0xD6744A, 0xA8604A, 0x8C6656)
    for row, (y, up, count) in enumerate(((20, 2.6, 15), (10, 0.2, 14), (0, -2.8, 12))):
        for i in range(count):
            width = w / count * rng.uniform(0.66, 0.96)
            x = w * (i + 0.45 * row) / count + rng.uniform(0, 0.8)
            house(w, rng, x, y, hill(x) + up - 3, width, rng.choice((4.2, 5.6, 6.4)), rng.choice(walls), rng.choice(tiles), rng.random() < 0.55)
            if rng.random() < 0.6:
                crown(w, rng.choice((0x5C9A58, 0x6CA75F)), (x + width + 0.6, y - 1.5, hill(x) + up - 1.2), 1.7, 300 + 20 * row + i, 1.35, 3)
    # The clock tower, with a green cap.
    x, z = 0.36 * w, hill(0.36 * w)
    box(w, 0xF3E6C8, x, x + 4, 14, 18, 0, z + 11)
    box(w, 0xE0CFA8, x - 0.3, x + 4.3, 13.7, 18.3, z + 10.6, z + 11.2)
    p = [(x - 0.3, 13.7, z + 11.2), (x + 4.3, 13.7, z + 11.2), (x + 4.3, 18.3, z + 11.2), (x - 0.3, 18.3, z + 11.2), (x + 2, 16, z + 16.2)]
    mesh(p, [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)], 0x5FA58C, w)
    for r, y, tint in ((1.35, 13.95, 0xC99A3F), (1.15, 13.9, 0xFBF6E8)):
        mesh([(x + 2 + r * math.cos(a), y, z + 8.4 + r * math.sin(a)) for a in [i * PI / 16 for i in range(32)]], [list(range(32))], tint, w)
    box(w, 0x3A3A44, x + 1.93, x + 2.07, 13.86, 13.9, z + 8.4, z + 9.3)
    box(w, 0x3A3A44, x + 2.0, x + 2.65, 13.86, 13.9, z + 8.33, z + 8.47)


def render(build, radius, path):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    mats.clear()
    scene = bpy.context.scene
    width = 2 * PI * radius / 3
    build(width)
    for m in bpy.data.meshes:
        if len(m.polygons) > 100:
            m.shade_smooth()
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy, sun.data.angle, sun.data.color = 3.4, 0.05, (1.0, 0.93, 0.80)
    sun.rotation_euler = (math.radians(52), 0, math.radians(-38))
    scene.collection.objects.link(sun)
    world = scene.world = bpy.data.worlds.new("w")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (0.62, 0.78, 1.0, 1)
    world.node_tree.nodes["Background"].inputs[1].default_value = 0.75
    cam = scene.camera = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    cam.data.type, cam.data.ortho_scale, cam.data.clip_end = "ORTHO", width, 500
    cam.location, cam.rotation_euler = (width / 2, -100, width * SIZE[1] / SIZE[0] / 2), (PI / 2, 0, 0)
    scene.collection.objects.link(cam)
    r = scene.render
    r.engine, r.film_transparent = "CYCLES", True
    r.resolution_x, r.resolution_y, r.filepath = *SIZE, path
    r.image_settings.file_format, r.image_settings.color_mode = "PNG", "RGBA"
    scene.view_settings.view_transform = "Standard"
    scene.cycles.samples, scene.cycles.use_denoising, scene.cycles.seed = 64, False, 1
    bpy.ops.render.render(write_still=True)


out = sys.argv[sys.argv.index("--") + 1:]
render(near, NEAR, out[0])
render(far, FAR, out[1])
