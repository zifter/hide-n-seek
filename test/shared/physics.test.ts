import { describe, expect, it } from "vitest";
import { BODY, MOVE } from "../../src/shared/constants";
import { box, type Collision } from "../../src/shared/geom";
import { bodyBlocked, simulate, step, stepGhost, type Body } from "../../src/shared/physics";

const mouse = BODY.mouse;
const floor = box(-10, -0.1, -10, 10, 0, 10);
const room = (...boxes: ReturnType<typeof box>[]): Collision => ({ boxes: [floor, ...boxes], bounds: { min: [-10, -1, -10], max: [10, 5, 10] } });
const at = (x: number, y: number, z: number): Body => ({ pos: [x, y, z], vy: 0, onGround: y === 0 });
const walk = (vx: number, vz: number, jump = false) => ({ vx, vz, jump });

describe("step: walking", () => {
  it("walks on a floor at the requested speed", () => {
    const b = simulate(at(0, 0, 0), walk(MOVE.mouseSpeed, 0), 1, room(), mouse);
    expect(b.pos[0]).toBeCloseTo(3, 1);
    expect(b.pos[1]).toBe(0);
    expect(b.onGround).toBe(true);
  });

  it("stops at a wall", () => {
    const map = room(box(2, 0, -5, 2.2, 2.5, 5));
    const b = simulate(at(0, 0, 0), walk(3, 0), 2, map, mouse);
    expect(b.pos[0]).toBeCloseTo(2 - mouse.radius, 3);
    expect(bodyBlocked(map.boxes, b.pos, mouse)).toBe(false);
  });

  it("slides along a wall when walking into it at an angle", () => {
    const map = room(box(2, 0, -5, 2.2, 2.5, 5));
    const b = simulate(at(0, 0, 0), walk(3, 3), 1, map, mouse);
    expect(b.pos[0]).toBeCloseTo(2 - mouse.radius, 3);
    expect(b.pos[2]).toBeCloseTo(3, 1);
  });

  it("never passes through a thin wall at speed", () => {
    const map = room(box(1, 0, -5, 1.02, 2.5, 5));
    const b = simulate(at(0, 0, 0), walk(20, 0), 1, map, mouse);
    expect(b.pos[0]).toBeLessThan(1);
  });

  it("steps up a low ledge without jumping and stays on it", () => {
    const map = room(box(1, 0, -2, 4, 0.1, 2));
    const b = simulate(at(0, 0, 0), walk(3, 0), 0.5, map, mouse);
    expect(b.pos[1]).toBeCloseTo(0.1, 5);
    expect(b.onGround).toBe(true);
  });

  it("does not step up a ledge higher than the step-up", () => {
    const map = room(box(1, 0, -2, 4, 0.2, 2));
    const b = simulate(at(0, 0, 0), walk(3, 0), 0.5, map, mouse);
    expect(b.pos[1]).toBe(0);
    expect(b.pos[0]).toBeCloseTo(1 - mouse.radius, 3);
  });

  it("walks down a low step without leaving the ground", () => {
    const map = room(box(-4, 0, -2, 1, 0.1, 2));
    let b: Body = { pos: [0, 0.1, 0], vy: 0, onGround: true };
    for (let i = 0; i < 30; i++) {
      b = step(b, walk(3, 0), MOVE.dt, map, mouse);
      expect(b.onGround).toBe(true);
    }
    expect(b.pos[1]).toBe(0);
  });
});

