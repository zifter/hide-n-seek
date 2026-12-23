"""Model house furniture with the shared materials and write it as a GLB.

    import kit
    def model(low):
        m = kit.Mesh(low)
        m.box("oak", (0, 0.4, 0), (1.2, 0.04, 0.6), bevel=0.006)
        return m
    kit.export("furniture/table", {"table": model})

Run inside Blender (its ray caster bakes the occlusion). Everything is in the asset's own frame in the
game: metres, x right, y up, the front faces +z, origin at the bottom centre. The game culls back
faces, so every surface is told which way is out. Texture coordinates are metres on the surface, with u
along the wood grain; the module divides them by the material's tile size.

A primitive refers to its shared material by the name nooks/<key> only. The loader binds the textures;
the factors in the file are the average look, for when it cannot. Vertex colour is tint times
occlusion. A tint is the wanted average colour (0xRRGGBB, sRGB); a tint too bright for the material keeps its hue and gets as bright as it can.
"""
import json
import math
import os
import struct
import zlib

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ASSETS = os.path.join(HERE, "../../public/assets")
with open(os.path.join(HERE, "materials.json")) as _f:
    MATERIALS = json.load(_f)
TAU = 2 * math.pi


def linear(hexv):
    c = np.array([hexv >> 16 & 255, hexv >> 8 & 255, hexv & 255]) / 255.0
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def unit(v):
    v = np.asarray(v, float)
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


def turn(points, angle, axis=1, about=(0, 0, 0)):
    """Rotate points or directions by `angle` radians about a coordinate axis."""
    p = np.asarray(points, float) - about
    i, j = [(1, 2), (2, 0), (0, 1)][axis]
    q = p.copy()
    q[..., i] = p[..., i] * math.cos(angle) - p[..., j] * math.sin(angle)
    q[..., j] = p[..., i] * math.sin(angle) + p[..., j] * math.cos(angle)
    return q + about


