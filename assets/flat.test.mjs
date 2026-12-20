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
      const positions = doc.accessors[mesh.primitives[0].attributes.POSITION];
      const view = doc.bufferViews[positions.bufferView];
      const min = [Infinity, Infinity, Infinity],
        max = min.map((n) => -n);
      let gap = 0;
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