describe("step: falling and jumping", () => {
  it("falls off a table and lands on the floor", () => {
    const map = room(box(-1, 0, -1, 1, 0.8, 1));
    let b: Body = { pos: [0.9, 0.8, 0], vy: 0, onGround: true };
    b = simulate(b, walk(3, 0), 0.1, map, mouse);
    expect(b.onGround).toBe(false);
    b = simulate(b, walk(0, 0), 1, map, mouse);
    expect(b.pos[1]).toBe(0);
    expect(b.onGround).toBe(true);
  });

  it("jumps about 0.7 m high and comes back", () => {
    let b = at(0, 0, 0);
    let top = 0;
    b = step(b, walk(0, 0, true), MOVE.dt, room(), mouse);
    for (let i = 0; i < 120; i++) {
      b = step(b, walk(0, 0), MOVE.dt, room(), mouse);
      top = Math.max(top, b.pos[1]);
    }
    expect(top).toBeGreaterThan(0.65);
    expect(top).toBeLessThan(0.75);
    expect(b.onGround).toBe(true);
  });

  it("jumps onto a chair seat and from there onto a table", () => {
    const chair = box(1, 0, -0.25, 1.5, 0.45, 0.25);
    const table = box(1.6, 0, -1, 3, 0.85, 1);
    const map = room(chair, table);
    let b = simulate(at(0, 0, 0), walk(3, 0, true), 0.5, map, mouse);
    b = simulate(b, walk(0, 0), 0.3, map, mouse);
    expect(b.pos[1]).toBeCloseTo(0.45, 5);
    b = simulate(b, walk(3, 0, true), 0.5, map, mouse);
    b = simulate(b, walk(0, 0), 0.3, map, mouse);
    expect(b.pos[1]).toBeCloseTo(0.85, 5);
    expect(b.onGround).toBe(true);
  });

  it("bumps its head on a low ceiling", () => {
    const map = room(box(-2, 0.5, -2, 2, 0.6, 2));
    let b = step(at(0, 0, 0), walk(0, 0, true), MOVE.dt, map, mouse);
    let top = 0;
    for (let i = 0; i < 60; i++) {
      b = step(b, walk(0, 0), MOVE.dt, map, mouse);
      top = Math.max(top, b.pos[1] + mouse.height);
    }
    expect(top).toBeLessThanOrEqual(0.5 + 1e-9);
  });

  it("is deterministic", () => {
    const map = room(box(1, 0, -1, 2, 0.4, 1));
    const a = simulate(at(0, 0, 0), walk(2, 1, true), 2, map, mouse);
    const b = simulate(at(0, 0, 0), walk(2, 1, true), 2, map, mouse);
    expect(a).toEqual(b);
  });
});

describe("step: review cases", () => {
  const gap = (half: number) => room(box(1, 0, -3, 1.1, 2, -half), box(1, 0, half, 1.1, 2, 3));

  for (const [name, dims] of [["mouse", BODY.mouse], ["cat", BODY.cat]] as const) {
    it(`a ${name} cannot squeeze through a gap narrower than its body, and never overlaps a wall`, () => {
      const map = gap(dims.radius - 0.01);
      let b = at(0, 0, 0);
      for (let i = 0; i < 120; i++) {
        b = step(b, walk(3, 0), MOVE.dt, map, dims);
        expect(bodyBlocked(map.boxes, b.pos, dims)).toBe(false);
      }
      expect(b.pos[0]).toBeLessThan(1);
    });

    it(`a ${name} walks through a gap wider than its body`, () => {
      const map = gap(dims.radius + 0.02);
      const b = simulate(at(0, 0, 0), walk(3, 0), 1, map, dims);
      expect(b.pos[0]).toBeGreaterThan(1.1);
    });
  }

  it("an airborne body does not step up onto a ledge it did not clear", () => {
    const map = room(box(1, 0, -2, 3, 0.78, 2));
    let b = step(at(0, 0, 0), walk(3, 0, true), MOVE.dt, map, mouse);
    for (let i = 0; i < 90; i++) {
      b = step(b, walk(3, 0), MOVE.dt, map, mouse);
      expect(b.pos[1] === 0.78).toBe(false);
    }
    expect(b.pos[1]).toBe(0);
  });

  it("steps an exact step-up from a raised surface", () => {
    const map = room(box(-2, 0, -2, 1, 0.08, 2), box(1, 0, -2, 3, 0.2, 2));
    const b = simulate({ pos: [0, 0.08, 0], vy: 0, onGround: true }, walk(3, 0), 0.5, map, mouse);
    expect(b.pos[1]).toBeCloseTo(0.2, 6);
  });

  it("refuses a rise just beyond the step-up", () => {
    const map = room(box(1, 0, -2, 3, MOVE.stepUp + 0.002, 2));
    const b = simulate(at(0, 0, 0), walk(3, 0), 0.5, map, mouse);
    expect(b.pos[1]).toBe(0);
  });

  it("treats the top of the bounds as a ceiling for the head", () => {
    const map: Collision = { boxes: [floor], bounds: { min: [-10, -1, -10], max: [10, 0.5, 10] } };
    let b = step(at(0, 0, 0), walk(0, 0, true), MOVE.dt, map, mouse);
    for (let i = 0; i < 60; i++) {
      b = step(b, walk(0, 0), MOVE.dt, map, mouse);
      expect(b.pos[1] + mouse.height).toBeLessThanOrEqual(0.5 + 1e-9);
    }
    expect(b.onGround).toBe(true);
  });
});

describe("ghosts", () => {
  it("fly through walls but stop just inside the bounds", () => {
    const map = room(box(1, 0, -5, 1.2, 3, 5));
    let p: [number, number, number] = [0, 1, 0];
    for (let i = 0; i < 300; i++) p = stepGhost(p, [6, 6, 0], MOVE.dt, map);
    expect(p[0]).toBeCloseTo(10 - BODY.ghostRadius);
    expect(p[1]).toBeCloseTo(5 - BODY.ghostRadius);
  });
});
