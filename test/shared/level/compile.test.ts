import { describe, expect, it } from "vitest";
import { BODY, Posture } from "../../../src/shared/constants";
import { compileLevel, compileWithStats, instanceBoxes } from "../../../src/shared/level/compile";
import { Broadphase } from "../../../src/shared/level/broadphase";
import { KITCHEN_PILOT } from "../../../src/shared/level/kitchen-pilot";
import { firstHitFraction, segmentBlocked } from "../../../src/shared/los";
import type { Vec3 } from "../../../src/shared/map";
import { stepWalker } from "../../../src/shared/physics";
import { mulberry32 } from "../../../src/shared/rng";
import { block } from "./fixtures";

describe("compiler subset (redesign-house-level 1.3)", () => {
  it("builds table, shelves and hang shapes", () => {
    const table = instanceBoxes(block("t", [0, 0, 2, 1], [0, 0.75], "table"), 0);
    expect(table).toHaveLength(5);
    expect(table[0]!.min[1]).toBeCloseTo(0.7);
    const shelves = instanceBoxes({ ...block("s", [0, 0, 0.5, 2], [0, 2.4], "shelves"), levels: [0.9] }, 0, [-1, -1, 0.6, 3]);
    // back + 2 sides + level board + top board
    expect(shelves).toHaveLength(5);
    expect(shelves.some((b) => b.max[1] === 0.9 && b.min[1] === 0.87)).toBe(true);
    expect(instanceBoxes(block("h", [0, 0, 1, 0.3], [1.32, 1.35], "hang"), 0)[0]!.min[1]).toBe(1.32);
    expect(instanceBoxes({ ...block("d", [0, 0, 1, 1], [0, 1]), solid: false }, 0)).toEqual([]);
  });

  it("the broadphase gives exactly the brute-force results on random walker steps and segments", () => {
    const map = compileLevel(KITCHEN_PILOT, "S");
    const brute = { ...map, grid: undefined };
    const rng = mulberry32(7);
    const r = (a: number, b: number) => a + (b - a) * rng();
    for (let i = 0; i < 3000; i++) {
      const pos: Vec3 = [r(-10, -1), r(0, 1.4), r(-8, -1)];
      const s = { pos, vy: r(-3, 3), posture: rng() < 0.3 ? Posture.crouching : Posture.standing, onGround: rng() < 0.5 };
      const input = { vx: r(-3, 3), vz: r(-3, 3), jump: rng() < 0.2, crouch: rng() < 0.2 };
      const dims = rng() < 0.5 ? BODY.hider : BODY.seeker;
      expect(stepWalker(map, dims, s, input, 1 / 30)).toEqual(stepWalker(brute, dims, s, input, 1 / 30));
    }
    for (let i = 0; i < 10_000; i++) {
      const a: Vec3 = [r(-11, 0), r(-0.2, 3), r(-9, 0)];
      const b: Vec3 = [r(-11, 0), r(-0.2, 3), r(-9, 0)];
      expect(segmentBlocked(a, b, map.grid!)).toBe(segmentBlocked(a, b, map.boxes));
      expect(firstHitFraction(a, b, map.grid!)).toBe(firstHitFraction(a, b, map.boxes));
    }
  });

  it("records compile time, box count and boxes tested per substep and per segment", () => {
    const { map, stats } = compileWithStats(KITCHEN_PILOT, "S");
    expect(stats.boxes).toBe(map.boxes.length);
    expect(stats.boxes).toBeLessThanOrEqual(1500);
    const grid = new Broadphase(map.boxes);
    const rng = mulberry32(3);
    const r = (a: number, b: number) => a + (b - a) * rng();
    for (let i = 0; i < 2000; i++) {
      const p: Vec3 = [r(-9.8, -1.2), 0, r(-7.8, -1.2)];
      grid.near(p[0] - 0.6, p[2] - 0.6, p[0] + 0.6, p[2] + 0.6);
    }
    const perSubstep = grid.stats.tested / grid.stats.queries;
    grid.stats.queries = grid.stats.tested = 0;
    for (let i = 0; i < 2000; i++) grid.alongSegment([r(-10, -1), 0.5, r(-8, -1)], [r(-10, -1), 0.5, r(-8, -1)]);
    const perSegment = grid.stats.tested / grid.stats.queries;
    console.log(`kitchen pilot: ${stats.boxes} boxes, compile ${stats.ms.toFixed(2)} ms, ${perSubstep.toFixed(1)} boxes per walker substep, ${perSegment.toFixed(1)} per sweep segment (brute force ${stats.boxes})`);
    expect(perSubstep).toBeLessThanOrEqual(64);
    expect(perSegment).toBeLessThanOrEqual(64);
  });
});
