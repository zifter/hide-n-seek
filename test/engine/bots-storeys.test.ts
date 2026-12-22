import { describe, expect, it } from "vitest";
import type { Vec3 } from "../../src/shared/geom";
import { FLAT } from "../../src/shared/maps/flat";
import type { HidingSpot, MapDef } from "../../src/shared/maps/types";
import type { Body } from "../../src/shared/physics";
import { apart, assignSpots, catViewPoint, rng, SeekerBrain } from "../../src/worker/bots/brain";
import type { Percept } from "../../src/worker/bots/types";

/** Two bare rooms, one right above the other, 2.88 m apart, joined by a link that stands for the stairs. */
const UP = 2.88;
const spot = (id: string, room: "living" | "bedroom", pos: Vec3, near: string): HidingSpot => ({ id, room, kind: "under", pos, near });
const HOUSE: MapDef = {
  ...FLAT,
  id: "two-storeys",
  bounds: { min: [0, 0, 0], max: [12, 6, 4] },
  boxes: [
    { min: [0, -0.2, 0], max: [12, 0, 4], kind: "floor" },
    { min: [0, UP - 0.2, 0], max: [12, UP, 4], kind: "floor" },
  ],
  placements: [],
  rooms: [
    { id: "living", min: [0, 0, 0], max: [12, 2.6, 4] },
    { id: "bedroom", min: [0, UP, 0], max: [12, 5.5, 4] },
  ],
  catSpawn: { pos: [2, 0, 2], yaw: 0 },
  waypoints: [
    { id: "low-w", pos: [2, 0, 2] }, { id: "low-e", pos: [10, 0, 2] },
    { id: "up-w", pos: [2.2, UP, 2] }, { id: "up-e", pos: [10, UP, 2] },
  ],
  links: [
    { a: "low-w", b: "low-e", bodies: ["cat", "mouse"] },
    { a: "low-e", b: "up-e", bodies: ["cat", "mouse"] },
    { a: "up-w", b: "up-e", bodies: ["cat", "mouse"] },
  ],
  hidingSpots: [spot("above", "bedroom", [2.1, UP, 2.4], "up-w"), spot("far", "living", [10, 0, 2.6], "low-e")],
};
const percept = (now: number, body: Body): Percept => ({ phase: "seeking", now, self: { pos: body.pos, yaw: 0, onGround: true }, seen: [], objects: [], mask: { on: false, ready: false }, miceLeft: 1, difficulty: "normal" });

describe("bots on a map with storeys (spec bot-players)", () => {
  it("the cat searches its own storey before a spot right above its head", () => {
    for (let seed = 1; seed <= 20; seed++) {
      const body: Body = { pos: [2, 0, 2], vy: 0, onGround: true };
      const cat = new SeekerBrain(HOUSE, rng(seed * 7919));
      cat.think(percept(1000, body), body);
      expect((cat as unknown as { goal: HidingSpot | null }).goal?.id, `seed ${seed}`).toBe("far");
    }
  });

  it("the cat looks at a spot from the spot's storey, however many places are right below it", () => {
    const below = Array.from({ length: 10 }, (_, i) => ({ id: `low-${i}`, pos: [1.6 + i * 0.1, 0, 2.4] as Vec3 }));
    const map: MapDef = { ...HOUSE, waypoints: [...HOUSE.waypoints, ...below], links: [...HOUSE.links, ...below.map((w) => ({ a: "low-w", b: w.id, bodies: ["cat" as const] }))] };
    expect(catViewPoint(map, [2, UP, 2.4])).toMatch(/^up-/);
  });

  it("a spot right above the cat's start counts as far from it", () => {
    const near = spot("near", "living", [2.4, 0, 2], "low-w");
    const map = { ...HOUSE, hidingSpots: [near, HOUSE.hidingSpots[0]!] };
    let first = 0;
    const random = rng(5);
    for (let i = 0; i < 400; i++) if (assignSpots(map, 1, "hard", random)[0]!.id === "above") first++;
    expect(first).toBeGreaterThan(300);
  });

  it("within the flat only the distance over the floor counts, even for a mouse jumping off the shelf", () => {
    const peak = Math.max(...FLAT.hidingSpots.map((s) => s.pos[1])) + 0.7;
    expect(apart([5, peak, 1], [2, 0, 5])).toBe(5);
    expect(apart([5, UP, 1], [2, 0, 5])).toBeGreaterThan(10);
  });

  it("the cat remembers the same share of the spots on a bigger map, and as many as before in the flat", () => {
    const kept = (map: MapDef) => {
      const cat = new SeekerBrain(map, rng(1)) as unknown as { remember(id: string, memory: number): void; checked: string[] };
      for (const s of map.hidingSpots) cat.remember(s.id, 6);
      return cat.checked.length;
    };
    const many = Array.from({ length: 22 }, (_, i) => spot(`s${i}`, "living", [i / 2, 0, 1], "low-w"));
    expect(FLAT.hidingSpots).toHaveLength(11);
    expect(kept(FLAT)).toBe(6);
    expect(kept({ ...HOUSE, hidingSpots: many })).toBe(12);
  });
});
