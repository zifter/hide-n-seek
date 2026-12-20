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
const ROOMS = [...S_ROOMS, ...M_ROOMS];

describe("the house, tiers S and M (redesign-house-level 4.1, 4.2)", () => {
  it("passes the structural checks with the full-level limits", () => {
    expect(structuralChecks(def, FULL_LEVEL_LIMITS)).toEqual([]);
  });

  it("passes the physics checks in tiers S and M: every node stands, every move is walked by every allowed body, spots fit", () => {
    expect(physicsChecks(def, "S", compileLevel(def, "S"))).toEqual([]);
    expect(physicsChecks(def, "M", compileLevel(def, "M"))).toEqual([]);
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
    expect(def.spots.filter((s) => s.kind === "hide").length).toBe(49);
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

  it("compiles tier S without the upper floor, and tiers L and LG as tier M until their rooms are built", () => {
    const [s, m, l, lg] = TIER_IDS.map((t) => compileLevel(def, t));
    expect(s!.doors.filter((d) => d.closed).map((d) => d.id).sort()).toEqual(["d-back", "d-bulkhead", "d-front", "d-stair-door", "d-sunroom-garden"]);
    expect(s!.areas.some((a) => a.name === "landing")).toBe(false);
    expect(m!.doors.filter((d) => d.closed).map((d) => d.id).sort()).toEqual(["d-back", "d-bulkhead", "d-front", "d-landing-bathroom", "d-landing-sewing", "d-sewing-bedroom", "d-sunroom-garden", "h-attic-hatch"]);
    expect(l!.boxes).toEqual(m!.boxes);
    expect(lg!.boxes).toEqual(m!.boxes);
    expect(m!.cheeseSpots.length).toBe(6);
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
