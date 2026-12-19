import { describe, expect, it } from "vitest";
import { LevelAdapter, tierForRound } from "../../../src/shared/level/adapter";
import { KITCHEN_PILOT } from "../../../src/shared/level/kitchen-pilot";
import type { LevelDef, ZoneTier } from "../../../src/shared/level/types";
import { tierGraph } from "../../../src/shared/level/validate";
import { baseLevel } from "./fixtures";

/** Base room (core) plus one zone of every other class, each behind a gated move. */
function tiered(): LevelDef {
  const d = baseLevel();
  const classes: ZoneTier[] = ["upper", "upper-west", "attic", "garden"];
  classes.forEach((tier, i) => {
    const x0 = 8 + i * 4;
    d.zones.push({ id: tier, floor: "ground", tier, name: { en: tier, ru: tier }, rect: [x0, 0, x0 + 4, 8], bounds: [{ min: [x0, 0, 0], max: [x0 + 4, 3, 8] }], neighbours: [], mood: "warm" });
    d.nav.nodes.push({ id: `n_${tier}`, pos: [x0 + 2, 0, 4], zone: tier });
    d.nav.moves.push({ from: "n_h1", to: `n_${tier}`, move: "walk", bodies: ["mouse", "seeker"], carrierOk: true, gate: tier });
  });
  return d;
}

describe("LevelAdapter (add-solo-bots 1.1)", () => {
  it("picks the tier: S 2-5, M 6-8, L and LG alternating for 9-10", () => {
    expect([2, 5].map((n) => tierForRound(n, 1))).toEqual(["S", "S"]);
    expect([6, 8].map((n) => tierForRound(n, 1))).toEqual(["M", "M"]);
    expect([1, 2, 3, 4].map((r) => tierForRound(10, r))).toEqual(["L", "LG", "L", "LG"]);
    expect(tierForRound(9, 7)).toBe("L");
  });

  const expectOpen: Record<string, ZoneTier[]> = { S: [], M: ["upper"], L: ["upper", "upper-west", "attic"], LG: ["upper", "garden"] };
  for (const tier of ["S", "M", "L", "LG"] as const) {
    it(`tier ${tier}: closed zones and gated moves are absent`, () => {
      const a = new LevelAdapter(tiered(), tier);
      expect([...a.zones.keys()].sort()).toEqual(["room", ...expectOpen[tier]!].sort());
      const gated = a.movesFrom("n_h1", "mouse").filter((m) => m.gate).map((m) => m.gate);
      expect(gated.sort()).toEqual([...expectOpen[tier]!].sort());
      expect(tierGraph(tiered(), tier).moves.filter((m) => m.gate).map((m) => m.gate).sort()).toEqual([...expectOpen[tier]!].sort());
      for (const z of ["upper", "upper-west", "attic", "garden"]) expect(a.nodes.has(`n_${z}`)).toBe(expectOpen[tier]!.includes(z as ZoneTier));
    });
  }

  it("reads the pilot kitchen: nodes with zones, directed moves, spots with tags, exposure, capacity, quality, cover and node", () => {
    const a = new LevelAdapter(KITCHEN_PILOT, "S");
    expect(a.nodes.get("k_w")).toEqual({ id: "k_w", pos: [-8.5, 0, -5.5], zone: "kitchen" });
    expect(a.movesFrom("k_c", "mouse").map((m) => `${m.move}:${m.to}`)).toContain("jump:k_counter");
    expect(a.movesFrom("k_c", "seeker").map((m) => m.to)).not.toContain("k_counter");
    expect(a.movesFrom("k_counter", "mouse", true).every((m) => m.carrierOk && m.move !== "jump")).toBe(true);
    const hides = a.spotsOf("hide");
    expect(hides).toHaveLength(6);
    for (const h of hides) {
      expect(h.node).toBe(`s:${h.id}`);
      expect(h.quality).toBeDefined();
      expect(h.capacity).toBeGreaterThanOrEqual(1);
      expect(h.cover!.length).toBeGreaterThan(0);
    }
    expect(a.zoneOf([-5, 0, -5])!.mood).toBe("warm-morning");
    expect(a.nearestNode([-8.4, 0, -5.6], "seeker")!.id).toBe("k_w");
  });
});