class Mesh:
    """Triangles collected per material. `low` is True for LOD1; helpers then drop bevels and sides."""

    def __init__(self, low=False):
        self.low = low
        self.parts = {}  # material -> list of (positions, normals, uv, tint, triangles)
        self._place = []
        self._made = 0

    # ---- placing

    def at(self, move=(0, 0, 0), yaw=0.0, pitch=0.0, roll=0.0):
        """`with m.at((x, y, z), yaw=...):` places what is modelled inside. Turns come before the move."""
        return _Place(self, move, ((roll, 2), (pitch, 0), (yaw, 1)))

    def _world(self, p, direction=False):
        for move, turns in reversed(self._place):
            for angle, axis in turns:
                if angle:
                    p = turn(p, angle, axis)
            if not direction:
                p = p + move
        return p

    def _shift(self, key):
        """A repeatable texture offset, so neighbouring planks do not show the same grain."""
        self._made += 1
        r = np.random.default_rng(zlib.crc32(f"{key}{self._made}".encode()))
        return r.random(2) * MATERIALS[key]["size"]

    # ---- surfaces

    def add(self, key, points, faces, uv, out, tint=None, normals=None, shift=True):
        """points (n,3); faces (m,3|4); uv (n,2) metres; out: outside direction, one or per point.

        Without `normals` the surface is shaded smooth, across points that share a position.
        """
        p = np.asarray(points, float).reshape(-1, 3)
        f = np.asarray(faces, int)
        if f.shape[1] == 4:
            # Split along the shorter diagonal.
            d = np.linalg.norm(p[f[:, 0]] - p[f[:, 2]], axis=1) <= np.linalg.norm(p[f[:, 1]] - p[f[:, 3]], axis=1) + 1e-9
            f = np.concatenate([f[d][:, [0, 1, 2]], f[d][:, [0, 2, 3]], f[~d][:, [0, 1, 3]], f[~d][:, [1, 2, 3]]])
        n = np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]])
        keep = np.linalg.norm(n, axis=1) > 1e-12
        f, n = f[keep], n[keep]
        o = np.broadcast_to(np.asarray(out, float), p.shape)
        flip = (n * o[f].mean(1)).sum(1) < 0
        f[flip] = f[flip][:, ::-1]
        n[flip] *= -1
        if normals is None:
            _, who = np.unique(np.round(p * 1e5).astype(np.int64), axis=0, return_inverse=True)
            who = who.ravel()
            total = np.zeros((who.max() + 1, 3))
            # Weight by corner angle, which does not depend on how a face was split.
            for c in range(3):
                a, b = unit(p[f[:, (c + 1) % 3]] - p[f[:, c]]), unit(p[f[:, (c + 2) % 3]] - p[f[:, c]])
                angle = np.arccos(np.clip((a * b).sum(1), -1, 1))
                np.add.at(total, who[f[:, c]], unit(n) * angle[:, None])
            normals = total[who]
        normals = unit(np.broadcast_to(np.asarray(normals, float), p.shape))
        uv = np.asarray(uv, float).reshape(-1, 2) + (self._shift(key) if shift is True else np.asarray(shift, float))
        colour = np.ones(3)
        if tint is not None:
            colour = linear(tint) / MATERIALS[key]["color"]
            if colour.max() > 1:  # too bright for this material: keep the hue
                colour = colour / colour.max()
        colour = np.broadcast_to(colour, p.shape)
        self.parts.setdefault(key, []).append(
            (self._world(p), self._world(normals, True), uv, colour, f))

    def grid(self, key, points, out, uv=None, tint=None, normals=None, shift=True):
        """points (a, b, 3): a surface with rows a and columns b. Default uv: lengths along b (u) and a (v)."""
        P = np.asarray(points, float)
        a, b = P.shape[:2]
        if uv is None:
            u = np.concatenate([np.zeros((a, 1)), np.cumsum(np.linalg.norm(np.diff(P, axis=1), axis=2), 1)], 1)
            v = np.concatenate([np.zeros((1, b)), np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=2), 0)], 0)
            uv = np.stack([np.repeat(u.mean(0)[None], a, 0), np.repeat(v.mean(1)[:, None], b, 1)], -1)
        i = np.arange(a * b).reshape(a, b)
        f = np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 4)
        spread = lambda q: None if q is None else np.broadcast_to(np.asarray(q, float), P.shape).reshape(-1, 3)
        self.add(key, P.reshape(-1, 3), f, np.asarray(uv).reshape(-1, 2), spread(out), tint, spread(normals), shift)

    def box(self, key, centre, size, bevel=0.0, grain=None, tint=None, skip="", yaw=0.0, pitch=0.0, roll=0.0):
        """A box with rounded edges. grain: 0, 1 or 2, the axis of the wood grain (default the longest).

        skip: faces nobody can see, such as "-y" or "-y+z".
        """
        h = np.asarray(size, float) / 2
        r = 0.0 if self.low else min(bevel, h.min() * 0.95)
        grain = int(np.argmax(h)) if grain is None else grain
        hidden = {skip[i:i + 2] for i in range(0, len(skip), 2)}
        shift = self._shift(key)
        with self.at(centre, yaw, pitch, roll):
            for k in range(3):
                # u runs along the grain; on end grain along the longer side.
                i, j = [a for a in range(3) if a != k]
                if j == grain or (i != grain and h[j] > h[i]):
                    i, j = j, i
                for s in (-1, 1):
                    if "-+"[s > 0] + "xyz"[k] in hidden:
                        continue
                    cut = lambda a: np.array([-a, -a + r, a - r, a]) if r else np.array([-a, a])
                    U, V = np.meshgrid(cut(h[i]), cut(h[j]))
                    P = np.zeros((*U.shape, 3))
                    P[..., i], P[..., j], P[..., k] = U, V, s * h[k]
                    out = np.zeros(3)
                    out[k] = s
                    N = np.broadcast_to(out, P.shape)
                    if r:
                        core = np.clip(P, -(h - r), h - r)
                        d = P - core
                        # Neighbouring faces share the 45 degree line of the rounded edge.
                        N = unit(d)
                        P = core + N * r
                    self.grid(key, P, N, np.stack([U + (k + 2) * 0.37 * (k != grain), V + s * h[k] * 1.7 + k * 0.23], -1),
                              tint, N, shift)

    def lathe(self, key, base, profile, sides=20, axis=1, tint=None, crease=35, start=0.0, sweep=TAU, grain_up=False, squash=(1, 1)):
        """Turn profile [(height, radius), ...] about an axis through `base`; bottom to top.

        Edges sharper than `crease` degrees stay sharp. grain_up runs u along the axis (turned wood).
        """
        prof = np.asarray(profile, float)
        n = max(5, round(sides * 0.5)) if self.low else sides
        a = start + np.linspace(0, sweep, n + 1)
        seg = np.diff(prof, axis=0)
        ok = np.linalg.norm(seg, axis=1) > 1e-9
        slope = unit(np.stack([-seg[:, 1], seg[:, 0]], -1))  # (along axis, radial), outward for a rising profile
        length = np.r_[0, np.cumsum(np.linalg.norm(seg, axis=1))]
        # Break the profile where it turns sharply, and smooth it elsewhere.
        runs, first = [], 0
        for i in range(1, len(seg)):
            if not (ok[i] and ok[i - 1]) or slope[i] @ slope[i - 1] < math.cos(math.radians(crease)):
                runs.append((first, i))
                first = i
        runs.append((first, len(seg)))
        ring = np.stack([np.cos(a), np.sin(a)], -1) * squash
        ringn = unit(np.stack([np.cos(a) * squash[1], np.sin(a) * squash[0]], -1))
        i, j = [(1, 2), (2, 0), (0, 1)][axis]
        big = prof[:, 1].max()
        shift = self._shift(key)
        for lo, hi in runs:
            if not ok[lo:hi].any():
                continue
            s = slope[lo:hi]
            nn = unit(np.concatenate([s[:1], s[:-1] + s[1:], s[-1:]]))
            pr, ln = prof[lo:hi + 1], length[lo:hi + 1]
            P, N = np.zeros((len(pr), n + 1, 3)), np.zeros((len(pr), n + 1, 3))
            P[..., axis] = pr[:, :1]
            N[..., axis] = nn[:, :1]
            for c, ax in enumerate((i, j)):
                P[..., ax] = pr[:, 1:] * ring[None, :, c]
                N[..., ax] = nn[:, 1:] * ringn[None, :, c]
            flat = np.ptp(pr[:, 0]) < 1e-6
            if flat:  # a disc: project the texture straight on
                uv = P[..., [i, j]]
            else:
                U, V = np.meshgrid(a * big, ln)
                uv = np.stack([V, U], -1) if grain_up else np.stack([U, V], -1)
            self.grid(key, P + np.asarray(base, float), N, uv, tint, N, shift)

    def tube(self, key, path, radius, sides=8, out=(0, 0, 1), tint=None, closed=False, arc=TAU, caps=False, along=True, flat=1.0):
        """Sweep a circle along `path` (n,3). radius: a number or one per point.

        With arc < 2 pi the tube is open on the side away from `out` (piping on a seam). flat < 1 presses
        it along `out`. along: u follows the path.
        """
        C = np.asarray(path, float)
        n = max(3, round(sides * 0.6)) if self.low else sides
        out, radius = np.asarray(out, float), np.asarray(radius, float)
        if closed:
            C = np.concatenate([C, C[:1]])
            out = np.concatenate([out, out[:1]]) if out.ndim == 2 else out
            radius = np.concatenate([radius, radius[:1]]) if radius.ndim else radius
        g = unit(np.diff(C, axis=0))
        ends = (g[-1:], g[:1]) if closed else (g[:1], g[-1:])
        T = unit(np.concatenate([ends[0], g]) + np.concatenate([g, ends[1]]))
        o = np.broadcast_to(np.asarray(out, float), C.shape)
        o = unit(o - (o * T).sum(1, keepdims=True) * T)
        b = np.cross(T, o)
        r = np.broadcast_to(np.asarray(radius, float), len(C))[:, None, None]
        a = np.linspace(-arc / 2, arc / 2, n + 1)[None, :, None]
        N = np.cos(a) * o[:, None] / flat + np.sin(a) * b[:, None]
        P = C[:, None] + r * (np.cos(a) * o[:, None] * flat + np.sin(a) * b[:, None])
        ln = np.r_[0, np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))]
        A, L = np.meshgrid(np.linspace(0, arc, n + 1) * float(np.max(radius)), ln)
        shift = self._shift(key)
        self.grid(key, P, N, np.stack([L, A] if along else [A, L], -1), tint, N, shift)
        if caps:
            for e, s in ((0, -1), (-1, 1)):
                ringp = P[e, :-1]
                q = np.concatenate([ringp, C[e][None]])
                k = np.arange(n)
                self.add(key, q, np.stack([k, (k + 1) % n, np.full(n, n)], 1), np.stack([(q - C[e]) @ o[e], (q - C[e]) @ b[e]], -1),
                         T[e] * s, tint, T[e] * s, shift)

    def triangles(self):
        return sum(len(f) for part in self.parts.values() for *_, f in part)


