import { describe, expect, it } from "vitest";
import { box } from "../../src/shared/geom";
import { firstHitFraction, lineOfSight, rayDistance } from "../../src/shared/los";

// A wall along x = 2 from z = -5 to 5 with a doorway from z = -0.5 to 0.5 up to 2 m.
const wall = [box(2, 0, -5, 2.1, 2.5, -0.5), box(2, 0, 0.5, 2.1, 2.5, 5), box(2, 2, -0.5, 2.1, 2.5, 0.5)];

describe("line of sight", () => {
  it("is blocked through a wall", () => {
    expect(lineOfSight([0, 1, 2], [4, 1, 2], wall)).toBe(false);
  });

  it("is clear through the doorway", () => {
    expect(lineOfSight([0, 1, 0], [4, 1, 0.2], wall)).toBe(true);
  });

  it("is blocked by the lintel above the doorway", () => {
    expect(lineOfSight([0, 2.2, 0], [4, 2.2, 0], wall)).toBe(false);
  });

  it("is clear along a wall face", () => {
    expect(lineOfSight([2, 1, -6], [2, 1, -5.5], wall)).toBe(true);
  });
});

describe("rays", () => {
  it("measure the distance to the first wall", () => {
    expect(rayDistance([0, 1, 2], [1, 0, 0], 10, wall)).toBeCloseTo(2, 6);
    expect(rayDistance([0, 1, 0], [1, 0, 0], 10, wall)).toBe(10);
    expect(firstHitFraction([0, 1, 2], [4, 1, 2], wall)).toBeCloseTo(0.5, 6);
  });
});
