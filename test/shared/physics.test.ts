import { describe, expect, it } from "vitest";
import { BODY, MOVE, Posture } from "../../src/shared/constants";
import { HOUSE, type Box, type GameMap, type Vec3 } from "../../src/shared/map";
import { stepGhost, stepWalker, type WalkerState } from "../../src/shared/physics";
import { settle, walkRoute } from "./walk";

const b = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): Box => ({ tag: "furniture", min: [x0, y0, z0], max: [x1, y1, z1] });
const ground = b(-10, -0.2, -10, 10, 0, 10);
const room = (...boxes: Box[]): GameMap => ({ ...HOUSE, bounds: { min: [-10, -0.5, -10], max: [10, 6, 10] }, boxes: [ground, ...boxes] });
const idle = { vx: 0, vz: 0, jump: false, crouch: false };

describe("walking physics", () => {
  it("stops at a wall", () => {
    const map = room(b(2, 0, -5, 2.1, 3, 5));
    const r = walkRoute(map, [0, 0, 0], [[5, 0]]);
    expect(r.ok).toBe(false);
    expect(r.state.pos[0]).toBeLessThanOrEqual(2 - BODY.hider.radius + 1e-6);
    expect(r.state.pos[0]).toBeGreaterThan(1.8);
  });

  it("slides along a wall when moving diagonally", () => {
    const map = room(b(2, 0, -5, 2.1, 3, 5));
    let s = settle(map, BODY.hider, [1.5, 0, 0]);
    for (let i = 0; i < 60; i++) s = stepWalker(map, BODY.hider, s, { vx: 2, vz: 2, jump: false, crouch: false }, 1 / 60);
    expect(s.pos[0]).toBeLessThan(2);
    expect(s.pos[2]).toBeGreaterThan(1.5);
  });

  it("climbs stairs to the attic of the house", () => {
    const r = walkRoute(HOUSE, [-3.9, 0, -1.6], [[-3.9, 3.8], [-3.9, 5]]);
    expect(r.ok).toBe(true);
    expect(r.state.pos[1]).toBeCloseTo(3, 2);
  });

  it("crouches under a gap lower than standing height and cannot stand up inside", () => {
    // Gap of 0.25 m: crouched mouse (0.22) fits, standing (0.36) does not.
    const map = room(b(1, 0.25, -2, 3, 0.9, 2));
    const standing = walkRoute(map, [0, 0, 0], [[2, 0]]);
    expect(standing.ok).toBe(false);
    const crouched = walkRoute(map, [0, 0, 0], [[2, 0]], { crouch: true, speed: MOVE.crouchSpeed });
    expect(crouched.ok).toBe(true);
    let s = crouched.state;
    expect(s.posture).toBe(Posture.crouching);
    s = stepWalker(map, BODY.hider, s, idle, 1 / 60);
    expect(s.posture).toBe(Posture.crouching); // cannot stand inside the gap
    for (let i = 0; i < 120; i++) s = stepWalker(map, BODY.hider, s, { vx: 1.5, vz: 0, jump: false, crouch: false }, 1 / 60);
    expect(s.posture).toBe(Posture.standing); // stands up once out
  });

  it("jumps only from the ground (no double jump)", () => {
    const map = room();
    let s: WalkerState = settle(map, BODY.hider, [0, 0, 0]);
    s = stepWalker(map, BODY.hider, s, { ...idle, jump: true }, 1 / 60);
    expect(s.vy).toBeGreaterThan(0);
    expect(s.posture).toBe(Posture.airborne);
    for (let i = 0; i < 10; i++) s = stepWalker(map, BODY.hider, s, idle, 1 / 60);
    const vyBefore = s.vy;
    s = stepWalker(map, BODY.hider, s, { ...idle, jump: true }, 1 / 60);
    expect(s.vy).toBeLessThan(vyBefore); // no second impulse
    for (let i = 0; i < 120; i++) s = stepWalker(map, BODY.hider, s, idle, 1 / 60);
    expect(s.onGround).toBe(true);
    expect(s.pos[1]).toBeCloseTo(0, 5);
  });

  it("steps up 0.3 m automatically but not higher", () => {
    const low = walkRoute(room(b(1, 0, -2, 3, 0.29, 2)), [0, 0, 0], [[2, 0]]);
    expect(low.ok).toBe(true);
    expect(low.state.pos[1]).toBeCloseTo(0.29, 5);
    const high = walkRoute(room(b(1, 0, -2, 3, 0.35, 2)), [0, 0, 0], [[2, 0]]);
    expect(high.ok).toBe(false);
  });

  it("cannot leave the map bounds or fall through the floor", () => {
    const map = room();
    const r = walkRoute(map, [9, 0, 0], [[12, 0]]);
    expect(r.state.pos[0]).toBeLessThanOrEqual(10 - BODY.hider.radius + 1e-9);
    expect(r.state.pos[1]).toBeCloseTo(0, 5);
  });
});

describe("ghost flight", () => {
  it("flies up through floors and stops at the bounds", () => {
    let p: Vec3 = [0, 0.5, 0];
    for (let i = 0; i < 300; i++) p = stepGhost(HOUSE, p, [0, MOVE.ghostSpeed, 0], 1 / 60);
    expect(p[1]).toBe(HOUSE.bounds.max[1]);
    for (let i = 0; i < 600; i++) p = stepGhost(HOUSE, p, [0, -MOVE.ghostSpeed, 0], 1 / 60);
    expect(p[1]).toBe(HOUSE.bounds.min[1]);
  });

  it("passes through walls and stops at the side bounds", () => {
    let p: Vec3 = [0, 1, 0];
    for (let i = 0; i < 600; i++) p = stepGhost(HOUSE, p, [MOVE.ghostSpeed, 0, 0], 1 / 60);
    expect(p[0]).toBe(HOUSE.bounds.max[0]);
  });

  it("caps the flying speed", () => {
    const p = stepGhost(HOUSE, [0, 1, 0], [100, 0, 0], 1);
    expect(p[0]).toBeCloseTo(MOVE.ghostSpeed, 5);
  });
});
