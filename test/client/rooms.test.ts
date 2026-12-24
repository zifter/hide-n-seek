import { Matrix, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { describe, expect, it } from "vitest";
import { outOfFloor } from "../../src/client/scene/camera";
import { openings, RoomSight, seesBox, shadowRooms } from "../../src/client/scene/rooms";
import type { Vec3 } from "../../src/shared/geom";
import { lineOfSight } from "../../src/shared/los";
import { houseById, houseNamed, houseRoomAt } from "../../src/shared/maps/house";
import { HOUSE_VARIANTS } from "../../src/shared/maps/house-variants";
import type { MapDef } from "../../src/shared/maps/types";

const variants = HOUSE_VARIANTS.map((v) => houseById(`house-${v.id}`)!);
const cellar = houseById("house-big-cellar")!;

/** The game camera's matrix for an eye and a point it looks at. */
function camera(eye: Vec3, to: Vec3, aspect = 1.8): ArrayLike<number> {
  return Matrix.LookAtLH(new Vector3(...eye), new Vector3(...to), Vector3.Up()).multiply(Matrix.PerspectiveFovLH(1.1, aspect, 0.03, 60)).m;
}
const see = (map: MapDef, eye: Vec3, to: Vec3) => [...new RoomSight(map.rooms, openings(map)).from(eye, camera(eye, to)).rooms].sort();

describe("openings between rooms", () => {
  it("are the doorways, mouse holes and stair wells of the plan", () => {
    const between = (a: string, b: string) => openings(cellar).filter((o) => o.rooms.includes(a as never) && o.rooms.includes(b as never));
    expect(between("living", "kitchen")).toHaveLength(2);
    expect(between("stairs", "vault")).toHaveLength(1);
    // No way from the kitchen to the garden, and none through a wall.
    expect(between("kitchen", "garden")).toHaveLength(0);
    expect(between("living", "stairs")).toHaveLength(0);
  });

  it("join all rooms of every variant", () => {
    for (const map of variants) {
      const reached = new Set([map.rooms[0]!.id]);
      const open = openings(map);
      for (let i = 0; i < map.rooms.length; i++) for (const { rooms: [a, b] } of open) if (reached.has(a) || reached.has(b)) reached.add(a).add(b);
      expect([map.id, reached.size]).toEqual([map.id, map.rooms.length]);
    }
  });
});

describe("rooms on the screen", () => {
  it("leaves out what is behind walls and behind the player", () => {
    const seen = see(cellar, [12, -1.4, 2], [12, -1.5, 0]);
    expect(seen).toEqual(["boiler"]);
  });

  it("keeps every room when the eye is outside the house", () => {
    expect(see(cellar, [-30, 5, -30], [0, 0, 0])).toHaveLength(cellar.rooms.length);
    // A ghost right outside the stair hall, looking at the hall.
    const ground = houseById("house-ground")!;
    expect(see(ground, [4.6, 1, 11], [2, 1, 9])).toHaveLength(ground.rooms.length);
  });

  it("shows a ghost inside a wall the rooms on both sides", () => {
    // In the hall's half of the wall to the living room, away from every doorway.
    for (const z of [5.95, 6.05]) for (const to of [5, 7]) expect(see(cellar, [2.75, 0.4, z], [2.75, 0.2, to])).toEqual(expect.arrayContaining(["hall", "living"]));
  });

  it("stays with the two rooms of a stair well between their floors", () => {
    expect(see(cellar, [17.5, -0.2, 5], [17.5, -2, 5.5]).length).toBeLessThan(cellar.rooms.length);
  });

  it("never leaves out a room that a ray through the doorways reaches", () => {
    let s = 7;
    const rnd = () => (s = (s * 48271) % 2147483647) / 2147483647;
    let through = 0;
    for (const map of variants) {
      const sight = new RoomSight(map.rooms, openings(map));
      const solid = map.boxes.filter((b) => b.slot && /^(?:floor|walls|lid|locked)/.test(b.slot));
      const roomAt = (p: Vec3) => map.rooms.find((r) => r.id === houseRoomAt(p))?.id;
      const inside = (p: Vec3) => solid.some((b) => p.every((v, i) => v >= b.min[i]! && v <= b.max[i]!));
      for (let n = 0; n < 60; n++) {
        const r = map.rooms[Math.floor(rnd() * map.rooms.length)]!;
        const eye = r.min.map((v, i) => v + rnd() * (r.max[i]! - v)) as Vec3;
        if (inside(eye) || roomAt(eye) !== r.id) continue;
        const at = [eye[0] + rnd() - 0.5, eye[1] + rnd() * 0.8 - 0.4, eye[2] + rnd() - 0.5] as Vec3;
        const m = camera(eye, at);
        const seen = sight.from(eye, m);
        const back = Matrix.Invert(Matrix.FromArray(m));
        for (let k = 0; k < 12; k++) {
          const far = Vector3.TransformCoordinates(new Vector3(rnd() * 2 - 1, rnd() * 2 - 1, 1), back);
          const d = far.subtract(new Vector3(...eye)).normalize();
          for (let t = 0; t < 20; t += 0.04) {
            const p: Vec3 = [eye[0] + d.x * t, eye[1] + d.y * t, eye[2] + d.z * t];
            if (inside(p)) break;
            const room = roomAt(p);
            if (!room) continue;
            if (room !== r.id) through++;
            if (!seen.sees([room], { min: p, max: p })) expect.fail(`${map.id}: ${room} is seen from ${r.id} at ${eye} towards ${at}`);
          }
        }
      }
    }
    expect(through).toBeGreaterThan(1000);
  }, 20_000);
});

describe("a character or the cage on the screen", () => {
  const body = ([x, y, z]: Vec3) => ({ min: [x - 0.2, y, z - 0.2] as Vec3, max: [x + 0.2, y + 0.4, z + 0.2] as Vec3 });

  it("is never left out where a straight look reaches it, on any map", () => {
    let seen = 0;
    let left = 0;
    for (const map of variants) {
      const sight = new RoomSight(map.rooms, openings(map));
      const spots = map.waypoints.filter((_, i) => i % 4 === 0).map((w) => w.pos);
      for (const from of spots)
        for (const to of spots) {
          if (from === to) continue;
          const eye: Vec3 = [from[0], from[1] + 0.5, from[2]];
          const mid: Vec3 = [to[0], to[1] + 0.2, to[2]];
          const shown = seesBox(sight.from(eye, camera(eye, mid)), map.rooms, body(to));
          if (lineOfSight(eye, mid, map.boxes)) {
            seen++;
            expect(shown, `${map.id} from ${eye} to ${mid}`).toBe(true);
          } else if (!shown) left++;
        }
    }
    expect(seen).toBeGreaterThan(300);
    // Most of what cannot be seen costs nothing.
    expect(left).toBeGreaterThan(seen);
  });

  it("is drawn where it is in no room, and left out two floors away", () => {
    const map = houseById("house-big-attic")!;
    const eye: Vec3 = [16.5, 6.1, 9.4];
    const view = new RoomSight(map.rooms, openings(map)).from(eye, camera(eye, [15, 6, 9]));
    expect(seesBox(view, map.rooms, body([200, 0, 200]))).toBe(true);
    expect(seesBox(view, map.rooms, body([5.6, 0, 12.9]))).toBe(false);
  });
});

describe("the shadow of a piece", () => {
  it("falls into the next room, not through the floor", () => {
    const rooms = houseNamed("all").rooms;
    // By the living room's far wall: the light goes towards the hall.
    expect([...shadowRooms({ min: [2, 0, 5.4], max: [3, 2, 5.8] }, [-0.35, -1, 0.45], rooms)].sort()).toEqual(["hall", "living"]);
    expect([...shadowRooms({ min: [2, 0, 2], max: [3, 1, 3] }, [-0.35, -1, 0.45], rooms)]).toEqual(["living"]);
  });
});

describe("a ghost on its way through a floor", () => {
  it("looks from the nearer face of it, never from inside", () => {
    // Between the living room and the bedroom over it, and under the gallery inside the tall stair hall.
    const upper = houseById("house-garden-upper")!;
    for (const at of [[3, 3], [13.5, 12.5]] as const) {
      let last = 0;
      for (let y = 2.3; y < 3.2; y += 0.01) {
        const eye = outOfFloor([at[0], y, at[1]], upper.boxes);
        expect(upper.boxes.some((b) => b.kind === "floor" && eye.every((v, i) => v > b.min[i]! - 0.04 && v < b.max[i]! + 0.04)), `${at} ${y}`).toBe(false);
        expect(eye[1]).toBeGreaterThanOrEqual(last);
        expect(Math.abs(eye[1] - y)).toBeLessThan(0.2);
        last = eye[1];
      }
    }
    expect(outOfFloor([3, 1.5, 3], upper.boxes)).toEqual([3, 1.5, 3]);
  });
});
