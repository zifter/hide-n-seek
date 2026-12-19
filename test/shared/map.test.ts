import { describe, expect, it } from "vitest";
import { BODY, CHEESE, PROP_KINDS } from "../../src/shared/constants";
import { areaAt, HOUSE, inBounds, interactiveObjects, type Vec3 } from "../../src/shared/map";
import { bodyBlocked } from "../../src/shared/physics";
import { holeAt } from "../../src/shared/cheese";
import { settle, walkRoute } from "./walk";

const d3 = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

describe("gray-box house map", () => {
  it("has the listed areas", () => {
    expect(HOUSE.areas.map((a) => a.name).sort()).toEqual(["attic", "garden", "hall", "kitchen", "living", "pantry"]);
  });

  it("spawns are in bounds, free, distinct and on a floor", () => {
    expect(HOUSE.hiderSpawns.length).toBeGreaterThanOrEqual(10);
    const all = [HOUSE.seekerSpawn.pos, ...HOUSE.hiderSpawns];
    expect(new Set(all.map((p) => p.join(","))).size).toBe(all.length);
    expect(bodyBlocked(HOUSE.boxes, HOUSE.seekerSpawn.pos, BODY.seeker.radius, BODY.seeker.height)).toBe(false);
    for (const p of HOUSE.hiderSpawns) {
      expect(inBounds(HOUSE, p)).toBe(true);
      expect(bodyBlocked(HOUSE.boxes, p, BODY.hider.radius, BODY.hider.height), `spawn ${p}`).toBe(false);
      const s = settle(HOUSE, BODY.hider, p);
      expect(s.onGround).toBe(true);
      expect(Math.abs(s.pos[1] - p[1])).toBeLessThan(0.01);
    }
  });

  it("has at least 4 of each disguise prop, 4+ doors and 4+ lamps", () => {
    for (const k of PROP_KINDS) expect(HOUSE.props.filter((p) => p.kind === k).length).toBeGreaterThanOrEqual(4);
    expect(HOUSE.doors.length).toBeGreaterThanOrEqual(4);
    expect(HOUSE.lamps.length).toBeGreaterThanOrEqual(4);
    const ids = interactiveObjects(HOUSE).map((o) => o.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("disguise props stand 0.5 m from other decor and 6 m from the seeker spawn", () => {
    const decor = interactiveObjects(HOUSE);
    for (const p of HOUSE.props) {
      expect(d3(p.pos, HOUSE.seekerSpawn.pos), p.id).toBeGreaterThanOrEqual(6);
      for (const o of decor) if (o.id !== p.id) expect(d3(p.pos, o.pos), `${p.id}-${o.id}`).toBeGreaterThanOrEqual(0.5);
    }
  });

  it("has 8 cheese spots per area and 2 mouse holes, every hole 8 m from every spot", () => {
    expect(HOUSE.cheeseSpots).toHaveLength(CHEESE.spots);
    const count = (a: string) => HOUSE.cheeseSpots.filter((s) => s.area === a).length;
    expect([count("kitchen"), count("pantry"), count("living"), count("attic"), count("garden")]).toEqual([3, 2, 1, 1, 1]);
    expect(HOUSE.mouseHoles.map((h) => h.area).sort()).toEqual(["attic", "living"]);
    for (const s of [...HOUSE.cheeseSpots, ...HOUSE.mouseHoles]) {
      const a = areaAt(HOUSE, s.pos);
      expect(s.area === "garden" ? a === "garden" : a === s.area, s.id).toBe(true);
    }
    for (const s of HOUSE.cheeseSpots) for (const h of HOUSE.mouseHoles) expect(d3(s.pos, h.pos), `${s.id}-${h.id}`).toBeGreaterThanOrEqual(CHEESE.minHoleDistance);
  });

  // Carrier routes: from every cheese spot to a hole by walking only (no jump), at carry speed.
  const toLiving: [number, number][] = [
    [8.7, 2],
    [9.55, 3],
    [9.55, 4.5],
  ];
  const routes: Record<string, [number, number][]> = {
    "c-kitchen-1": [[-2, -7.5], [0.3, -5.4], [1.7, -5.4], [7, -2], ...toLiving],
    "c-kitchen-2": [[0.3, -5.4], [1.7, -5.4], [7, -2], ...toLiving],
    "c-kitchen-3": [[-7.5, -7.5], [-2, -7.5], [0.3, -5.4], [1.7, -5.4], [7, -2], ...toLiving],
    "c-pantry-1": [[-6, 5], [-4, 5], [0.3, 2.6], [1.7, 2.6], [7, 2.6], [9.55, 3], [9.55, 4.5]],
    "c-pantry-2": [[-6, 5], [-4, 5], [0.3, 2.6], [1.7, 2.6], [7, 2.6], [9.55, 3], [9.55, 4.5]],
    "c-living-1": [[7, -2], ...toLiving],
    "c-attic-1": [[-7, 5], [-2, 5], [8, -8.5], [9.6, -9]],
    "c-garden-1": [[-6, 8], [5.6, 7.5], [5.6, 5], [9.55, 4.5]],
  };
  for (const spot of HOUSE.cheeseSpots) {
    it(`carrier route without jumping from ${spot.id} reaches a mouse hole`, () => {
      const r = walkRoute(HOUSE, spot.pos, routes[spot.id]!, { speed: 2.25 });
      expect(r.ok, `stuck at ${r.stuckAt}`).toBe(true);
      expect(holeAt(HOUSE, r.state.pos)).not.toBeNull();
    });
  }

  it("the stairs lead from the hall to the attic", () => {
    const r = walkRoute(HOUSE, [-3.9, 0, -1.6], [[-3.9, 3.8], [-3.9, 5]]);
    expect(r.ok).toBe(true);
    expect(r.state.pos[1]).toBeCloseTo(3, 2);
    expect(areaAt(HOUSE, r.state.pos)).toBe("attic");
  });
});
