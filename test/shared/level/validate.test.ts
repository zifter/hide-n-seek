import { describe, expect, it } from "vitest";
import { BODY } from "../../../src/shared/constants";
import { compileLevel } from "../../../src/shared/level/compile";
import { freeSpace } from "../../../src/shared/level/freespace";
import { KITCHEN_PILOT, KITCHEN_PILOT_LIMITS } from "../../../src/shared/level/kitchen-pilot";
import { levelRules, physicsChecks, structuralChecks, validateBotLevel, FULL_LEVEL_LIMITS, type Issue } from "../../../src/shared/level/validate";
import type { LevelDef } from "../../../src/shared/level/types";
import { baseLevel, block, OPEN_LIMITS } from "./fixtures";
import { adjacency, carrierAdjacency, MIN_CARRIER_WALK, type FreeSpace } from "../../../src/shared/level/freespace";
import { segmentBlocked } from "../../../src/shared/los";
import type { Vec3 } from "../../../src/shared/map";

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

  it("fails a deep 0.40 m gap under a shelf (clearance rule: a mouse walks in, the net may not reach)", () => {
    const def = baseLevel();
    def.instances.push(block("shelf", [1, 1, 3, 3], [0.4, 0.43], "raised"));
    expect(checks(rules(def))).toContain("clearance");
  });

  it("a 0.22 m gap (crouch-only before remove-crouch) is closed to the mouse: no free space, no clearance issue", () => {
    const def = baseLevel();
    def.instances.push(block("shelf", [1, 1, 3, 3], [0.22, 0.25], "raised"));
    const map = compileLevel(def, "S");
    expect(checks(levelRules(def, "S", map, OPEN_LIMITS).issues)).not.toContain("clearance");
    const under = freeSpace(map, BODY.hider, BODY.hider.height).cells.filter((c) => c.y < 0.1 && c.x1 > 1.2 && c.x0 < 2.8 && c.z1 > 1.2 && c.z0 < 2.8);
    expect(under).toEqual([]);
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
    expect(issues.some((i) => i.check === "carry" && /c1: carry route from the pickup at .* to the nearest hole is \d\.\d m/.test(i.message))).toBe(true);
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

  it("checks every pickup on its own: a pickup in a pen a carrier cannot leave fails even though others pass", () => {
    const def = baseLevel();
    // Cheese on the edge of a 0.45 m block; a pen of 0.35 m fences west of it: a mouse jumps in and
    // can pick up over the edge, but a carrier (no jumps) can never step out.
    def.instances.push(block("block", [4.6, 5.6, 5.4, 6.4], [0, 0.45]));
    def.instances.push(block("fence-w", [3.8, 5.6, 3.85, 6.4], [0, 0.35]), block("fence-n", [3.8, 5.55, 4.6, 5.6], [0, 0.35]), block("fence-s", [3.8, 6.4, 4.6, 6.45], [0, 0.35]));
    const c = def.spots.find((x) => x.id === "c1")!;
    c.pos = [4.62, 0.45, 6];
    def.nav.nodes.find((n) => n.id === "n_c")!.pos = [4.62, 0.45, 6];
    const issues = rules(def).filter((i) => i.check === "carry");
    expect(issues.some((i) => /c1: a carrier picking up at \(4\.\d+, 0\.00, 6\.\d+\) cannot reach any hole/.test(i.message))).toBe(true);
    expect(issues.some((i) => /c1: \d+ cells a carrier can reach .* strand it/.test(i.message))).toBe(true);
  });

  it("checks every pickup and every drop against every hole: floor pickups that cannot reach an upper hole fail", () => {
    const def = baseLevel();
    // Cheese at the edge of a 0.45 m ledge; a second hole on the ledge. Ledge pickups reach both
    // holes (the floor one by dropping); floor pickups cannot step 0.45 m up to the ledge hole.
    def.instances.push(block("ledge", [2, 2, 4, 4], [0, 0.45]));
    const c = def.spots.find((x) => x.id === "c1")!;
    c.pos = [2.05, 0.45, 3];
    def.nav.nodes.find((n) => n.id === "n_c")!.pos = [2.05, 0.45, 3];
    def.spots.push({ id: "hole2", kind: "hole", zone: "room", pos: [3.6, 0.45, 3.6], node: "n_hole2" });
    def.nav.nodes.push({ id: "n_hole2", pos: [3.6, 0.45, 3.6], zone: "room" });
    const issues = rules(def).filter((i) => i.check === "carry");
    expect(issues.some((i) => /c1: a carrier picking up at \([01]\.\d+, 0\.00, \d\.\d+\) cannot reach hole2/.test(i.message))).toBe(true);
    expect(issues.some((i) => /c1: \d+ cells a carrier can reach from a pickup cannot reach hole2/.test(i.message))).toBe(true);
    expect(issues.some((i) => /cannot reach hole\b(?!2)/.test(i.message))).toBe(false);
  });

  it("does not bridge a gap without physics: a carrier cannot drop across 0.6 m onto a higher hole platform", () => {
    const def = baseLevel();
    // Cheese on platform A (0.6 m); the hole on platform C (0.4 m, too high to step onto) 0.6 m away.
    def.instances.push(block("A", [2, 2, 3, 3], [0, 0.6]), block("C", [3.6, 2, 5, 3], [0, 0.4]));
    const c = def.spots.find((x) => x.id === "c1")!;
    c.pos = [2.5, 0.6, 2.5];
    def.nav.nodes.find((n) => n.id === "n_c")!.pos = [2.5, 0.6, 2.5];
    const hole = def.spots.find((x) => x.id === "hole")!;
    hole.pos = [4.5, 0.4, 2.5];
    def.nav.nodes.find((n) => n.id === "n_hole")!.pos = [4.5, 0.4, 2.5];
    expect(rules(def).some((i) => i.check === "carry" && /c1: no carrier route to hole/.test(i.message))).toBe(true);
  });

  it("does not let the generous reach pass through a slab or a wall (the boiler-top finding)", () => {
    const fs: FreeSpace = {
      dims: { radius: 0.16, height: 0.36 },
      cells: [
        { id: 0, y: 0, x0: 0, z0: 0, x1: 1, z1: 1, samples: [[0.5, 0, 0.5]] },
        { id: 1, y: -0.8, x0: 0, z0: 0, x1: 1, z1: 1, samples: [[0.5, -0.8, 0.5]] },
      ],
    };
    const slab = { tag: "floor" as const, min: [-1, -0.05, -1] as Vec3, max: [2, 0, 2] as Vec3 };
    const test = (a: Vec3, b: Vec3) => segmentBlocked(a, b, [slab]);
    expect(adjacency(fs, 0.8).out[0]!.some((e) => e.to === 1)).toBe(true);
    expect(adjacency(fs, 0.8, test).out[0]!.some((e) => e.to === 1)).toBe(false);
  });

  it("does not let the generous reach slip through the seam where two boxes meet (the closed-door finding)", () => {
    // A wall made of two boxes meeting at x = 1 (a closed door panel and the wall beside it), and a
    // drop from a 0.6 m top on one side to the floor on the other: the line between the nearest
    // points runs exactly in the seam plane.
    const fs: FreeSpace = {
      dims: { radius: 0.16, height: 0.36 },
      cells: [
        { id: 0, y: 0.6, x0: 0.9, z0: 0, x1: 1.1, z1: 0.8, samples: [[1, 0.6, 0.4]] },
        { id: 1, y: 0, x0: 0.9, z0: 1.2, x1: 1.1, z1: 2, samples: [[1, 0, 1.6]] },
      ],
    };
    const wall = [
      { tag: "door" as const, min: [0, 0, 0.9] as Vec3, max: [1, 2, 1.1] as Vec3 },
      { tag: "wall" as const, min: [1, 0, 0.9] as Vec3, max: [2, 2, 1.1] as Vec3 },
    ];
    expect(adjacency(fs, 0.8, (p, q) => segmentBlocked(p, q, wall)).out[0]!.some((e) => e.to === 1)).toBe(false);
  });

  it("walks a carrier step between close cells (the hearth finding: a 0.1 m platform is no trap)", () => {
    // Two neighbouring cells as on the living-room hearth edge: the top of a 0.1 m slab and the
    // floor beside it, centres 8 cm apart. The scripted walk arrives within 0.2 m / 0.15 m, so a
    // walk aimed at the floor cell's centre ended where it started and the step was lost.
    const dims = { radius: 0.16, height: 0.36 };
    const fs: FreeSpace = {
      dims,
      cells: [
        { id: 0, y: 0.1, x0: 1.64, z0: 0, x1: 1.76, z1: 0.1, samples: [[1.7, 0.1, 0.05]] },
        { id: 1, y: 0, x0: 1.6, z0: 0, x1: 1.64, z1: 0.1, samples: [[1.62, 0, 0.05]] },
      ],
    };
    const walks: [Vec3, Vec3][] = [];
    const adj = carrierAdjacency({ boxes: [], bounds: { min: [0, -1, 0], max: [4, 3, 4] } }, fs, (from, to) => {
      walks.push([from, to]);
      return { end: [1.62, 0, 0.05], length: Math.hypot(to[0] - from[0], to[2] - from[2]) };
    });
    expect(MIN_CARRIER_WALK).toBe(0.3);
    expect(walks.length).toBe(2);
    for (const [from, to] of walks) expect(Math.hypot(to[0] - from[0], to[2] - from[2])).toBeCloseTo(0.3, 6);
    expect(adj.out[0]!.some((e) => e.to === 1)).toBe(true);
  });

  it("reports a miss that only shows at a corner 1 mm behind an occlusion edge (exact samples, no rounding)", () => {
    const def = baseLevel();
    const H = 2.8;
    // The seeker is held in a 1 mm lane (x 3.9985-3.9995) aligned with post A's west edge (x 4.0)
    // and looks north through a 0.1 m slit between posts B and A. Behind the posts a 3 mm mouse
    // lane (x 3.9985-4.0015) is split at x = 4.0: the corners 0.75 mm west of the edge are seen
    // through the slit, the corners 0.75 mm east of it are hidden by post A. Rounded to 5 mm the
    // two merge and only the visible one would be tested.
    def.instances.push(
      block("postA", [4.0, 1.85, 4.6, 2.6], [0, H]),
      block("postB", [3.3, 1.85, 3.9, 2.6], [0, H]),
      block("seekW", [3.2, 2.6, 3.7485, 7.9], [0, H]),
      block("seekE", [4.2495, 2.6, 4.8, 7.9], [0, H]),
      block("mouseW", [3.5, 1.24, 3.8385, 1.85], [0, H]),
      block("mouseE", [4.1615, 1.24, 4.5, 1.85], [0, H]),
      block("mouseN", [3.5, 1.0, 4.5, 1.24], [0, H]),
    );
    def.spots.find((x) => x.kind === "seekerSpawn")!.pos = [3.999, 0, 3.0];
    def.spots.find((x) => x.kind === "hiderSpawn")!.pos = [3.99925, 0, 1.5];
    const issue = rules(def).find((i) => i.check === "catchability");
    expect(issue).toBeDefined();
    expect(issue!.message).toMatch(/mouse 3/);
    expect(issue!.message).toMatch(/mouse at \(4\.00, 0\.00, 1\.\d\d\)/);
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
      ["lamp closer than 0.5 m to a prop", (d) => (d.props.push({ id: "a", zone: "room", kind: "jar", artId: "prop/jar", variant: "a", pos: [3, 0.75, 3], yaw: 0 }), d.lamps.push({ id: "l", zone: "room", pos: [3.2, 0.9, 3], artId: "lamp/x" })), "lamps"],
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

    it("prop placement: overhanging its support or clipping a box (review of PR #18)", () => {
      const mug = (id: string, pos: Vec3, yaw = 0) => ({ id, zone: "room", kind: "mug" as const, artId: "prop/mug", variant: "a", pos, yaw });
      const def = baseLevel();
      def.instances.push(block("stand", [1, 1, 1.6, 1.6], [0, 0.5]));
      def.props.push(mug("on", [1.3, 0.5, 1.3]), mug("floor", [3, 0, 3], 0.7));
      expect(physics(def)).toEqual([]);
      def.props.push(mug("over", [1.3, 0.5, 1.57]), mug("clip", [0.97, 0, 2.2]), mug("float", [3, 0.2, 4]));
      def.instances.push(block("side", [1, 2, 1.2, 2.4], [0, 0.6]));
      const msgs = physics(def).filter((i) => i.check === "props").map((i) => i.message);
      expect(msgs.some((m) => m.startsWith("prop over:") && m.includes("overhangs"))).toBe(true);
      expect(msgs.some((m) => m.startsWith("prop clip:") && m.includes("clips"))).toBe(true);
      expect(msgs.some((m) => m.startsWith("prop float:") && m.includes("overhangs"))).toBe(true);
      expect(msgs.some((m) => m.startsWith("prop on:") || m.startsWith("prop floor:"))).toBe(false);
    });

    it("prop placement boundary: the whole footprint, exactly at the support height (review of PR #18)", () => {
      // A mug is 0.1 m square: centred 0.05 m from the edge its footprint ends exactly on the edge.
      const mug = (id: string, pos: Vec3) => ({ id, zone: "room", kind: "mug" as const, artId: "prop/mug", variant: "a", pos, yaw: 0 });
      const placed = (pos: Vec3) => {
        const def = baseLevel();
        def.instances.push(block("stand", [1, 1, 1.6, 1.6], [0, 0.5]));
        def.props.push(mug("m", pos));
        return physics(def).filter((i) => i.check === "props").map((i) => i.message);
      };
      expect(placed([1.55, 0.5, 1.3])).toEqual([]);
      expect(placed([1.05, 0.5, 1.05])).toEqual([]);
      expect(placed([1.5501, 0.5, 1.3]).join()).toMatch(/overhangs/);
      expect(placed([1.3, 0.5, 1.0499]).join()).toMatch(/overhangs/);
      expect(placed([1.3, 0.5009, 1.3]).join()).toMatch(/overhangs/);
      expect(placed([1.3, 0.4991, 1.3]).join()).toMatch(/overhangs/);
      // 0.9 mm over the edge while 0.9 mm above the top: the old 1 mm slack accepted it.
      expect(placed([1.5509, 0.5009, 1.3]).join()).toMatch(/overhangs/);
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