class _Place:
    def __init__(self, mesh, move, turns):
        self.mesh, self.item = mesh, (np.asarray(move, float), turns)

    def __enter__(self):
        self.mesh._place.append(self.item)
        return self.mesh

    def __exit__(self, *_):
        self.mesh._place.pop()


def _rays(n):
    i = np.arange(n)
    a, r = i * 2.39996323, np.sqrt((i + 0.5) / n)
    return np.stack([r * np.cos(a), r * np.sin(a), np.sqrt(1 - r * r)], -1)


def _occlusion(P, N, F, reach, ground, darkest, rays=48):
    """Openness per vertex, 1 in the open, from cosine-weighted rays against the whole model."""
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree
    tree = BVHTree.FromPolygons(P.tolist(), F.tolist(), all_triangles=True)
    R = _rays(rays)
    side = np.where(np.abs(N[:, :1]) < 0.8, [[1.0, 0, 0]], [[0, 1.0, 0]])
    X = unit(np.cross(side, N))
    Y = np.cross(N, X)
    # Vertices that share place and direction share their rays.
    _, first, inv = np.unique(np.round(np.hstack([P * 1e4, N * 50])).astype(np.int64), axis=0, return_index=True, return_inverse=True)
    out = np.empty(len(first))
    for k, v in enumerate(first):
        D = R[:, :1] * X[v] + R[:, 1:2] * Y[v] + R[:, 2:] * N[v]
        start = P[v] + N[v] * 0.0012
        near = Vector(start)
        shade = 0.0
        for d in D:
            t = tree.ray_cast(near, Vector(d), reach)[3]
            if ground and d[1] < -1e-3:
                g = max(start[1], 0) / -d[1]
                t = min(t, g) if t is not None else (g if g < reach else None)
            if t is not None:
                shade += (1 - t / reach) ** 2
        out[k] = shade / rays
    return 1 - (1 - darkest) * np.clip(out[inv.ravel()] * 1.35, 0, 1)


