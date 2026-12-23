import { readFileSync } from "node:fs";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { Scene } from "@babylonjs/core/scene";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadAsset, type Manifest } from "../../src/client/scene/assets";
import { LOOP_S, MOVING, type Move } from "../../src/client/scene/moves";
import { isTint, setMoving, swayAt } from "../../src/client/scene/moving";
import type { Vec3 } from "../../src/shared/geom";

const manifest = JSON.parse(readFileSync("public/assets/manifest.json", "utf8")) as Manifest;
const load = async (scene: Scene, asset: string) => (await loadAsset(scene, manifest.assets[asset]!, new Uint8Array(readFileSync(`public/assets/${manifest.assets[asset]!.file}`))))!;
const all = Object.entries(MOVING);
const motion = { time: 0, on: true, light: true };

let engine: NullEngine;
beforeAll(() => void (engine = new NullEngine()));
afterAll(() => engine.dispose());

describe("the table of what moves", () => {
  it("leaves out the objects a mouse can turn into, and the laundry somebody can stand behind", () => {
    for (const [asset] of all) expect(asset).not.toMatch(/mug|jar|book$|cactus|slipper|sheet|towel|laundry/);
  });

  it("repeats without a jump: each period is a whole part of the loop", () => {
    for (const [asset, { moves = [] }] of all) for (const m of moves) expect(LOOP_S / m.period, asset).toBeCloseTo(Math.round(LOOP_S / m.period), 6);
  });

  // What an artist has not delivered yet waits in the table.
  it.each(all.filter(([asset]) => manifest.assets[asset]))("finds every part in the model of %s, and moves it a little", async (asset, moving) => {
    const scene = new Scene(engine);
    const meshes = await load(scene, asset);
    const { moves = [], lights = [] } = moving;
    const names = new Set(meshes.map((m) => m.material?.name.replace(/^nooks\//, "")));
    for (const { on } of [...moves, ...lights]) expect(names, `material ${on}`).toContain(on);
    for (const m of moves) {
      const near = meshes.filter((x) => x.material?.name.replace(/^nooks\//, "") === m.on && !/_LOD1/.test(x.name));
      let found = 0;
      for (const mesh of near) {
        const at = mesh.getVerticesData("position")!;
        const paint = mesh.getVerticesData("color");
        const wide = paint ? paint.length / (at.length / 3) : 0;
        for (let i = 0; i < at.length / 3; i++) {
          const s = swayAt(m, [at[i * 3]!, at[i * 3 + 1]!, -at[i * 3 + 2]!]);
          if (!s || (m.tints && !m.tints.some((t) => isTint(t, paint![i * wide]!, paint![i * wide + 1]!, paint![i * wide + 2]!)))) continue;
          found++;
          if (m.how !== "turn") expect(Math.hypot(s[0], s[1], s[2])).toBeLessThan(0.16);
        }
      }
      expect(found, `${m.how} ${m.on} ${JSON.stringify(m.box)}`).toBeGreaterThan(2);
    }
    const before = meshes.map((m) => m.getTotalVertices());
    setMoving(meshes, moving, motion);
    expect(meshes.map((m) => m.getTotalVertices())).toEqual(before);
    // Every mesh of a moving material has the numbers, also the simple version for a distance.
    const plugged = new Set(meshes.flatMap((m) => (m.material instanceof PBRMaterial && m.material.pluginManager?.getPlugin("NooksMoving") ? [m.material] : [])));
    expect(plugged.size).toBeGreaterThan(0);
    const swaying = new Set(meshes.filter((m) => m.isVerticesDataPresent("sway")).map((m) => m.material));
    for (const m of meshes as Mesh[]) if (swaying.has(m.material)) expect(m.getVerticesData("sway")?.length).toBe(m.getTotalVertices() * 4);
    // What turns, turns whole: no triangle between two wheels or between a wheel and the wall.
    for (const m of meshes as Mesh[]) {
      const sway = m.getVerticesData("sway");
      const index = sway && m.getIndices();
      if (index) for (let i = 0; i < index.length; i += 3) {
        const w = [0, 1, 2].map((k) => Math.min(0, sway[index[i + k]! * 4 + 3]!));
        expect(new Set(w).size, m.name).toBe(1);
      }
    }
    scene.dispose();
  });
});

describe("what hangs in a dressed room", () => {
  // A box that cuts through a thing would bend it: a hatbox beside a lantern, the end of a pole beside a flag.
  it.each(all.filter(([asset]) => /\/life-/.test(asset)))("moves whole pieces of %s", async (asset, { moves = [] }) => {
    const scene = new Scene(engine);
    const cut: string[] = [];
    for (const mesh of await load(scene, asset)) {
      const at = mesh.getVerticesData("position");
      if (!at || /_LOD1/.test(mesh.name)) continue;
      const mine = moves.filter((m) => m.on === mesh.material?.name.replace(/^nooks\//, "") && !m.tints);
      const root = new Map<string, string>();
      const find = (k: string): string => {
        while (root.get(k) !== k) root.set(k, root.get(root.get(k)!)!), (k = root.get(k)!);
        return k;
      };
      const keys = Array.from({ length: at.length / 3 }, (_, i) => [0, 1, 2].map((k) => at[i * 3 + k]!.toFixed(4)).join());
      for (const k of keys) root.set(k, k);
      const index = mesh.getIndices()!;
      for (let i = 0; i < index.length; i += 3) for (const j of [1, 2]) root.set(find(keys[index[i]!]!), find(keys[index[i + j]!]!));
      for (const m of mine) {
        const pieces = new Map<string, { in: Vec3[]; out: Vec3[] }>();
        keys.forEach((key, i) => {
          const p: Vec3 = [at[i * 3]!, at[i * 3 + 1]!, -at[i * 3 + 2]!];
          const piece = pieces.get(find(key)) ?? { in: [], out: [] };
          const sways = (q: Vec3) => Math.hypot(...(swayAt({ ...m, except: [] }, q)?.slice(0, 3) ?? [0])) > 0.001;
          if (swayAt(m, p)) piece.in.push(p);
          // Not where the box ends at what holds the thing: there nothing moves.
          else if (sways(p.map((v, k) => Math.min(m.box[1][k]!, Math.max(m.box[0][k]!, v))) as Vec3)) piece.out.push(p);
          pieces.set(find(key), piece);
        });
        for (const q of pieces.values())
          if (q.in.length && q.out.length) {
            const w = [...q.in, ...q.out];
            cut.push(`${m.how} ${JSON.stringify(m.box)}: ${[Math.min, Math.max].map((f) => [0, 1, 2].map((k) => f(...w.map((p) => p[k]!)).toFixed(3))).join(" to ")}`);
          }
      }
    }
    expect([...new Set(cut)]).toEqual([]);
    scene.dispose();
  });
});

describe("how a point moves", () => {
  const box: Move["box"] = [[-2, -2, -2], [2, 2, 2]];
  it("swings around its pivot and holds still at it", () => {
    const m: Move = { on: "brass", box, period: 3, how: "swing", pivot: [0, 1, 0], axis: [0, 0, 1], angle: 0.1 };
    expect(swayAt(m, [0, 1, 0])!.slice(0, 3).map(Math.abs)).toEqual([0, 0, 0]);
    expect(swayAt(m, [0, -1, 0])![0]).toBeCloseTo(0.2);
    expect(swayAt(m, [0, 3, 0])).toBeNull();
  });
  it("hangs from the top", () => {
    const m: Move = { on: "linen", box, period: 6, how: "hang", top: 1, free: 0, by: [0, 0, 0.04], waves: [0, 0, 0] };
    expect([1, 0.5, 0, -1].map((y) => swayAt(m, [0, y, 0])![2])).toEqual([0, 0.02, 0.04, 0.04]);
  });
  it("turns about an axis, either way", () => {
    const m: Move = { on: "paint", box, period: 60, how: "turn", pivot: [0, 0, 0], axis: [0, 1, 0], within: 1 };
    expect(swayAt(m, [0.5, 1, 0])).toEqual([0.5, 0, 0, -12.25]);
    expect(swayAt({ ...m, back: true } as Move, [0.5, 1, 0])![3]).toBe(-12.75);
    expect(swayAt(m, [1.5, 0, 0])).toBeNull();
  });
  it("knows a paint in the shade, and tells it from another", () => {
    expect(isTint(0xcc503b, 0.3, 0.041, 0.024)).toBe(true);
    expect(isTint(0xcc503b, 0.3, 0.27, 0.22)).toBe(false);
  });
});
