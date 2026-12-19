import { describe, expect, it } from "vitest";
import { compileLevel } from "../../../src/shared/level/compile";
import { KITCHEN_PILOT, KITCHEN_PILOT_LIMITS } from "../../../src/shared/level/kitchen-pilot";
import { levelRules, physicsChecks, structuralChecks, validateBotLevel, FULL_LEVEL_LIMITS, type Issue } from "../../../src/shared/level/validate";
import type { LevelDef } from "../../../src/shared/level/types";
import { baseLevel, block, OPEN_LIMITS } from "./fixtures";

const checks = (issues: Issue[]) => [...new Set(issues.map((i) => i.check))].sort();
const rules = (def: LevelDef, limits = OPEN_LIMITS) => levelRules(def, "S", compileLevel(def, "S"), limits).issues;
const physics = (def: LevelDef) => physicsChecks(def, "S", compileLevel(def, "S"));

describe("validator core (redesign-house-level 1.4, add-solo-bots 1.2)", () => {
  it("passes on the base fixture", () => {
    const def = baseLevel();
    expect(structuralChecks(def, OPEN_LIMITS)).toEqual([]);
    expect(physics(def)).toEqual([]);
    expect(rules(def)).toEqual([]);
  });

  it("fails a 0.22 m gap under a 0.25 m shelf (clearance rule)", () => {
    const def = baseLevel();
    def.instances.push(block("shelf", [1, 1, 3, 3], [0.22, 0.25], "raised"));
    expect(checks(rules(def))).toContain("clearance");
  });

  it("fails a 0.08 m lane behind a tall sack that the seeker cannot enter (catchability, exact free space)", () => {
    const def = baseLevel();
    // Wall face at x = 0.1; the mouse (0.32 m) needs 0.32 m, so its centre has an 0.08 m lane.
    def.instances.push(block("sack", [0.5, 0.1, 1.0, 4.5], [0, 1.4]));
    const issues = rules(def);
    expect(checks(issues)).toContain("catchability");
    expect(issues.find((i) => i.check === "catchability")!.message).toMatch(/\(0\.[23]\d, 0\.00, [0-3]\.\d\d\)/);
  });

  it("fails a hiding spot inside a solid block", () => {
    const def = baseLevel();
    def.instances.push(block("crate", [6.6, 3.6, 7.4, 4.4], [0, 0.6]));
    expect(physics(def).some((i) => i.check === "spots" && i.message.includes("h1"))).toBe(true);
  });

  it("fails a carry route shorter than 10 m", () => {
    const issues = rules(baseLevel(), FULL_LEVEL_LIMITS);
    expect(issues.some((i) => i.check === "carry" && /c1: carry route to the nearest hole is \d\.\d m/.test(i.message))).toBe(true);
  });

  it("fails a tall top that is reachable but not catchable (the icebox finding)", () => {
    const def = baseLevel();
    def.instances.push(block("radiator", [0.1, 2, 0.3, 3], [0.15, 0.7], "raised"));
    def.instances.push(block("icebox", [0.1, 3.4, 0.8, 4.2], [0, 1.7]));
    expect(checks(rules(def))).toContain("catchability");
  });

  it("fails a spot that needs a rise above 0.55 m (traversal budget)", () => {
    const def = baseLevel();
    def.instances.push(block("counter", [6.5, 3.5, 7.5, 4.5], [0, 0.9]));
    def.spots.find((s) => s.id === "h1")!.pos = [7, 0.9, 4];
    def.nav.nodes.find((n) => n.id === "n_h1")!.pos = [7, 0.9, 4];
    expect(checks(rules(def))).toContain("traversal");
  });

  describe("bot contract checks, one broken fixture per check (add-solo-bots D4)", () => {
    const broken: [string, (d: LevelDef) => void, string][] = [
      ["unknown tag", (d) => (d.spots[2]!.tags = ["shiny" as never]), "spots"],
      ["exposure out of range", (d) => (d.spots[2]!.exposure = 1.5), "spots"],
      ["capacity out of range", (d) => (d.spots[2]!.capacity = 4 as never), "spots"],
      ["missing quality", (d) => delete d.spots[2]!.quality, "spots"],
      ["cover names no instance", (d) => (d.spots[2]!.cover = ["nope"]), "spots"],
      ["spot node too far", (d) => (d.spots[3]!.pos = [4, 0, 6]), "spots"],
      ["node outside every zone", (d) => (d.nav.nodes[0]!.pos = [9, 0, 7]), "zones"],
      [
        "asymmetric neighbours",
        (d) => {
          d.zones.push({ ...d.zones[0]!, id: "annex", rect: [8, 0, 10, 8], bounds: [{ min: [8, 0, 0], max: [10, 3, 8] }], neighbours: [] });
          d.zones[0]!.neighbours = ["annex"];
        },
        "zones",
      ],
      ["neighbour that does not exist", (d) => (d.zones[0]!.neighbours = ["attic"]), "zones"],
      ["overlapping zone bounds", (d) => d.zones[0]!.bounds.push({ min: [1, 0, 1], max: [2, 1, 2] }), "zones"],
      ["props closer than 0.5 m", (d) => d.props.push({ id: "a", zone: "room", kind: "mug", artId: "prop/mug", variant: "a", pos: [3, 0, 3], yaw: 0 }, { id: "b", zone: "room", kind: "mug", artId: "prop/mug", variant: "b", pos: [3.3, 0, 3], yaw: 0 }), "props"],
      ["carrier move that jumps", (d) => (d.nav.moves[0]!.move = "jump"), "moves"],
      ["unknown node in a move", (d) => (d.nav.moves[0]!.to = "ghost"), "moves"],
      ["hide spot unreachable on the graph", (d) => (d.nav.moves = d.nav.moves.filter((m) => m.to !== "n_h1")), "graph"],
      ["cheese without a carrier route", (d) => d.nav.moves.forEach((m) => m.from === "n_c" && (m.carrierOk = false)), "graph"],
      ["duplicate ids", (d) => d.nav.nodes.push({ ...d.nav.nodes[0]! }), "ids"],
    ];
    for (const [name, mutate, check] of broken) {
      it(name, () => {
        const def = baseLevel();
        mutate(def);
        expect(checks(structuralChecks(def, OPEN_LIMITS))).toContain(check);
      });
    }

    it("node where the body does not stand", () => {
      const def = baseLevel();
      def.instances.push(block("pillar", [5.8, 6.8, 6.2, 7.2], [0, 2]));
      def.spots[0]!.pos = [6, 0, 6.4];
      expect(checks(physics(def))).toContain("nodes");
    });

    it("move that the physics cannot walk", () => {
      const def = baseLevel();
      def.instances.push(block("wall", [0.1, 4.9, 7.9, 5.1], [0, 2.8]));
      expect(checks(physics(def))).toContain("moves");
    });
  });

  it("the pilot kitchen passes the bot contract with physics in every tier", () => {
    const r = validateBotLevel(KITCHEN_PILOT, KITCHEN_PILOT_LIMITS);
    expect(r.issues).toEqual([]);
    expect(r.tiers.map((t) => t.tier)).toEqual(["S", "M", "L", "LG"]);
    for (const t of r.tiers) expect(t.moves.every((m) => m.seconds < 3)).toBe(true);
  });

  it("the pilot kitchen passes the level rules (catchability, clearance, traversal, carry routes)", () => {
    const r = levelRules(KITCHEN_PILOT, "S", compileLevel(KITCHEN_PILOT, "S"), KITCHEN_PILOT_LIMITS);
    expect(r.issues).toEqual([]);
    expect(Object.keys(r.metrics.carry).sort()).toEqual(["c-kitchen-counter", "c-kitchen-crate", "c-kitchen-onions", "c-kitchen-table"]);
  }, 60_000);
});
