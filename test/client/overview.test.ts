// default-grandma-house D5: the lobby's establishing shot frames the house from above for every tier
// (the old view stood at the bounds' centre at eye height, inside a wall).
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { overviewFloors, overviewShot } from "../../src/client/game/overview";
import { LEVELS, mapFor } from "../../src/shared/level/levels";
import type { TierId } from "../../src/shared/level/types";

const def = LEVELS["grandma-house"]!.def;

describe("lobby establishing shot (default-grandma-house D5)", () => {
  for (const tier of ["S", "M", "L", "LG"] as TierId[]) {
    it(`tier ${tier}: from above the cut, outside every collider, with the whole shown floor in frame`, () => {
      const map = mapFor("grandma-house", tier);
      const floors = overviewFloors(def, tier);
      expect(floors.length).toBeGreaterThan(0);
      for (let t = 0; t < 120_000; t += 7_000) {
        const shot = overviewShot(def, tier, t, 70, 16 / 9);
        const f = floors.find((x) => x.id === shot.floor)!;
        expect(shot.pos[1]).toBeGreaterThan(shot.cutY + 2);
        expect(shot.cutY).toBeLessThan(f.y + f.ceiling);
        expect(map.boxes.some((b) => shot.pos.every((v, i) => v > b.min[i]! && v < b.max[i]!))).toBe(false);
        // Every corner of the floor's footprint projects inside the screen.
        const cam = new THREE.PerspectiveCamera(70, 16 / 9, 0.03, 200);
        cam.position.set(...shot.pos);
        cam.lookAt(...shot.target);
        cam.updateMatrixWorld();
        for (const [x, z] of [[f.rect[0], f.rect[1]], [f.rect[2], f.rect[1]], [f.rect[0], f.rect[3]], [f.rect[2], f.rect[3]]] as const) {
          const p = new THREE.Vector3(x, f.y, z).project(cam);
          expect(Math.abs(p.x), `${tier} ${shot.floor} corner ${x},${z} at ${t}`).toBeLessThanOrEqual(1);
          expect(Math.abs(p.y)).toBeLessThanOrEqual(1);
          expect(p.z).toBeLessThan(1);
        }
      }
    });
  }

  it("tier S shows the ground floor; tiers with an upper floor take turns between both", () => {
    expect(overviewFloors(def, "S").map((f) => f.id)).toEqual(["ground"]);
    expect(overviewFloors(def, "M").map((f) => f.id)).toEqual(["ground", "upper"]);
    const seen = new Set<string>();
    for (let t = 0; t < 60_000; t += 1_000) seen.add(overviewShot(def, "M", t).floor);
    expect([...seen].sort()).toEqual(["ground", "upper"]);
  });

  it("works on a portrait phone too (the narrow side fits the floor)", () => {
    const shot = overviewShot(def, "S", 0, 70, 390 / 844);
    const cam = new THREE.PerspectiveCamera(70, 390 / 844, 0.03, 200);
    cam.position.set(...shot.pos);
    cam.lookAt(...shot.target);
    cam.updateMatrixWorld();
    const f = overviewFloors(def, "S")[0]!;
    for (const [x, z] of [[f.rect[0], f.rect[1]], [f.rect[2], f.rect[3]]] as const) {
      const p = new THREE.Vector3(x, f.y, z).project(cam);
      expect(Math.abs(p.x)).toBeLessThanOrEqual(1);
    }
  });
});
