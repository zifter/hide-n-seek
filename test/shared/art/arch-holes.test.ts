// default-grandma-house review (Astra, e480f0a): the dressed house must show the routes the physics
// has. Floor and ceiling panels cover exactly where the compiled slabs are (holes over open stairs,
// floor slots and chutes), and the stairs are drawn where the step boxes are.
import { describe, expect, it } from "vitest";
import { archPanels, stairDrawBoxes, type Panel } from "../../../src/shared/art/arch";
import { LEVELS, mapFor } from "../../../src/shared/level/levels";
import type { TierId } from "../../../src/shared/level/types";
import type { GameMap, Vec3 } from "../../../src/shared/map";

const def = LEVELS["grandma-house"]!.def;

/** Whether a horizontal panel has a triangle over (x, z). */
function covers(p: Panel, x: number, z: number): boolean {
  for (let i = 0; i < p.indices.length; i += 3) {
    const [a, b, c] = [p.positions[p.indices[i]!]!, p.positions[p.indices[i + 1]!]!, p.positions[p.indices[i + 2]!]!];
    const s = (p1: Vec3, p2: Vec3) => (x - p2[0]) * (p1[2] - p2[2]) - (p1[0] - p2[0]) * (z - p2[2]);
    const d1 = s(a, b), d2 = s(b, c), d3 = s(c, a);
    if (!((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0))) return true;
  }
  return false;
}

/** Whether the compiled map has a slab of the tag whose face is at height y over (x, z). */
function slab(map: GameMap, tag: "floor" | "ceiling", y: number, x: number, z: number): boolean {
  return map.boxes.some((b) => b.tag === tag && Math.abs((tag === "floor" ? b.max[1] : b.min[1]) - y) < 1e-6 && x > b.min[0] && x < b.max[0] && z > b.min[2] && z < b.max[2]);
}

const stairAt = (map: GameMap, x: number, z: number) => stairDrawBoxes(map).some((b) => x >= b.min[0] && x <= b.max[0] && z >= b.min[2] && z <= b.max[2]);

describe("architecture panels match the compiled slabs (default-grandma-house)", () => {
  it("tier S: no floor drawn over the open cellar stair in the hall, and its steps are drawn", () => {
    const map = mapFor("grandma-house", "S");
    const floors = archPanels(def, map).filter((p) => p.kind === "floor" && Math.abs(p.positions[0]![1]) < 1e-6);
    expect(floors.some((p) => covers(p, -2.9, 2.52))).toBe(false);
    expect(slab(map, "floor", 0, -2.9, 2.52)).toBe(false);
    expect(stairAt(map, -2.9, 2.52)).toBe(true);
  });

  it("tier M: no ground ceiling and no upper floor drawn over the open main stair, and its steps are drawn", () => {
    const map = mapFor("grandma-house", "M");
    const panels = archPanels(def, map);
    const at = (kind: Panel["kind"], y: number) => panels.filter((p) => p.kind === kind && Math.abs(p.positions[0]![1] - y) < 1e-6);
    expect(at("ceiling", 2.8).some((p) => covers(p, -1.7, 2.52))).toBe(false);
    expect(at("floor", 3).some((p) => covers(p, -1.7, 2.52))).toBe(false);
    expect(stairAt(map, -1.7, 2.52)).toBe(true);
  });

  for (const tier of ["S", "M", "L", "LG"] as TierId[]) {
    it(`tier ${tier}: every drawn floor and ceiling cell has a slab under it, and every slab inside a zone is drawn`, () => {
      const map = mapFor("grandma-house", tier);
      const panels = archPanels(def, map);
      const open = new Set(map.areas.map((a) => a.name));
      let checked = 0;
      for (const z of def.zones) {
        if (!open.has(z.id)) continue;
        const f = def.floors.find((x) => x.id === z.floor)!;
        if (f.roof) continue;
        const floorP = panels.find((p) => p.id === `${z.id}:floor`)!;
        const ceilP = panels.find((p) => p.id === `${z.id}:ceiling`)!;
        for (let x = z.rect[0] + 0.2; x < z.rect[2] - 0.2; x += 0.37) {
          for (let zz = z.rect[1] + 0.2; zz < z.rect[3] - 0.2; zz += 0.37) {
            // Inside a smaller zone on the same floor (the shed in the garden) that zone draws the
            // floor and ceiling; the outer zone leaves a hole so the two do not z-fight.
            const innerZone = def.zones.find((o) => o !== z && open.has(o.id) && o.floor === z.floor && (o.rect[2] - o.rect[0]) * (o.rect[3] - o.rect[1]) < (z.rect[2] - z.rect[0]) * (z.rect[3] - z.rect[1]) && x > o.rect[0] + 0.1 && x < o.rect[2] - 0.1 && zz > o.rect[1] + 0.1 && zz < o.rect[3] - 0.1);
            const fP = innerZone ? panels.find((p) => p.id === `${innerZone.id}:floor`)! : floorP;
            const cP = innerZone ? panels.find((p) => p.id === `${innerZone.id}:ceiling`)! : ceilP;
            if (innerZone) expect(covers(floorP, x, zz), `${tier} ${z.id} floor under ${innerZone.id} at ${x.toFixed(2)},${zz.toFixed(2)}`).toBe(false);
            expect(covers(fP, x, zz), `${tier} ${z.id} floor at ${x.toFixed(2)},${zz.toFixed(2)}`).toBe(slab(map, "floor", f.y, x, zz));
            expect(covers(cP, x, zz), `${tier} ${z.id} ceiling at ${x.toFixed(2)},${zz.toFixed(2)}`).toBe(slab(map, "ceiling", f.y + f.ceiling, x, zz));
            checked++;
          }
        }
      }
      expect(checked).toBeGreaterThan(500);
    });
  }
});
