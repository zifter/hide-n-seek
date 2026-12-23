// What dresses a room (house/life-*) has no collision, so nobody may be able to walk into it, stand on it or
// be hidden by it: see "Things nobody can touch" in assets/HOUSE.md.
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Scene } from "@babylonjs/core/scene";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { loadAsset, type Manifest } from "../../src/client/scene/assets";
import { attachToSlot } from "../../src/client/scene/map-view";
import type { Vec3 } from "../../src/shared/geom";
import { houseOf, wholeHouse } from "../../src/shared/maps/house";
import { DRESSED } from "../../src/shared/maps/house-dressing";
import { HOUSE_VARIANTS } from "../../src/shared/maps/house-variants";
import type { MapBox, MapDef, RoomId } from "../../src/shared/maps/types";

const manifest = JSON.parse(readFileSync("public/assets/manifest.json", "utf8")) as Manifest;

/** Boxes in the room's own frame (from its corner, metres) where something may be against the rules, and why that is harmless. */
const ALLOWED: Partial<Record<RoomId, { min: Vec3; max: Vec3; why: string }[]>> = {
  pantry: [
    { min: [1.38, 0.38, 1.18], max: [1.92, 0.48, 3.62], why: "the paper edge and the tags of a rack, 6 cm under its board" },
    { min: [1.38, 0.38, 5.67], max: [1.92, 0.48, 8.12], why: "the same on the other rack" },
    { min: [1.38, 0.84, 1.18], max: [1.92, 0.93, 3.62], why: "its middle board" },
    { min: [1.38, 0.84, 5.67], max: [1.92, 0.93, 8.12], why: "its middle board" },
    { min: [1.38, 1.82, 1.18], max: [1.92, 1.91, 3.62], why: "its top board" },
    { min: [1.38, 1.82, 5.67], max: [1.92, 1.91, 8.12], why: "its top board" },
  ],
  hall: [{ min: [0.05, 1.02, 0.05], max: [0.72, 2.0, 0.77], why: "the coat, the scarf and the hat on the coat stand in the corner, over the back of a cat on the floor; soft, and seen from outside only in a jump" }],
};

const EPS = 0.011;
/** A drawing on the floor. */
const FLAT = 0.01;
/** Out of reach of every body and over every head, from where one can stand. */
const OVER = 2.0;
/** From a wall: low down, and over the back of a cat or a mouse that jumps, from the floor or from the piece below. */
const WALL = { low: 0.12, high: 0.22, from: 1.05 };
/** Tops higher than this over the floor of their room are not reached by a jump. */
const TOP = 1.75;

