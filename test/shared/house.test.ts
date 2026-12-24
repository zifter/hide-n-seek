import { describe, expect, it } from "vitest";
import { NET } from "../../src/shared/constants";
import { yawTo, type Vec3 } from "../../src/shared/geom";
import { lineOfSight } from "../../src/shared/los";
import { FLAT } from "../../src/shared/maps/flat";
import { choose, MAPS } from "../../src/shared/maps/active";
import { ALL_ROOMS, cheeseRoute, HOUSE_LEAPS, HOUSE_SPOTS, HOUSE_WAYPOINTS, houseById, houseNamed, houseOf, wholeHouse } from "../../src/shared/maps/house";
import { HOUSE_READY, HOUSE_VARIANTS, houseId, houseSizeFor, nextHouse, readyVariants } from "../../src/shared/maps/house-variants";
import type { BodyTag, MapDef } from "../../src/shared/maps/types";
import { clearWalk, dimsOf, findPath, reachableWaypoint, speedOf, walkLink } from "../../src/shared/nav";
import { aimAt, swingCatches } from "../../src/shared/net-check";
import { bodyBlocked, simulate, supportBelow } from "../../src/shared/physics";
import { catViewPoint } from "../../src/worker/bots/brain";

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

describe("the switch between the house and the flat", () => {
  const small = HOUSE_VARIANTS.filter((v) => v.size === "S").map(houseId);
  // Both ways are tested whatever LIVE says, so that the switch back needs no change here.
  it("the house: another variant every round, and only the living room before", () => {
    const { maps, first } = choose("house");
    const played = [1, 2, 3].map((round) => maps.next(4, round, 7));
    expect(new Set(played).size).toBe(3);
    for (const id of played) expect(small).toContain(id), expect(maps.byId(id)!.id).toBe(id);
    expect(first.rooms.map((r) => r.id)).toEqual(["living"]);
  });
  it("one word brings the flat back, and rooms that are open keep their map", () => {
    const { maps, first } = choose("flat");
    expect(first).toBe(FLAT);
    for (const players of [2, 6, 10]) expect(maps.byId(maps.next(players, 3, 7))).toBe(FLAT);
    for (const m of [maps, MAPS]) for (const id of ["flat", ...HOUSE_VARIANTS.map(houseId)]) expect(m.byId(id)?.id).toBe(id);
    expect(maps.byId("house-tower")).toBeNull();
  });
  it("a development server plays one map if it is told to", () => {
    expect(choose("house", "house:cellar").maps.next(9, 5, 1)).toBe("house-cellar");
    expect(choose("house", "flat").first).toBe(FLAT);
    expect(small).toContain(choose("flat", "house:turns").maps.next(4, 1, 1));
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
  it("shows a small group every room of the house, in variants of 3 to 6 rooms", () => {
    const small = HOUSE_VARIANTS.filter((v) => v.size === "S");
    for (const v of small) expect(v.rooms.length, v.id).toBeGreaterThanOrEqual(3), expect(v.rooms.length, v.id).toBeLessThanOrEqual(6);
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

describe("the choice of the variant for a round", () => {
  const play = (players: number, rounds: number, seed: number) => Array.from({ length: rounds }, (_, i) => nextHouse(players, i, seed, ALL_ROOMS)!);
  const sizes = [["S", 4], ["M", 7], ["L", 10]] as const;
  it("plays every variant of the size once before any comes again, and never one twice in a row", () => {
    for (const [size, players] of sizes) {
      const ids = HOUSE_VARIANTS.filter((v) => v.size === size).map(houseId).sort();
      for (let seed = 0; seed < 200; seed++) {
        const played = play(players, ids.length * 6, seed);
        for (let t = 0; t < 6; t++) expect(played.slice(t * ids.length, (t + 1) * ids.length).sort(), `${size}, seed ${seed}, turn ${t}`).toEqual(ids);
        expect(play(players, ids.length * 6, seed).findIndex((id, i, all) => id === all[i - 1]), `${size}, seed ${seed}`).toBe(-1);
      }
    }
  });
  it("starts with different variants in different rooms, about equally often", () => {
    const first = new Map<string, number>();
    for (let seed = 0; seed < 1000; seed++) first.set(nextHouse(4, 0, seed, ALL_ROOMS)!, (first.get(nextHouse(4, 0, seed, ALL_ROOMS)!) ?? 0) + 1);
    const n = HOUSE_VARIANTS.filter((v) => v.size === "S").length;
    expect(first.size).toBe(n);
    for (const [id, k] of first) expect(k, id).toBeGreaterThan(500 / n);
  });
  it("gives an id that houseById knows, and null while no variant of the size has all its art", () => {
    for (const v of HOUSE_VARIANTS) expect(houseById(houseId(v))).toBe(houseOf(v));
    expect(houseOf(HOUSE_VARIANTS[0]!).id).toBe(houseId(HOUSE_VARIANTS[0]!));
    expect(houseById("house-tower")).toBeNull();
    for (const odd of [-1, 0.5, NaN]) expect(nextHouse(4, odd, 1, ALL_ROOMS)).toBe(nextHouse(4, 0, 1, ALL_ROOMS));
    expect(nextHouse(4, 0, 1, ["living", "hall"])).toBeNull();
  });
});

describe("pieces between two rounds", () => {
  it("a piece keeps its slot, asset and place in every variant, and says which open rooms it belongs to", () => {
    const seen = new Map<string, string>();
    const slotAt = new Map<string, string>();
    for (const [name, map] of LAYOUTS)
      for (const p of map.placements) {
        const what = JSON.stringify([p.asset, p.pos, p.yaw, p.rooms]);
        expect(seen.get(p.slot) ?? what, `${name}: ${p.slot}`).toBe(what);
        seen.set(p.slot, what);
        // And the other way round: the same piece never goes by two names.
        if (p.class !== "roomkit") expect(slotAt.get(what) ?? p.slot, `${name}: ${what}`).toBe(p.slot);
        slotAt.set(what, p.slot);
        expect(p.rooms!.some((r) => map.rooms.some((x) => x.id === r)), `${name}: ${p.slot} in ${p.rooms}`).toBe(true);
      }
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
    for (const [p, tag] of [[map.catSpawn.pos, "cat"], ...map.mouseSpawns.map((s) => [s.pos, "mouse"])] as [Vec3, BodyTag][]) {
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
      // A jump or a drop leads only from a to b: the laundry chute is a way into the boiler room, not out of it.
      const ways = (tag: BodyTag) => map.links.filter((l) => l.bodies.includes(tag)).flatMap((l) => (l.jump || l.drop ? [[l.a, l.b]] : [[l.a, l.b], [l.b, l.a]]) as [string, string][]);
      const exits = (tag: BodyTag) => new Set(ways(tag).filter(([a, b]) => inside.has(a) && !inside.has(b)).map(([, b]) => b));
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

  it("no walk scrapes along something, also from beside the waypoint", () => {
    const bad: string[] = [];
    for (const l of map.links.filter((x) => !x.jump && !x.drop))
      for (const tag of l.bodies)
        for (const [a, b] of [[l.a, l.b], [l.b, l.a]] as const) {
          const [from, to] = [at(map, a), at(map, b)];
          const most = (Math.hypot(from[0] - to[0], from[2] - to[2]) / speedOf(tag)) * 1.35 + 0.1;
          for (const [x, z] of [[0, 0], [0.1, 0], [-0.1, 0], [0, 0.1], [0, -0.1]] as const) {
            const p: Vec3 = [from[0] + x, from[1], from[2] + z];
            if ((x || z) && bodyBlocked(map.boxes, p, dimsOf(tag))) continue;
            const r = walkLink(map, tag, p, to, false);
            if (!r.ok || r.seconds > most) bad.push(`${tag} ${a}>${b} from ${x},${z}: ${r.seconds.toFixed(1)} s`);
          }
        }
    expect(bad).toEqual([]);
  }, 30_000);

  it("a cat gets from every place it can stand on to the waypoint its next way begins with", () => {
    const grid = 0.25;
    const dims = dimsOf("cat");
    const used = new Set(map.links.filter((l) => l.bodies.includes("cat")).flatMap((l) => [l.a, l.b]));
    const floors = map.boxes.filter((b) => b.kind === "floor");
    const seen = new Set<string>();
    const open: Vec3[] = [];
    const visit = (p: Vec3) => {
      const key = p.map((v) => v.toFixed(2)).join();
      if (seen.has(key)) return;
      seen.add(key);
      const onFloor = Math.abs(p[1]) < 0.02 || floors.some((b) => Math.abs(b.max[1] - p[1]) < 0.02 && [0, 2].every((i) => b.min[i]! <= p[i]! && b.max[i]! >= p[i]!));
      if (onFloor && [0, 2].every((i) => p[i]! > map.bounds.min[i]! && p[i]! < map.bounds.max[i]!) && !bodyBlocked(map.boxes, p, dims)) open.push(p);
    };
    for (const w of map.waypoints) if (used.has(w.id)) visit([Math.round(w.pos[0] / grid) * grid, w.pos[1], Math.round(w.pos[2] / grid) * grid]);
    const bad: string[] = [];
    let places = 0;
    for (let p = open.pop(); p; p = open.pop()) {
      places++;
      const w = reachableWaypoint(map, p, "cat")!;
      if (!clearWalk(map, "cat", p, w.pos) && !walkLink(map, "cat", p, w.pos, false).ok) bad.push(`${p} > ${w.id}`);
      for (const [x, z] of [[grid, 0], [-grid, 0], [0, grid], [0, -grid]] as const) visit([p[0] + x, p[1], p[2] + z]);
    }
    expect(places).toBeGreaterThan(1000);
    expect(bad).toEqual([]);
  });

  it("a bot cat finds a mouse in every hiding spot from where it looks, and the net reaches it from a place where a cat can stand", () => {
    const steps = Array.from({ length: 35 }, (_, k) => (k - 17) * 0.1);
    for (const s of map.hidingSpots) {
      if (s.id === "on-shelf") continue; // out of the net's reach until the mouse jumps, as in the flat
      const from = at(map, catViewPoint(map, s.pos)!);
      const sees = [0.06, 0.18, 0.3].some((h) => lineOfSight([from[0], from[1] + 0.88, from[2]], [s.pos[0], s.pos[1] + h, s.pos[2]], map.boxes));
      const near = map.boxes.filter((b) => b.max[0] > s.pos[0] - 2.2 && b.min[0] < s.pos[0] + 2.2 && b.max[2] > s.pos[2] - 2.2 && b.min[2] < s.pos[2] + 2.2);
      const caught = steps.some((x) => steps.some((z) => {
        const p: Vec3 = [s.pos[0] + x, from[1], s.pos[2] + z];
        return Math.hypot(x, z) < NET.reach + 0.1 && !bodyBlocked(near, p, dimsOf("cat")) && swingCatches(p, aimAt(p, s.pos, near), s.pos, near);
      }));
      expect.soft([s.id, sees, caught], `from ${catViewPoint(map, s.pos)}`).toEqual([s.id, true, true]);
    }
  });

  it("shows no gap in the outer walls beside the stair wells", () => {
    const open = new Set<string>();
    const { min, max } = map.bounds;
    for (const storey of [0, 2.88, 5.76]) for (const y of [storey - 0.21, storey - 0.07]) {
      const solid = map.boxes.filter((b) => b.min[1] < y && b.max[1] > y);
      for (let x = min[0] + 0.13; x < max[0]; x += 0.25) for (let z = min[2] + 0.13; z < max[2]; z += 0.25) {
        if (solid.some((b) => b.min[0] <= x && b.max[0] >= x && b.min[2] <= z && b.max[2] >= z)) continue; // in a slab or a wall
        // Only where one looks through from an open room below into an open one above.
        if (![y - 0.4, y + 0.4].every((h) => map.rooms.some((r) => r.min[0] <= x && r.max[0] >= x && r.min[1] <= h && r.max[1] >= h && r.min[2] <= z && r.max[2] >= z))) continue;
        if (!lineOfSight([x, y - 0.4, z], [x, y + 0.4, z], map.boxes)) continue;
        for (const [dx, dz] of [[30, 0], [-30, 0], [0, 30], [0, -30]] as const) if (lineOfSight([x, y, z], [x + dx, y, z + dz], solid)) open.add(`y ${y.toFixed(2)} x ${Math.floor(x)} z ${Math.floor(z)} to ${dx ? "x" : "z"}${dx + dz > 0 ? "+" : "-"}`);
      }
    }
    expect([...open]).toEqual([]);
  });

  it("gives the cat a free view at its start", () => {
    const { pos: [x, y, z], yaw } = map.catSpawn;
    expect(swingCatches([x, y, z], { yaw }, [x + Math.sin(yaw), y, z + Math.cos(yaw)], map.boxes)).toBe(true);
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
  it("a mouse half behind the end of a wall is caught by the side that shows under the hoop", () => {
    expect(swingCatches([12.48, 2.88, 1.94], { yaw: 1.5705, pitch: -0.8816 }, [13.24, 2.88, 1.89], all.boxes)).toBe(true);
  });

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
