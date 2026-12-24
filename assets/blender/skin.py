"""From painted pieces (sculpt.py) to a character file: maps, two levels of detail, one skeleton, clips."""
import ctypes
import ctypes.util
import json
import math
import os
import struct

import bpy
import numpy as np

from sculpt import F, Texels, corners, mix, share, spread, srgb, unit, _arrays, _object

MATERIALS = ("coat", "player")


def webp(pixels, quality):
    lib = ctypes.CDLL(ctypes.util.find_library("webp") or "/opt/homebrew/lib/libwebp.dylib")
    px = np.ascontiguousarray(np.clip(np.round(pixels * 255), 0, 255), dtype=np.uint8)
    h, w, k = px.shape
    ptr = ctypes.c_void_p()
    encode = lib.WebPEncodeRGBA if k == 4 else lib.WebPEncodeRGB
    encode.restype = ctypes.c_size_t
    n = encode(ctypes.c_void_p(px.ctypes.data), w, h, k * w, ctypes.c_float(quality), ctypes.byref(ptr))
    assert n
    data = ctypes.string_at(ptr, n)
    lib.WebPFree(ptr)
    return data


class Look:
    """What a piece is made of, seen at each texel. height(p, c) in units; colour(p, c) returns linear
    rgb and may set c.rough, c.metal, c.alpha. With grid(p), a list of coordinates, height gets those in place of p. `c` keeps what prepare(p, c) finds out once."""

    def __init__(self, colour, height=None, prepare=None, grid=None, rough=0.85, metal=0.0, reach=70, shade=1.0):
        self.colour, self.height, self.prepare, self.grid = colour, height, prepare, grid
        self.rough, self.metal, self.reach, self.shade = rough, metal, reach, shade


class Spot:
    pass


def near(known, by):
    for _ in range(by):
        known = known | np.roll(known, 1, 0) | np.roll(known, -1, 0)
        known = known | np.roll(known, 1, 1) | np.roll(known, -1, 1)
    return known


def painted(piece, p, flat, side, air):
    """The three maps at these points of a piece."""
    look, c = piece.paint, Spot()
    solid = getattr(piece, "solid", None)
    n = flat
    if solid:
        n = solid.normal(p, 1.0)
    c.n, c.flat, c.rough, c.metal, c.alpha = n, flat, look.rough, look.metal, None
    c.open = air.open(p, n, look.reach)
    if look.prepare:
        look.prepare(p, c)
    fine = n
    if look.height:
        a = np.where(np.abs(n[:, 1:2]) < 0.9, np.array([[0, 1, 0]], F), np.array([[1, 0, 0]], F))
        t = unit(np.cross(n, a))
        b = np.cross(n, t)
        e = 0.9
        if look.grid:
            # The pattern's own coordinates change evenly over so short a way: two looks are enough.
            at = c.at = look.grid(p)
            slopes = [[near - far for near, far in zip(look.grid(p + e * v), at)] for v in (t, b)]
            dt, db = ((look.height([q + d for q, d in zip(at, k)], c) - look.height([q - d for q, d in zip(at, k)], c)) / (2 * e) for k in slopes)
        else:
            dt = (look.height(p + e * t, c) - look.height(p - e * t, c)) / (2 * e)
            db = (look.height(p + e * b, c) - look.height(p - e * b, c)) / (2 * e)
        fine = unit(n - t * dt[:, None] - b * db[:, None])
    rgb = look.colour(p, c)
    # Creases are darker, and warmer: light has been round in them.
    shut = (1 - c.open)[:, None] * look.shade
    rgb = rgb * (1 - shut * np.array([0.42, 0.55, 0.6], F))
    t = side[:, :3]
    t = unit(t - flat * (t * flat).sum(1, keepdims=True))
    b = np.cross(flat, t) * np.sign(side[:, 3:])
    k = np.stack([(fine * t).sum(1), (fine * b).sum(1), np.maximum((fine * flat).sum(1), 0.05)], 1)
    alpha = np.ones(len(p), F) if c.alpha is None else c.alpha
    return (np.column_stack([srgb(rgb), alpha]), unit(k) * 0.5 + 0.5,
            np.stack([np.broadcast_to(x, len(p)) for x in (mix(0.35, 1, c.open), c.rough, c.metal)], 1))


