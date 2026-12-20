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

export function check(bytes, kind, id, hasReference = existsSync) {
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
  for (const mesh of doc.meshes) {
    const level = Number(mesh.name.match(/_LOD(\d+)$/)?.[1]);
    assert(level < counts.length, "Unexpected LOD " + mesh.name);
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
  assert(doc.images.length <= 3, "Too many maps");
  for (const image of doc.images) {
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

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = "public/assets";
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
        ),
      );
    } catch (e) {
      console.error(file, e.message);
      process.exitCode = 1;
    }
  }
}
