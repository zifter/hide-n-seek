import { describe, expect, it } from "vitest";
import { compileLevel, zonesAt } from "../../../src/shared/level/compile";
import { EAST_PROPS, WEST_PROPS } from "../../../src/shared/level/grandma-house";
import { GRANDMA_HOUSE } from "../../../src/shared/level/house";
import { LEVELS } from "../../../src/shared/level/levels";
import { TIER_IDS } from "../../../src/shared/level/types";
import { FULL_LEVEL_LIMITS, physicsChecks, structuralChecks } from "../../../src/shared/level/validate";

const def = GRANDMA_HOUSE;
const ROOMS = ["kitchen", "pantry", "mudroom", "hall", "living", "dining", "sunroom", "cellar-west", "cellar-east"];

describe("the house, tier S (redesign-house-level 4.1)", () => {
  it("passes the structural checks with the full-level limits", () => {
    expect(structuralChecks(def, FULL_LEVEL_LIMITS)).toEqual([]);
  });

  it("passes the physics checks: every node stands, every move is walked by every allowed body, spots fit", () => {
    expect(physicsChecks(def, "S", compileLevel(def, "S"))).toEqual([]);
  });

  it("has every tier S zone of the design, each with a landmark and at least 3 hide spots, and no crouch moves", () => {
    expect(def.zones.map((z) => z.id).sort()).toEqual([...ROOMS].sort());
    for (const z of ROOMS) {
      expect(def.instances.some((i) => i.zone === z && i.tags?.includes("landmark")), z).toBe(true);
      expect(def.spots.filter((s) => s.kind === "hide" && s.zone === z).length, z).toBeGreaterThanOrEqual(3);
    }
    expect(def.spots.filter((s) => s.kind === "hide").length).toBe(39);
    expect(new Set(def.nav.moves.map((m) => m.move))).toEqual(new Set(["walk", "jump", "drop"]));
  });

  it("matches the tier S counts of the design: 5 cheese spots, 2 holes on different floors, 12 hider spawns", () => {
    const m = compileLevel(def, "S");
    expect(m.cheeseSpots.map((c) => c.id).sort()).toEqual(["c-cellar-coal", "c-kitchen-counter", "c-kitchen-table", "c-living-hearth", "c-pantry-sacks"]);
    expect(m.mouseHoles.map((h) => h.id).sort()).toEqual(["hole-cellar", "hole-sunroom"]);
    expect(new Set(m.mouseHoles.map((h) => h.pos[1])).size).toBe(2);
    expect(m.hiderSpawns.length).toBe(12);
    expect(m.seekerSpawn.pos).toEqual([-4.6, 0, 3]);
  });

  it("puts every spot in exactly one zone (the cellar ends below the ground floor)", () => {
    for (const s of def.spots) expect(zonesAt(def, s.pos).map((z) => z.id), s.id).toEqual([s.zone]);
    for (const n of def.nav.nodes) expect(zonesAt(def, n.pos).length, n.id).toBe(1);
  });

  it("expands the disguise props per instance and keeps them away from the hide spots", () => {
    for (const p of [...EAST_PROPS, ...WEST_PROPS]) {
      expect(p.artId).toBe(`prop/${p.kind}`);
      for (const s of def.spots.filter((x) => x.kind === "hide")) expect(Math.hypot(p.pos[0] - s.pos[0], p.pos[1] - s.pos[1], p.pos[2] - s.pos[2]), `${p.id} / ${s.id}`).toBeGreaterThanOrEqual(0.3);
    }
  });

  it("compiles the same house in every tier until the upper floor and the garden are built", () => {
    const maps = TIER_IDS.map((t) => compileLevel(def, t));
    for (const m of maps) expect(m.boxes).toEqual(maps[0]!.boxes);
    expect(maps[0]!.doors.filter((d) => d.closed).map((d) => d.id).sort()).toEqual(["d-back", "d-bulkhead", "d-front", "d-stair-door", "d-sunroom-garden"]);
    expect(maps[0]!.level).toEqual({ id: "grandma-house", tier: "S" });
  });

  it("is a shipped gray-box level", () => {
    expect(LEVELS["grandma-house"]?.def).toBe(def);
    expect(LEVELS["grandma-house"]?.dressed).toBe(false);
    expect(LEVELS["ground-east"]).toBeUndefined();
  });
});
