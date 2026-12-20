import { describe, expect, it } from "vitest";
import { beltOffset, lampFor, lightingFor, nearestLights, pointLightCandidates, surfacesFor } from "../../src/client/art/moods";
import { QUALITY } from "../../src/client/art/quality";
import { HALT } from "../../src/shared/level/halt";
import { GRANDMA_HOUSE } from "../../src/shared/level/house";

describe("lighting moods and zone surfaces (add-halt-art)", () => {
  it("the halt is lit as night, the house as its afternoon", () => {
    const halt = lightingFor(HALT.zones.map((z) => z.mood));
    const house = lightingFor(GRANDMA_HOUSE.zones.map((z) => z.mood));
    expect(halt.night).toBe(true);
    expect(house.night).toBe(false);
    // Night: a dark sky and a dimmer, cooler key light than the house's sun.
    expect(halt.background).toBeLessThan(0x202020);
    expect(halt.key.intensity).toBeLessThan(house.key.intensity);
  });

  it("every halt zone gets its own surfaces; house zones keep the house look", () => {
    const kinds = new Set(HALT.zones.map((z) => surfacesFor(z.mood, `${z.id}:wall-s`).wall));
    expect(kinds).toEqual(new Set(["brick", "plaster", "painted-brick", "tiles"]));
    expect(surfacesFor("moonlight", "platform:wall-n").wall).toBe("night-backdrop");
    expect(surfacesFor("moonlight", "platform:ceiling").ceiling).toBe("canopy");
    for (const z of GRANDMA_HOUSE.zones) expect(surfacesFor(z.mood, `${z.id}:wall-n`)).toEqual({ wall: "house", floor: "wood", ceiling: "plaster" });
  });

  it("lamp pools are tinted by mood (warm indoors, cool in the work-lit corridor)", () => {
    const warm = lampFor("stove-glow").rgb;
    const cool = lampFor("work-light").rgb;
    expect(warm[0]).toBeGreaterThan(warm[2]);
    expect(cool[2]).toBeGreaterThan(cool[0]);
  });

  it("the belt texture moves at the surface velocity, westward for a west-moving belt", () => {
    const tile = 0.5;
    // A texture feature sits at x = (u0 - offset) * tile: after 0.25 s at -0.8 m/s it is 0.2 m west.
    const shift = (t: number) => -((beltOffset(-0.8, t, tile) - beltOffset(-0.8, 0, tile)) * tile);
    expect(shift(0.25)).toBeCloseTo(-0.2, 6);
    expect(beltOffset(-0.8, 10, tile)).toBeGreaterThanOrEqual(0);
    expect(beltOffset(-0.8, 10, tile)).toBeLessThan(1);
    expect(beltOffset(0.8, 0.25, tile)).toBeCloseTo(1 - 0.4, 6);
  });
});

describe("point-light budget on High (review of PR #25)", () => {
  const lamps = HALT.lamps.map((l) => ({ id: l.id, zone: l.zone, pos: l.pos as [number, number, number] }));
  it("one candidate per zone: the halt's two platform lanterns give one", () => {
    const c = pointLightCandidates(lamps);
    expect(HALT.lamps.length).toBe(7);
    expect(c.length).toBe(new Set(HALT.zones.map((z) => z.id)).size);
    expect(c.filter((x) => x.zone === "platform").length).toBe(1);
  });
  it("at most QUALITY.high.pointLights (4) active, the nearest to the camera", () => {
    const c = pointLightCandidates(lamps);
    const corridor: [number, number, number] = [13, 0.9, 13.2];
    const picked = nearestLights(c, corridor, QUALITY.high.pointLights);
    expect(QUALITY.high.pointLights).toBe(4);
    expect(picked.length).toBe(4);
    expect(picked[0]!.zone).toBe("corridor");
    expect(nearestLights(c, corridor, QUALITY.medium.pointLights)).toEqual([]);
  });
});
