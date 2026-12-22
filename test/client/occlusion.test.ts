import { describe, expect, it } from "vitest";
import { FLAT } from "../../src/shared/maps/flat";
import { occlusionGrid, occlusionGridSlowly } from "../../src/client/scene/occlusion";

describe("ambient shade grid of the flat", () => {
  const g = occlusionGrid(FLAT.boxes, FLAT.bounds);
  const at = (x: number, y: number, z: number) => g.values[Math.floor(x / g.cell) + g.size[0] * (Math.floor(y / g.cell) + g.size[1] * Math.floor(z / g.cell))]! / 255;

  it("covers the flat in cells the GPU can take", () => {
    expect(g.size[0] % 4).toBe(0);
    expect(g.size[0] * g.cell).toBeGreaterThanOrEqual(14);
    expect(g.size[1] * g.cell).toBeGreaterThanOrEqual(2.6 - 1e-9);
    expect(g.values).toHaveLength(g.size[0] * g.size[1] * g.size[2]);
  });

  it("is open in the middle of a room and closed in corners and under low furniture", () => {
    expect(at(5.3, 0.1, 4.7)).toBeGreaterThan(0.9);
    expect(at(4, 1.3, 4)).toBeGreaterThan(0.95);
    expect(at(0.1, 0.1, 0.1)).toBeLessThan(0.7);
    for (const id of ["under-coffee-table", "under-bench"]) {
      const s = FLAT.hidingSpots.find((h) => h.id === id)!;
      expect(at(s.pos[0], 0.1, s.pos[2]), id).toBeLessThan(0.85);
    }
  });
});

it("gives the same grid when it is worked out between frames", async () => {
  const box = { min: [1, 0, 1] as [number, number, number], max: [2, 1, 2] as [number, number, number] };
  const bounds = { min: [0, 0, 0] as [number, number, number], max: [3, 2, 3] as [number, number, number] };
  expect(await occlusionGridSlowly([box], bounds)).toEqual(occlusionGrid([box], bounds));
  expect(await occlusionGridSlowly([box], bounds, () => true)).toBeNull();
});
