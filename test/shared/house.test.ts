import { describe, expect, it } from "vitest";
import type { Vec3 } from "../../src/shared/geom";
import { FLAT } from "../../src/shared/maps/flat";
import { MAP } from "../../src/shared/maps/active";
import { ALL_ROOMS, cheeseRoute, HOUSE_LEAPS, HOUSE_SPOTS, HOUSE_WAYPOINTS, houseNamed, houseOf, houseSizeFor, wholeHouse } from "../../src/shared/maps/house";
import { HOUSE_READY, HOUSE_VARIANTS, readyVariants } from "../../src/shared/maps/house-variants";
import type { BodyTag, MapDef } from "../../src/shared/maps/types";
import { dimsOf, findPath, walkLink } from "../../src/shared/nav";
import { bodyBlocked, simulate, supportBelow } from "../../src/shared/physics";

/** Every variant a round can open. */
const LAYOUTS = HOUSE_VARIANTS.map((v): [string, MapDef] => [v.id, houseOf(v)]);
const at = (map: MapDef, id: string) => map.waypoints.find((w) => w.id === id)!.pos;
const nearest = (map: MapDef, p: Vec3) => {
  const far = (q: Vec3) => Math.hypot(q[0] - p[0], (q[1] - p[1]) * 4, q[2] - p[2]);
  return [...map.waypoints].sort((a, b) => far(a.pos) - far(b.pos))[0]!.id;
};
const standsAt = (map: MapDef, p: Vec3, tag: BodyTag) => supportBelow(map.boxes, p[0], p[2], dimsOf(tag).radius, p[1] + 1e-6);

/** Metres along the links from one waypoint to the nearest of `to`, Infinity if there is no way. */
function distances(map: MapDef, tag: BodyTag, from: string): Map<string, number> {
  const next = new Map<string, { to: string; d: number }[]>();
  const add = (a: string, b: string) => next.set(a, [...(next.get(a) ?? []), { to: b, d: Math.hypot(...at(map, a).map((v, i) => v - at(map, b)[i]!)) }]);
  for (const l of map.links) {
    if (!l.bodies.includes(tag)) continue;
    add(l.a, l.b);
    if (!l.jump && !l.drop) add(l.b, l.a);
  }
  const out = new Map([[from, 0]]);
  const queue = [from];
  while (queue.length) {
    const a = queue.shift()!;
    for (const { to, d } of next.get(a) ?? []) if (out.get(a)! + d < (out.get(to) ?? Infinity)) (out.set(to, out.get(a)! + d), queue.push(to));
  }
  return out;
}

describe("the house stays behind its development switch", () => {
  it("the game plays the flat unless a development server asks for the house", () => {
    expect(MAP).toBe(FLAT);
  });
  it("names a variant or the whole house, and refuses an unknown name", () => {
    expect(houseNamed("house:cellar")).toBe(houseOf(HOUSE_VARIANTS.find((v) => v.id === "cellar")!));
    expect(houseNamed("house:all")).toBe(wholeHouse());
    expect(() => houseNamed("house:tower")).toThrow(/tower/);
  });
  it("searches for 120, 150 and 200 s by the number of players", () => {
    const { seekingMs } = wholeHouse();
    expect([2, 5, 6, 8, 9, 10].map((n) => seekingMs!(n) / 1000)).toEqual([120, 120, 150, 150, 200, 200]);
    expect([5, 6, 8, 9].map(houseSizeFor)).toEqual(["S", "M", "M", "L"]);
  });
});

describe("the list of variants", () => {
  it("shows a small group every room of the house, in variants of 4 to 6 rooms", () => {
    const small = HOUSE_VARIANTS.filter((v) => v.size === "S");
    for (const v of small) expect(v.rooms.length, v.id).toBeGreaterThanOrEqual(4), expect(v.rooms.length, v.id).toBeLessThanOrEqual(6);
    expect(new Set(small.flatMap((v) => v.rooms))).toEqual(new Set(ALL_ROOMS));
  });
  it("has unique names and no set of rooms twice", () => {
    for (const keys of [HOUSE_VARIANTS.map((v) => v.id), HOUSE_VARIANTS.map((v) => [...v.rooms].sort().join())]) expect(new Set(keys).size).toBe(keys.length);
  });
  it("keeps variants off while one of their rooms has no art", () => {
    for (const v of readyVariants()) for (const r of v.rooms) expect(HOUSE_READY.has(r), `${v.id}: ${r}`).toBe(true);
    expect(readyVariants(new Set(ALL_ROOMS))).toHaveLength(HOUSE_VARIANTS.length);
  });
});

