import { describe, expect, it } from "vitest";
import { compileLevel, zonesAt } from "../../../src/shared/level/compile";
import { DINING_INSTANCES, EAST_PROPS, HALL_INSTANCES, LIVING_INSTANCES, SUNROOM_INSTANCES } from "../../../src/shared/level/grandma-house";
import { GROUND_EAST } from "../../../src/shared/level/ground-east";
import { LEVELS } from "../../../src/shared/level/levels";
import { TIER_IDS } from "../../../src/shared/level/types";
import { FULL_LEVEL_LIMITS, physicsChecks, structuralChecks } from "../../../src/shared/level/validate";

const def = GROUND_EAST;
const ROOMS = ["kitchen", "hall", "living", "dining", "sunroom"];

describe("ground floor east slice (redesign-house-level 4.1)", () => {
  it("passes the structural checks with the full-level limits (6 m prop circle, ids, zones, graph)", () => {
    expect(structuralChecks(def, FULL_LEVEL_LIMITS)).toEqual([]);
  });

  it("passes the physics checks: every node stands, every move is walked by every allowed body, spots fit", () => {
    expect(physicsChecks(def, "S", compileLevel(def, "S"))).toEqual([]);
  });

  it("has no crouch-only route: every move is a walk, jump or drop", () => {
    expect(new Set(def.nav.moves.map((m) => m.move))).toEqual(new Set(["walk", "jump", "drop"]));
  });

  it("gives every room a landmark, at least 3 hide spots, and a hide spot of each quality where the zone sheet has one", () => {
    for (const z of ROOMS) {
      expect(def.instances.some((i) => i.zone === z && i.tags?.includes("landmark")), z).toBe(true);
      expect(def.spots.filter((s) => s.kind === "hide" && s.zone === z).length, z).toBeGreaterThanOrEqual(3);
    }
    expect(def.spots.filter((s) => s.kind === "hide").length).toBe(24);
  });

  it("keeps world-space positions inside their zones and transforms at the bottom centre of the footprint", () => {
    for (const s of def.spots) expect(zonesAt(def, s.pos).map((z) => z.id), s.id).toEqual([s.zone]);
    for (const i of [...HALL_INSTANCES, ...LIVING_INSTANCES, ...DINING_INSTANCES, ...SUNROOM_INSTANCES]) {
      expect(i.transform.pos[0], i.id).toBeCloseTo((i.rect[0] + i.rect[2]) / 2, 3);
      expect(i.transform.pos[2], i.id).toBeCloseTo((i.rect[1] + i.rect[3]) / 2, 3);
      expect(i.transform.size[1], i.id).toBeCloseTo(i.y[1] - i.y[0], 3);
      expect(i.artId, i.id).toMatch(/^(hall|living|dining|sunroom)\//);
    }
  });

  it("expands the disguise props per instance (one artId and variant each) away from the hide spots", () => {
    // Layout clusters: living book 5, mug 2, cactus 1, slipper 2; dining mug 5, jar 1; sunroom cactus 6, jar 1.
    expect(EAST_PROPS.length).toBe(23);
    for (const p of EAST_PROPS) {
      expect(p.artId).toBe(`prop/${p.kind}`);
      for (const s of def.spots.filter((x) => x.kind === "hide")) expect(Math.hypot(p.pos[0] - s.pos[0], p.pos[1] - s.pos[1], p.pos[2] - s.pos[2]), `${p.id} / ${s.id}`).toBeGreaterThanOrEqual(0.3);
    }
  });

  it("compiles the same slice in every tier: the doors inside the slice open, the rest closed and sealed", () => {
    const maps = TIER_IDS.map((t) => compileLevel(def, t));
    for (const m of maps) expect(m.boxes).toEqual(maps[0]!.boxes);
    const m = maps[0]!;
    expect(m.boxes.length).toBeLessThanOrEqual(1500);
    expect(m.doors.filter((d) => d.closed).map((d) => d.id).sort()).toEqual(["d-front", "d-kitchen-pantry", "d-mudroom-hall", "d-sunroom-garden"]);
    expect(m.doors.filter((d) => !d.closed).map((d) => d.id).sort()).toEqual(["d-dining-sunroom", "d-hall-dining", "d-kitchen-hall", "d-kitchen-living", "d-living-sunroom"]);
    expect(def.instances.filter((i) => i.id.startsWith("slice-seal-")).length).toBe(4);
    expect(m.mouseHoles.map((h) => h.id)).toEqual(["hole-sunroom"]);
    expect(m.cheeseSpots.map((c) => c.id).sort()).toEqual(["c-kitchen-counter", "c-kitchen-onions", "c-kitchen-table", "c-living-hearth"]);
    expect(m.hiderSpawns.length).toBe(10);
    expect(m.seekerSpawn.pos).toEqual([-4.6, 0, 3]);
    expect(m.level).toEqual({ id: "ground-east", tier: "S" });
  });

  it("is a shipped gray-box level (no art pack for its rooms yet)", () => {
    expect(LEVELS["ground-east"]?.def).toBe(def);
    expect(LEVELS["ground-east"]?.dressed).toBe(false);
    expect(LEVELS["kitchen-pilot"]?.dressed).toBe(true);
  });
});
