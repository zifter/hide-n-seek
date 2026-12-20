import { describe, expect, it } from "vitest";
import { compileLevel, zonesAt } from "../../../src/shared/level/compile";
import { EAST_PROPS, WEST_PROPS } from "../../../src/shared/level/grandma-house";
import { GRANDMA_HOUSE } from "../../../src/shared/level/house";
import { DEFAULT_LEVEL, LEVELS } from "../../../src/shared/level/levels";
import { runMove } from "../../../src/shared/level/walk";
import { TIER_IDS } from "../../../src/shared/level/types";
import { FULL_LEVEL_LIMITS, physicsChecks, structuralChecks } from "../../../src/shared/level/validate";

const def = GRANDMA_HOUSE;
const S_ROOMS = ["kitchen", "pantry", "mudroom", "hall", "living", "dining", "sunroom", "cellar-west", "cellar-east"];
const M_ROOMS = ["landing", "bedroom", "spare"];
const L_ROOMS = ["bathroom", "sewing", "attic"];
const LG_ROOMS = ["garden", "shed"];
const ROOMS = [...S_ROOMS, ...M_ROOMS, ...L_ROOMS, ...LG_ROOMS];

describe("the house, every tier (redesign-house-level 4.1-4.3)", () => {
  it("passes the structural checks with the full-level limits", () => {
    expect(structuralChecks(def, FULL_LEVEL_LIMITS)).toEqual([]);
  });

  it("passes the physics checks in tiers S and M: every node stands, every move is walked by every allowed body, spots fit", () => {
    expect(physicsChecks(def, "S", compileLevel(def, "S"))).toEqual([]);
    expect(physicsChecks(def, "M", compileLevel(def, "M"))).toEqual([]);
  });

  it("passes the physics checks in tiers L and LG", () => {
    expect(physicsChecks(def, "L", compileLevel(def, "L"))).toEqual([]);
    expect(physicsChecks(def, "LG", compileLevel(def, "LG"))).toEqual([]);
  });

  it("drops a mouse down the laundry chute onto the mudroom heap (tier L), one way", () => {
    const l = compileLevel(def, "L");
    const r = runMove(l, "mouse", [-9.49, 3, 4.75], [-9.49, 0.3, 5.3], { move: "drop" });
    expect(r.ok).toBe(true);
    expect(r.end[1]).toBeCloseTo(0.3, 2);
    expect(runMove(l, "mouse", [-9.49, 0.3, 5.3], [-9.49, 3, 4.75], { move: "jump" }).ok).toBe(false);
    expect(runMove(l, "seeker", [-9.49, 3, 4.75], [-9.49, 0.3, 5.3], { move: "walk" }).ok).toBe(false);
  });

  it("drops a mouse down the attic chimney chase into the bedroom (tier L)", () => {
    const l = compileLevel(def, "L");
    expect(runMove(l, "mouse", [3.62, 6, -6.75], [3.62, 3, -7.2], { move: "drop" }).ok).toBe(true);
  });

  it("walks both bodies up and down the attic stair in tier L and the bulkhead in tier LG; both are shut in tier M", () => {
    const l = compileLevel(def, "L");
    const lg = compileLevel(def, "LG");
    const m = compileLevel(def, "M");
    for (const body of ["mouse", "seeker"] as const) {
      expect(runMove(l, body, [-5.4, 3, 5.12], [-5.4, 6, -0.3], { move: "walk" }).ok, `${body} attic up`).toBe(true);
      expect(runMove(l, body, [-5.4, 6, -0.3], [-5.4, 3, 5.12], { move: "walk" }).ok, `${body} attic down`).toBe(true);
      expect(runMove(lg, body, [-8.4, -2.6, 5.55], [-8.4, 0, 10.3], { move: "walk" }).ok, `${body} bulkhead up`).toBe(true);
      expect(runMove(lg, body, [-8.4, 0, 10.3], [-8.4, -2.6, 5.55], { move: "walk" }).ok, `${body} bulkhead down`).toBe(true);
      expect(runMove(m, body, [-5.4, 3, 5.12], [-5.4, 6, -0.3], { move: "walk" }).ok, `${body} attic in M`).toBe(false);
    }
  });

  it("opens the main stair in tier M and keeps it boxed in behind its gate in tier S", () => {
    const m = compileLevel(def, "M");
    const s = compileLevel(def, "S");
    for (const body of ["mouse", "seeker"] as const) {
      expect(runMove(m, body, [-1.7, 0, 5.55], [-1.7, 3, 0.2], { move: "walk" }).ok, `${body} up`).toBe(true);
      expect(runMove(m, body, [-1.7, 3, 0.2], [-1.7, 0, 5.55], { move: "walk" }).ok, `${body} down`).toBe(true);
      expect(runMove(s, body, [-1.7, 0, 5.55], [-1.7, 3, 0.2], { move: "walk" }).ok, `${body} in S`).toBe(false);
    }
    expect(m.doors.find((d) => d.id === "d-stair-door")!.closed).toBe(false);
    expect(s.doors.find((d) => d.id === "d-stair-door")!.closed).toBe(true);
  });

  it("drops a mouse down the chimney chase from the bedroom to the living room, one way, and keeps the seeker out", () => {
    const m = compileLevel(def, "M");
    const r = runMove(m, "mouse", [3.62, 3, -6.05], [3.62, 0, -6.55], { move: "drop" });
    expect(r.ok).toBe(true);
    expect(runMove(m, "mouse", [3.62, 0, -6.55], [3.62, 3, -6.05], { move: "jump" }).ok).toBe(false);
    expect(runMove(m, "seeker", [3.62, 3, -6.05], [3.62, 0, -6.55], { move: "walk" }).ok).toBe(false);
  });

  it("has every tier S zone of the design, each with a landmark and at least 3 hide spots, and no crouch moves", () => {
    expect(def.zones.map((z) => z.id).sort()).toEqual([...ROOMS].sort());
    for (const z of ROOMS) {
      expect(def.instances.some((i) => i.zone === z && i.tags?.includes("landmark")), z).toBe(true);
      expect(def.spots.filter((s) => s.kind === "hide" && s.zone === z).length, z).toBeGreaterThanOrEqual(3);
    }
    expect(def.spots.filter((s) => s.kind === "hide" && S_ROOMS.includes(s.zone)).length).toBe(39);
    expect(def.spots.filter((s) => s.kind === "hide" && M_ROOMS.includes(s.zone)).length).toBe(10);
    expect(def.spots.filter((s) => s.kind === "hide").length).toBe(72);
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

  it("opens each wing only in its tier: the attic round (L) and the garden round (LG)", () => {
    const [s, m, l, lg] = TIER_IDS.map((t) => compileLevel(def, t));
    const zones = (x: typeof s) => [...new Set(x!.areas.map((a) => a.name))].sort();
    expect(zones(s)).toEqual([...S_ROOMS].sort());
    expect(zones(m)).toEqual([...S_ROOMS, ...M_ROOMS].sort());
    expect(zones(l)).toEqual([...S_ROOMS, ...M_ROOMS, ...L_ROOMS].sort());
    expect(zones(lg)).toEqual([...S_ROOMS, ...M_ROOMS, ...LG_ROOMS].sort());
    expect(s!.doors.filter((d) => d.closed).map((d) => d.id).sort()).toEqual(["d-back", "d-bulkhead", "d-front", "d-stair-door", "d-sunroom-garden"]);
    expect(m!.doors.filter((d) => d.closed).map((d) => d.id).sort()).toEqual(["d-back", "d-bulkhead", "d-front", "d-landing-bathroom", "d-landing-sewing", "d-sewing-bedroom", "d-sunroom-garden", "h-attic-hatch"]);
    expect(l!.doors.filter((d) => d.closed).map((d) => d.id).sort()).toEqual(["d-back", "d-bulkhead", "d-front", "d-sunroom-garden"]);
    expect(lg!.doors.filter((d) => d.closed).map((d) => d.id).sort()).toEqual(["d-landing-bathroom", "d-landing-sewing", "d-sewing-bedroom", "h-attic-hatch"]);
    expect([s, m, l, lg].map((x) => x!.cheeseSpots.length)).toEqual([5, 6, 7, 7]);
    for (const x of [s, m, l, lg]) expect(x!.boxes.length).toBeLessThanOrEqual(1500);
    expect(m!.level).toEqual({ id: "grandma-house", tier: "M" });
  });

  it("is the shipped, dressed default level (default-grandma-house)", () => {
    expect(LEVELS["grandma-house"]?.def).toBe(def);
    expect(LEVELS["grandma-house"]?.dressed).toBe(true);
    expect(DEFAULT_LEVEL).toBe("grandma-house");
    expect(LEVELS["ground-east"]).toBeUndefined();
  });
});

describe("no gray-box fallback (default-grandma-house)", () => {
  it("a room view without a level maps to the default house, never the MVP map", async () => {
    const { mapFor } = await import("../../../src/shared/level/levels");
    const { HOUSE } = await import("../../../src/shared/map");
    expect(mapFor(undefined)).not.toBe(HOUSE);
    expect(mapFor(undefined)).toBe(mapFor("grandma-house", "S"));
    expect(mapFor("no-such-level", "M")).toBe(mapFor("grandma-house", "M"));
  });
});
