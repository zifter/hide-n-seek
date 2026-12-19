import { describe, expect, it } from "vitest";
import { InterpolationBuffer } from "../../src/client/game/interpolation";

const s = (at: number, x: number) => ({ at, x, y: 0, z: 0, yaw: 0 });

describe("InterpolationBuffer", () => {
  it("interpolates between snapshots at 100 ms delay", () => {
    const b = new InterpolationBuffer();
    b.push(s(1000, 0));
    b.push(s(1100, 1));
    expect(b.sample(1150)!.x).toBeCloseTo(0.5);
  });

  it("holds the last state on a gap and becomes stale after 250 ms", () => {
    const b = new InterpolationBuffer();
    b.push(s(1000, 0));
    b.push(s(1100, 1));
    const held = b.sample(1300)!;
    expect(held.x).toBe(1);
    expect(held.stale).toBe(false);
    expect(b.sample(1500)!.stale).toBe(true);
    expect(b.sample(1500)!.x).toBe(1);
  });

  it("ignores out-of-order samples", () => {
    const b = new InterpolationBuffer();
    b.push(s(1100, 1));
    b.push(s(1000, 0));
    expect(b.size).toBe(1);
  });
});

import { wobbleTilt } from "../../src/client/game/avatar";
import { wobbleWindows } from "../../src/shared/flaw";

describe("disguise wobble (the flaw)", () => {
  it("wobbles at least once in any 10 s, with 3-7 s between wobbles, the same on every client", () => {
    for (const id of [1, 77, 0xdeadbeef]) {
      const starts: number[] = [];
      let prev = 0;
      for (let t = 0; t < 120_000; t += 10) {
        const w = wobbleTilt(id, t) !== 0;
        if (w && !prev) starts.push(t);
        prev = w ? 1 : 0;
      }
      for (let i = 1; i < starts.length; i++) {
        const gap = starts[i]! - starts[i - 1]!;
        expect(gap).toBeGreaterThanOrEqual(2_990);
        expect(gap).toBeLessThanOrEqual(7_010);
      }
      expect(wobbleTilt(id, starts[3]! + 50)).toBe(wobbleTilt(id, starts[3]! + 50));
    }
  });

  it("animates exactly inside the shared flaw windows the bots use", () => {
    const seed = 4242;
    const windows = wobbleWindows(seed, 0, 60_000);
    for (let t = 0; t <= 60_000; t += 10) {
      const inside = windows.some((w) => t > w.start && t < w.end);
      expect(wobbleTilt(seed, t) !== 0, `t=${t}`).toBe(inside);
    }
  });
});

import { lerpAngle, wrapAngle } from "../../src/client/game/interpolation";

describe("angle handling (regression: unbounded yaw froze peers)", () => {
  it("wraps huge and non-finite yaws in constant time", () => {
    const t0 = performance.now();
    expect(Math.abs(wrapAngle(1e300))).toBeLessThanOrEqual(Math.PI);
    expect(wrapAngle(-1e18)).toBeGreaterThanOrEqual(-Math.PI);
    expect(wrapAngle(Number.NaN)).toBe(0);
    expect(wrapAngle(Infinity)).toBe(0);
    expect(lerpAngle(1e300, -1e300, 0.5)).toBeGreaterThanOrEqual(-Math.PI);
    expect(performance.now() - t0).toBeLessThan(50);
  });

  it("takes the short way across +-PI", () => {
    expect(lerpAngle(Math.PI - 0.1, -Math.PI + 0.1, 0.5)).toBeCloseTo(-Math.PI, 5);
    expect(lerpAngle(0, Math.PI * 4 + 0.2, 1)).toBeCloseTo(0.2, 5);
  });

  it("a sample with a giant yaw interpolates without hanging", () => {
    const b = new InterpolationBuffer();
    b.push({ at: 1000, x: 0, y: 0, z: 0, yaw: 0 });
    b.push({ at: 1100, x: 1, y: 0, z: 0, yaw: 1e300 });
    b.push({ at: 1200, x: Number.NaN, y: 0, z: 0, yaw: 0 });
    const s = b.sample(1150)!;
    expect(Number.isFinite(s.yaw)).toBe(true);
    expect(b.size).toBe(2);
  });
});