def export(name, parts, reach=0.28, ground=True, darkest=0.32, out=None, glow=None, prints=None, snap=False, pivots=None):
    """Write public/assets/<name>.glb. parts: {"seat": function(low) -> Mesh, or (lod0, lod1)}.

    glow: {key: {"image": WebP bytes, "strength": 2.0}}, light sources of the model's own. Name them in
    MATERIALS first, with a tile size and a colour. prints: {key: WebP bytes}, a sheet of pictures of the
    model's own (prints.py), named the same way. snap: round places to
    1/2 mm, and all else, in steps a packed file stores well: a third off the download. pivots: {part: place}, for a part that the
    game turns: it is modelled round its own origin and its node stands at that place.
    """
    path = out or os.path.join(ASSETS, name + ".glb")
    blob, views, acc, meshes, keys = bytearray(), [], [], [], []

    def accessor(data, comp, kind, target, norm=False, stride=None, **extra):
        while len(blob) % 4:
            blob.append(0)
        view = {"buffer": 0, "byteOffset": len(blob), "byteLength": data.nbytes, "target": target}
        if stride:
            view["byteStride"] = stride
        blob.extend(data.tobytes())
        views.append(view)
        acc.append({"bufferView": len(views) - 1, "componentType": comp, "count": len(data), "type": kind,
                    **({"normalized": True} if norm else {}), **extra})
        return len(acc) - 1

    made = {part: (model(False), model(True)) if callable(model) else model for part, model in parts.items()}
    levels = [{part: m[i] for part, m in made.items()} for i in range(len(next(iter(made.values()))))]
    report = []
    for i, level in enumerate(levels):
        # All parts shade each other.
        flat = [(part, key, piece) for part, m in level.items() for key, pieces in m.parts.items() for piece in pieces]
        base = np.cumsum([0] + [len(p[2][0]) for p in flat])
        # Where the parts stand, also those with an origin of their own.
        P, N = np.concatenate([p[2][0] + (pivots or {}).get(p[0], (0, 0, 0)) for p in flat]), np.concatenate([p[2][1] for p in flat])
        # A room shell (shell.py) has a second UV set for its lightmap, which holds the occlusion.
        baked = all(hasattr(m, "uv1") for m in level.values())
        light = np.ones(len(P)) if baked else _occlusion(P, N, np.concatenate([p[2][4] + b for p, b in zip(flat, base)]), reach, ground, darkest)
        for part, m in level.items():
            order = list(levels[0][part].parts)
            assert sorted(m.parts) == sorted(order), f"{part}: both LODs must use the same materials"
            prims = []
            for key in order:
                mine = [(p[2], b) for p, b in zip(flat, base) if p[0] == part and p[1] == key]
                n0 = np.cumsum([0] + [len(p[0]) for p, _ in mine])
                pos = np.concatenate([p[0] for p, _ in mine])
                nor = np.concatenate([p[1] for p, _ in mine])
                uv = np.concatenate([p[2] for p, _ in mine]) / MATERIALS[key]["size"]
                col = np.concatenate([p[3] * light[b:b + len(p[0]), None] for p, b in mine])
                tri = np.concatenate([p[4] + k for (p, _), k in zip(mine, n0)])
                if snap:  # before equal vertices are joined
                    pos, uv, nor, col = np.round(pos * 2048) / 2048, np.round(uv * 512) / 512, np.round(nor * 63) / 63, np.round(col * 51) / 51
                # The game's z points at the viewer of the front; glTF's points away from it.
                flipz = np.array([1, 1, -1])
                pos, nor, tri = pos * flipz, nor * flipz, tri[:, ::-1]
                stream = np.hstack([np.round(pos * 1e6), np.round(nor * 4000), np.round(uv * 1e5), np.round(col * 255)]).astype(np.int64)
                if baked:
                    uv1 = np.round(np.concatenate(m.uv1[key]) * 65535).astype("<u2")
                    stream = np.hstack([stream, uv1])
                _, first, inv = np.unique(stream[tri.ravel()], axis=0, return_index=True, return_inverse=True)
                # Keep the modelling order: it is kind to the vertex cache.
                rank = np.empty(len(first), int)
                rank[np.argsort(first)] = np.arange(len(first))
                use, idx = tri.ravel()[np.sort(first)], rank[inv.ravel()]
                assert len(use) < 65536
                p32 = pos[use].astype("<f4")
                rgba = np.hstack([np.round(np.clip(col[use], 0, 1) * 255), np.full((len(use), 1), 255)]).astype("u1")
                s16 = np.hstack([np.round(nor[use] * 32767), np.zeros((len(use), 1))]).astype("<i2")
                if key not in keys:
                    keys.append(key)
                prims.append({"attributes": {
                    "POSITION": accessor(p32, 5126, "VEC3", 34962, min=p32.min(0).tolist(), max=p32.max(0).tolist()),
                    "NORMAL": accessor(s16, 5122, "VEC3", 34962, True, 8),
                    "TEXCOORD_0": accessor(uv[use].astype("<f4"), 5126, "VEC2", 34962),
                    # Three components: with four the importer takes the mesh for a transparent one.
                    "COLOR_0": accessor(rgba, 5121, "VEC3", 34962, True, 4),
                    **({"TEXCOORD_1": accessor(uv1[use], 5123, "VEC2", 34962, True, 4)} if baked else {}),
                }, "indices": accessor(idx.astype("<u2"), 5123, "SCALAR", 34963), "material": keys.index(key), "mode": 4})
            meshes.append({"name": f"{part}_LOD{i}", "primitives": prims})
        report.append(f"LOD{i} {sum(m.triangles() for m in level.values())} triangles, "
                      f"box {P.min(0).round(3).tolist()} {P.max(0).round(3).tolist()}")
    materials, images, extensions = [], [], ["KHR_mesh_quantization"]
    for k in keys:
        look = {"baseColorFactor": [*MATERIALS[k]["color"], 1], "metallicFactor": MATERIALS[k]["metallic"],
                "roughnessFactor": MATERIALS[k]["roughness"]}
        if k in (glow or {}):
            while len(blob) % 4:
                blob.append(0)
            views.append({"buffer": 0, "byteOffset": len(blob), "byteLength": len(glow[k]["image"])})
            blob.extend(glow[k]["image"])
            images.append({"mimeType": "image/webp", "bufferView": len(views) - 1})
            materials.append({"name": k, "pbrMetallicRoughness": look, "emissiveFactor": [1, 1, 1],
                              "emissiveTexture": {"index": len(images) - 1},
                              "extensions": {"KHR_materials_emissive_strength": {"emissiveStrength": glow[k]["strength"]}}})
        elif k in (prints or {}):
            while len(blob) % 4:
                blob.append(0)
            views.append({"buffer": 0, "byteOffset": len(blob), "byteLength": len(prints[k])})
            blob.extend(prints[k])
            images.append({"mimeType": "image/webp", "bufferView": len(views) - 1})
            materials.append({"name": k, "pbrMetallicRoughness": {**look, "baseColorFactor": [1, 1, 1, 1], "baseColorTexture": {"index": len(images) - 1}}})
        else:
            materials.append({"name": "nooks/" + k, "pbrMetallicRoughness": look})
    own = {}
    if images:
        extensions += ["EXT_texture_webp"] + (["KHR_materials_emissive_strength"] if glow else [])
        own = {"images": images, "textures": [{"extensions": {"EXT_texture_webp": {"source": i}}} for i in range(len(images))]}
    while len(blob) % 4:
        blob.append(0)
    doc = {
        "asset": {"version": "2.0", "generator": "Nooks assets/blender/kit.py"},
        "extensionsUsed": extensions, "extensionsRequired": [e for e in extensions if e != "KHR_materials_emissive_strength"],
        "scene": 0, "scenes": [{"nodes": list(range(len(meshes)))}],
        "nodes": [{"name": m["name"], "mesh": i, **({"translation": [p[0], p[1], -p[2]]} if (p := (pivots or {}).get(m["name"][:-5])) else {})} for i, m in enumerate(meshes)], "meshes": meshes,
        "materials": materials, **own,
        "accessors": acc, "bufferViews": views, "buffers": [{"byteLength": len(blob)}],
    }
    js = json.dumps(doc, separators=(",", ":")).encode()
    js += b" " * (-len(js) % 4)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "wb") as f:
        f.write(struct.pack("<4sIIII", b"glTF", 2, 28 + len(js) + len(blob), len(js), 0x4E4F534A) + js)
        f.write(struct.pack("<II", len(blob), 0x004E4942) + blob)
    print(name, *report, keys, os.path.getsize(path), "bytes", flush=True)
    return path
