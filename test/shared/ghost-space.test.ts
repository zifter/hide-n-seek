// Where ghosts fly (spec ghost-spectators): every open room, nothing of the closed ones, no way lost.
import { describe, expect, it } from "vitest";
import { BODY, MOVE } from "../../src/shared/constants";
import type { Vec3 } from "../../src/shared/geom";
import { nearestIn, shrink } from "../../src/shared/ghost-space";
import { houseNamed, wholeHouse } from "../../src/shared/maps/house";
import { HOUSE_VARIANTS } from "../../src/shared/maps/house-variants";
import { insideForGhost, stepGhost } from "../../src/shared/physics";

const houses = [...HOUSE_VARIANTS.map((v) => houseNamed(`house:${v.id}`)), wholeHouse()];
const random = (seed: number) => () => (seed = (seed * 48271) % 2147483647) / 2147483647;
const middle = (r: { min: Vec3; max: Vec3 }) => r.min.map((v, i) => (v + r.max[i]!) / 2) as Vec3;

/** Flies straight toward a place until it is there or no longer gets nearer. */
function fly(from: Vec3, to: Vec3, map: (typeof houses)[number]): Vec3 {
  let p = from;
  for (let i = 0; i < 2000; i++) {
    const d = to.map((v, k) => v - p[k]!) as Vec3;
    if (Math.hypot(...d) < 0.05) break;
    p = stepGhost(p, d.map((v) => v * 30) as Vec3, MOVE.dt, map);
  }
  return p;
}

describe("the flight space of a house", () => {
  it("keeps a ghost in the open rooms or in a wall or floor between two of them", () => {
    const rnd = random(11);
    for (const map of houses) {
      for (let n = 0; n < 300; n++) {
        const p = insideForGhost(map.bounds.min.map((v, i) => v + rnd() * (map.bounds.max[i]! - v)) as Vec3, map);
        const rooms = map.rooms.filter((r) => p.every((v, i) => v >= r.min[i]! - 1e-6 && v <= r.max[i]! + 1e-6));
        const floors = map.rooms.filter((r) => p.every((v, i) => v >= r.min[i]! - (i === 1 ? 0.3 : 1e-6) && v <= r.max[i]! + (i === 1 ? 0.3 : 1e-6)));
        expect(rooms.length || floors.length > 1, `${map.id} ${p}`).toBeTruthy();
        // It is a resting place: the server moves it no farther than the client did.
        expect(insideForGhost(p, map)).toEqual(p);
      }
    }
  });

  it("reaches every open room and hangs together", () => {
    for (const map of houses) {
      const space = map.ghostSpace!;
      for (const r of map.rooms) expect(space.some((b) => b.min.every((v, i) => v < r.max[i]! && b.max[i]! > r.min[i]!)), `${map.id} ${r.id}`).toBe(true);
      const reached = new Set([space[0]!]);
      for (const a of reached)
        for (const b of space) {
          const shared = a.min.map((v, i) => Math.min(a.max[i]!, b.max[i]!) - Math.max(v, b.min[i]!));
          // Through a whole face, not along an edge.
          if (shared.every((v) => v > -1e-6) && shared.filter((v) => v > 0.05).length >= 2) reached.add(b);
        }
      expect([map.id, reached.size]).toEqual([map.id, space.length]);
    }
  });

  it("lets a ghost through walls and floors between open rooms, and stops it before closed ones", () => {
    const map = houseNamed("house:big-cellar");
    const at = (id: string) => middle(map.rooms.find((r) => r.id === id)!);
    // Through the wall to the kitchen, and through the floor of the pantry to the boiler room.
    expect(fly(at("living"), at("kitchen"), map)[0]).toBeCloseTo(at("kitchen")[0], 1);
    expect(fly([16, 1.3, 3], [16, -1.6, 3], map)[1]).toBeCloseTo(-1.6, 1);
    // Up to the closed bedroom, and out behind the living room under the closed part of the house.
    expect(fly([3, 1.3, 3], [3, 4.3, 3], map)[1]).toBeCloseTo(2.6 - BODY.ghostRadius);
    expect(fly([3, 1.3, 3], [3, -1.5, 3], map)[1]).toBeCloseTo(BODY.ghostRadius);
  });

  it("is near enough to every place a mouse is caught at for the first move of its ghost", () => {
    // The server takes at most this much way at once.
    const most = MOVE.ghostSpeed * (MOVE.maxCreditMs / 1000) + MOVE.tolerance;
    for (const map of houses)
      for (const { id, pos } of [...map.waypoints, ...map.hidingSpots, ...map.mouseHoles]) {
        const start = insideForGhost([pos[0], pos[1] + 0.4, pos[2]], map);
        expect(Math.hypot(start[0] - pos[0], start[1] - pos[1], start[2] - pos[2]), `${map.id} ${id}`).toBeLessThan(most);
      }
  });

  it("moves a ghost along a wall it is pushed against, without a jump", () => {
    const rnd = random(5);
    for (const map of houses) {
      let p = insideForGhost(middle(map.bounds), map);
      for (let n = 0; n < 400; n++) {
        const v = [rnd() - 0.5, rnd() - 0.5, rnd() - 0.5].map((x) => x * 20) as Vec3;
        for (let k = 0; k < 5; k++) {
          const q = stepGhost(p, v, MOVE.dt, map);
          expect(Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2])).toBeLessThan(MOVE.ghostSpeed * MOVE.dt * 1.5);
          p = q;
        }
      }
    }
  });
});

describe("shrink", () => {
  it("keeps the way between two boxes that touch and the distance from all else", () => {
    const space = shrink([{ min: [0, 0, 0], max: [4, 3, 4] }, { min: [4, 0, 0], max: [8, 3, 2] }], 0.2);
    expect(nearestIn(space, [4, 1, 1])).toEqual([4, 1, 1]);
    expect(nearestIn(space, [6, 1, 3])[2]).toBeCloseTo(1.8);
    expect(nearestIn(space, [-1, 5, 1])).toEqual([0.2, 2.8, 1]);
    // The inner corner keeps its distance on both sides.
    expect(nearestIn(space, [3.9, 1, 1.9])).not.toEqual([3.9, 1, 1.9]);
  });
});