def maps(pieces, made, size, air, over=1):
    """Base colour, normal and occlusion-roughness-metal pictures."""
    s = size * over
    texels = Texels(s)
    for i, c in enumerate(made):
        texels.draw(i, c)
    base, normal, orm = np.zeros((s * s, 4), F), np.tile(np.array([0.5, 0.5, 1], F), (s * s, 1)), np.tile(np.array([1, 0.8, 0], F), (s * s, 1))
    # A slice of the points at a time, on each core.
    jobs = []
    for i in range(len(pieces)):
        at = np.nonzero(texels.who == i)[0]
        jobs += [(i, at[k:k + 4096]) for k in range(0, len(at), 4096)]
    done = share(lambda job: painted(pieces[job[0]], texels.P[job[1]], unit(texels.N[job[1]]), texels.X[job[1]], air), jobs)
    for (_, on), (rgb, nor, rest) in zip(jobs, done):
        base[on], normal[on], orm[on] = rgb, nor, rest
    # Down to the size of the picture, over the pixels that belong to something.
    shrink = lambda m: m.reshape(size, over, size, over, -1).sum((1, 3))
    here = (texels.who >= 0).astype(F)[:, None]
    count = shrink(here)
    known = count[..., 0] > 0
    out = []
    for m in (base, normal, orm):
        m = spread(shrink(m * here) / np.maximum(count, 1), known, 8)
        # Empty ground in a middle colour packs best.
        m[~near(known, 8)] = m[known].mean(0)
        out.append(m)
    out[0][..., 3] = np.where(near(known, 8), out[0][..., 3], 1)
    return out


def lighter(piece, low):
    """The piece for LOD1, with the same map."""
    if low >= 1:
        return piece.P, piece.F, piece.N, piece.W, piece.uv3
    ob = _object(piece.P, piece.F)
    mesh = ob.data
    layer = mesh.uv_layers.new(name="uv")
    layer.data.foreach_set("uv", piece.uv3.ravel())
    for j in range(piece.W.shape[1]):
        if piece.W[:, j].max() < 1e-3:
            continue
        group = ob.vertex_groups.new(name=str(j))
        for i in np.nonzero(piece.W[:, j] > 1e-3)[0]:
            group.add([int(i)], float(piece.W[i, j]), "REPLACE")
    if piece.uv is not None:  # rings of a turned shape meet at a seam
        ob.modifiers.new("weld", "WELD").merge_threshold = 0.01
    mod = ob.modifiers.new("less", "DECIMATE")
    mod.ratio = low
    names = [int(g.name) for g in ob.vertex_groups]
    done = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    P, T = _arrays(done)
    W = np.zeros((len(P), piece.W.shape[1]), F)
    for v in done.vertices:
        for g in v.groups:
            W[v.index, names[g.group]] = g.weight
    uv = np.empty(len(done.loops) * 2, F)
    done.uv_layers[0].data.foreach_get("uv", uv)
    loops = np.empty(len(done.loop_triangles) * 3, np.int32)
    done.loop_triangles.foreach_get("loops", loops)
    uv3 = uv.reshape(-1, 2)[loops].reshape(-1, 3, 2)
    bpy.data.objects.remove(ob)
    if piece.mirror:
        P[np.abs(P[:, 0]) < 1.5, 0] = 0
    solid = getattr(piece, "solid", None)
    if solid:
        N = solid.normal(P, 4.0)
        if piece.mirror:
            N[P[:, 0] == 0, 0] = 0
            N = unit(N)
    else:
        near = np.stack([((piece.P - p) ** 2).sum(1).argmin() for p in P])
        N = piece.N[near]
    return P, T, N, W, uv3


class _Half:
    pass


