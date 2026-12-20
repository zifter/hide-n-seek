// add-solo-bots 2.3: the collider grid used for bot line of sight gives the same answers as the
// brute-force check, on 10,000 random segments over the whole of every shipped level and tier.
import { describe, expect, it } from "vitest";
import { LEVELS, mapFor } from "../../../src/shared/level/levels";
import { firstHitFraction, segmentBlocked } from "../../../src/shared/los";
import type { Vec3 } from "../../../src/shared/map";
import { mulberry32 } from "../../../src/shared/rng";

describe("collider grid for line of sight (add-solo-bots 2.3)", () => {
  for (const id of Object.keys(LEVELS)) {
    for (const tier of ["S", "M", "L", "LG"]) {
      it(`${id} ${tier}: grid = brute force on 10,000 random segments`, () => {
        const map = mapFor(id, tier);
        expect(map.grid).toBeDefined();
        const { min, max } = map.bounds;
        const rng = mulberry32(id.length * 31 + tier.length);
        const r = (i: number) => min[i]! - 0.5 + (max[i]! - min[i]! + 1) * rng();
        let blocked = 0;
        for (let i = 0; i < 10_000; i++) {
          const a: Vec3 = [r(0), r(1), r(2)];
          const b: Vec3 = [r(0), r(1), r(2)];
          const g = segmentBlocked(a, b, map.grid!);
          expect(g).toBe(segmentBlocked(a, b, map.boxes));
          expect(firstHitFraction(a, b, map.grid!)).toBe(firstHitFraction(a, b, map.boxes));
          if (g) blocked++;
        }
        // The segments exercise both answers.
        expect(blocked).toBeGreaterThan(1000);
        expect(blocked).toBeLessThan(10_000);
      });
    }
  }
});
