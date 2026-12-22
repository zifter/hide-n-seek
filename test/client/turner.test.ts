import { describe, expect, it } from "vitest";
import { Turner } from "../../src/client/game/turner";
import { DISGUISE } from "../../src/shared/constants";
import { turnToward } from "../../src/shared/disguise";
import type { Vec3 } from "../../src/shared/geom";
import { FLAT } from "../../src/shared/maps/flat";

const free = (to: number) => to;

describe("turning the object (spec hider-disguise)", () => {
  it("held, it turns at one speed at any frame rate and stops when let go", () => {
    for (const fps of [30, 60, 144]) {
      const t = new Turner();
      for (let i = 0; i < fps; i++) t.update(1 / fps, 1, 0, free);
      expect(t.turn, `${fps} fps`).toBeCloseTo(DISGUISE.turnSpeed, 5);
      t.update(1 / fps, 0, 0, free);
      expect(t.turn).toBeCloseTo(DISGUISE.turnSpeed, 5);
    }
  });

  it("a notch of the wheel turns it by exactly that much, smoothly", () => {
    const t = new Turner();
    t.update(1 / 60, 0, DISGUISE.turnNotch, free);
    expect(t.turn).toBeLessThan(DISGUISE.turnNotch / 2);
    for (let i = 0; i < 60; i++) t.update(1 / 60, 0, 0, free);
    expect(t.turn).toBeCloseTo(DISGUISE.turnNotch, 5);
  });

  it("a fast spin on a slow frame stops at what is in the way instead of jumping past it", () => {
    const pos: Vec3 = [2.38, 0, 1.62];
    const t = new Turner();
    for (let i = 0; i < 40; i++) t.update(0.05, 0, i ? 0 : 11 * DISGUISE.turnNotch, (to) => turnToward(FLAT, { slot: "novel", pos, turn: t.turn }, to, []));
    expect(t.turn).toBeLessThan(0.8);
  });
});