def streams(piece, bones, low=None):
    """All corners of a piece, both halves, ready for the file."""
    q = piece
    if low is not None:
        q = _Half()
        q.P, q.F, q.N, q.W, q.uv3 = lighter(piece, low)
    c = corners(q)
    if low is None:
        piece.made = c
    out = [c]
    if piece.mirror:
        other = [bones.index(b[:-1] + "-1") if b.endswith("1") and not b.endswith("-1") else bones.index(b[:-2] + "1") if b.endswith("-1") else i for i, b in enumerate(bones)]
        m = np.array([-1, 1, 1], F)
        # The tangent turns with the surface; the picture is seen from behind, so the side changes.
        out.append(dict(P=c["P"] * m, N=c["N"] * m, W=c["W"][:, other], UV=c["UV"], X=c["X"] * np.array([-1, 1, 1, -1], F), T=c["T"][:, ::-1]))
    n = 0
    for part in out:
        part["T"] = part["T"] + n
        n += len(part["P"])
    return {k: np.concatenate([part[k] for part in out]) for k in out[0]}


def write(path, name, pieces, skeleton, rest, size, air, scale, over=1, quality=(80, 74, 72), low_only=(), tint=(0.012, 0.51, 0.51)):
    """skeleton: [(bone, parent, (x, y, z))]; rest: {bone: (quaternion xyzw, move)} of the standing pose.
    `animate` puts the clips in. Returns the maps."""
    bones = [b[0] for b in skeleton]
    blob, views, acc = bytearray(), [], []

    def view(data, target=None, stride=None):
        while len(blob) % 4:
            blob.append(0)
        v = {"buffer": 0, "byteOffset": len(blob), "byteLength": len(data)}
        if target:
            v["target"] = target
        if stride:
            v["byteStride"] = stride
        blob.extend(data)
        views.append(v)
        return len(views) - 1

    def accessor(data, comp, kind, target=None, norm=False, stride=None, **extra):
        acc.append({"bufferView": view(data.tobytes(), target, stride), "componentType": comp, "count": len(data), "type": kind,
                    **({"normalized": True} if norm else {}), **extra})
        return len(acc) - 1

    meshes, counts = [], []
    for level in (0, 1):
        prims, count = [], 0
        print(f"LOD{level}", *[f"{p.name} {len(p.F) * (2 if p.mirror else 1)}" for p in pieces] if level == 0 else "", flush=True)
        for k, material in enumerate(MATERIALS):
            got = [streams(p, bones, None if level == 0 else p.low) for p in pieces if p.material == material and (level == 0 or p.keep_low)]
            n = np.cumsum([0] + [len(g["P"]) for g in got])
            c = {key: np.concatenate([g[key] for g in got]) for key in ("P", "N", "W", "UV", "X")}
            T = np.concatenate([g["T"] + m for g, m in zip(got, n)])
            assert len(c["P"]) < 65536
            four = np.argsort(-c["W"], axis=1)[:, :4]
            w = np.take_along_axis(c["W"], four, 1)
            w[w < 0.02] = 0
            w = w / w.sum(1, keepdims=True)
            w8 = np.round(w * 255).astype(int)
            w8[:, 0] += 255 - w8.sum(1)
            four[w8 == 0] = 0
            pos = (c["P"] * scale).astype("<f4")

            def s16(v):
                v = np.round(np.clip(v, -1, 1) * 32767).astype("<i2")
                return np.hstack([v, np.zeros((len(v), 4 - v.shape[1]), "<i2")])

            # A byte is fine enough for the tangents: they only turn the normal map.
            x8 = np.round(np.clip(c["X"], -1, 1) * 127).astype("i1")
            prims.append({"attributes": {
                "POSITION": accessor(pos, 5126, "VEC3", 34962, min=pos.min(0).tolist(), max=pos.max(0).tolist()),
                "NORMAL": accessor(s16(c["N"]), 5122, "VEC3", 34962, True, 8),
                "TANGENT": accessor(x8, 5120, "VEC4", 34962, True),
                "TEXCOORD_0": accessor(np.round(np.clip(c["UV"], 0, 1) * 65535).astype("<u2"), 5123, "VEC2", 34962, True, 4),
                "JOINTS_0": accessor(four.astype("u1"), 5121, "VEC4", 34962),
                "WEIGHTS_0": accessor(w8.astype("u1"), 5121, "VEC4", 34962, True),
            }, "indices": accessor(T.ravel().astype("<u2"), 5123, "SCALAR", 34963), "material": k, "mode": 4})
            count += len(T)
        meshes.append({"name": f"{name}_LOD{level}", "primitives": prims})
        counts.append(count)

    pictures = maps(pieces, [p.made for p in pieces], size, air, over)
    see_through = bool((pictures[0][..., 3] < 0.99).any())
    if not see_through:
        pictures[0] = pictures[0][..., :3]
    images = [webp(m, q) for m, q in zip(pictures, quality)]
    first = len(meshes)
    at = {b: np.array(p, float) for b, _, p in skeleton}
    nodes = [{"name": m["name"], "mesh": i, "skin": 0} for i, m in enumerate(meshes)]
    inverse = []
    for b, parent, _ in skeleton:
        turn, move = rest.get(b, ((0, 0, 0, 1), (0, 0, 0)))
        kids = [first + bones.index(x) for x, q, _ in skeleton if q == b]
        nodes.append({"name": b, "translation": ((at[b] - (at[parent] if parent else 0) + np.array(move)) * scale).round(6).tolist(),
                      "rotation": [round(float(x), 6) for x in turn], **({"children": kids} if kids else {})})
        m = np.eye(4)
        m[3, :3] = -at[b] * scale
        inverse.append(m.ravel())
    ibm = accessor(np.array(inverse, "<f4"), 5126, "MAT4")
    look = lambda i: {"name": MATERIALS[i], "normalTexture": {"index": 1}, "occlusionTexture": {"index": 2},
                      **({"alphaMode": "MASK", "alphaCutoff": 0.4} if see_through and i == 0 else {}),
                      "pbrMetallicRoughness": {"baseColorTexture": {"index": 0}, "metallicRoughnessTexture": {"index": 2}, "baseColorFactor": [*tint, 1] if i else [1, 1, 1, 1]}}
    doc = {
        "asset": {"version": "2.0", "generator": "Nooks assets/blender/characters.py"},
        "extensionsUsed": ["EXT_texture_webp", "KHR_mesh_quantization"], "extensionsRequired": ["EXT_texture_webp", "KHR_mesh_quantization"],
        "scene": 0, "scenes": [{"nodes": [*range(first), first]}], "nodes": nodes, "meshes": meshes,
        "skins": [{"joints": [first + i for i in range(len(bones))], "skeleton": first, "inverseBindMatrices": ibm}],
        "materials": [look(0), look(1)],
        "images": [{"mimeType": "image/webp", "bufferView": view(x)} for x in images],
        "textures": [{"extensions": {"EXT_texture_webp": {"source": i}}} for i in range(3)],
        "accessors": acc, "bufferViews": views,
    }
    save(path, doc, blob)
    print(name, "triangles", counts, "bytes", os.path.getsize(path), "maps", [len(x) for x in images], "bones", len(bones), flush=True)
    return pictures


