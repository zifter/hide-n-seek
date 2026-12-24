import { describe, expect, it } from "vitest";
import { swingOffset, Track } from "../../src/client/game/interp";

describe("remote interpolation", () => {
  it("moves smoothly between snapshots at constant speed", () => {
    const tr = new Track();
    for (let i = 0; i <= 5; i++) tr.push(i * 100, [i * 0.3, 0, 0], 0, false);
    const xs = [150, 175, 200, 225, 250].map((t) => tr.at(t)!.pos[0]);
    const steps = xs.slice(1).map((x, i) => x - xs[i]!);
    for (const d of steps) expect(d).toBeCloseTo(0.075, 6);
    expect(tr.at(150)!.speed).toBeCloseTo(3, 6);
  });

  it("holds the last pose when a snapshot is late, and goes stale after 250 ms", () => {
    const tr = new Track();
    tr.push(0, [0, 0, 0], 0, false);
    tr.push(100, [0.3, 0, 0], 0, false);
    expect(tr.at(180)!.pos[0]).toBe(0.3);
    expect(tr.stale(100 + 120 + 200)).toBe(false);
    expect(tr.stale(100 + 120 + 300)).toBe(true);
  });

  it("shows a disguise on the delayed clock, where the body is drawn", () => {
    const tr = new Track();
    const prop = { slot: "floor-mug", seed: 1, tail: 0, turn: 0 };
    tr.push(0, [0, 0, 0], 0, false);
    tr.push(100, [0, 0, 0], 0, false, prop);
    expect(tr.at(99)!.prop).toBeNull();
    expect(tr.at(100)!.prop).toEqual(prop);
    expect(tr.latest()!.prop).toEqual(prop);
  });

  it("an object turns smoothly and the short way between snapshots; a new disguise starts at its own angle", () => {
    const tr = new Track();
    const at = (turn: number, seed = 1) => ({ slot: "floor-mug", seed, tail: 0, turn });
    tr.push(0, [0, 0, 0], 0, false, at(3));
    tr.push(100, [0, 0, 0], 0, false, at(-3));
    tr.push(200, [0, 0, 0], 0, false, at(1, 2));
    expect(Math.abs(tr.at(50)!.prop!.turn)).toBeCloseTo(Math.PI, 5);
    expect(tr.at(150)!.prop!.turn).toBe(-3);
    expect(tr.at(200)!.prop!.turn).toBe(1);
  });

  it("turns the short way round", () => {
    const tr = new Track();
    tr.push(0, [0, 0, 0], 3.0, false);
    tr.push(100, [0, 0, 0], -3.0, false);
    const yaw = tr.at(50)!.yaw;
    expect(Math.abs(yaw)).toBeGreaterThan(3.0);
  });
});

describe("the swing of another cat", () => {
  it("starts as far in as it is old, whatever the delay of the body, and is left out once it is over", () => {
    expect(swingOffset(1000, 1010, 830)).toBe(10);
    // The clock of this page may be a little behind.
    expect(swingOffset(1000, 998, 830)).toBe(0);
    expect(swingOffset(1000, 1300, 830)).toBe(300);
    expect(swingOffset(1000, 1830, 830)).toBeNull();
  });
});
