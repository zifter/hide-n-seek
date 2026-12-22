"""Studio renders of the exported armchair GLB, re-imported so the picture shows what the game gets.

    blender --background --python assets/blender/render_armchair.py -- --glb FILE.glb --out PREFIX
        [--views front,back,fabric] [--lod 0] [--samples 384] [--scale 100]

Writes PREFIX-{front,back,fabric}.png at 1600x1200: Cycles, 50 mm lens, neutral grey sweep, one soft
key and a fill.
"""
import argparse
import math
import sys

import bpy
from mathutils import Vector

ap = argparse.ArgumentParser()
ap.add_argument("--glb", required=True)
ap.add_argument("--out", required=True)
ap.add_argument("--views", default="front,back,fabric")
ap.add_argument("--lod", type=int, default=0)
ap.add_argument("--samples", type=int, default=384)
ap.add_argument("--scale", type=int, default=100)
args = ap.parse_args(sys.argv[sys.argv.index("--") + 1:])

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=args.glb)
sc = bpy.context.scene
for o in list(bpy.data.objects):
    if o.type == "MESH":
        o.hide_render = not o.name.endswith(f"_LOD{args.lod}")

# The game culls back faces, Cycles does not: make them transparent here too.
for m in bpy.data.materials:
    nt = m.node_tree
    end = next(n for n in nt.nodes if n.type == "OUTPUT_MATERIAL")
    mix, geo, clear = (nt.nodes.new(k) for k in ("ShaderNodeMixShader", "ShaderNodeNewGeometry", "ShaderNodeBsdfTransparent"))
    surface = end.inputs["Surface"].links[0].from_socket
    both, path = nt.nodes.new("ShaderNodeMath"), nt.nodes.new("ShaderNodeLightPath")
    both.operation = "MULTIPLY"  # seen by the camera only, so shadows stay solid as in the game
    nt.links.new(geo.outputs["Backfacing"], both.inputs[0])
    nt.links.new(path.outputs["Is Camera Ray"], both.inputs[1])
    nt.links.new(both.outputs[0], mix.inputs[0])
    nt.links.new(surface, mix.inputs[1])
    nt.links.new(clear.outputs[0], mix.inputs[2])
    nt.links.new(mix.outputs[0], end.inputs["Surface"])

sc.render.engine = "CYCLES"
pr = bpy.context.preferences.addons["cycles"].preferences
try:
    pr.compute_device_type = "METAL"
    pr.get_devices()
    for d in pr.devices:
        d.use = True
    sc.cycles.device = "GPU"
except Exception:
    pass
sc.cycles.samples = args.samples
sc.cycles.use_denoising = True
sc.render.resolution_x, sc.render.resolution_y = 1600, 1200
sc.render.resolution_percentage = args.scale
sc.view_settings.view_transform = "AgX"
sc.view_settings.look = "AgX - Medium High Contrast"
sc.view_settings.exposure = 0.2

world = bpy.data.worlds.new("studio")
sc.world = world
world.use_nodes = True
world.node_tree.nodes["Background"].inputs[0].default_value = (0.5, 0.5, 0.5, 1)
world.node_tree.nodes["Background"].inputs[1].default_value = 0.35

grey = bpy.data.materials.new("grey")
grey.use_nodes = True
b = grey.node_tree.nodes["Principled BSDF"]
b.inputs["Base Color"].default_value = (0.42, 0.42, 0.42, 1)
b.inputs["Roughness"].default_value = 0.9

rig = bpy.data.objects.new("rig", None)
sc.collection.objects.link(rig)
# The sweep: floor, a wide curve, wall. Local -Y faces the camera.
prof = [(-8, 0), (2.2, 0)]
prof += [(2.2 + 1.6 * math.sin(a), 1.6 - 1.6 * math.cos(a)) for a in (i / 24 * math.pi / 2 for i in range(1, 25))]
prof += [(3.8, 7)]
me = bpy.data.meshes.new("sweep")
me.from_pydata([(x, y, z) for y, z in prof for x in (-9, 9)], [],
               [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(len(prof) - 1)])
me.shade_smooth()
me.materials.append(grey)
sweep = bpy.data.objects.new("sweep", me)
sc.collection.objects.link(sweep)
sweep.parent = rig


def area(name, loc, target, size, power, colour):
    li = bpy.data.lights.new(name, "AREA")
    li.shape, li.size, li.energy, li.color = "DISK", size, power, colour
    ob = bpy.data.objects.new(name, li)
    ob.location = loc
    ob.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    sc.collection.objects.link(ob)
    ob.parent = rig


area("key", (-2.1, -1.5, 2.5), (0, 0, 0.45), 1.4, 125, (1, 0.965, 0.92))
area("fill", (2.8, -1.7, 1.4), (0, 0, 0.45), 2.4, 30, (0.93, 0.965, 1))

cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
sc.collection.objects.link(cam)
sc.camera = cam
cam.data.lens = 50
cam.data.clip_start = 0.01
# view: camera azimuth from the chair's front (degrees), distance, height, target, f-stop
VIEWS = {
    "front": (33, 2.95, 1.30, (0, 0, 0.445), None),
    "back": (149, 2.95, 1.30, (0, 0, 0.445), None),
    "fabric": (30, 0.74, 0.86, (0.185, 0.32, 0.40), 11.0),
}
for v in args.views.split(","):
    az, dist, h, target, stop = VIEWS[v]
    az = math.radians(az)
    t = Vector(target)
    d = Vector((math.sin(az), math.cos(az), 0))
    r = math.sqrt(max(dist**2 - (h - t.z) ** 2, 0.01))
    cam.location = Vector((t.x, t.y, 0)) + d * r + Vector((0, 0, h))
    cam.rotation_euler = (t - cam.location).to_track_quat("-Z", "Y").to_euler()
    rig.rotation_euler = (0, 0, math.atan2(d.x, -d.y))
    cam.data.dof.use_dof = stop is not None
    if stop:
        cam.data.dof.focus_distance = (t - cam.location).length
        cam.data.dof.aperture_fstop = stop
    sc.render.filepath = f"{args.out}-{v}.png"
    bpy.ops.render.render(write_still=True)