def save(path, doc, blob):
    while len(blob) % 4:
        blob.append(0)
    doc["buffers"] = [{"byteLength": len(blob)}]
    js = json.dumps(doc, separators=(",", ":")).encode()
    js += b" " * (-len(js) % 4)
    with open(path, "wb") as f:
        f.write(struct.pack("<4sIIII", b"glTF", 2, 28 + len(js) + len(blob), len(js), 0x4E4F534A) + js)
        f.write(struct.pack("<II", len(blob), 0x004E4942) + blob)


def load(path):
    with open(path, "rb") as f:
        data = f.read()
    n = struct.unpack("<I", data[12:16])[0]
    return json.loads(data[20:20 + n]), bytearray(data[28 + n:])


def skeleton_of(path):
    """[(bone, parent, (x, y, z))] of a file written here."""
    doc, blob = load(path)
    skin = doc["skins"][0]
    acc = doc["accessors"][skin["inverseBindMatrices"]]
    m = np.frombuffer(blob, "<f4", acc["count"] * 16, doc["bufferViews"][acc["bufferView"]]["byteOffset"]).reshape(-1, 4, 4)
    parent = {k: node["name"] for node in doc["nodes"] for k in node.get("children", [])}
    scale = 0.001 if doc["meshes"][0]["name"].startswith("cat") else 0.00036
    return [(doc["nodes"][j]["name"], parent.get(j, ""), tuple((-m[i, 3, :3] / scale).round(3).tolist())) for i, j in enumerate(skin["joints"])]


