import { nearestSource, propSources } from "../../src/shared/disguise";
import { describe, expect, it } from "vitest";
import { PROP_KINDS, BODY, MOVE } from "../../src/shared/constants";
import type { Vec3 } from "../../src/shared/geom";
import { lineOfSight } from "../../src/shared/los";
import { FLAT } from "../../src/shared/maps/flat";
import { bodyBlocked, simulate, supportBelow, type Body } from "../../src/shared/physics";
import { dimsOf, findPath, nearestWaypoint, walkLink } from "../../src/shared/nav";

const map = FLAT;
const standsOnFloor = (p: Vec3, r: number) => supportBelow(map.boxes, p[0], p[2], r, p[1] + 1e-6) === p[1];

describe("the flat: data", () => {
  it("has a living room, a kitchen and a hall of about 14 x 10 m", () => {
    expect(map.rooms.map((r) => r.id).sort()).toEqual(["hall", "kitchen", "living"]);
    expect(map.bounds.max[0] - map.bounds.min[0]).toBe(14);
    expect(map.bounds.max[2] - map.bounds.min[2]).toBe(10);
  });

  it("has one cat spawn and 10 distinct mouse spawns", () => {
    expect(map.mouseSpawns).toHaveLength(10);
    expect(new Set(map.mouseSpawns.map((s) => s.pos.join())).size).toBe(10);
  });

  it("every spawn stands on a floor and fits its body", () => {
    for (const { pos: p } of map.mouseSpawns) {
      expect(standsOnFloor(p, BODY.mouse.radius), `mouse spawn ${p}`).toBe(true);
      expect(bodyBlocked(map.boxes, p, BODY.mouse), `mouse spawn ${p}`).toBe(false);
    }
    const c = map.catSpawn.pos;
    expect(standsOnFloor(c, BODY.cat.radius)).toBe(true);
    expect(bodyBlocked(map.boxes, c, BODY.cat)).toBe(false);
  });

  it("every placement's origin is the bottom of its boxes (the floor and the wall shelf at floor level, as the kit has them)", () => {
    for (const p of map.placements) {
      if (p.slot === "floor" || p.slot === "shelf") {
        expect(p.pos[1], p.slot).toBe(0);
        continue;
      }
      const ys = map.boxes.filter((b) => b.slot === p.slot).map((b) => b.min[1]);
      if (ys.length) expect(Math.min(...ys), p.slot).toBeCloseTo(p.pos[1], 6);
    }
  });

  it("every box belongs to a placement, and slots are unique", () => {
    const slots = new Set(map.placements.map((p) => p.slot));
    expect(slots.size).toBe(map.placements.length);
    for (const b of map.boxes) expect(b.slot && slots.has(b.slot), JSON.stringify(b)).toBe(true);
  });

  it("every link names known waypoints, and every waypoint fits the bodies that use it", () => {
    const ids = new Set(map.waypoints.map((w) => w.id));
    expect(ids.size).toBe(map.waypoints.length);
    for (const l of map.links) {
      expect(ids.has(l.a), l.a).toBe(true);
      expect(ids.has(l.b), l.b).toBe(true);
      for (const tag of l.bodies) for (const id of [l.a, l.b]) {
        const w = map.waypoints.find((x) => x.id === id)!;
        expect(bodyBlocked(map.boxes, w.pos, dimsOf(tag)), `${id} for ${tag}`).toBe(false);
      }
    }
  });

  it("has at least 4 cheese spots and 2 mouse holes, each spot at least 6 m from both holes", () => {
    expect(map.cheeseSpots.length).toBeGreaterThanOrEqual(4);
    expect(map.mouseHoles).toHaveLength(2);
    for (const c of map.cheeseSpots)
      for (const h of map.mouseHoles) expect(Math.hypot(c.pos[0] - h.pos[0], c.pos[1] - h.pos[1], c.pos[2] - h.pos[2]), `${c.id} to ${h.id}`).toBeGreaterThanOrEqual(6);
  });

  it("walls stop sight between rooms away from the doorways", () => {
    expect(lineOfSight([2, 0.5, 3], [2, 0.5, 8], map.boxes)).toBe(false);
    expect(lineOfSight([3.5, 0.5, 4], [3.5, 0.5, 8], map.boxes)).toBe(true);
  });
});

