// The full compiler (redesign-house-level 2.2): stairs and the holes between floors, floor slots,
// closed doors and gates at the full wall thickness, gates per tier, the attic roof, and the box
// budget, checked on the house (tier S built) and on small fixtures.
import { describe, expect, it } from "vitest";
import { BODY } from "../../../src/shared/constants";
import { compileLevel, openZones, roofBoxes, stairBoxes, subtractRect, WALL_HALF, zoneAt } from "../../../src/shared/level/compile";
import { freeSpace, standsAt } from "../../../src/shared/level/freespace";
import { GRANDMA_HOUSE } from "../../../src/shared/level/house";
import { runMove } from "../../../src/shared/level/walk";
import { segmentBlocked } from "../../../src/shared/los";
import type { Box, Vec3 } from "../../../src/shared/map";
import { TIER_IDS, type LevelDef, type OpeningDef } from "../../../src/shared/level/types";
import { baseLevel } from "./fixtures";

const house = compileLevel(GRANDMA_HOUSE, "S");
const covers = (boxes: readonly Box[], tag: Box["tag"], x: number, z: number, y: number) => boxes.some((b) => b.tag === tag && x > b.min[0] && x < b.max[0] && z > b.min[2] && z < b.max[2] && y >= b.min[1] - 1e-6 && y <= b.max[1] + 1e-6);

/** Two rooms side by side (x 0..8 core, x 8..12 garden) joined by a gated door, for gate tests. */
function gatedLevel(door: Partial<OpeningDef> = {}): LevelDef {
  const def = baseLevel();
  def.zones.push({ id: "yard", floor: "ground", tier: "garden", name: { en: "Yard", ru: "Двор" }, rect: [8, 0, 12, 8], bounds: [{ min: [8, 0, 0], max: [12, 3, 8] }], neighbours: ["room"], mood: "sun" });
  def.zones[0]!.neighbours = ["yard"];
  def.openings.push({ id: "d-yard", kind: "door", floor: "ground", wall: "x", at: 8, span: [3, 4], gate: "garden", ...door });
  return def;
}