def needed(times, v, fine, keep):
    """The keys that a straight line between their neighbours does not already give to within `fine`."""
    use = {0, len(times) - 1, *(int(np.abs(times - t).argmin()) for t in keep)}
    todo = sorted(use)
    todo = list(zip(todo, todo[1:]))
    while todo:
        a, b = todo.pop()
        if b - a < 2:
            continue
        k = ((times[a + 1:b] - times[a]) / (times[b] - times[a]))[:, None]
        off = np.abs(v[a] + (v[b] - v[a]) * k - v[a + 1:b]).max(1)
        if off.max() > fine:
            m = a + 1 + int(off.argmax())
            use.add(m)
            todo += [(a, m), (m, b)]
    return sorted(use)


def animate(path, rest, clips, scale):
    """Puts the standing pose and the clips [{name, times, keep, tracks: {"bone:path": values}}] into a file written here,
    in place of the ones it has. Clips are the last thing in the file, so the model before them stays as it is."""
    doc, blob = load(path)
    if doc.get("animations"):
        first = min(s[k] for a in doc["animations"] for s in a["samplers"] for k in ("input", "output"))
        view = doc["accessors"][first]["bufferView"]
        del blob[doc["bufferViews"][view]["byteOffset"]:], doc["accessors"][first:], doc["bufferViews"][view:]
    at = {name: (parent, np.array(p)) for name, parent, p in skeleton_of(path)}
    node = {n["name"]: i for i, n in enumerate(doc["nodes"])}
    for name, (parent, p) in at.items():
        turn, move = rest[name]
        doc["nodes"][node[name]].update(translation=((p - (at[parent][1] if parent else 0) + move) * scale).round(6).tolist(), rotation=[round(float(x), 6) for x in turn])

    def accessor(data, comp, kind, **extra):
        while len(blob) % 4:
            blob.append(0)
        doc["bufferViews"].append({"buffer": 0, "byteOffset": len(blob), "byteLength": data.nbytes})
        blob.extend(data.tobytes())
        doc["accessors"].append({"bufferView": len(doc["bufferViews"]) - 1, "componentType": comp, "count": len(data), "type": kind, **extra})
        return len(doc["accessors"]) - 1

    doc["animations"], report = [], []
    for clip in clips:
        times, at_times, samplers, channels = np.array(clip["times"]), {}, [], []
        for key, values in clip["tracks"].items():
            bone, how = key.split(":")
            use = needed(times, values, {"rotation": 0.0022, "translation": 0.0004 * scale / 0.001, "scale": 0.004}[how], clip.get("keep", ()))
            if tuple(use) not in at_times:
                when = times[use].astype("<f4")
                at_times[tuple(use)] = accessor(when, 5126, "SCALAR", min=[float(when[0])], max=[float(when[-1])])
            v = values[use]
            out = accessor(np.round(np.clip(v, -1, 1) * 32767).astype("<i2"), 5122, "VEC4", normalized=True) if how == "rotation" else accessor(v.astype("<f4"), 5126, "VEC3")
            samplers.append({"input": at_times[tuple(use)], "output": out, "interpolation": "LINEAR"})
            channels.append({"sampler": len(samplers) - 1, "target": {"node": node[bone], "path": how}})
        doc["animations"].append({"name": clip["name"], "samplers": samplers, "channels": channels})
        report.append(f"{clip['name']} {len(channels)}")
    save(path, doc, blob)
    print(os.path.basename(path), "bytes", os.path.getsize(path), "tracks:", ", ".join(report), flush=True)
