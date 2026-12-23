import { readFileSync, readdirSync, existsSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { strict as assert } from "node:assert";
import { pathToFileURL } from "node:url";
const budgets = JSON.parse(
  readFileSync(new URL("../assets/budgets.json", import.meta.url), "utf8"),
);

function webpSize(data) {
  assert.equal(data.toString("ascii", 0, 4), "RIFF");
  assert.equal(data.toString("ascii", 8, 12), "WEBP");
  switch (data.toString("ascii", 12, 16)) {
    case "VP8X":
      return [24, 27].map((i) => data.readUIntLE(i, 3) + 1);
    case "VP8 ":
      return [26, 28].map((i) => data.readUInt16LE(i) & 16383);
    case "VP8L":
      return [0, 14].map((i) => 1 + ((data.readUInt32LE(21) >>> i) & 16383));
    default:
      throw Error("Missing WebP image");
  }
}

// Pairs of same-facing triangles compete in the depth buffer. Opposing
// faces inside a joint and triangles sharing just an edge are harmless.
function checkFaces(doc, bin, mesh) {
  const sub = (a, b) => a.map((v, i) => v - b[i]);
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = ([x, y, z], [u, v, w]) => [
    y * w - z * v,
    z * u - x * w,
    x * v - y * u,
  ];
  const eps = 1e-6;
  function separate(a, b) {
    return a.points.some((v, i) => {
      const axis = cross(a.normal, sub(a.points[(i + 1) % 3], v));
      return b.points.every(
        (p) => dot(axis, sub(p, v)) <= eps * Math.hypot(...axis),
      );
    });
  }
  function stream(id, type, width, Type) {
    const a = doc.accessors[id],
      v = doc.bufferViews[a.bufferView];
    assert.equal(a.componentType, type);
    const stride =
      (v.byteStride ?? width * Type.BYTES_PER_ELEMENT) / Type.BYTES_PER_ELEMENT;
    const values = new Type(
      bin.buffer,
      bin.byteOffset + (v.byteOffset ?? 0) + (a.byteOffset ?? 0),
      (a.count - 1) * stride + width,
    );
    return Array.from({ length: a.count }, (_, i) =>
      Array.from(values.subarray(i * stride, i * stride + width)),
    );
  }
  const triangles = [];
  for (const p of mesh.primitives) {
    const pos = stream(p.attributes.POSITION, 5126, 3, Float32Array);
    const indices = stream(p.indices, 5123, 1, Uint16Array).flat();
    for (let i = 0; i < indices.length; i += 3) {
      const points = indices.slice(i, i + 3).map((k) => pos[k]);
      const [a, b, c] = points,
        n = cross(sub(b, a), sub(c, a)),
        length = Math.hypot(...n);
      if (!length) continue;
      triangles.push({
        points,
        normal: n.map((v) => v / length),
        min: a.map((x, j) => Math.min(x, b[j], c[j])),
        max: a.map((x, j) => Math.max(x, b[j], c[j])),
      });
    }
  }
  triangles.sort((a, b) => a.min[0] - b.min[0]);
  for (let i = 0; i < triangles.length; i++) {
    const a = triangles[i];
    for (let j = i + 1; j < triangles.length; j++) {
      const b = triangles[j];
      if (b.min[0] > a.max[0] + eps) break;
      if (
        a.min[1] > b.max[1] + eps ||
        b.min[1] > a.max[1] + eps ||
        a.min[2] > b.max[2] + eps ||
        b.min[2] > a.max[2] + eps
      )
        continue;
      if (dot(a.normal, b.normal) < 0.9999999) continue;
      if (
        b.points.some((v) => Math.abs(dot(a.normal, sub(v, a.points[0]))) > eps)
      )
        continue;
      assert(
        separate(a, b) || separate(b, a),
        mesh.name +
          " overlapping coplanar faces near " +
          a.min.map((v) => v.toFixed(4)).join(", "),
      );
    }
  }
}

const averages = JSON.parse(
  readFileSync(
    new URL("../assets/blender/materials.json", import.meta.url),
    "utf8",
  ),
);

export function check(bytes, kind, id, hasReference = existsSync, shared = {}) {
  const budget = budgets[kind];
  assert(budget, "Unknown asset class");
  assert(
    bytes.length <= budget.size,
    `${bytes.length} bytes exceeds ${budget.size}`,
  );
  assert.equal(bytes.toString("ascii", 0, 4), "glTF");
  assert.equal(bytes.readUInt32LE(8), bytes.length);
  const end = 20 + bytes.readUInt32LE(12);
  const doc = JSON.parse(bytes.toString("utf8", 20, end));
  const bin = bytes.subarray(end + 8);
  const character = kind === "character";
  const counts = budget.triangles.map(() => 0);
  const parts = {};
  for (const mesh of doc.meshes) {
    if (["furniture", "prop", "life"].includes(kind)) checkFaces(doc, bin, mesh);
    const level = Number(mesh.name.match(/_LOD(\d+)$/)?.[1]);
    assert(level < counts.length, "Unexpected LOD " + mesh.name);
    // The loader pairs the primitives of both levels by their order.
    const names = mesh.primitives
      .map((p) => doc.materials[p.material].name)
      .join();
    const part = mesh.name.replace(/_LOD\d+$/, "");
    assert.equal(names, (parts[part] ??= names), part + " materials by LOD");
    for (const p of mesh.primitives) {
      assert.equal(p.mode ?? 4, 4);
      const attrs = p.attributes;
      const vertices = doc.accessors[attrs.POSITION].count;
      for (const key of [
        "NORMAL",
        "TEXCOORD_0",
        ...(character ? ["JOINTS_0", "WEIGHTS_0"] : []),
      ]) {
        assert.equal(
          doc.accessors[attrs[key]]?.count,
          vertices,
          "Missing or incomplete " + key,
        );
      }
      const indices =
        p.indices === undefined ? vertices : doc.accessors[p.indices].count;
      assert.equal(indices % 3, 0);
      counts[level] += indices / 3;
      const mat = doc.materials[p.material],
        pbr = mat.pbrMetallicRoughness;
      const key = mat.name?.match(/^nooks\/(.+)$/)?.[1];
      if (key) {
        // A shared material: the loader finds its textures by this name.
        assert(shared[key], "Unknown shared material " + key);
        assert(
          !pbr.baseColorTexture &&
            !mat.normalTexture &&
            !pbr.metallicRoughnessTexture &&
            !mat.occlusionTexture &&
            !mat.emissiveTexture,
          key + " textures",
        );
        // The plain colours show when a texture does not load, and equal ones let files share a copy.
        const { color, metallic, roughness } = averages[key];
        assert.deepEqual(
          [pbr.baseColorFactor, pbr.metallicFactor, pbr.roughnessFactor],
          [[...color, 1], metallic, roughness],
          key + " factors differ from assets/blender/materials.json",
        );
        assert.equal(doc.accessors[attrs.COLOR_0]?.count, vertices);
        // With four components the importer treats the mesh as transparent.
        assert.equal(doc.accessors[attrs.COLOR_0].type, "VEC3");
        continue;
      }
      if (mat.emissiveTexture && !pbr.baseColorTexture) {
        // A light source of the model's own: nothing but its glow.
        assert.deepEqual(pbr.baseColorFactor?.slice(0, 3), [0, 0, 0]);
        assert(
          !mat.normalTexture &&
            !mat.occlusionTexture &&
            !pbr.metallicRoughnessTexture,
          "a glow has no other textures",
        );
        const glow = doc.textures[mat.emissiveTexture.index];
        assert(doc.images[glow?.extensions?.EXT_texture_webp?.source]);
        continue;
      }
      if (kind === "life" && mat.name === "prints") {
        // The room's own sheet of pictures: paper and canvas need no relief.
        assert(
          !mat.normalTexture &&
            !mat.occlusionTexture &&
            !mat.emissiveTexture &&
            !pbr.metallicRoughnessTexture,
          "a sheet of pictures has no other textures",
        );
        const sheet = doc.textures[pbr.baseColorTexture?.index];
        assert(doc.images[sheet?.extensions?.EXT_texture_webp?.source]);
        assert.equal(doc.accessors[attrs.COLOR_0]?.count, vertices);
        assert.equal(doc.accessors[attrs.COLOR_0].type, "VEC3");
        continue;
      }
      const sources = [
        pbr.baseColorTexture,
        mat.normalTexture,
        pbr.metallicRoughnessTexture,
        mat.occlusionTexture,
      ].map((slot) => {
        const source =
          doc.textures[slot?.index]?.extensions?.EXT_texture_webp?.source;
        assert(doc.images[source], "Missing WebP texture");
        return source;
      });
      assert.equal(sources[2], sources[3], "Occlusion must share ORM");
      assert.equal(new Set(sources).size, 3, "Expected base, normal and ORM");
    }
  }
  counts.forEach((value, i) =>
    assert(
      value > 0 && value <= budget.triangles[i],
      `LOD${i}: ${value} triangles, expected 1–${budget.triangles[i]}`,
    ),
  );
  const images = doc.images ?? [];
  assert(images.length <= 3, "Too many maps");
  for (const image of images) {
    assert.equal(image.mimeType, "image/webp");
    const { byteOffset = 0, byteLength } = doc.bufferViews[image.bufferView];
    const size = webpSize(bin.subarray(byteOffset, byteOffset + byteLength));
    assert(
      Math.max(...size) <= budget.texture,
      `${size.join("x")} exceeds ${budget.texture}`,
    );
  }
  const views = ["front", "three-quarter", "close-up"];
  if (counts.length > 1) views.push("lod1");
  if (character) {
    views.push("idle", "run", "action");
    for (const node of doc.nodes.filter((n) => n.mesh !== undefined))
      assert(doc.skins[node.skin]?.joints.length, "Missing skin");
    for (const clip of [
      "idle",
      "walk",
      "run",
      "jump",
      id === "cat" ? "catch" : "caught",
    ])
      assert(
        doc.animations.some((a) => a.name === clip && a.channels.length),
        "Missing " + clip,
      );
  }
  for (const view of views) {
    const file = join("design/assets", id, view + ".webp");
    assert(hasReference(file), "Missing " + file);
  }
  return counts.join("/") + " triangles, " + bytes.length + " bytes";
}

async function checkLightmap(bytes, file) {
  // The locked worker toolchain includes sharp. Decode the shipped WebP, since
  // lossy YUV conversion can push dark channels below the source multiplier.
  const { default: sharp } = await import("sharp");
  const { data, info } = await sharp(file)
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  assert(
    info.width <= 1024 &&
      info.height <= 1024 &&
      readFileSync(file).length <= 150000,
    file,
  );
  const min = data.reduce((a, b) => Math.min(a, b), 255);
  const multiplier = 2 * ((min / 255 + 0.055) / 1.055) ** 2.4;
  assert(multiplier >= 0.35, file + " decoded minimum " + multiplier);

  const end = 20 + bytes.readUInt32LE(12);
  const doc = JSON.parse(bytes.toString("utf8", 20, end));
  const read = (id) => {
    const a = doc.accessors[id],
      v = doc.bufferViews[a.bufferView];
    assert.equal(a.componentType, 5123);
    return new Uint16Array(
      bytes.buffer,
      bytes.byteOffset + end + 8 + (v.byteOffset ?? 0) + (a.byteOffset ?? 0),
      a.count * (a.type === "SCALAR" ? 1 : 2),
    );
  };
  // UVs are unsigned 16-bit integers. Touching edges are legal. For each
  // counterclockwise triangle, a separating edge rules out interior overlap.
  const active = [],
    triangles = [];
  for (const mesh of doc.meshes)
    for (const p of mesh.primitives) {
      const uv = read(p.attributes.TEXCOORD_1),
        indices = read(p.indices);
      for (let i = 0; i < indices.length; i += 3) {
        const t = Array.from(indices.subarray(i, i + 3), (k) => [
          uv[2 * k],
          uv[2 * k + 1],
        ]);
        const area = cross(...t);
        assert(area !== 0, file + " collapsed UV2 triangle " + i / 3);
        if (area < 0) t.reverse();
        const xs = t.map((q) => q[0]),
          ys = t.map((q) => q[1]);
        triangles.push({
          t,
          x: Math.min(...xs),
          right: Math.max(...xs),
          y: Math.min(...ys),
          top: Math.max(...ys),
        });
      }
    }
  function cross(a, b, c) {
    return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  }
  function separate(a, b) {
    return a.some((q, i) => b.every((v) => cross(q, a[(i + 1) % 3], v) <= 0));
  }
  for (const a of triangles.sort((a, b) => a.x - b.x)) {
    for (let i = active.length - 1; i >= 0; i--) {
      const b = active[i];
      if (b.right <= a.x) {
        active.splice(i, 1);
        continue;
      }
      if (b.top <= a.y || a.top <= b.y) continue;
      assert(
        separate(a.t, b.t) || separate(b.t, a.t),
        file + " overlapping UV2 triangles",
      );
    }
    active.push(a);
  }
  console.log(file, "decoded minimum", multiplier.toFixed(3));
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = "public/assets";
  const manifest = JSON.parse(
    readFileSync(join(root, "manifest.json"), "utf8"),
  );
  for (const entry of Object.values(manifest.assets)) {
    if (entry.lightmap)
      await checkLightmap(
        readFileSync(join(root, entry.file)),
        join(root, entry.lightmap),
      );
  }
  const shared = manifest.materials ?? {};
  for (const [key, maps] of Object.entries(shared)) {
    assert(maps.base, "Shared material without a base map: " + key);
    for (const [slot, file] of Object.entries(maps)) {
      const data = readFileSync(join(root, file));
      const size = webpSize(data);
      assert(
        size.every(
          (v) => v <= budgets.material.texture && Math.log2(v) % 1 === 0,
        ) && data.length <= budgets.material.size,
        `${key} ${slot}: ${size.join("x")}, ${data.length} bytes`,
      );
    }
  }
  const files = readdirSync(root, { recursive: true }).filter((f) =>
    f.endsWith(".glb"),
  );
  assert(files.length, "No assets found");
  for (const file of files) {
    try {
      console.log(
        file,
        check(
          readFileSync(join(root, file)),
          dirname(file),
          basename(file, ".glb"),
          existsSync,
          shared,
        ),
      );
    } catch (e) {
      console.error(file, e.message);
      process.exitCode = 1;
    }
  }
}
