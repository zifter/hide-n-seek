import { describe, expect, it } from "vitest";
import { KITCHEN_INSTANCES, KITCHEN_PROPS } from "../../../src/shared/level/grandma-house";
import { KITCHEN_PILOT, KITCHEN_PILOT_LIMITS } from "../../../src/shared/level/kitchen-pilot";
import { compileLevel, zonesAt } from "../../../src/shared/level/compile";
import { physicsChecks, structuralChecks } from "../../../src/shared/level/validate";
import { BODY } from "../../../src/shared/constants";
import { standsAt } from "../../../src/shared/level/freespace";
import { runMove } from "../../../src/shared/level/walk";
import { TIER_IDS } from "../../../src/shared/level/types";

describe("kitchen level data (redesign-house-level 1.2)", () => {
  it("passes the structural checks: ids resolve, every node and spot in exactly one zone, symmetric neighbours", () => {
    expect(structuralChecks(KITCHEN_PILOT, KITCHEN_PILOT_LIMITS)).toEqual([]);
  });

  it("uses world-space positions inside the kitchen for nodes, spots, props and instances", () => {
    const inKitchen = (p: readonly number[]) => p[0]! >= -10 && p[0]! <= -1 && p[2]! >= -8 && p[2]! <= -1 && p[1]! >= 0 && p[1]! <= 3;
    for (const n of KITCHEN_PILOT.nav.nodes) expect(inKitchen(n.pos), n.id).toBe(true);
    for (const s of KITCHEN_PILOT.spots) expect(zonesAt(KITCHEN_PILOT, s.pos).map((z) => z.id)).toEqual(["kitchen"]);
    for (const i of KITCHEN_INSTANCES) {
      expect(inKitchen(i.transform.pos), i.id).toBe(true);
      // The transform is the bottom centre of the rect/y footprint.
      expect(i.transform.pos[0]).toBeCloseTo((i.rect[0] + i.rect[2]) / 2, 3);
      expect(i.transform.size[1]).toBeCloseTo(i.y[1] - i.y[0], 3);
    }
  });

  it("expands disguise props per instance with one artId and variant each, at least 0.5 m apart", () => {
    expect(KITCHEN_PROPS.length).toBe(11);
    for (const p of KITCHEN_PROPS) {
      expect(p.artId).toBe(`prop/${p.kind}`);
      expect(p.variant).toMatch(/^[a-c]$/);
    }
    for (let i = 0; i < KITCHEN_PROPS.length; i++) {
      for (let j = i + 1; j < KITCHEN_PROPS.length; j++) {
        const a = KITCHEN_PROPS[i]!.pos;
        const b = KITCHEN_PROPS[j]!.pos;
        expect(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])).toBeGreaterThanOrEqual(0.5 - 1e-9);
      }
    }
  });

  it("compiles every tier to the same kitchen (one core zone), with closed doors and the window wall solid", () => {
    const maps = TIER_IDS.map((t) => compileLevel(KITCHEN_PILOT, t));
    for (const m of maps) expect(m.boxes).toEqual(maps[0]!.boxes);
    const m = maps[0]!;
    expect(m.doors.map((d) => d.id).sort()).toEqual(["d-kitchen-hall", "d-kitchen-living", "d-kitchen-pantry"]);
    expect(m.doors.every((d) => d.closed)).toBe(true);
    expect(m.boxes.filter((b) => b.tag === "door")).toHaveLength(3);
    expect(m.props).toHaveLength(11);
    expect(m.cheeseSpots.map((s) => s.id).sort()).toEqual(["c-kitchen-counter", "c-kitchen-crate", "c-kitchen-onions", "c-kitchen-table"]);
    expect(m.mouseHoles.map((h) => h.id)).toEqual(["hole-kitchen-crack"]);
    expect(m.hiderSpawns.length).toBeGreaterThanOrEqual(9);
    expect(m.level).toEqual({ id: "kitchen-pilot", tier: "S" });
  });

  it("needs no crouching (remove-crouch): every move is walk, jump or drop, every hide fits the mouse at full height", () => {
    expect(new Set(KITCHEN_PILOT.nav.moves.map((m) => m.move))).toEqual(new Set(["walk", "jump", "drop"]));
    const map = compileLevel(KITCHEN_PILOT, "S");
    for (const s of KITCHEN_PILOT.spots.filter((x) => x.kind === "hide")) {
      expect(standsAt(map.boxes, BODY.hider, BODY.hider.height, s.pos[0], s.pos[2], s.pos[1]), s.id).toBe(true);
    }
    // Under the kitchen table (crouch move before remove-crouch): walked in and out standing.
    const nodes = new Map(KITCHEN_PILOT.nav.nodes.map((n) => [n.id, n.pos]));
    expect(runMove(map, "mouse", nodes.get("k_c")!, nodes.get("s:h-kitchen-1")!, { move: "walk" }).ok).toBe(true);
    expect(runMove(map, "mouse", nodes.get("s:h-kitchen-1")!, nodes.get("k_c")!, { move: "walk" }).ok).toBe(true);
    expect(physicsChecks(KITCHEN_PILOT, "S", map)).toEqual([]);
  });
});