describe("full compiler (redesign-house-level 2.2)", () => {
  it("subtracts holes from slabs and leaves the rest whole", () => {
    expect(subtractRect([0, 0, 4, 4], [5, 5, 6, 6])).toEqual([[0, 0, 4, 4]]);
    const pieces = subtractRect([0, 0, 4, 4], [1, 1, 2, 3]);
    const area = pieces.reduce((a, r) => a + (r[2] - r[0]) * (r[3] - r[1]), 0);
    expect(area).toBeCloseTo(16 - 2, 9);
  });

  it("builds stair steps of equal rise from the foot to the top", () => {
    const st = GRANDMA_HOUSE.stairs.find((s) => s.id === "st-cellar")!;
    const steps = stairBoxes(st);
    expect(steps).toHaveLength(13);
    expect(steps[0]!.max[1]).toBeCloseTo(-2.4, 4);
    expect(steps[12]!.max[1]).toBeCloseTo(0, 4);
    // Rising north: the top step is at the north end of the rect.
    expect(steps[12]!.min[2]).toBeCloseTo(0.6, 4);
    expect(steps[0]!.max[2]).toBeCloseTo(4.5, 4);
  });

  it("cuts the hall floor and the cellar ceiling over the open cellar stair, and the slot in the pantry floor", () => {
    // Over the stair (and the slot) there is no floor slab or ceiling slab; beside it there is.
    expect(covers(house.boxes, "floor", -2.9, 2.5, 0)).toBe(false);
    expect(covers(house.boxes, "ceiling", -2.9, 2.5, -0.2)).toBe(false);
    expect(covers(house.boxes, "floor", -4.5, 2.5, 0)).toBe(true);
    expect(covers(house.boxes, "ceiling", -4.5, 2.5, -0.2)).toBe(true);
    expect(covers(house.boxes, "floor", -9.64, 1.6, 0)).toBe(false);
    expect(covers(house.boxes, "ceiling", -9.64, 1.6, -0.2)).toBe(false);
    expect(covers(house.boxes, "stairs", -2.9, 2.5, -1.3)).toBe(true);
  });

  it("boxes in the main stair behind its closed upper gate while the landing is not built", () => {
    expect(covers(house.boxes, "stairs", -1.7, 3, 1.5)).toBe(true);
    const gate = house.doors.find((d) => d.id === "d-stair-door")!;
    expect(gate.closed).toBe(true);
    expect(covers(house.boxes, "door", -1.7, 5.15, 1)).toBe(true);
  });

  it("walks a mouse, a carrier and the seeker down and up the cellar stair", () => {
    for (const body of ["mouse", "seeker"] as const) {
      expect(runMove(house, body, [-2.9, 0, 0.45], [-2.9, -2.6, 5.1], { move: "walk" }).ok, `${body} down`).toBe(true);
      expect(runMove(house, body, [-2.9, -2.6, 5.1], [-2.9, 0, 0.45], { move: "walk" }).ok, `${body} up`).toBe(true);
    }
    expect(runMove(house, "mouse", [-9.5, 0, 0.1], [-9.64, -0.3, 1.2], { move: "walk", carrier: true }).ok).toBe(true);
    expect(runMove(house, "mouse", [-9.64, -0.3, 1.2], [-9.5, 0, 0.1], { move: "walk", carrier: true }).ok).toBe(true);
  });

  it("lets a mouse through every open door and mouse gap, and stops the seeker at the mouse gap", () => {
    // Openings between two rooms open in tier S (the bathroom pipe gap and the shed gap open later).
    const sZones = new Set(openZones(GRANDMA_HOUSE, "S").map((z) => z.id));
    const sideZones = (o: OpeningDef) => {
      const fy = GRANDMA_HOUSE.floors.find((f) => f.id === o.floor)!.y + 0.1;
      const m = (o.span![0] + o.span![1]) / 2;
      const pts: Vec3[] = o.wall === "x" ? [[o.at! - 0.3, fy, m], [o.at! + 0.3, fy, m]] : [[m, fy, o.at! - 0.3], [m, fy, o.at! + 0.3]];
      return pts.map((p) => zoneAt(GRANDMA_HOUSE, p)?.id);
    };
    const openOnLine = GRANDMA_HOUSE.openings.filter((o) => (o.kind === "door" || o.kind === "mouseGap" || o.kind === "arch") && o.wall && o.span && !o.gate && sideZones(o).every((z) => z && sZones.has(z)) && !house.doors.find((d) => d.id === o.id)?.closed);
    const fy = (o: OpeningDef) => GRANDMA_HOUSE.floors.find((f) => f.id === o.floor)!.y;
    const ends = (o: OpeningDef): [Vec3, Vec3] => {
      const m = (o.span![0] + o.span![1]) / 2;
      return o.wall === "x" ? [[o.at! - 0.45, fy(o), m], [o.at! + 0.45, fy(o), m]] : [[m, fy(o), o.at! - 0.45], [m, fy(o), o.at! + 0.45]];
    };
    const mouseGaps = openOnLine.filter((o) => o.kind === "mouseGap");
    expect(mouseGaps.map((o) => o.id)).toEqual(["g-kitchen-living-crack"]);
    for (const o of openOnLine) {
      const [a, b] = ends(o);
      expect(runMove(house, "mouse", a, b, { move: "walk" }).ok, `mouse through ${o.id}`).toBe(true);
      expect(runMove(house, "mouse", b, a, { move: "walk" }).ok, `mouse back through ${o.id}`).toBe(true);
      if (o.kind === "mouseGap") expect(runMove(house, "seeker", a, b, { move: "walk" }).ok, `seeker stopped at ${o.id}`).toBe(false);
    }
  });

  it("closes doors and gates at the full wall thickness: no line of sight and no standing room behind them", () => {
    for (const id of ["d-front", "d-back", "d-sunroom-garden", "d-bulkhead"]) expect(house.doors.find((d) => d.id === id)?.closed, id).toBe(true);
    const front = house.boxes.find((b) => b.tag === "door" && b.min[0] === -5.2 && b.max[0] === -4)!;
    expect(front.max[2] - front.min[2]).toBeCloseTo(2 * WALL_HALF, 9);
    // The net through the closed front door at chest height is blocked.
    expect(segmentBlocked([-4.6, 0.7, 5.5], [-4.6, 0.7, 6.8], house.grid ?? house.boxes)).toBe(true);
    // Nowhere just outside the closed front door can a mouse stand.
    for (const z of [6.05, 6.1, 6.15]) expect(standsAt(house.boxes, BODY.hider, BODY.hider.height, -4.6, z, 0), `z ${z}`).toBe(false);
    const fs = freeSpace(house, BODY.hider, BODY.hider.height);
    const outside = fs.cells.filter((c) => c.y > -0.01 && c.y < 0.01 && (c.z0 + c.z1) / 2 > 6.0 && (c.x0 + c.x1) / 2 > -10 && (c.x0 + c.x1) / 2 < 10);
    expect(outside).toEqual([]);
  });

  it("closes the outer corners of the house: no standing room at a corner outside the walls", () => {
    const fs = freeSpace(house, BODY.hider, BODY.hider.height);
    const inside = (x: number, z: number, y: number) => GRANDMA_HOUSE.zones.some((zz) => GRANDMA_HOUSE.floors.find((f) => f.id === zz.floor)!.y === y && x >= zz.rect[0] && x <= zz.rect[2] && z >= zz.rect[1] && z <= zz.rect[3]);
    const out = fs.cells.filter((c) => !inside((c.x0 + c.x1) / 2, (c.z0 + c.z1) / 2, Math.abs(c.y) < 1e-6 ? 0 : Math.abs(c.y + 2.6) < 1e-6 ? -2.6 : NaN) && (Math.abs(c.y) < 1e-6 || Math.abs(c.y + 2.6) < 1e-6));
    expect(out.map((c) => [((c.x0 + c.x1) / 2).toFixed(2), c.y, ((c.z0 + c.z1) / 2).toFixed(2)])).toEqual([]);
  });

  it("fills the ceiling up to the floor above: no cavity between floors and no open roof ledge (tier M)", () => {
    const m = compileLevel(GRANDMA_HOUSE, "M");
    const fs = freeSpace(m, BODY.hider, BODY.hider.height);
    // Between the ground ceiling (2.8 m) and the upper floor (3.0 m), and between the cellar ceiling
    // (-0.2 m) and the ground floor, nothing is free standing room.
    expect(fs.cells.filter((c) => (c.y > 2.81 && c.y < 2.99) || (c.y > -0.19 && c.y < -0.01 && !(c.x0 >= -9.91 && c.x1 <= -9.29))).map((c) => [c.x0, c.y, c.z0])).toEqual([]);
    expect(m.boxes.some((b) => b.tag === "ceiling" && b.min[1] === 2.8 && b.max[1] === 3)).toBe(true);
  });

  it("makes a gate solid only in the tiers that close it, on a zone wall and off the walls", () => {
    for (const def of [gatedLevel(), gatedLevel({ wall: "x", at: 6, kind: "gate" })]) {
      for (const t of TIER_IDS) {
        const m = compileLevel(def, t);
        const shut = def.tiers.find((x) => x.id === t)!.opens.includes("garden") === false;
        const panel = m.boxes.some((b) => b.tag === "door" && b.min[2] === 3 && b.max[2] === 4);
        expect(panel, `${t}`).toBe(shut);
        expect(m.doors.find((d) => d.id === "d-yard")!.closed, `${t}`).toBe(shut);
      }
    }
  });

  it("builds the attic roof as stepped bands that follow the pitch", () => {
    const def = baseLevel();
    def.floors = [{ id: "ground", y: 0, ceiling: 2.6, roof: { ridgeZ: 4, ridgeH: 2.6, eaveH: 0.3, eaveZ: [0, 8] } }];
    const bands = roofBoxes(def, "ground", [0, 0, 8, 8]);
    expect(bands.length).toBeGreaterThanOrEqual(80);
    const at = (z: number) => bands.find((b) => b.min[2] <= z && b.max[2] > z)!.min[1];
    expect(at(4)).toBeGreaterThan(2.5);
    expect(at(0.05)).toBeLessThan(0.35);
    expect(at(2)).toBeGreaterThan(at(1));
    const m = compileLevel(def, "S");
    expect(m.boxes.filter((b) => b.tag === "ceiling").length).toBe(bands.length);
  });

  it("stays within 1,500 boxes in every tier", () => {
    for (const t of TIER_IDS) expect(compileLevel(GRANDMA_HOUSE, t).boxes.length, t).toBeLessThanOrEqual(1500);
  });
});
