// The cage and the net gun: the models have the parts the game moves, and keep to the sizes the rules count on.
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Scene } from "@babylonjs/core/scene";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { loadAsset, type Manifest } from "../../src/client/scene/assets";
import { CAGE_MODEL, CAGE_POSE, CAGE_SEATS, cagePose } from "../../src/client/scene/cage-pose";
import { attachToSlot } from "../../src/client/scene/map-view";
import { BODY } from "../../src/shared/constants";

const manifest = JSON.parse(readFileSync("public/assets/manifest.json", "utf8")) as Manifest;

/** The points of each node where the game places them, and where the node stands. */
async function model(asset: string) {
  const scene = new Scene(new NullEngine());
  const entry = manifest.assets[asset]!;
  const meshes = (await loadAsset(scene, entry, new Uint8Array(readFileSync(`public/assets/${entry.file}`))))!;
  attachToSlot(scene, { slot: asset, pos: [0, 0, 0], yaw: 0 }, meshes[0]!);
  const shown = meshes.filter((m) => m.getTotalVertices() > 0);
  const parts = new Map(
    shown.map((m) => {
      const [at, w] = [m.getVerticesData("position")!, m.computeWorldMatrix(true)];
      const points = Array.from({ length: at.length / 3 }, (_, i) => Vector3.TransformCoordinates(new Vector3(at[i * 3], at[i * 3 + 1], at[i * 3 + 2]), w));
      return [m.name, { points, pos: w.getTranslation() }] as const;
    }),
  );
  return { names: [...parts.keys()].sort(), parts, all: [...parts.values()].flatMap((p) => p.points), materials: [...new Set(shown.map((m) => m.material!.name))] };
}
const both = (names: string[]) => names.flatMap((n) => [`${n}_LOD0`, `${n}_LOD1`]);
const turned = ({ points, pos }: { points: Vector3[]; pos: Vector3 }, axis: Vector3, by: number) => {
  const q = Quaternion.RotationAxis(axis, by);
  return points.map((p) => p.subtract(pos).applyRotationQuaternion(q).add(pos));
};
const away = (p: Vector3) => Math.hypot(p.x, p.z);

describe("the cage", () => {
  it("stands within half a metre, and its door swings out into 0.6 m in front of it", async () => {
    const { names, parts, all, materials } = await model(CAGE_MODEL);
    expect(names).toEqual(both(["base", "door", "lock"]));
    expect(materials).toEqual(["nooks/paint"]);
    expect(Math.max(...all.map(away))).toBeLessThan(0.51);
    expect(Math.min(...all.map((p) => p.y))).toBeGreaterThanOrEqual(-0.001);
    expect(Math.max(...all.map((p) => p.y))).toBeLessThan(1.5);
    for (const lod of [0, 1]) {
      const door = parts.get(`door_LOD${lod}`)!;
      expect(Math.min(...door.points.map((p) => p.z))).toBeGreaterThan(0.3);
      const open = turned(door, Vector3.Up(), CAGE_POSE.door);
      expect(Math.max(...open.map((p) => p.z))).toBeLessThan(0.5 + 0.6);
      // The way out is free: as wide as a mouse, and higher.
      expect(open.filter((p) => Math.abs(p.x) < BODY.mouse.radius && p.z > 0.3)).toEqual([]);
      for (let t = 0.2; t < CAGE_POSE.door; t += 0.2) expect(Math.min(...turned(door, Vector3.Up(), t).map((p) => (away(p) < 0.4 ? -1 : 1)))).toBe(1);
      const fish = turned(parts.get(`lock_LOD${lod}`)!, new Vector3(...CAGE_POSE.lockAxis), CAGE_POSE.lock);
      // The door passes the upright fish and the posts, and the fish has a back.
      const near = (a: Vector3[], b: Vector3[]) => Math.min(...a.map((p) => Math.min(...b.map((q) => Vector3.Distance(p, q)))));
      const latch = door.points.filter((p) => p.x < -0.1);
      for (let t = 0; t < 0.5; t += 0.05) expect(near(turned({ points: latch, pos: door.pos }, Vector3.Up(), t), fish), `door at ${t}`).toBeGreaterThan(0.002);
      const size = (k: "x" | "y") => Math.max(...fish.map((p) => p[k])) - Math.min(...fish.map((p) => p[k]));
      expect(size("y")).toBeGreaterThan(size("x") * 1.5);
    }
  });

  it("has seats for nine inside the bars, apart from each other", () => {
    expect(CAGE_SEATS).toHaveLength(9);
    CAGE_SEATS.forEach(({ pos, yaw }, i) => {
      expect(Math.hypot(pos[0], pos[2])).toBeLessThan(0.31);
      expect(Math.sin(yaw) * pos[0] + Math.cos(yaw) * pos[2]).toBeGreaterThan(0.1);
      for (const other of CAGE_SEATS.slice(0, i)) expect(Math.hypot(pos[0] - other.pos[0], (pos[1] - other.pos[1]) * 2, pos[2] - other.pos[2])).toBeGreaterThan(0.28);
    });
  });

  it("opens without a jump, and at once with reduced motion", () => {
    expect(cagePose(0, null)).toEqual({ door: 0, lock: 0 });
    expect(cagePose(1, null)).toEqual({ door: 0, lock: CAGE_POSE.lock });
    let before = cagePose(1, 0);
    for (let t = 0; t < 1.2; t += 1 / 60) {
      const now = cagePose(1, t);
      expect(Math.abs(now.door - before.door)).toBeLessThan(0.12);
      before = now;
    }
    expect(before.door).toBe(CAGE_POSE.door);
    expect(cagePose(0, 0, true)).toEqual({ door: CAGE_POSE.door, lock: CAGE_POSE.lock });
    expect(cagePose(0.3, null, true).door).toBe(0);
  });
});

describe("the net gun", () => {
  it("has its paw at the origin, its muzzle in front and two packed nets", async () => {
    const { names, parts, materials } = await model("house/netgun");
    expect(names).toEqual(both(["body", "net_1", "net_2"]));
    expect(materials).toEqual(["nooks/paint"]);
    const body = parts.get("body_LOD0")!.points;
    const front = body.filter((p) => p.z > 0.27);
    expect(Math.max(...body.map((p) => p.z))).toBeCloseTo(0.28, 2);
    expect((Math.max(...front.map((p) => p.y)) + Math.min(...front.map((p) => p.y))) / 2).toBeCloseTo(0.06, 2);
    for (const n of ["net_1_LOD0", "net_2_LOD0"]) expect(Math.min(...parts.get(n)!.points.map((p) => p.y))).toBeGreaterThan(0.1);
  });

  it("blows out a net that opens to the front, and lies over a whole mouse", async () => {
    const net = await model("house/gun-net");
    expect(net.names).toEqual(both(["net"]));
    expect(Math.max(...net.all.map((p) => p.z))).toBeLessThan(0.06);
    expect(Math.min(...net.all.map((p) => p.z))).toBeLessThan(-0.19);
    const cover = await model("house/net-cover");
    expect(cover.names).toEqual(both(["net"]));
    expect([...net.materials, ...cover.materials]).toEqual(["nooks/paint", "nooks/paint"]);
    expect(Math.min(...cover.all.map((p) => p.y))).toBeGreaterThanOrEqual(-0.001);
    // Nothing of it goes through the body.
    expect(cover.all.filter((p) => away(p) < BODY.mouse.radius - 0.01 && p.y < BODY.mouse.height)).toEqual([]);
  });
});
