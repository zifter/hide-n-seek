// The parcel belt (add-halt-s-tier D6): a block whose top face moves walkers standing on it, and a
// velocity carried through a jump or a fall from it until the walker lands.
import { describe, expect, it } from "vitest";
import { BODY, MOVE, Posture } from "../../src/shared/constants";
import { HOUSE, type Box, type GameMap } from "../../src/shared/map";
import { stepWalker, supportVelocity, type WalkerState } from "../../src/shared/physics";
import { settle } from "./walk";

const b = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, vel?: [number, number]): Box => ({ tag: "furniture", min: [x0, y0, z0], max: [x1, y1, z1], ...(vel ? { vel } : {}) });
const ground = b(-10, -0.2, -10, 10, 0, 10);
// A 6 m belt along x, 0.25 m high, moving west at 0.8 m/s.
const belt = b(-3, 0, -0.3, 3, 0.25, 0.3, [-0.8, 0]);
const map: GameMap = { ...HOUSE, bounds: { min: [-10, -0.5, -10], max: [10, 6, 10] }, boxes: [ground, belt] };
const DT = 1 / 30;
/** Standing at a point (settle() would already ride the belt while it settles). */
const at = (x: number, y: number, z: number): WalkerState => ({ pos: [x, y, z], vy: 0, posture: Posture.standing, onGround: true });

function run(s: WalkerState, vx: number, seconds: number, jumpAt: number[] = [], dims = BODY.hider): WalkerState {
  const n = Math.round(seconds / DT);
  for (let i = 0; i < n; i++) s = stepWalker(map, dims, s, { vx, vz: 0, jump: jumpAt.includes(i) }, DT);
  return s;
}

describe("parcel belt", () => {
  it("finds the surface under the walker's centre only", () => {
    expect(supportVelocity(map.boxes, 0, 0, 0.25)).toEqual([-0.8, 0]);
    expect(supportVelocity(map.boxes, 0, 0.5, 0.25)).toBeNull();
    expect(supportVelocity(map.boxes, 0, 0, 0)).toBeNull();
  });

  it("carries a standing walker west at the belt speed", () => {
    const s0 = at(2, 0.25, 0);
    const s = run(s0, 0, 1);
    expect(s.pos[0]).toBeCloseTo(2 - 0.8, 2);
    expect(s.carry).toEqual([-0.8, 0]);
  });

  it("adds the belt to walking: faster west, slower east", () => {
    const west = run(at(2.5, 0.25, 0), -MOVE.walkSpeed, 1);
    expect(west.pos[0]).toBeCloseTo(2.5 - (MOVE.walkSpeed + 0.8), 1);
    const east = run(at(-2.5, 0.25, 0), MOVE.walkSpeed, 1);
    expect(east.pos[0]).toBeCloseTo(-2.5 + (MOVE.walkSpeed - 0.8), 1);
  });

  it("is boarded by the step from the floor, also by a carrier (no jump)", () => {
    const s = run(settle(map, BODY.hider, [5, 0, 0]), -MOVE.walkSpeed * 0.75, 1.5);
    expect(s.pos[1]).toBeCloseTo(0.25, 3);
    expect(s.carry).toEqual([-0.8, 0]);
  });

  it("keeps the belt velocity through a jump and lands where the belt would have carried it", () => {
    const s0 = at(2, 0.25, 0);
    let s = s0;
    let airborneCarry: WalkerState["carry"];
    for (let i = 0; i < 30; i++) {
      s = stepWalker(map, BODY.hider, s, { vx: 0, vz: 0, jump: i === 0 }, DT);
      if (!s.onGround) airborneCarry = s.carry;
    }
    expect(airborneCarry).toEqual([-0.8, 0]);
    expect(s.onGround).toBe(true);
    expect(s.pos[0]).toBeCloseTo(2 - 0.8, 1);
  });

  it("stops carrying once the walker lands on the floor", () => {
    // Step off the north side onto the floor.
    let s = at(0, 0.25, 0);
    for (let i = 0; i < 30; i++) s = stepWalker(map, BODY.hider, s, { vx: 0, vz: 1.5, jump: false }, DT);
    expect(s.pos[1]).toBeCloseTo(0, 3);
    expect(s.carry).toBeUndefined();
    const x = s.pos[0];
    s = run(s, 0, 0.5);
    expect(s.pos[0]).toBeCloseTo(x, 6);
  });

  it("carries the seeker on the belt and leaves walkers beside it alone", () => {
    const cat = run(at(2, 0.25, 0), 0, 1, [], BODY.seeker);
    expect(cat.pos[0]).toBeCloseTo(1.2, 1);
    const beside = run(settle(map, BODY.seeker, [2, 0, 1]), 0, 1, [], BODY.seeker);
    expect(beside.pos[0]).toBeCloseTo(2, 6);
    expect(beside.carry).toBeUndefined();
  });
});
