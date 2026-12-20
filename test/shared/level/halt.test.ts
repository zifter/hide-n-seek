// The halt's tier S (add-halt-s-tier): the belt walkways fit the cat on the compiled map, and the
// belt is part of the level hash.
import { describe, expect, it } from "vitest";
import { BODY, MOVE, Posture } from "../../../src/shared/constants";
import { compileLevel } from "../../../src/shared/level/compile";
import { HALT, BELT_ID } from "../../../src/shared/level/halt";
import { levelHash } from "../../../src/shared/level/hash";
import { stepWalker, type WalkerState } from "../../../src/shared/physics";

const map = compileLevel(HALT, "S");
const walk = (from: [number, number, number], vx: number, seconds: number, dims = BODY.seeker): WalkerState => {
  let s: WalkerState = { pos: from, vy: 0, posture: Posture.standing, onGround: true };
  for (let i = 0; i < Math.round(seconds * 30); i++) s = stepWalker(map, dims, s, { vx, vz: 0, jump: false }, 1 / 30);
  return s;
};

describe("halt tier S", () => {
  it("compiles the belt with its surface velocity", () => {
    const belt = map.boxes.filter((b) => b.vel);
    expect(belt).toHaveLength(1);
    expect(belt[0]!.vel).toEqual([-0.8, 0]);
    expect(belt[0]!.max[1]).toBeCloseTo(0.25, 6);
  });

  it("lets the cat walk east along both walkways beside the belt without touching it", () => {
    // North walkway z 12.1-12.9 and south walkway 13.5-14.3, after the 0.1 m walls.
    for (const z of [12.5, 13.9]) {
      const s = walk([10.6, 0, z], MOVE.walkSpeed, 2);
      expect(s.pos[0]).toBeGreaterThan(16.4);
      expect(s.pos[1]).toBe(0);
      expect(Math.abs(s.pos[2] - z)).toBeLessThan(1e-6);
      expect(s.carry).toBeUndefined();
    }
  });

  it("puts the belt into the level hash", async () => {
    const other = { ...HALT, instances: HALT.instances.map((i) => (i.id === BELT_ID ? { ...i, surface: [-0.5, 0] as [number, number] } : i)) };
    expect(await levelHash(other)).not.toBe(await levelHash(HALT));
  });
});
