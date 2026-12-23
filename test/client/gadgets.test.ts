// The mousetrap and the popper (OpenSpec room-economy): the models have the parts the game moves, and no pose goes into the floor.
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { Scene } from "@babylonjs/core/scene";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { loadAsset, type Manifest } from "../../src/client/scene/assets";
import { MOUSETRAP, POP, POPPER, popperTilt, popPose, TRAP, trapPose } from "../../src/client/scene/gadgets";
import { attachToSlot } from "../../src/client/scene/map-view";

const manifest = JSON.parse(readFileSync("public/assets/manifest.json", "utf8")) as Manifest;

/** The model as the game places it, by the names of its nodes, and the points of one of them on the map. */
async function model(asset: string) {
  const scene = new Scene(new NullEngine());
  const entry = manifest.assets[asset]!;
  const meshes = (await loadAsset(scene, entry, new Uint8Array(readFileSync(`public/assets/${entry.file}`))))!;
  const slot = attachToSlot(scene, { slot: asset, pos: [0, 0, 0], yaw: 0 }, meshes[0]!);
  const shown = meshes.filter((m) => m.getTotalVertices() > 0);
  const names = shown.map((m) => m.name).sort();
  const parts = new Map(
    shown.map((m) => {
      const node = new TransformNode(m.name, scene);
      node.parent = slot;
      const [scale, turn, pos] = [new Vector3(), new Quaternion(), new Vector3()];
      m.computeWorldMatrix(true).decompose(scale, turn, pos);
      node.scaling = scale;
      node.rotationQuaternion = turn.clone();
      node.position = pos.clone();
      const at = m.getVerticesData("position")!;
      const points = () => {
        const w = node.computeWorldMatrix(true);
        return Array.from({ length: at.length / 3 }, (_, i) => Vector3.TransformCoordinates(new Vector3(at[i * 3], at[i * 3 + 1], at[i * 3 + 2]), w));
      };
      return [m.name, { node, turn, pos, scale: scale.clone(), points }] as const;
    }),
  );
  return { names, parts, slot, materials: new Set(shown.map((m) => m.material!.name)) };
}
const about = (t: number, was: Quaternion) => Quaternion.RotationAxis(Vector3.Right(), t).multiply(was);
const low = (p: Vector3[]) => Math.min(...p.map((v) => v.y));

describe("the mousetrap", () => {
  it("folds its hoop from the back to the front, over the floor all the way", async () => {
    const { names, parts, materials } = await model(MOUSETRAP);
    expect(names).toEqual(["base", "hoop", "pedal"].flatMap((n) => [`${n}_LOD0`, `${n}_LOD1`]));
    expect([...materials]).toEqual(["nooks/paint"]);
    const ends = [-1, TRAP.snap / 2, TRAP.snap, TRAP.snap + TRAP.bounce / 4, 2].map((t) => {
      const pose = trapPose(t);
      const all = [0, 1].map((lod) => {
        const [hoop, pedal] = [parts.get(`hoop_LOD${lod}`)!, parts.get(`pedal_LOD${lod}`)!];
        hoop.node.rotationQuaternion = about(pose.hoop, hoop.turn);
        pedal.node.position.y = pedal.pos.y + pose.pedal;
        expect(low(pedal.points())).toBeGreaterThan(0.02);
        const p = hoop.points();
        expect(low(p), `at ${t}`).toBeGreaterThan(0.034);
        return p.reduce((sum, v) => sum + v.z, 0) / p.length;
      });
      return all[0]!;
    });
    expect(ends[0]).toBeLessThan(-0.05);
    expect(ends[2]).toBeGreaterThan(0.05);
    expect(ends[4]).toBeCloseTo(-ends[0]!, 2);
    expect(trapPose(0.01, true)).toEqual(trapPose(9));
  });
});

describe("the popper", () => {
  it("lies, gets up by itself before it pops, and never goes into the floor", async () => {
    const { names, parts, slot, materials } = await model(POPPER);
    expect(names).toEqual(["confetti", "lid", "tube"].flatMap((n) => [`${n}_LOD0`, `${n}_LOD1`]));
    expect([...materials]).toEqual(["nooks/paint"]);
    slot.position.y = POP.ball;
    for (let t = 0; t <= 1; t += 0.02) {
      slot.rotation.x = popperTilt(t, 1);
      slot.computeWorldMatrix(true);
      for (const part of ["tube_LOD0", "tube_LOD1", "lid_LOD0", "lid_LOD1"]) expect(low(parts.get(part)!.points()), `${part} at ${t}`).toBeGreaterThan(-0.002);
    }
    expect(popperTilt(0, 1)).toBe(POP.lie);
    expect(popperTilt(0.95, 1)).toBeCloseTo(0);
    slot.rotation.x = 0;
    slot.computeWorldMatrix(true);
    const paper = parts.get("confetti_LOD0")!;
    for (let t = 0; t < POP.air; t += 0.05) {
      const { size, fall } = popPose(t).confetti!;
      paper.node.scaling = paper.scale.scale(size);
      paper.node.position.y = paper.pos.y - fall;
      expect(low(paper.points()), `paper at ${t}`).toBeGreaterThan(-0.002);
    }
  });

  it("has no paper before the pop and leaves nothing behind", () => {
    expect(popPose(-0.1).confetti).toBeNull();
    expect(popPose(-0.1).lid).not.toBeNull();
    for (const calm of [false, true]) expect(popPose(POP.air, calm)).toEqual({ lid: null, confetti: null });
    expect(popPose(0.2, true).confetti!.size).toBe(popPose(0.5, true).confetti!.size);
  });
});
