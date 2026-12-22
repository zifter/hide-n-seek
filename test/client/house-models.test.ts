// The house models in the game: attached the way the map view does it, every vertex of both levels
// of detail lies within 1 cm of the piece's collision boxes, and the model fills those boxes.
import { readFileSync } from "node:fs";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Scene } from "@babylonjs/core/scene";
import { describe, expect, it } from "vitest";
import { loadAsset, type Manifest } from "../../src/client/scene/assets";
import { attachToSlot } from "../../src/client/scene/map-view";
import { ALL_WINGS, houseWith } from "../../src/shared/maps/house";

const manifest = JSON.parse(readFileSync("public/assets/manifest.json", "utf8")) as Manifest;
const map = houseWith(ALL_WINGS);
const TOLERANCE = 0.011;
/** Bounds may stay this far inside the boxes: heaps, round barrels and hanging cloth. */
const SLACK = 0.09;

describe("house models", () => {
  const placed = map.placements.filter((p) => p.asset.startsWith("house/") && p.class !== "roomkit" && manifest.assets[p.asset]);
  for (const p of placed.filter((p, i) => placed.findIndex((q) => q.asset === p.asset) === i))
    it(`${p.asset} lies on its boxes (${p.slot})`, async () => {
      const scene = new Scene(new NullEngine());
      const entry = manifest.assets[p.asset]!;
      const meshes = (await loadAsset(scene, entry, new Uint8Array(readFileSync(`public/assets/${entry.file}`))))!;
      attachToSlot(scene, p, meshes[0]!).computeWorldMatrix(true);
      const boxes = map.boxes.filter((b) => b.slot === p.slot);
      expect(boxes.length).toBeGreaterThan(0);
      const min = [Infinity, Infinity, Infinity];
      const max = [-Infinity, -Infinity, -Infinity];
      let worst = 0;
      let where = "";
      for (const m of meshes) {
        const v = m.getVerticesData("position");
        if (!v) continue;
        const world = m.computeWorldMatrix(true);
        for (let i = 0; i < v.length; i += 3) {
          const q = Vector3.TransformCoordinates(new Vector3(v[i], v[i + 1], v[i + 2]), world).asArray();
          q.forEach((c, k) => ((min[k] = Math.min(min[k]!, c)), (max[k] = Math.max(max[k]!, c))));
          const out = Math.min(...boxes.map((b) => Math.hypot(...q.map((c, k) => Math.max(b.min[k]! - c, c - b.max[k]!, 0)))));
          if (out > worst) (worst = out), (where = `${m.name} at ${q.map((c) => c.toFixed(3))}`);
        }
      }
      expect(worst, where).toBeLessThanOrEqual(TOLERANCE);
      for (let k = 0; k < 3; k++) {
        expect(min[k]! - Math.min(...boxes.map((b) => b.min[k]!)), `min ${"xyz"[k]}`).toBeLessThanOrEqual(SLACK);
        expect(Math.max(...boxes.map((b) => b.max[k]!)) - max[k]!, `max ${"xyz"[k]}`).toBeLessThanOrEqual(SLACK);
      }
      scene.dispose();
    });
});
