// No coplanar overlapping surfaces in the drawn level (hotfix for the floor z-fighting seen in prod
// at ed7e0de): two horizontal surfaces facing the same way at the same height and overlapping in
// plan flicker against each other. Checks every shipped level and tier: zone floors and ceilings
// (archPanels), the drawn stair boxes (stairDrawBoxes) and the collider placeholders the dresser
// draws for furniture without art. Surfaces of one source (one panel; all stairs; all placeholders)
// share a material and shading, so they cannot flicker against each other and are not counted.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { archPanels, stairDrawBoxes } from "../../../src/shared/art/arch";
import { instanceBoxes } from "../../../src/shared/level/compile";
import { LEVELS, mapFor } from "../../../src/shared/level/levels";

interface Face {
  src: string;
  up: boolean;
  y: number;
  r: [number, number, number, number];
}

const manifest = JSON.parse(readFileSync(new URL("../../../public/assets/manifest.json", import.meta.url), "utf8")) as { items: Record<string, unknown> };

function faces(levelId: string, tier: string): Face[] {
  const def = LEVELS[levelId]!.def;
  const map = mapFor(levelId, tier);
  const out: Face[] = [];
  for (const p of archPanels(def, map)) {
    if (p.kind === "wall") continue;
    for (let i = 0; i < p.indices.length; i += 3) {
      const t = [p.positions[p.indices[i]!]!, p.positions[p.indices[i + 1]!]!, p.positions[p.indices[i + 2]!]!];
      out.push({ src: p.id, up: p.kind === "floor", y: t[0]![1], r: [Math.min(...t.map((v) => v[0])), Math.min(...t.map((v) => v[2])), Math.max(...t.map((v) => v[0])), Math.max(...t.map((v) => v[2]))] });
    }
  }
  const box = (src: string, b: { min: number[]; max: number[] }) => {
    const r: Face["r"] = [b.min[0]!, b.min[2]!, b.max[0]!, b.max[2]!];
    out.push({ src, up: true, y: b.max[1]!, r }, { src, up: false, y: b.min[1]!, r });
  };
  for (const b of stairDrawBoxes(map)) box("stairs", b);
  const zones = new Map(def.zones.map((z) => [z.id, z]));
  const open = new Set(map.areas.map((a) => a.name));
  for (const inst of def.instances) {
    const z = zones.get(inst.zone);
    if (!z || !open.has(z.id) || manifest.items[inst.artId]) continue;
    const fy = def.floors.find((f) => f.id === z.floor)?.y ?? 0;
    for (const b of instanceBoxes(inst, fy, z.rect)) box("placeholder", b);
  }
  return out;
}

/** Overlapping same-facing pairs within 1 mm of each other, by source pair, in m². */
export function coplanar(fs: Face[]): Map<string, number> {
  const cell = 0.5;
  const grid = new Map<string, Face[]>();
  const found = new Map<string, number>();
  for (const f of fs) {
    for (let gx = Math.floor(f.r[0] / cell); gx <= Math.floor(f.r[2] / cell); gx++)
      for (let gz = Math.floor(f.r[1] / cell); gz <= Math.floor(f.r[3] / cell); gz++) {
        const key = `${f.up}|${gx}|${gz}`;
        const list = grid.get(key) ?? grid.set(key, []).get(key)!;
        for (const g of list) {
          if (g.src === f.src || Math.abs(g.y - f.y) > 0.001) continue;
          const ox = Math.min(f.r[2], g.r[2]) - Math.max(f.r[0], g.r[0]);
          const oz = Math.min(f.r[3], g.r[3]) - Math.max(f.r[1], g.r[1]);
          if (ox <= 1e-3 || oz <= 1e-3) continue;
          const k = [f.src.split(":").slice(0, 2).join(":"), g.src.split(":").slice(0, 2).join(":")].sort().join(" ~ ") + ` @ y ${f.y.toFixed(3)}`;
          found.set(k, (found.get(k) ?? 0) + ox * oz);
        }
        list.push(f);
      }
  }
  return found;
}

describe("no coplanar overlapping surfaces in the drawn levels (z-fighting hotfix)", () => {
  for (const id of Object.keys(LEVELS)) {
    for (const tier of ["S", "M", "L", "LG"]) {
      it(`${id} ${tier}`, () => {
        const hits = [...coplanar(faces(id, tier))].filter(([, a]) => a > 1e-4).map(([k, a]) => `${k} (${a.toFixed(2)} m2)`);
        expect(hits).toEqual([]);
      });
    }
  }

  it("catches a deliberate overlap (two floors at the same height)", () => {
    const f = (src: string): Face => ({ src, up: true, y: 0, r: [0, 0, 1, 1] });
    expect([...coplanar([f("a:floor"), f("b:floor")]).keys()]).toEqual(["a:floor ~ b:floor @ y 0.000"]);
    expect(coplanar([f("a:floor"), { ...f("b:floor"), y: 0.002 }]).size).toBe(0);
    expect(coplanar([f("a:floor"), { ...f("b:floor"), up: false }]).size).toBe(0);
  });
});
