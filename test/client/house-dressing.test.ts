// What dresses a room (house/life-*) has no collision, so nobody may be able to walk into it, stand on it or
// be hidden by it: see "Things nobody can touch" in assets/HOUSE.md.
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Scene } from "@babylonjs/core/scene";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { loadAsset, type Manifest } from "../../src/client/scene/assets";
import { attachToSlot } from "../../src/client/scene/map-view";
import { BODY, MOVE, type BodyDims } from "../../src/shared/constants";
import type { Vec3 } from "../../src/shared/geom";
import { bodyBlocked, step, supportBelow, type Body } from "../../src/shared/physics";
import { houseOf, wholeHouse } from "../../src/shared/maps/house";
import { DRESSED } from "../../src/shared/maps/house-dressing";
import { HOUSE_VARIANTS } from "../../src/shared/maps/house-variants";
import type { MapBox, MapDef, MapRoom, Placement, RoomId } from "../../src/shared/maps/types";

const manifest = JSON.parse(readFileSync("public/assets/manifest.json", "utf8")) as Manifest;

/** Boxes in the room's own frame (from its corner, metres) where something may be against the rules, and why that is harmless. */
const ALLOWED: Partial<Record<RoomId, { min: Vec3; max: Vec3; why: string }[]>> = {
  bedroom: [
    { min: [0.45, 0.3, 0.77], max: [1.6, 1.55, 0.9], why: "a gown over the screen, 3 cm thick on its solid leaf" },
    { min: [0.64, 0.5, 3.1], max: [0.69, 1.31, 3.35], why: "a scarf shut in the wardrobe's door, 2 cm thick" },
  ],
  pantry: [
    { min: [1.38, 0.38, 1.18], max: [1.92, 0.48, 3.62], why: "the paper edge and the tags of a rack, 6 cm under its board" },
    { min: [1.38, 0.38, 5.67], max: [1.92, 0.48, 8.12], why: "the same on the other rack" },
    { min: [1.38, 0.84, 1.18], max: [1.92, 0.93, 3.62], why: "its middle board" },
    { min: [1.38, 0.84, 5.67], max: [1.92, 0.93, 8.12], why: "its middle board" },
    { min: [1.38, 1.82, 1.18], max: [1.92, 1.91, 3.62], why: "its top board" },
    { min: [1.38, 1.82, 5.67], max: [1.92, 1.91, 8.12], why: "its top board" },
    { min: [0.6, 1.98, 0.9], max: [3.1, 2.55, 9.15], why: "herbs, onions and garlic under the beams: soft, and only a cat jumping from a rack or a barrel brushes them" },
  ],
  living: [{ min: [4.75, 1.98, 0.05], max: [6.0, 2.6, 5.0], why: "hanks of wool on a cord: soft, and only a cat jumping from the armchair or a table brushes them" }],
  kitchen: [
    { min: [2.79, 0.51, 3.0], max: [3.21, 0.78, 3.02], why: "the wet towel over the edge of the table: thin, over the head of a mouse on the floor, and only one that jumps right there brushes it" },
    { min: [4.4, 1.98, 1.5], max: [5.0, 2.55, 3.95], why: "towels under the ceiling: soft, and only a cat jumping from the table or a counter brushes them; the rods are over its head" },
  ],
  bathroom: [{ min: [3.32, 0.46, 2.54], max: [3.68, 0.55, 2.6], why: "the tap in the tub, 4 cm deep on its far wall, close under the rim and over the head of a mouse standing there" }],
  stairs: [{ min: [0.37, 0.7, 1.35], max: [0.44, 1.0, 1.85], why: "the open music on the piano, 5 cm over the back ends of the keys" }],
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

/** A body beside a wall is this deep in what hangs on it, and nobody minds. */
const GRAZE = 0.12;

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
  // Not under the steps of a sloping roof, which are deep.
  if (near.some((b) => b.kind === "wall" && p[1] < b.min[1] - EPS && b.min[1] - floor < 2.2 && Math.min(b.max[0] - b.min[0], b.max[2] - b.min[2]) < 0.3 && [0, 2].every((k) => p[k]! > b.min[k]! + EPS && p[k]! < b.max[k]! - EPS))) return "is in a doorway";
  // Over the furniture beside it: the second test.
  if (p[1] - floor > OVER - EPS) return null;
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

/** All points of a room's dressing, in the house. */
async function pointsOf(scene: Scene, asset: string, p: Placement): Promise<Vec3[]> {
  const entry = manifest.assets[asset]!;
  const meshes = (await loadAsset(scene, entry, new Uint8Array(readFileSync(`public/assets/${entry.file}`))))!;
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
  return [...seen.values()];
}

const allowed = (room: RoomId, own: Vec3) => ALLOWED[room]?.some((a) => own.every((c, k) => c >= a.min[k]! && c <= a.max[k]!));

/** Goes everywhere in a room, on foot and in every jump, and calls `at` for each place of the body on the way. */
function roam(map: MapDef, near: MapBox[], room: MapRoom, dims: BodyDims, speed: number, at: (p: Vec3) => void): void {
  const world = { boxes: near, bounds: map.bounds };
  const GRID = 0.25;
  const done = new Set<string>();
  const queue: Vec3[] = [];
  const add = (p: Vec3) => {
    if (p[0] < room.min[0] || p[0] > room.max[0] || p[2] < room.min[2] || p[2] > room.max[2] || p[1] < room.min[1] - 0.1 || p[1] > room.max[1] - dims.height) return;
    const key = [p[0] / GRID, p[1] / 0.1, p[2] / GRID].map(Math.round).join();
    if (!done.has(key)) done.add(key), queue.push(p);
  };
  for (let x = room.min[0] + 0.3; x < room.max[0]; x += GRID)
    for (let z = room.min[2] + 0.3; z < room.max[2]; z += GRID) {
      const p: Vec3 = [x, room.min[1], z];
      if (supportBelow(near, x, z, dims.radius, p[1] + 0.01) === p[1] && !bodyBlocked(near, p, dims)) add(p);
    }
  for (let from = queue.pop(); from; from = queue.pop())
    for (let d = 0; d < 8; d++) {
      const [vx, vz] = [Math.sin((d * Math.PI) / 4) * speed, Math.cos((d * Math.PI) / 4) * speed];
      // On foot; a jump at a run; one that goes up first and then forward.
      for (const wait of [null, 0, 6]) {
        let b: Body = { pos: from, vy: 0, onGround: true };
        for (let i = 0; i < 90; i++) {
          const go = wait === null || i >= wait;
          b = step(b, { vx: go ? vx : 0, vz: go ? vz : 0, jump: wait !== null && i === 0 }, MOVE.dt, world, dims);
          at(b.pos);
          if (b.onGround && (wait !== null || i * MOVE.dt * speed > GRID)) break;
        }
        if (b.onGround) add(b.pos);
      }
    }
}

describe("things nobody can touch", () => {
  it.each(DRESSED.map((room) => [room]))("the dressing of the %s is in nobody's way", async (room) => {
    const asset = `house/life-${room}`;
    const scene = new Scene(new NullEngine());
    let points: Vec3[] | null = null;
    for (const map of [wholeHouse(), ...HOUSE_VARIANTS.map(houseOf)]) {
      const placed = map.placements.filter((p) => p.asset === asset);
      expect(placed.length).toBe(map.rooms.some((r) => r.id === room) ? 1 : 0);
      const p = placed[0];
      if (!p) continue;
      expect(map.boxes.some((b) => b.slot === p.slot)).toBe(false);
      expect(p.castsShadow).toBe(false);
      points ??= await pointsOf(scene, asset, p);
      const [floor, r] = [p.pos[1], map.rooms.find((x) => x.id === room)!];
      const near = map.boxes.filter((b) => b.min.every((c, k) => c < r.max[k]! + 0.5) && b.max.every((c, k) => c > r.min[k]! - 0.5));
      for (const q of points) {
        const own = q.map((c, k) => c - p.pos[k]!) as Vec3;
        if (allowed(room, own)) continue;
        const wrong = fault(q, floor, map, near);
        if (wrong) expect.fail(`${map.id} ${p.slot}: ${own.map((c) => c.toFixed(3))} ${wrong}`);
      }
    }
    scene.dispose();
  }, 60000);

  // What `fault` leaves out: a run and a jump from the furniture beside it.
  it.each(DRESSED.map((room) => [room]))("nobody jumps through the dressing of the %s", async (room) => {
    const map = wholeHouse();
    const p = map.placements.find((x) => x.asset === `house/life-${room}`)!;
    const r = map.rooms.find((x) => x.id === room)!;
    const scene = new Scene(new NullEngine());
    const near = map.boxes.filter((b) => b.min.every((c, k) => c < r.max[k]! + 0.5) && b.max.every((c, k) => c > r.min[k]! - 0.5));
    const CELL = 0.25;
    const cells = new Map<string, Vec3[]>();
    for (const q of await pointsOf(scene, p.asset, p)) {
      if (allowed(room, q.map((c, k) => c - p.pos[k]!) as Vec3)) continue;
      const key = `${Math.floor(q[0] / CELL)},${Math.floor(q[2] / CELL)}`;
      cells.set(key, [...(cells.get(key) ?? []), q]);
    }
    /** The worst place of a body for each point it goes through. */
    const hits = new Map<Vec3, { deep: number; what: string }>();
    for (const [who, speed] of [["mouse", MOVE.mouseSpeed], ["cat", MOVE.catSpeed]] as const) {
      const dims = BODY[who];
      const inner = dims.radius - GRAZE;
      const been = new Set<string>();
      roam(map, near, r, dims, speed, (at) => {
        const key = at.map((c) => Math.round(c / 0.04)).join();
        if (been.has(key)) return;
        been.add(key);
        for (let x = Math.floor((at[0] - inner) / CELL); x <= (at[0] + inner) / CELL; x++)
          for (let z = Math.floor((at[2] - inner) / CELL); z <= (at[2] + inner) / CELL; z++)
            for (const q of cells.get(`${x},${z}`) ?? [])
{
              const deep = dims.radius - Math.hypot(q[0] - at[0], q[2] - at[2]);
              if (deep < GRAZE || deep < (hits.get(q)?.deep ?? 0) || q[1] < at[1] + 0.05 || q[1] > at[1] + dims.height - 0.05) continue;
              hits.set(q, { deep, what: `${[q, at].map((v) => v.map((c, k) => (c - p.pos[k]!).toFixed(2)).join()).join(` ${who} `)} ${deep.toFixed(2)}` });
            }
      });
    }
    expect([...hits.values()].map((h) => h.what)).toEqual([]);
    scene.dispose();
  }, 60000);
});
