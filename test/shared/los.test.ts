import { describe, expect, it } from "vitest";
import { BODY, Posture } from "../../src/shared/constants";
import type { Box, Vec3 } from "../../src/shared/map";
import { capsuleSamples, inSweptVolume, netOrigin, propSamples, segmentBlocked, sweep, type SweepSeeker } from "../../src/shared/los";

const b = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): Box => ({ tag: "furniture", min: [x0, y0, z0], max: [x1, y1, z1] });
const ground = b(-10, -0.2, -10, 10, 0, 10);
// Seeker at the origin facing -z (yaw 0).
const seeker = (posture: Posture = Posture.standing, pos: Vec3 = [0, 0, 0], yaw = 0): SweepSeeker => ({ pos, yaw, dims: BODY.seeker, posture });
const hider = (id: string, pos: Vec3, s: SweepSeeker = seeker()) => ({ id, samples: capsuleSamples(pos, BODY.hider.radius, BODY.hider.height, s.pos) });
const at = (dist: number, deg: number, y = 0): Vec3 => [dist * Math.sin((deg * Math.PI) / 180), y, -dist * Math.cos((deg * Math.PI) / 180)];

describe("segment line of sight", () => {
  it("is blocked by a box between the points and clear around it", () => {
    const wall = b(-1, 0, -1.05, 1, 3, -1);
    expect(segmentBlocked([0, 1, 0], [0, 1, -2], [wall])).toBe(true);
    expect(segmentBlocked([0, 1, 0], [2, 1, -2], [wall])).toBe(false);
    expect(segmentBlocked([0, 1, 0], [0, 1, -0.5], [wall])).toBe(false);
  });

  it("a point resting on a surface is not blocked by that surface", () => {
    expect(segmentBlocked([0, 0.7, 0], [0, 0.03, -1], [ground])).toBe(false);
  });
});

describe("net sweep (seeker-tagging)", () => {
  const boxes = [ground];

  it("catches a hider right in front", () => {
    expect(sweep(seeker(), [hider("a", at(1.2, 0))], boxes)).toEqual(["a"]);
  });

  it("misses a hider behind the seeker", () => {
    expect(sweep(seeker(), [hider("a", at(1, 180))], boxes)).toEqual([]);
  });

  it("misses a hider too far", () => {
    expect(sweep(seeker(), [hider("a", at(3, 0))], boxes)).toEqual([]);
  });

  it("catches two hiders side by side in one swing", () => {
    expect(sweep(seeker(), [hider("a", [-0.3, 0, -1]), hider("b", [0.3, 0, -1])], boxes).sort()).toEqual(["a", "b"]);
  });

  it("tolerance edge: 0.2 m beyond 1.8 m counts, the effective edge is about 2.1 m and 110°", () => {
    expect(inSweptVolume(seeker(), [0, 0.2, -2.0])).toBe(true);
    expect(inSweptVolume(seeker(), [0, 0.2, -2.15])).toBe(false);
    expect(inSweptVolume(seeker(), at(1.5, 54, 0.2))).toBe(true);
    expect(inSweptVolume(seeker(), at(1.5, 56, 0.2))).toBe(false);
    expect(inSweptVolume(seeker(), at(1.5, 50, 0.2), false)).toBe(false); // without tolerance: 45°
    expect(sweep(seeker(), [hider("a", at(2.0, 0))], boxes)).toEqual(["a"]);
  });

  it("respects the height band", () => {
    expect(inSweptVolume(seeker(), [0, 1.2, -1])).toBe(false);
    expect(inSweptVolume(seeker(), [0, -0.3, -1])).toBe(false);
    expect(sweep(seeker(), [hider("a", [0, 1.5, -1])], boxes)).toEqual([]);
  });

  it("does not catch through a thin wall", () => {
    const wall = b(-2, 0, -0.65, 2, 3, -0.6);
    expect(sweep(seeker(), [hider("a", at(1, 0))], [...boxes, wall])).toEqual([]);
  });

  it("seeker flush against a 5 cm wall cannot catch the hider right behind it", () => {
    const wall = b(-2, 0, -0.3, 2, 3, -0.25); // the seeker capsule (r 0.25) touches it
    const origin = netOrigin([0, 0, 0], BODY.seeker, Posture.standing);
    expect(origin[2]).toBe(0); // on the axis, never in front of the body
    expect(sweep(seeker(), [hider("a", [0, 0, -0.55])], [...boxes, wall])).toEqual([]);
  });

  it("catches a hider half behind a chair leg through the uncovered side", () => {
    const leg = b(-0.3, 0, -0.8, 0.08, 2, -0.75);
    const h = hider("a", [0, 0, -1.2]);
    const origin = netOrigin([0, 0, 0], BODY.seeker, Posture.standing);
    expect(h.samples.filter((p) => !segmentBlocked(origin, p, [leg])).length).toBe(1);
    expect(sweep(seeker(), [h], [...boxes, leg])).toEqual(["a"]);
  });

  it("does not count a visible part that is outside the swept volume", () => {
    const pos = at(1.5, 52);
    const h = hider("a", pos);
    const pole = b(0.5, 0, -0.62, 0.66, 2, -0.45);
    expect(sweep(seeker(), [h], boxes)).toEqual(["a"]); // control: caught without the pole
    expect(sweep(seeker(), [h], [...boxes, pole])).toEqual([]);
  });

  it("catches a hider under a table edge in front", () => {
    const top = b(-0.5, 0.72, -1.5, 0.5, 0.77, -0.5);
    expect(sweep(seeker(), [hider("a", [0, 0, -1])], [...boxes, top])).toEqual(["a"]);
  });

  it("a crouched seeker's net origin is lower", () => {
    const low = b(-2, 0, -0.62, 2, 0.5, -0.58);
    expect(sweep(seeker(Posture.standing), [hider("a", [0, 0, -1.2])], [...boxes, low])).toEqual(["a"]);
    expect(sweep(seeker(Posture.crouching), [hider("a", [0, 0, -1.2])], [...boxes, low])).toEqual([]);
  });

  it("uses prop sample points for a disguised hider", () => {
    const samples = propSamples([0, 0, -1.2], "cactus", 0);
    expect(samples).toHaveLength(5);
    expect(sweep(seeker(), [{ id: "c", samples }], boxes)).toEqual(["c"]);
  });

  it("follows the seeker's facing", () => {
    expect(sweep(seeker(Posture.standing, [0, 0, 0], Math.PI / 2), [hider("a", [-1.2, 0, 0])], boxes)).toEqual(["a"]);
    expect(sweep(seeker(Posture.standing, [0, 0, 0], Math.PI / 2), [hider("a", [1.2, 0, 0])], boxes)).toEqual([]);
  });
});
