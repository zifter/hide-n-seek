// Every finished house model lies on its collision boxes, at every place the map uses it.
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Scene } from "@babylonjs/core/scene";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { loadAsset, type Manifest } from "../../src/client/scene/assets";
import { attachToSlot } from "../../src/client/scene/map-view";
import { houseOf, wholeHouse } from "../../src/shared/maps/house";
import { HOUSE_VARIANTS } from "../../src/shared/maps/house-variants";

const manifest = JSON.parse(readFileSync("public/assets/manifest.json", "utf8")) as Manifest;
/** Soft parts that may leave the boxes by `by` metres, where assets/HOUSE.md allows it: those between these heights over the model's foot. `post`: only up and down, and only at the ends of a box. `at`: only within 0.2 m of this x and z in the house. */
const SOFT: Record<string, { by: number; from: number; to: number; post?: true; at?: [number, number] }> = {
  "house/garland-beam": { by: 0.1, from: -1, to: 0.01 },
  // The posts at the ends of the railing, down to the gallery.
  "house/rail-stairs": { by: 0.42, from: -1, to: 3.3, post: true },
  "house/rail-garden": { by: 0.42, from: -1, to: 3.3, post: true },
  // The bulb that hangs from the ceiling.
  "house/walls-pantry": { by: 0.48, from: 2.1, to: 2.61, at: [15.65, 5.1] },
  "house/walls-library": { by: 0.48, from: 2.1, to: 2.66, at: [2.2, 7.65] },
  // As wide as the way under the main stairs; elsewhere its ends are in the wall.
  "house/hole-locked": { by: 0.034, from: -0.01, to: 0.43 },
  "house/rail-pantry": { by: 0.42, from: -1, to: 0.42, post: true },
  "house/pantry-shelves": { by: 0.26, from: 1.9, to: 3 },
  "house/planting-table": { by: 0.16, from: 0.81, to: 2 },
  "house/planting-table-short": { by: 0.16, from: 0.81, to: 2 },
};
const TOL = 0.011;
/** How far the lever of the fuse box turns from on to off, about z. */
const LEVER = -Math.PI;
/** The front round a mouse hole: art without collision, tested on its own below. */
const HOME = "house/mouse-home";
/** Art without collision too: house-dressing.test.ts. */
const DRESSING = "house/life-";

