import { describe, expect, it } from "vitest";
import { seekingMsFor } from "../../src/shared/constants";
import { box } from "../../src/shared/geom";
import { swingCatches, survivalPoints } from "../../src/shared/net-check";
import { dedupeName, sanitizeName } from "../../src/shared/identity";

describe("round timing", () => {
  it("seeks 100 s for 2-3 players, 110 s for 4, up to 210 s for 10", () => {
    expect(seekingMsFor(2)).toBe(100_000);
    expect(seekingMsFor(3)).toBe(100_000);
    expect(seekingMsFor(4)).toBe(110_000);
    expect(seekingMsFor(10)).toBe(210_000);
    expect(seekingMsFor(7)).toBe(160_000);
  });
});

describe("scoring (spec round-lifecycle)", () => {
  it("caught after 95 s of 210 s earns 2, of 110 s earns 5", () => {
    expect(survivalPoints(95_000, 210_000, false)).toBe(2);
    expect(survivalPoints(95_000, 110_000, false)).toBe(5);
  });
  it("full survival earns 6 + 2 at any length", () => {
    expect(survivalPoints(110_000, 110_000, true)).toBe(8);
    expect(survivalPoints(210_000, 210_000, true)).toBe(8);
  });
});

describe("net (spec seeker-tagging)", () => {
  const cat: [number, number, number] = [0, 0, 0];
  it("catches a mouse 1.2 m in front", () => expect(swingCatches(cat, 0, [0, 0, 1.2], [])).toBe(true));
  it("misses a mouse 1 m behind", () => expect(swingCatches(cat, 0, [0, 0, -1], [])).toBe(false));
  it("misses a mouse 3 m in front", () => expect(swingCatches(cat, 0, [0, 0, 3], [])).toBe(false));
  it("catches a mouse 0.2 m past the reach (latency tolerance)", () => expect(swingCatches(cat, 0, [0, 0, 1.8 + 0.2], [])).toBe(true));
  it("misses a mouse behind a thin wall", () => expect(swingCatches(cat, 0, [0, 0, 1], [box(-2, 0, 0.5, 2, 2.5, 0.55)])).toBe(false));
  it("misses a mouse right behind a wall the cat touches", () => expect(swingCatches(cat, 0, [0, 0, 0.6], [box(-2, 0, 0.25, 2, 2.5, 0.3)])).toBe(false));
  it("catches a mouse under a table in front", () => {
    const table = [box(-0.5, 0.72, 0.6, 0.5, 0.77, 1.6)];
    expect(swingCatches(cat, 0, [0, 0, 1.0], table)).toBe(true);
  });
  it("catches through the uncovered side of a mouse half behind a leg", () => {
    const leg = [box(-0.3, 0, 0.95, -0.02, 1, 1.0)];
    expect(swingCatches(cat, 0, [0, 0, 1.2], leg)).toBe(true);
  });
  it("misses a mouse on top of a tall wardrobe", () => expect(swingCatches(cat, 0, [0, 2.2, 1], [])).toBe(false));
});

describe("names", () => {
  it("sanitizes and dedupes", () => {
    expect(sanitizeName("  Ma​sha   K  ")).toBe("Masha K");
    expect(dedupeName("masha", ["Masha"])).toBe("masha 2");
  });
});
