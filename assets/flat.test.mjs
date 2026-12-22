import { test, expect } from "vitest";
import { readFileSync as read } from "node:fs";
import layout from "./src/flat.json";
import candidates from "./flat-candidates.json";

// Reproduce the map loader's retained scale.z = -1 followed by placement yaw.
for (const p of layout.placements)
  test(p.slot + " geometry fits the flat", () => {
    const data = read(
      new URL(
        "../public/assets/" + candidates.assets[p.asset].file,
        import.meta.url,
      ),
    );
    const end = 20 + data.readUInt32LE(12);
    const doc = JSON.parse(data.toString("utf8", 20, end));
    const boxes = layout.boxes.filter((b) => b.slot === p.slot);
    const c = Math.cos(p.yaw),
      s = Math.sin(p.yaw);
    for (const mesh of doc.meshes) {
      const min = [Infinity, Infinity, Infinity],
        max = min.map((n) => -n);
      let gap = 0;
      for (const primitive of mesh.primitives) {
        const positions = doc.accessors[primitive.attributes.POSITION];
        const view = doc.bufferViews[positions.bufferView];
        for (let j = 0; j < positions.count; j++) {
          const offset =
            end +
            8 +
            (view.byteOffset ?? 0) +
            (positions.byteOffset ?? 0) +
            j * (view.byteStride ?? 12);
          const x = data.readFloatLE(offset),
            y = data.readFloatLE(offset + 4),
            z = data.readFloatLE(offset + 8);
          const world = [x * c - z * s, y, -x * s - z * c].map(
            (n, i) => n + p.pos[i],
          );
          world.forEach((v, i) => {
            min[i] = Math.min(min[i], v);
            max[i] = Math.max(max[i], v);
          });
          if (p.class !== "roomkit") {
            const distance = Math.min(
              ...boxes.map((b) =>
                Math.max(
                  ...world.map((v, i) => Math.max(b.min[i] - v, v - b.max[i])),
                ),
              ),
            );
            gap = Math.max(distance, gap);
          }
        }
      }
      // Architectural mouldings overhang the exterior shell by up to 44 mm.
      const tolerance = p.slot === "walls" ? 0.045 : 0.01;
      expect(gap, mesh.name).toBeLessThan(tolerance);
      for (const i of [0, 1, 2]) {
        expect(
          Math.abs(min[i] - Math.min(...boxes.map((b) => b.min[i]))),
        ).toBeLessThan(tolerance);
        expect(
          Math.abs(max[i] - Math.max(...boxes.map((b) => b.max[i]))),
        ).toBeLessThan(tolerance);
      }
    }
  });

// Slice both faces of each wall beside the junctions, including outer corners.
// Project exported triangles onto (distance along wall, height).
test("plaster reaches every perpendicular wall below and above the doors", () => {
  const data = read(
    new URL("../public/assets/room/walls.glb", import.meta.url),
  );
  const end = 20 + data.readUInt32LE(12);
  const doc = JSON.parse(data.toString("utf8", 20, end));
  const primitive = doc.meshes[0].primitives[0];
  function stream(i, Type, size) {
    const a = doc.accessors[i],
      v = doc.bufferViews[a.bufferView];
    return new Type(
      data.buffer,
      data.byteOffset + end + 8 + (v.byteOffset ?? 0) + (a.byteOffset ?? 0),
      a.count * size,
    );
  }
  const pos = stream(primitive.attributes.POSITION, Float32Array, 3);
  const idx = stream(primitive.indices, Uint16Array, 1);
  const vertices = Array.from(idx, (i) => [
    7 + pos[i * 3],
    pos[i * 3 + 1],
    5 - pos[i * 3 + 2],
  ]);
  const walls = layout.boxes.filter(
    (b) => b.slot === "walls" && b.min[1] === 0,
  );
  for (const wall of walls) {
    const axis = wall.max[0] - wall.min[0] > wall.max[2] - wall.min[2] ? 0 : 2;
    const cross = 2 - axis;
    for (const point of [wall.min, wall.max]) {
      if (
        !walls.some(
          (b) =>
            b !== wall &&
            point[axis] >= b.min[axis] &&
            point[axis] <= b.max[axis] &&
            point[cross] >= b.min[cross] &&
            point[cross] <= b.max[cross],
        )
      )
        continue;
      const at = point[axis] + (point === wall.min ? 0.001 : -0.001);
      for (const plane of [wall.min[cross], wall.max[cross]]) {
        for (const y of [1.15, 2.25]) {
          const side = (a, b) =>
            (b[axis] - a[axis]) * (y - a[1]) - (b[1] - a[1]) * (at - a[axis]);
          let covered = false;
          for (let i = 0; i < vertices.length; i += 3) {
            const tri = vertices.slice(i, i + 3);
            if (tri.some((v) => Math.abs(v[cross] - plane) > 1e-5)) continue;
            const signs = tri.map((v, j) => side(v, tri[(j + 1) % 3]));
            if (Math.min(...signs) >= 0 || Math.max(...signs) <= 0) {
              covered = true;
              break;
            }
          }
          expect(covered, JSON.stringify({ axis, at, y, plane })).toBe(true);
        }
      }
    }
  }
});
