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

describe("disguise wobble (the flaw)", () => {
  it("wobbles at least once in any 10 s, with 3-7 s between wobbles, the same on every client", () => {
    for (const id of ["a", "player-2", "xyz123"]) {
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
});