/** Points on every triangle, close enough together to find a mouse hole or a doorway under a wide one. */
function samples(positions: Vec3[], indices: ArrayLike<number>): Vec3[] {
  const out: Vec3[] = [];
  for (let i = 0; i < indices.length; i += 3) {
    const [a, b, c] = [positions[indices[i]!]!, positions[indices[i + 1]!]!, positions[indices[i + 2]!]!];
    const n = Math.max(1, Math.ceil(Math.max(dist(a, b), dist(b, c), dist(c, a)) / 0.08));
    for (let u = 0; u <= n; u++) for (let v = 0; v <= n - u; v++) out.push([0, 1, 2].map((k) => a[k]! + ((b[k]! - a[k]!) * u + (c[k]! - a[k]!) * v) / n) as Vec3);
  }
  return out;
}
const dist = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** Why a point of the dressing is in the way, or null. */
function fault(p: Vec3, floor: number, map: MapDef, near: MapBox[]): string | null {
  const over = near.filter((b) => p[0] > b.min[0] - EPS && p[0] < b.max[0] + EPS && p[2] > b.min[2] - EPS && p[2] < b.max[2] + EPS);
  if (p[1] - floor < 0.45 && map.mouseHoles.some((h) => Math.hypot(h.pos[0] - p[0], h.pos[2] - p[2]) < 0.25)) return "is in a mouse hole";
  // In a solid piece, or resting on one that nobody can climb.
  if (over.some((b) => b.slot && p[1] > b.min[1] - EPS && p[1] < b.max[1] + EPS)) return null;
  const under = Math.max(-Infinity, ...over.filter((b) => b.max[1] <= p[1] + EPS).map((b) => b.max[1]));
  if (over.some((b) => b.kind !== "wall" && b.kind !== "floor" && b.max[1] === under && under > floor + TOP)) return null;
  if (p[1] - under < FLAT) return null;
  if (near.some((b) => b.kind === "wall" && p[1] < b.min[1] - EPS && b.min[1] - floor < 2.2 && [0, 2].every((k) => p[k]! > b.min[k]! + EPS && p[k]! < b.max[k]! - EPS))) return "is in a doorway";
  if (p[1] - under > OVER - EPS) return null;
  // On the face of a wall: straight in front of it, not beside its end in a doorway or a hole.
  const far = p[1] - Math.max(floor, under) > WALL.from ? WALL.high : WALL.low;
  for (const b of near) {
    if (b.kind !== "wall" || p[1] < b.min[1] - EPS || p[1] > b.max[1] + EPS) continue;
    for (const [k, along] of [[0, 2], [2, 0]] as const) {
      if (b.max[along]! - b.min[along]! < 0.15 || p[along]! < b.min[along]! - EPS || p[along]! > b.max[along]! + EPS) continue;
      const gap = Math.max(b.min[k]! - p[k]!, p[k]! - b.max[k]!);
      if (gap > -EPS && gap < far + EPS) return null;
    }
  }
  return "is where a body can be";
}

describe("things nobody can touch", () => {
  it.each(DRESSED.map((room) => [room]))("the dressing of the %s is in nobody's way", async (room) => {
    const asset = `house/life-${room}`;
    const entry = manifest.assets[asset]!;
    const scene = new Scene(new NullEngine());
    const meshes = (await loadAsset(scene, entry, new Uint8Array(readFileSync(`public/assets/${entry.file}`))))!;
    let points: Vec3[] | null = null;
    for (const map of [wholeHouse(), ...HOUSE_VARIANTS.map(houseOf)]) {
      const placed = map.placements.filter((p) => p.asset === asset);
      expect(placed.length).toBe(map.rooms.some((r) => r.id === room) ? 1 : 0);
      const p = placed[0];
      if (!p) continue;
      expect(map.boxes.some((b) => b.slot === p.slot)).toBe(false);
      expect(p.castsShadow).toBe(false);
      if (!points) {
        attachToSlot(scene, p, meshes[0]!).computeWorldMatrix(true);
        const seen = new Map<string, Vec3>();
        for (const m of meshes) {
          const v = m.getVerticesData("position");
          if (!v) continue;
          const w = m.computeWorldMatrix(true);
          const at: Vec3[] = [];
          for (let i = 0; i < v.length; i += 3) at.push(Vector3.TransformCoordinates(new Vector3(v[i], v[i + 1], v[i + 2]), w).asArray() as Vec3);
          for (const q of samples(at, m.getIndices()!)) seen.set(q.map((c) => Math.round(c * 100)).join(), q);
        }
        points = [...seen.values()];
      }
      const [floor, r] = [p.pos[1], map.rooms.find((x) => x.id === room)!];
      const near = map.boxes.filter((b) => b.min.every((c, k) => c < r.max[k]! + 0.5) && b.max.every((c, k) => c > r.min[k]! - 0.5));
      for (const q of points) {
        const own = q.map((c, k) => c - p.pos[k]!) as Vec3;
        if (ALLOWED[room]?.some((a) => own.every((c, k) => c >= a.min[k]! && c <= a.max[k]!))) continue;
        const wrong = fault(q, floor, map, near);
        if (wrong) expect.fail(`${map.id} ${p.slot}: ${own.map((c) => c.toFixed(3))} ${wrong}`);
      }
    }
    scene.dispose();
  }, 60000);
});
