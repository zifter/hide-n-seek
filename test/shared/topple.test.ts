// How objects fall over (OpenSpec ghost-spectators), checked on the models themselves.
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Scene } from "@babylonjs/core/scene";
import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { loadAsset, type Manifest } from "../../src/client/scene/assets";
import { PROP_KINDS, type PropKind } from "../../src/shared/constants";
import { propSources } from "../../src/shared/disguise";
import type { Vec3 } from "../../src/shared/geom";
import { FLAT } from "../../src/shared/maps/flat";
import { houseNamed, wholeHouse } from "../../src/shared/maps/house";
import { HOUSE_VARIANTS } from "../../src/shared/maps/house-variants";
import type { MapDef } from "../../src/shared/maps/types";
import { fallWay, restAngle, toppled } from "../../src/shared/topple";
import { OUTLINES } from "../../src/shared/topple-outlines";

const points = {} as Record<PropKind, Vector3[]>;
beforeAll(async () => {
  const manifest = JSON.parse(readFileSync("public/assets/manifest.json", "utf8")) as Manifest;
  const scene = new Scene(new NullEngine());
  for (const kind of PROP_KINDS) {
    const entry = manifest.assets[`flat/${kind}`]!;
    const meshes = (await loadAsset(scene, entry, new Uint8Array(readFileSync(`public/assets/${entry.file}`))))!;
    const seen = new Map<string, Vector3>();
    for (const m of meshes) {
      const at = m.getVerticesData("position") ?? [];
      // As models.ts places them: the files have z the other way round.
      for (let i = 0; i < at.length; i += 3) seen.set([at[i], at[i + 1], at[i + 2]].map((v) => v!.toFixed(3)).join(), new Vector3(at[i]!, at[i + 1]!, -at[i + 2]!));
    }
    points[kind] = [...seen.values()];
  }
});

/** The points of an object in the frame of its placement. */
function posed(map: MapDef, slot: string, way: number, angle: number, every = 1): Vec3[] {
  const { pos, axis, angle: turn } = toppled(map, slot, way, angle);
  const q = Quaternion.RotationAxis(new Vector3(...axis), turn);
  return points[propSources(map).get(slot)!.kind].filter((_, i) => i % every === 0).map((p) => {
    const r = p.applyRotationQuaternion(q);
    return [r.x + pos[0], r.y + pos[1], r.z + pos[2]];
  });
}

const house = wholeHouse();
const oneOf = (kind: PropKind) => [...propSources(house)].find(([, s]) => s.kind === kind)![0];

describe("an object that falls over", () => {
  it.each(PROP_KINDS)("a %s rolls over its edge: it always touches the ground, never sinks in, and lands towards its way", (kind) => {
    const slot = oneOf(kind);
    OUTLINES[kind].forEach(({ quarter }, way) => {
      const end = restAngle(house, slot, way);
      expect(end).toBeGreaterThan(1.3);
      expect(end).toBeLessThan(2);
      expect(toppled(house, slot, way, 0).pos).toEqual([0, 0, 0]);
      let before: Vec3 | null = null;
      for (let angle = -0.3; angle <= end + 1e-9; angle += (end + 0.3) / 60) {
        const low = Math.min(...posed(house, slot, way, angle).map((p) => p[1]));
        expect(low, `${kind} ${way} at ${angle}`).toBeGreaterThan(-0.004);
        expect(low, `${kind} ${way} at ${angle}`).toBeLessThan(0.004);
        const { pos } = toppled(house, slot, way, angle);
        if (before) expect(Math.hypot(pos[0] - before[0], pos[1] - before[1], pos[2] - before[2])).toBeLessThan(0.02);
        before = pos;
      }
      const [s, c] = [Math.sin((quarter * Math.PI) / 2), Math.cos((quarter * Math.PI) / 2)];
      const mean = posed(house, slot, way, end).reduce((sum, p, _, all) => sum + (p[0] * s + p[2] * c) / all.length, 0);
      expect(mean).toBeGreaterThan(0.08);
    });
  });

  it("falls only where there is room, and onto something that holds it", () => {
    for (const map of [FLAT, house, ...HOUSE_VARIANTS.map((v) => houseNamed(`house:${v.id}`))]) {
      const slots = [...propSources(map).keys()];
      const falling = slots.filter((slot) => fallWay(map, slot) !== null);
      expect(falling.length / slots.length, map.id).toBeGreaterThan(0.7);
      for (const slot of falling) {
        const way = fallWay(map, slot)!;
        const { pos, yaw } = propSources(map).get(slot)!.placement;
        const near = map.boxes.filter((b) => b.slot !== slot && [0, 1, 2].every((k) => b.min[k]! < pos[k]! + 0.7 && b.max[k]! > pos[k]! - 0.7));
        const end = restAngle(map, slot, way);
        for (const angle of [end / 2, end]) {
          let [x0, x1, n] = [0, 0, 0];
          for (const [x, y, z] of posed(map, slot, way, angle, 5)) {
            const p = [pos[0] + x * Math.cos(yaw) + z * Math.sin(yaw), pos[1] + y, pos[2] + z * Math.cos(yaw) - x * Math.sin(yaw)];
            x0 += p[0]!;
            x1 += p[2]!;
            n++;
            const hit = near.find((b) => [0, 1, 2].every((k) => p[k]! > b.min[k]! + 0.006 && p[k]! < b.max[k]! - 0.006));
            if (hit) expect.fail(`${map.id} ${slot} at ${angle} is in ${hit.slot ?? hit.kind}`);
          }
          if (angle === end) expect(near.some((b) => Math.abs(b.max[1] - pos[1]) < 0.01 && x0 / n > b.min[0] && x0 / n < b.max[0] && x1 / n > b.min[2] && x1 / n < b.max[2]), `${map.id} ${slot} lies on something`).toBe(true);
        }
      }
    }
  });

  it("wobbles where it cannot fall, and is the same for everyone", () => {
    const stuck = [...propSources(house).keys()].filter((slot) => fallWay(house, slot) === null);
    expect(stuck.length).toBeGreaterThan(0);
    for (const slot of stuck) for (const angle of [-0.1, 0.1]) expect(toppled(house, slot, 0, angle).pos[1]).toBeGreaterThanOrEqual(0);
    // A copy: what is known is kept for each map.
    const again = { ...house };
    for (const slot of propSources(house).keys()) expect(fallWay(again, slot)).toBe(fallWay(house, slot));
    expect(fallWay(house, "sofa")).toBeNull();
    // Too far and nonsense end somewhere too.
    const slot = oneOf("book");
    expect(toppled(house, slot, 0, 9)).toEqual(toppled(house, slot, 0, restAngle(house, slot, 0)));
    expect(toppled(house, slot, 0, NaN).pos).toEqual([0, 0, 0]);
    expect(toppled(house, slot, 0, -9).angle).toBeGreaterThan(-1);
  });
});
