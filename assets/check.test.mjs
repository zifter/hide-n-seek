import { readFileSync } from "node:fs";
import { test, expect } from "vitest";
import { check } from "../scripts/check-assets.mjs";
const original = readFileSync(
  new URL("../public/assets/character/cat.glb", import.meta.url),
);
function modified(edit) {
  const bytes = Buffer.from(original);
  const end = 20 + bytes.readUInt32LE(12);
  const doc = JSON.parse(bytes.toString("utf8", 20, end));
  edit(doc);
  bytes.write(JSON.stringify(doc).padEnd(end - 20), 20);
  return bytes;
}
test("rejects a character over budget", () => {
  const bytes = modified((d) => {
    d.accessors[d.meshes[0].primitives[0].indices].count = 60000;
  });
  expect(() => check(bytes, "character", "cat", () => true)).toThrow(/LOD0/);
});
test("requires a reduced mesh", () => {
  const bytes = modified((d) => d.meshes.pop());
  expect(() => check(bytes, "character", "cat", () => true)).toThrow(/LOD1/);
});
test("requires the action reference", () => {
  expect(() =>
    check(
      original,
      "character",
      "cat",
      (path) => !path.endsWith("action.webp"),
    ),
  ).toThrow(/action.webp/);
});

test("rejects coplanar furniture faces at either level of detail", () => {
  const source = readFileSync(
    new URL("../public/assets/furniture/bookcase.glb", import.meta.url),
  );
  const end = 20 + source.readUInt32LE(12);
  const doc = JSON.parse(source.toString("utf8", 20, end));
  for (const mesh of doc.meshes) {
    const bytes = Buffer.from(source);
    const indices = doc.accessors[mesh.primitives[0].indices];
    const start =
      end +
      8 +
      doc.bufferViews[indices.bufferView].byteOffset +
      (indices.byteOffset ?? 0);
    bytes.copy(bytes, start + 6, start, start + 6);
    expect(() => check(bytes, "furniture", "bookcase", () => true)).toThrow(
      /overlapping coplanar faces/,
    );
  }
});

test("mouse trick clips keep their timing, scale and loop seams", () => {
  const bytes = readFileSync(
    new URL("../public/assets/character/mouse.glb", import.meta.url),
  );
  const end = 20 + bytes.readUInt32LE(12);
  const doc = JSON.parse(bytes.toString("utf8", 20, end));
  function samples(id) {
    const a = doc.accessors[id],
      v = doc.bufferViews[a.bufferView];
    const width = { SCALAR: 1, VEC3: 3, VEC4: 4 }[a.type];
    const start = end + 8 + (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
    return Array.from({ length: a.count }, (_, i) =>
      Array.from({ length: width }, (_, j) =>
        // Turns are kept as whole numbers, the rest as fractions.
        a.componentType === 5122
          ? bytes.readInt16LE(start + i * (v.byteStride ?? 2 * width) + 2 * j) /
            32767
          : bytes.readFloatLE(start + i * (v.byteStride ?? 4 * width) + 4 * j),
      ),
    );
  }
  for (const [name, seconds] of Object.entries({
    transform: 0.3,
    revert: 0.3,
    carry: 0.5,
    carryIdle: 2,
  })) {
    const clip = doc.animations.find((a) => a.name === name);
    expect(clip, name).toBeDefined();
    const times = samples(clip.samplers[0].input);
    expect(times.at(-1)[0]).toBeCloseTo(seconds, 5);
    if (name.startsWith("carry")) {
      for (const sampler of clip.samplers) {
        const values = samples(sampler.output);
        values[0].forEach((value, i) =>
          expect(values.at(-1)[i]).toBeCloseTo(value, 5),
        );
      }
    } else {
      const scale = clip.channels.find(
        (c) =>
          doc.nodes[c.target.node].name === "pose" && c.target.path === "scale",
      );
      const values = samples(clip.samplers[scale.sampler].output);
      if (name === "revert") values.reverse();
      expect(values[0]).toEqual([1, 1, 1]);
      expect(Math.min(...values.flat())).toBeGreaterThan(0);
      expect(Math.max(...values.at(-1))).toBeLessThan(0.1);
    }
  }
});

test("a glow is an emissive map over black and nothing else", () => {
  const source = readFileSync(
    new URL("../public/assets/furniture/boiler.glb", import.meta.url),
  );
  const { materials } = JSON.parse(
    readFileSync(new URL("../public/assets/manifest.json", import.meta.url)),
  );
  const run = (edit) => {
    const end = 20 + source.readUInt32LE(12);
    const doc = JSON.parse(source.toString("utf8", 20, end));
    edit(doc.materials.find((m) => m.emissiveTexture));
    const json = Buffer.from(JSON.stringify(doc));
    const padded = Buffer.concat([
      json,
      Buffer.alloc((4 - (json.length % 4)) % 4, 32),
    ]);
    const bytes = Buffer.concat([
      source.subarray(0, 20),
      padded,
      source.subarray(end),
    ]);
    bytes.writeUInt32LE(bytes.length, 8);
    bytes.writeUInt32LE(padded.length, 12);
    return check(bytes, "furniture", "boiler", () => true, materials);
  };
  expect(run(() => {})).toMatch(/triangles/);
  expect(() => run((m) => (m.normalTexture = { index: 0 }))).toThrow(
    /no other textures/,
  );
  expect(() =>
    run((m) => (m.pbrMetallicRoughness.baseColorFactor = [1, 1, 1, 1])),
  ).toThrow();
});

test("shared materials are known, untextured, opaque and equal in both levels", () => {
  const source = readFileSync(
    new URL("../public/assets/furniture/door-locked.glb", import.meta.url),
  );
  const known = { paint: {}, oak: {}, brass: {} };
  const run = (edit, shared = known) => {
    const end = 20 + source.readUInt32LE(12);
    const doc = JSON.parse(source.toString("utf8", 20, end));
    edit(doc);
    const bytes = Buffer.from(source);
    bytes.write(JSON.stringify(doc).padEnd(end - 20), 20);
    return check(bytes, "furniture", "door-locked", () => true, shared);
  };
  expect(run(() => {})).toMatch(/triangles/);
  expect(() => run(() => {}, { paint: {}, oak: {} })).toThrow(
    /Unknown shared material brass/,
  );
  expect(() =>
    run((d) => {
      const color = d.meshes[0].primitives[0].attributes.COLOR_0;
      d.accessors[color].type = "VEC4";
    }),
  ).toThrow(/VEC4/);
  for (const slot of ["normal", "occlusion", "emissive"])
    expect(() =>
      run((d) => {
        delete d.asset; // makes room in the file
        d.materials[0][slot + "Texture"] = { index: 0 };
      }),
    ).toThrow(/textures/);
  expect(() =>
    run((d) => {
      d.materials[0].pbrMetallicRoughness.metallicFactor = 1;
    }),
  ).toThrow(/factors differ/);
  expect(() => run((d) => d.meshes[1].primitives.reverse())).toThrow(
    /materials by LOD/,
  );
});
