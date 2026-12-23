// The Квартира kit (PR #35) in the game: every placement of the flat has an accepted GLB in the
// manifest, and each one, loaded and attached the way the map view does it, lies on its collision
// boxes (game-map: the boxes match the visible surfaces).
import { readFileSync, statSync } from "node:fs";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { Scene } from "@babylonjs/core/scene";
import { describe, expect, it } from "vitest";
import { MAP } from "../../src/shared/maps/active";
import { FLAT } from "../../src/shared/maps/flat";
import { houseOf } from "../../src/shared/maps/house";
import { readyVariants } from "../../src/shared/maps/house-variants";
import { loadAsset, type Manifest } from "../../src/client/scene/assets";
import { attachToSlot } from "../../src/client/scene/map-view";

const manifest = JSON.parse(readFileSync("public/assets/manifest.json", "utf8")) as Manifest;

describe("Квартира kit", () => {
  // The page opens on MAP: the house's living room, or the flat after a switch back.
  it.each([["the flat", FLAT], ["the menu's room", MAP]])("lists a GLB for every asset of %s, and the cold download stays under 8 MB", (_, map) => {
    const files = new Set<string>(["character/mouse.glb", "character/cat.glb"]);
    for (const p of map.placements) {
      const entry = manifest.assets[p.asset];
      expect(entry, p.asset).toBeDefined();
      files.add(entry!.file);
      const lightmap = (entry as {lightmap?: string}).lightmap;
      if (lightmap) {
        expect(statSync(`public/assets/${lightmap}`).size).toBeLessThanOrEqual(150000);
        files.add(lightmap);
      }
    }
    const bytes = [...files].reduce((n, f) => n + statSync(`public/assets/${f}`).size, 0);
    // The client bundle has its own 2 MB cap (scripts/client-size.ts).
    expect(bytes).toBeLessThan(6 * 1024 * 1024);
  });

  it("lists a GLB for every asset of every house variant the live game plays", () => {
    const missing = readyVariants().flatMap((v) => houseOf(v).placements.filter((p) => !manifest.assets[p.asset]).map((p) => `${v.id}: ${p.asset}`));
    expect(missing).toEqual([]);
  });

  it("keeps the room environment small", () => {
    expect(statSync("public/assets/env/room-still.webp").size).toBeLessThan(60 * 1024);
    expect(statSync("public/assets/env/room.env").size).toBeLessThan(40 * 1024);
  });

  for (const p of FLAT.placements)
    it(`${p.slot}: ${p.asset} lies on its boxes`, async () => {
      const scene = new Scene(new NullEngine());
      const entry = manifest.assets[p.asset]!;
      const meshes = await loadAsset(scene, entry, new Uint8Array(readFileSync(`public/assets/${entry.file}`)));
      expect(meshes).not.toBeNull();
      const slot = attachToSlot(scene, p, meshes![0]!);
      slot.computeWorldMatrix(true);
      const min = new Vector3(Infinity, Infinity, Infinity);
      const max = new Vector3(-Infinity, -Infinity, -Infinity);
      for (const m of meshes!) {
        if (!m.getTotalVertices()) continue;
        m.computeWorldMatrix(true);
        m.refreshBoundingInfo({});
        const b = m.getBoundingInfo().boundingBox;
        min.minimizeInPlace(b.minimumWorld);
        max.maximizeInPlace(b.maximumWorld);
      }
      const boxes = FLAT.boxes.filter((b) => b.slot === p.slot);
      const want = { min: [0, 1, 2].map((i) => Math.min(...boxes.map((b) => b.min[i]!))), max: [0, 1, 2].map((i) => Math.max(...boxes.map((b) => b.max[i]!))) };
      // The kit's own check: 10 mm, and up to 45 mm of trim outside the walls.
      const tol = p.slot === "walls" || p.slot === "floor" ? 0.05 : 0.011;
      for (let i = 0; i < 3; i++) {
        expect(Math.abs(min.asArray()[i]! - want.min[i]!), `${p.slot} min ${"xyz"[i]} ${min.asArray()} vs ${want.min}`).toBeLessThanOrEqual(tol);
        expect(Math.abs(max.asArray()[i]! - want.max[i]!), `${p.slot} max ${"xyz"[i]} ${max.asArray()} vs ${want.max}`).toBeLessThanOrEqual(tol);
      }
      // Bounds cannot tell a half turn: every furniture vertex must lie in one of its boxes (the
      // kit's own check), so a sofa's back is on its back box.
      if (p.class !== "roomkit")
        for (const m of meshes!) {
          const v = m.getVerticesData("position");
          if (!v) continue;
          const w = m.getWorldMatrix();
          for (let i = 0; i < v.length; i += 3) {
            const q = Vector3.TransformCoordinates(new Vector3(v[i], v[i + 1], v[i + 2]), w);
            const inside = boxes.some((b) => [q.x, q.y, q.z].every((c, k) => c >= b.min[k]! - tol && c <= b.max[k]! + tol));
            if (!inside) expect.fail(`${m.name} vertex ${q} is outside the ${p.slot} boxes`);
          }
        }
      // The walls carry trim, door surrounds and rugs outside the boxes; still, most of their inner
      // vertices must be on the inner walls (half a turn puts about 1% there).
      if (p.slot === "walls") {
        let n = 0;
        let on = 0;
        for (const m of meshes!) {
          const v = m.getVerticesData("position");
          if (!v) continue;
          const w = m.getWorldMatrix();
          for (let i = 0; i < v.length; i += 3) {
            const q = Vector3.TransformCoordinates(new Vector3(v[i], v[i + 1], v[i + 2]), w);
            if (q.x < 0.2 || q.x > 13.8 || q.z < 0.2 || q.z > 9.8) continue;
            n++;
            if (boxes.some((b) => [q.x, q.y, q.z].every((c, k) => c >= b.min[k]! - tol && c <= b.max[k]! + tol))) on++;
          }
        }
        expect(on / n).toBeGreaterThan(0.4);
      }
      // LOD1 takes over with distance where the GLB has one.
      const lod0 = meshes!.filter((m) => /_LOD0(_primitive\d+)?$/.test(m.name)) as Mesh[];
      const hasLod1 = meshes!.some((m) => /_LOD1(_primitive\d+)?$/.test(m.name));
      if (hasLod1) for (const m of lod0) expect(m.getLODLevels().length, m.name).toBe(1);
      scene.dispose();
    });
});