describe("house art", () => {
  // A piece has the same place in every variant (test/shared/house.test.ts), so each is checked once.
  const done = new Set<string>();
  for (const map of [wholeHouse(), ...HOUSE_VARIANTS.map(houseOf)]) {
    for (const p of map.placements) {
      const entry = manifest.assets[p.asset];
      if (!entry || !p.asset.startsWith("house/") || p.asset === HOME || p.asset.startsWith(DRESSING) || done.has(p.slot)) continue;
      done.add(p.slot);
      it(`${map.id} ${p.slot}: ${p.asset}`, async () => {
        const scene = new Scene(new NullEngine());
        const meshes = (await loadAsset(scene, entry, new Uint8Array(readFileSync(`public/assets/${entry.file}`))))!;
        attachToSlot(scene, p, meshes[0]!).computeWorldMatrix(true);
        const boxes = map.boxes.filter((b) => b.slot === p.slot);
        const soft = SOFT[p.asset];
        const tol = TOL + (soft?.by ?? 0);
        const within = (c: number, k: number, min: number, max: number, own: number) => {
          if (!soft?.post || own === TOL) return c >= min - own && c <= max + own;
          return k === 1 ? c >= min - own && c <= max + own : c >= min - TOL && c <= max + TOL && Math.min(c - min, max - c) < 0.06;
        };
        // A room shell has one level and shows only the faces inside its room, so it may end a wall or a floor short of the boxes.
        const shell = p.class === "roomkit" && entry.file.startsWith("room/");
        for (const level of shell ? ["_LOD0"] : ["_LOD0", "_LOD1"]) {
          const short = Math.max(shell ? 0.4 : 0, tol);
          const lo = [Infinity, Infinity, Infinity];
          const hi = [-Infinity, -Infinity, -Infinity];
          for (const m of meshes) {
            const v = m.name.includes(level) ? m.getVerticesData("position") : null;
            if (!v) continue;
            const w = m.computeWorldMatrix(true);
            for (let i = 0; i < v.length; i += 3) {
              const q = Vector3.TransformCoordinates(new Vector3(v[i], v[i + 1], v[i + 2]), w).asArray();
              q.forEach((c, k) => ((lo[k] = Math.min(lo[k]!, c)), (hi[k] = Math.max(hi[k]!, c))));
              const y = q[1]! - p.pos[1];
              const near = !soft?.at || Math.hypot(q[0]! - soft.at[0], q[2]! - soft.at[1]) < 0.2;
              const own = soft && near && y >= soft.from && y <= soft.to ? tol : TOL;
              if (!boxes.some((b) => q.every((c, k) => within(c, k, b.min[k]!, b.max[k]!, own)))) expect.fail(`${m.name} vertex ${q} is outside its boxes`);
            }
          }
          for (let k = 0; k < 3; k++) {
            expect(Math.abs(lo[k]! - Math.min(...boxes.map((b) => b.min[k]!))), `${level} min ${"xyz"[k]}`).toBeLessThanOrEqual(short);
            expect(Math.abs(hi[k]! - Math.max(...boxes.map((b) => b.max[k]!))), `${level} max ${"xyz"[k]}`).toBeLessThanOrEqual(short);
          }
        }
        scene.dispose();
      });
    }
  }

  it("the light cord and the fuse box stay close to their wall, also while they move", async () => {
    for (const [name, moving, still] of [["house/light-cord", "pull", "switch"], ["house/fuse-box", "lever", "box"]] as const) {
      const scene = new Scene(new NullEngine());
      const entry = manifest.assets[name]!;
      const meshes = (await loadAsset(scene, entry, new Uint8Array(readFileSync(`public/assets/${entry.file}`))))!;
      const slot = attachToSlot(scene, { slot: name, pos: [0, 0, 0], yaw: 0 }, meshes[0]!);
      const part = (id: string) => [0, 1].map((lod) => meshes.find((m) => m.name === `${id}_LOD${lod}`)!);
      expect(new Set(meshes.filter((m) => m.getTotalVertices()).map((m) => m.name)), name).toEqual(new Set([moving, still].flatMap((id) => [`${id}_LOD0`, `${id}_LOD1`])));
      expect(new Set(meshes.flatMap((m) => m.material?.name ?? [])).size, name).toBe(1);
      const check = (step: number) => {
        for (const m of [...part(moving), ...part(still)]) {
          const w = m.computeWorldMatrix(true);
          const v = m.getVerticesData("position")!;
          for (let k = 0; k < v.length; k += 3) {
            const [x, y, z] = Vector3.TransformCoordinates(new Vector3(v[k], v[k + 1], v[k + 2]), w).asArray() as [number, number, number];
            if (z < -0.005 || z > 0.12 || y < -0.001 || y > 2.6 || Math.abs(x) > 0.7) expect.fail(`${m.name} at ${step}: ${x}, ${y}, ${z}`);
          }
        }
      };
      const top = (m: (typeof meshes)[number]) => m.getBoundingInfo().boundingBox.centerWorld.y;
      for (let step = 0; step <= 4; step++) {
        for (const m of part(moving)) {
          if (moving === "pull") m.position.y = -0.06 * (step / 4);
          else {
            m.rotationQuaternion = null;
            m.rotation.z = LEVER * (step / 4);
          }
        }
        check(step);
        // Up is on, down is off, and in between it points away from the box.
        if (moving === "lever") {
          const [m] = part(moving);
          const c = m!.getBoundingInfo().boundingBox.centerWorld;
          const pivot = m!.getAbsolutePosition();
          if (step === 0) expect(top(m!)).toBeGreaterThan(pivot.y + 0.05);
          if (step === 2) expect(Math.abs(c.x)).toBeGreaterThan(Math.abs(pivot.x) + 0.05);
          if (step === 4) expect(top(m!)).toBeLessThan(pivot.y - 0.05);
        }
      }
      slot.dispose();
      scene.dispose();
    }
  });

  it("the home of the mice hangs on a free wall at every hole and is in nobody's way", async () => {
    const scene = new Scene(new NullEngine());
    const entry = manifest.assets[HOME]!;
    const meshes = (await loadAsset(scene, entry, new Uint8Array(readFileSync(`public/assets/${entry.file}`))))!;
    for (const map of [wholeHouse(), ...HOUSE_VARIANTS.map(houseOf)]) {
      const homes = map.placements.filter((p) => p.asset === HOME);
      expect(homes.map((p) => p.slot)).toEqual(map.mouseHoles.map((h) => `home-${h.id}`));
      for (const [i, p] of homes.entries()) {
        const hole = map.mouseHoles[i]!;
        expect(map.boxes.some((b) => b.slot === p.slot)).toBe(false);
        expect(Math.hypot(p.pos[0] - hole.pos[0], p.pos[2] - hole.pos[2]), p.slot).toBeLessThan(0.3);
        const slot = attachToSlot(scene, p, meshes[0]!);
        const out = [Math.sin(p.yaw), Math.cos(p.yaw)] as const;
        for (const m of meshes) {
          const w = m.computeWorldMatrix(true);
          const v = m.getVerticesData("position") ?? [];
          for (let k = 0; k < v.length; k += 3) {
            const q = Vector3.TransformCoordinates(new Vector3(v[k], v[k + 1], v[k + 2]), w).asArray();
            const [far, up] = [(q[0]! - p.pos[0]) * out[0] + (q[2]! - p.pos[2]) * out[1], q[1]! - p.pos[1]];
            // Flat on the floor, close to the wall as high as a mouse, and a little further above its head.
            if (far < -0.005 || (up > 0.01 && far > (up < 0.36 ? 0.055 : 0.11))) expect.fail(`${map.id} ${p.slot}: ${q} sticks out`);
            const at = q.map((c, k) => (k === 1 ? c : c + out[k ? 1 : 0] * 0.006)) as [number, number, number];
            const b = map.boxes.find((b) => b.min.every((c, k) => at[k]! > c + 0.002 && at[k]! < b.max[k]! - 0.002));
            if (b) expect.fail(`${map.id} ${p.slot}: ${q} is in ${b.slot}`);
          }
        }
        meshes[0]!.parent = null;
        slot.dispose();
      }
    }
    scene.dispose();
  });
});
