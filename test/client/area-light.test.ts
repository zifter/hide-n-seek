import { describe, expect, it } from "vitest";
import { lightGrid, lightGridSlowly, PLAIN_LIGHT, ROOM_LIGHT, type LightGrid } from "../../src/client/scene/area-light";
import { sunBlockers } from "../../src/client/scene/lights";
import { openings, storeys } from "../../src/client/scene/rooms";
import { FLAT } from "../../src/shared/maps/flat";
import { houseById } from "../../src/shared/maps/house";

const map = houseById("house-big-cellar")!;
const grid = lightGrid(map);
const at = (g: LightGrid, values: Uint8Array, p: number[]) => {
  const [x, y, z] = p.map((v, i) => Math.floor((v - g.min[i]!) / g.cell)) as [number, number, number];
  const i = 4 * (x + g.size[0] * (y + g.size[1] * z));
  return [...values.slice(i, i + 3)].map((v) => v / 127);
};
const soft = (...p: number[]) => at(grid, grid.soft, p);
const direct = (...p: number[]) => at(grid, grid.direct, p);
const bright = ([r, g, b]: number[]) => 0.21 * r! + 0.72 * g! + 0.07 * b!;

describe("light of each area", () => {
  it("leaves the flat as it is", () => {
    expect(lightGrid(FLAT)).toBe(PLAIN_LIGHT);
  });

  it("is cold and blue in the cellar, with hardly any daylight", () => {
    const [r, , b] = soft(8, -1.5, 12);
    expect(b! / r!).toBeGreaterThan(1.6);
    expect(Math.max(...direct(8, -1.5, 12))).toBeLessThan(0.3);
  });

  it("is a fire in the boiler room that lights what it can see", () => {
    const [r, , b] = soft(12.7, -2.2, 1.8);
    expect(r! / b!).toBeGreaterThan(2);
    expect(bright(soft(12.7, -2.2, 1.8))).toBeGreaterThan(1.3 * bright(soft(12.7, -2.2, 5.6)));
  });

  it("does not come through walls and floors, and runs together in a doorway", () => {
    // Either side of the floor between the pantry and the boiler room, away from the stairs.
    expect(soft(15, 0.15, 1)[2]).toBeCloseTo(ROOM_LIGHT.pantry.soft[2], 1);
    expect(direct(15, 0.15, 1)[0]! - direct(15, -0.45, 1)[0]!).toBeGreaterThan(0.3);
    const door = openings(map).find((o) => o.rooms.includes("boiler") && o.rooms.includes("vault") && o.max[1] > -1)!;
    const x = (door.min[0] + door.max[0]) / 2;
    const [a, b] = [direct(x, -2, 6.88), direct(x, -2, 7.12)];
    a.forEach((v, i) => expect(Math.abs(v - b[i]!)).toBeLessThan(0.05));
  });

  it("keeps the fire's glow out of the kitchen above it", () => {
    ROOM_LIGHT.kitchen.soft.forEach((v, i) => expect(soft(12.7, 0.12, 2.5)[i]).toBeCloseTo(v, 1));
    expect(soft(12.7, 0.12, 2.5)[0]! / soft(12.7, 0.12, 2.5)[2]!).toBeLessThan(1);
  });

  it("is the same when it is worked out between frames", async () => {
    expect(await lightGridSlowly(map)).toEqual(grid);
    expect(await lightGridSlowly(map, () => true)).toBeNull();
  });

  it("keeps every room bright enough to see a player", () => {
    for (const [id, { soft }] of Object.entries(ROOM_LIGHT)) expect(bright([...soft]), id).toBeGreaterThan(0.6);
  });
});

it("counts the gallery of the stair hall as a storey, also when no room upstairs is open", () => {
  expect(storeys(houseById("house-ground")!)).toEqual([0, 2.88]);
});

describe("the sun in the house", () => {
  it("is stopped by the floor over the boiler room", () => {
    const blockers = sunBlockers(map);
    const above = blockers.some((b) => b.min[1] < -0.05 && b.max[1] > -0.2 && b.min[0] < 12 && b.max[0] > 13 && b.min[2] < 2 && b.max[2] > 3);
    expect(above).toBe(true);
  });
});