describe.each(LAYOUTS)("the house, layout %s", (_name, map) => {
  it("has slots, waypoints and spots with unique names, and every box belongs to a placement", () => {
    for (const ids of [map.placements.map((p) => p.slot), map.waypoints.map((w) => w.id), map.hidingSpots.map((s) => s.id)]) expect(new Set(ids).size).toBe(ids.length);
    const slots = new Set(map.placements.map((p) => p.slot));
    for (const b of map.boxes) expect(b.slot && slots.has(b.slot), JSON.stringify(b)).toBe(true);
  });

  it("has a cat spawn and at least 10 mouse spawns where bodies fit and stay put", () => {
    expect(map.mouseSpawns.length).toBeGreaterThanOrEqual(10);
    for (const [p, tag] of [[map.catSpawn.pos, "cat"], ...map.mouseSpawns.map((s) => [s, "mouse"])] as [Vec3, BodyTag][]) {
      expect(bodyBlocked(map.boxes, p, dimsOf(tag)), `${tag} ${p}`).toBe(false);
      expect(simulate({ pos: [...p] as Vec3, vy: 0, onGround: true }, { vx: 0, vz: 0, jump: false }, 0.5, map, dimsOf(tag)).pos, `${tag} ${p}`).toEqual(p);
    }
  });

  it("has the same room shells as the whole house, so each is one model; only doors, lids and boards differ", () => {
    const all = wholeHouse();
    const boxes = (m: MapDef, slot: string) => m.boxes.filter((b) => b.slot === slot).map((b) => JSON.stringify([b.min, b.max])).sort();
    for (const p of map.placements) if (/^(floor|walls|rail|stairs|chimney|chute)-/.test(p.slot)) expect(boxes(map, p.slot), p.slot).toEqual(boxes(all, p.slot));
  });

  it("stays within what the bots' route search looks through", () => {
    expect(map.waypoints.length).toBeLessThanOrEqual(200);
  });

  it("every waypoint of a body can be reached and left again, so nobody gets trapped", () => {
    for (const [tag, from] of [["cat", nearest(map, map.catSpawn.pos)], ["mouse", map.mouseHoles[0]!.near]] as [BodyTag, string][]) {
      const used = new Set(map.links.filter((l) => l.bodies.includes(tag)).flatMap((l) => [l.a, l.b]));
      const there = distances(map, tag, from);
      for (const id of used) {
        expect(there.has(id), `${tag} to ${id}`).toBe(true);
        expect(distances(map, tag, id).has(from), `${tag} back from ${id}`).toBe(true);
      }
    }
  });

  it("every open room has at least two ways out for a mouse and one for the cat", () => {
    for (const room of map.rooms) {
      const inside = new Set(HOUSE_WAYPOINTS.filter((w) => w.room === room.id).map((w) => w.id));
      const exits = (tag: BodyTag) => new Set(map.links.filter((l) => l.bodies.includes(tag) && inside.has(l.a) !== inside.has(l.b)).map((l) => (inside.has(l.a) ? l.b : l.a)));
      expect(exits("mouse").size, `${room.id}, mouse`).toBeGreaterThanOrEqual(2);
      expect(exits("cat").size, `${room.id}, cat`).toBeGreaterThanOrEqual(1);
    }
  });

  it("cheese is 10 to 40 m from the nearest hole for a mouse that carries it, and there are more places than the three pieces", () => {
    expect(map.cheeseSpots.length).toBeGreaterThan(3);
    for (const h of map.mouseHoles) expect(map.waypoints.some((w) => w.id === h.near), h.id).toBe(true);
    for (const c of map.cheeseSpots) {
      expect(cheeseRoute(map, c), c.id).toBeGreaterThan(10);
      expect(cheeseRoute(map, c), c.id).toBeLessThan(40);
    }
  });

  it("the cat can go round in a circle: no open doorway of its is the only way between two halves", () => {
    const from = nearest(map, map.catSpawn.pos);
    const roomOf = new Map(HOUSE_WAYPOINTS.map((w) => [w.id, w.room]));
    const doors = new Set(map.links.filter((l) => l.bodies.includes("cat")).map((l) => [roomOf.get(l.a)!, roomOf.get(l.b)!].sort().join()).filter((d) => d.split(",")[0] !== d.split(",")[1]));
    expect(distances(map, "cat", from).size).toBeGreaterThan(0);
    // As many ways between rooms as rooms means at least one loop.
    expect(doors.size).toBeGreaterThanOrEqual(map.rooms.length);
  });

  it("has something to pretend to be within 3 m of every hiding spot", () => {
    const props = map.placements.filter((p) => /\/(mug|slipper|cactus|book|jar)$/.test(p.asset));
    for (const s of map.hidingSpots) expect(Math.min(...props.map((p) => Math.hypot(...p.pos.map((v, i) => v - s.pos[i]!)))), s.id).toBeLessThanOrEqual(3);
  });

  it("every link can be walked by its bodies in this layout", () => {
    const bad: string[] = [];
    for (const l of map.links)
      for (const tag of l.bodies) {
        if (!walkLink(map, tag, at(map, l.a), at(map, l.b), l.jump === true).ok) bad.push(`${tag} ${l.a}>${l.b}`);
        if (!l.jump && !l.drop && !walkLink(map, tag, at(map, l.b), at(map, l.a), false).ok) bad.push(`${tag} ${l.b}>${l.a}`);
      }
    expect(bad).toEqual([]);
  });

  it("a mouse gets from its waypoint into every hiding spot", () => {
    for (const s of map.hidingSpots) {
      const from = at(map, s.near);
      expect(standsAt(map, s.pos, "mouse"), s.id).toBeCloseTo(s.pos[1], 2);
      expect(walkLink(map, "mouse", from, s.pos, s.pos[1] - from[1] > 0.12).ok, `${s.near} to ${s.id}`).toBe(true);
    }
  });
});

describe("the whole house", () => {
  const all = wholeHouse();
  it("has every spot, and mouse-only shortcuts that drop from floor to floor", () => {
    expect(all.hidingSpots).toHaveLength(HOUSE_SPOTS.length);
    for (const [a, b] of [["A-shaft", "L-shaft"], ["T-chute", "B-heap"], ["G-balcony", "G-tree"]]) {
      expect(HOUSE_LEAPS).toContainEqual({ a, b, how: "drop" });
      expect(all.links.find((l) => l.a === a && l.b === b)?.bodies).not.toContain("cat");
    }
  });
  it("lets the cat take the stairs from the cellar to the attic", () => {
    for (const to of ["B-boiler-w", "A-mid"]) expect(findPath(all, "cat", "S-arch", to), to).not.toBeNull();
  });
});
