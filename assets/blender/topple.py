"""How the objects a mouse can turn into fall over (OpenSpec ghost-pranks): their outlines from the side, for src/shared/topple.ts.

    /Applications/Blender.app/Contents/Resources/5.3/python/bin/python3.13 assets/blender/topple.py > src/shared/topple-outlines.ts

Reads the shipped models and changes none of them. test/shared/topple.test.ts checks the result against the models.
"""
import json
import math
import os
import struct

import numpy as np

PROPS = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../public/assets/prop")
# The ways each may fall, in quarter turns from +z to +x of the model: a mug never onto its handle (+x), and a book
# and a slipper onto their long sides.
WAYS = {"mug": (0, 2, 3), "slipper": (1, 3), "cactus": (0, 1, 2, 3), "book": (1, 3), "jar": (0, 1, 2, 3)}


def points(kind):
    data = open(f"{PROPS}/{kind}.glb", "rb").read()
    n = struct.unpack("<I", data[12:16])[0]
    doc, blob = json.loads(data[20:20 + n]), data[28 + n:]
    out = []
    for node in doc["nodes"]:
        assert not {"translation", "rotation", "scale", "matrix"} & set(node), node
        for p in doc["meshes"][node["mesh"]]["primitives"]:
            a = doc["accessors"][p["attributes"]["POSITION"]]
            v = doc["bufferViews"][a["bufferView"]]
            assert a["componentType"] == 5126 and not v.get("byteStride")
            at = v.get("byteOffset", 0) + a.get("byteOffset", 0)
            out.append(np.frombuffer(blob, "<f4", a["count"] * 3, at).reshape(-1, 3))
    return np.concatenate(out) * (1, 1, -1)  # the files have z the other way round


def hull(p):
    """Counterclockwise from the lowest point (the last of them along x)."""
    p = np.stack([p[:, 0], np.where(p[:, 1] < 0.002, 0, p[:, 1])], -1)  # a foot is flat
    p = sorted(set(map(tuple, np.round(p, 4))))

    def half(q):
        h = []
        for c in q:
            while len(h) > 1 and (h[-1][0] - h[-2][0]) * (c[1] - h[-2][1]) - (h[-1][1] - h[-2][1]) * (c[0] - h[-2][0]) <= 0:
                h.pop()
            h.append(c)
        return h[:-1]
    h = half(p) + half(p[::-1])
    # Leave out corners that say no more than a millimetre.
    done = False
    while not done and len(h) > 4:
        off = []
        for i, c in enumerate(h):
            a, b = np.array(h[i - 1]), np.array(h[(i + 1) % len(h)])
            d = b - a
            off.append(abs(d[0] * (c[1] - a[1]) - d[1] * (c[0] - a[0])) / np.hypot(*d))
        i = int(np.argmin(off))
        done = off[i] > 0.001
        if not done:
            h.pop(i)
    k = max(range(len(h)), key=lambda i: (-h[i][1], h[i][0]))
    return h[k:] + h[:k]


print("// Written by assets/blender/topple.py; do not edit by hand.")
print('import type { PropKind } from "./constants";')
print()
print("/** Each way an object can fall: where to (quarter turns from +z to +x of the model), its outline seen from the side")
print(" * as [along that way, up], counterclockwise from its foot, and how far it reaches to both sides of that way, m. */")
print("export const OUTLINES: Readonly<Record<PropKind, readonly { quarter: number; side: readonly [number, number]; outline: readonly (readonly [number, number])[] }[]>> = {")
for kind, ways in WAYS.items():
    p = points(kind)
    print(f"  {kind}: [")
    for q in ways:
        s, c = round(math.sin(q * math.pi / 2)), round(math.cos(q * math.pi / 2))
        along, across = p[:, 0] * s + p[:, 2] * c, p[:, 0] * c - p[:, 2] * s
        h = hull(np.stack([along, p[:, 1]], -1))
        f = lambda v: f"{v + 0:.4f}".rstrip("0").rstrip(".")
        print(f"    {{ quarter: {q}, side: [{f(across.min())}, {f(across.max())}], outline: [{', '.join(f'[{f(a)}, {f(b)}]' for a, b in h)}] }},")
    print("  ],")
print("};")