describe("the flat: waypoints (spec bot-players, waypoints are tested)", () => {
  for (const l of map.links)
    for (const tag of l.bodies) {
      const a = map.waypoints.find((w) => w.id === l.a)!.pos;
      const b = map.waypoints.find((w) => w.id === l.b)!.pos;
      it(`${tag} walks ${l.a} → ${l.b}${l.jump ? " (jump)" : ""}`, () => {
        expect(walkLink(map, tag, a, b, !!l.jump).ok).toBe(true);
      });
      if (!l.jump && !l.drop)
        it(`${tag} walks ${l.b} → ${l.a}`, () => {
          expect(walkLink(map, tag, b, a, false).ok).toBe(true);
        });
    }

  const wp = (id: string) => map.waypoints.find((w) => w.id === id)?.pos;

  for (const s of [...map.hidingSpots, ...map.cheeseSpots, ...map.mouseHoles])
    it(`a mouse walks from ${s.near} to ${s.id}`, () => {
      const from = wp(s.near);
      expect(from, s.near).toBeDefined();
      expect(Math.hypot(from![0] - s.pos[0], from![2] - s.pos[2]), "approach within 1.5 m").toBeLessThanOrEqual(1.5);
      expect(walkLink(map, "mouse", from!, s.pos, false).ok).toBe(true);
    });

  for (const c of map.cheeseSpots)
    it(`a carrier gets from the ${c.id} cheese spot to a mouse hole without jumping`, () => {
      expect(walkLink(map, "carrier", c.pos, wp(c.near)!, false).ok).toBe(true);
      const routes = map.mouseHoles.map((h) => findPath(map, "carrier", c.near, h.near));
      expect(routes.some((r) => r !== null)).toBe(true);
    });

  it("the cat can reach every floor waypoint it uses from its spawn", () => {
    const start = nearestWaypoint(map, map.catSpawn.pos, "cat")!;
    const catIds = new Set(map.links.filter((l) => l.bodies.includes("cat")).flatMap((l) => [l.a, l.b]));
    for (const id of catIds) expect(findPath(map, "cat", start.id, id), id).not.toBeNull();
  });

  it("a mouse can reach every waypoint from every spawn's nearest waypoint", () => {
    for (const { pos: p } of map.mouseSpawns) {
      const start = nearestWaypoint(map, p, "mouse")!;
      for (const w of map.waypoints) expect(findPath(map, "mouse", start.id, w.id), `${start.id} → ${w.id}`).not.toBeNull();
    }
  });
});

describe("the flat: climbing (spec game-map)", () => {
  it("a mouse jumps from the floor onto a chair and from the chair onto the table", () => {
    const w = (id: string) => map.waypoints.find((x) => x.id === id)!.pos;
    const up1 = walkLink(map, "mouse", w("K-chair-front"), w("K-chair"), true);
    expect(up1.body.pos[1]).toBeCloseTo(0.46, 5);
    const up2 = walkLink(map, "mouse", up1.body.pos, w("K-table"), true);
    expect(up2.ok).toBe(true);
    expect(up2.body.pos[1]).toBeCloseTo(0.77, 5);
  });

  it("a mouse fits under the coffee table and the cat does not", () => {
    const under: Vec3 = [3.2, 0, 1.9];
    expect(bodyBlocked(map.boxes, under, BODY.mouse)).toBe(false);
    expect(bodyBlocked(map.boxes, under, BODY.cat)).toBe(true);
  });

  it("a mouse standing still on a spawn stays put", () => {
    const b: Body = { pos: [...map.mouseSpawns[0]!.pos] as Vec3, vy: 0, onGround: true };
    expect(simulate(b, { vx: 0, vz: 0, jump: false }, 1, map, BODY.mouse).pos).toEqual(b.pos);
    expect(MOVE.dt).toBeGreaterThan(0);
  });
});

describe("objects for the disguise (spec hider-disguise, game-map)", () => {
  it("every hiding spot has something to become within reach", () => {
    for (const s of FLAT.hidingSpots) expect(nearestSource(FLAT, s.pos), s.id).not.toBeNull();
  });
  it("at least four real ones of each kind, so that one more does not stand out", () => {
    const count = new Map<string, number>();
    for (const s of propSources(FLAT).values()) count.set(s.kind, (count.get(s.kind) ?? 0) + 1);
    for (const k of PROP_KINDS) expect(count.get(k) ?? 0, k).toBeGreaterThanOrEqual(4);
  });
});
