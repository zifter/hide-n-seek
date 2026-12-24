import { describe, expect, it } from "vitest";
import { BODY, NET, seekingMsFor } from "../../src/shared/constants";
import { box, type Box, type Vec3 } from "../../src/shared/geom";
import { aimAt, swingCatches, survivalPoints, type Catchable } from "../../src/shared/net-check";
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
  const cat: Vec3 = [0, 0, 0];
  const deg = Math.PI / 180;
  /** A swing at `body`, that many degrees to the side of its middle and above it. */
  const swing = (body: Catchable, aside = 0, higher = 0, boxes: Box[] = []) => {
    const { yaw, pitch } = aimAt(cat, body);
    return swingCatches(cat, { yaw: yaw + aside * deg, pitch: pitch + higher * deg }, body, boxes);
  };
  const mouse = (d: number, y = 0): Vec3 => [0, y, d];

  it("catches what the hoop comes down on: to the side, higher and lower", () => {
    expect(swing(mouse(1.2))).toBe(true);
    for (const s of [-1, 1]) {
      expect([swing(mouse(1.2), s * 14), swing(mouse(1.2), s * 18)]).toEqual([true, false]);
      expect([swing(mouse(1.2), 0, s * 14), swing(mouse(1.2), 0, s * 20)]).toEqual([true, false]);
      expect([swing(mouse(0.8), s * 22), swing(mouse(0.8), s * 28)]).toEqual([true, false]);
    }
  });
  it("forgives as much as the hoop is wide, measured from the body", () => {
    // Level with the middle of a mouse on a shelf the way of the hoop is a straight line beside it.
    const level = (aside: number) => swingCatches([aside, -NET.eye + 0.18, 0], { yaw: 0, pitch: 0 }, mouse(1.2), []);
    expect(level(BODY.mouse.radius + NET.hoop - 0.01)).toBe(true);
    expect(level(BODY.mouse.radius + NET.hoop + 0.01)).toBe(false);
  });
  it("misses a mouse beside or behind the cat, and one at its feet that it does not look at", () => {
    for (const m of [[0.5, 0, 0], [0, 0, -1], [0, 0, 0.4], [0, 0, 1.2]] as Vec3[]) expect(swingCatches(cat, { yaw: 0, pitch: 0 }, m, [])).toBe(false);
    expect(swing(mouse(0.4))).toBe(true);
  });
  it("reaches as far as the hoop is drawn", () => {
    expect([swing(mouse(1.6)), swing(mouse(1.72)), swing(mouse(3))]).toEqual([true, false, false]);
  });
  it("catches a mouse on furniture when it looks up there, not when it looks at the floor below", () => {
    for (const y of [0.45, 0.8, 1.2]) expect(swing(mouse(1.2, y)), `${y}`).toBe(true);
    for (const y of [0.8, 1.2]) expect(swingCatches(cat, aimAt(cat, mouse(1.2)), mouse(1.2, y), []), `${y}`).toBe(false);
    expect(swing(mouse(1, 2.4))).toBe(false);
  });
  it("misses a mouse behind a thin wall, also when the cat touches the wall", () => {
    expect(swing(mouse(1), 0, 0, [box(-2, 0, 0.5, 2, 2.5, 0.55)])).toBe(false);
    expect(swing(mouse(0.6), 0, 0, [box(-2, 0, 0.25, 2, 2.5, 0.3)])).toBe(false);
  });
  it("catches a mouse under a table where the cat sees it, not through the table top", () => {
    const high = [box(-0.5, 0.72, 0.9, 0.5, 0.77, 1.9)];
    expect(swing(mouse(1.1), 0, 0, high)).toBe(true);
    const low = [box(-0.5, 0.4, 0.5, 0.5, 0.45, 1.9)];
    expect(swing(mouse(1.2), 0, 0, low)).toBe(false);
  });
  it("catches a mouse behind a chair leg by the sides that show, and one half behind a wall by the half that does", () => {
    expect(swing(mouse(1.2), 0, 0, [box(-0.03, 0, 0.95, 0.03, 1, 1.0)])).toBe(true);
    const wall = [box(-0.6, 0, 0.95, -0.02, 1, 1.0)];
    expect([swing(mouse(1.2), 3, 0, wall), swing(mouse(1.2), -14, 0, wall)]).toEqual([true, false]);
  });
  it("catches a mouse, or an object, by any part that shows under the hoop, be it narrow", () => {
    // How far aside they reach in the view of the cat, per metre away.
    for (const [body, aside] of [[mouse(1.2), 0.16 / 1.2], [box(-0.2, 0, 1, 0.2, 0.36, 1.4), 0.2]] as const) {
      // 1 cm shows beside a wall right before it, or nothing.
      for (const [more, hit] of [[-0.01, true], [0.01, false]] as const) {
        const wall = [box(-1, 0, 0.9, aside * 0.9 + more, 2, 0.95)];
        expect(swingCatches(cat, { yaw: Math.atan(aside), pitch: aimAt(cat, body).pitch }, body, wall), `${aside} ${more}`).toBe(hit);
      }
      // 3 cm show through a slit beside the middle; not when the hoop goes past it.
      const slit = [box(-1, 0, 0.9, 0.06, 2, 0.95), box(0.09, 0, 0.9, 1, 2, 0.95)];
      expect(swingCatches(cat, aimAt(cat, body), body, slit), `slit ${aside}`).toBe(true);
      expect(swingCatches(cat, { yaw: -0.1, pitch: aimAt(cat, body).pitch }, body, slit), `past it ${aside}`).toBe(false);
      // Only the ears, or the top, over a low wall.
      const low = [box(-1, 0, 0.9, 1, 0.4, 0.95)];
      expect(swingCatches(cat, { yaw: 0, pitch: Math.atan2(0.36 - NET.eye, 1.3) }, body, low)).toBe(true);
    }
  });
  it("tests the object a mouse looks like, not the mouse inside", () => {
    const mug: Box = box(-0.05, 0, 1.15, 0.05, 0.1, 1.25);
    expect([swing(mug), swing(mug, 10), swing(mug, 14)]).toEqual([true, true, false]);
    // Over the ears of a mouse that stands there: too high for a mug.
    const over = { yaw: 0, pitch: aimAt(cat, [0, 0.27, 1.2]).pitch };
    expect([swingCatches(cat, over, mouse(1.2), []), swingCatches(cat, over, mug, [])]).toEqual([true, false]);
  });
  it("without a word about up and down only the side counts", () => {
    expect([swingCatches(cat, { yaw: 0 }, mouse(1.2), []), swingCatches(cat, { yaw: 18 * deg }, mouse(1.2), [])]).toEqual([true, false]);
  });
});

describe("names", () => {
  it("sanitizes and dedupes", () => {
    expect(sanitizeName("  Ma​sha   K  ")).toBe("Masha K");
    expect(dedupeName("masha", ["Masha"])).toBe("masha 2");
  });
});
