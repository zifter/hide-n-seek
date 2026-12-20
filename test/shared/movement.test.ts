import { describe, expect, it } from "vitest";
import { MOVE } from "../../src/shared/constants";
import { HOUSE } from "../../src/shared/map";
import { checkMove, walkerMaxSpeed } from "../../src/shared/movement";

const walk = { maxSpeed: MOVE.walkSpeed };

describe("movement sanity check", () => {
  it("accepts a normal walk", () => {
    expect(checkMove(HOUSE, [0, 0, 0], 1000, [0.3, 0, 0], 1100, walk).ok).toBe(true);
  });

  it("rejects a teleport", () => {
    expect(checkMove(HOUSE, [-8, 0, 0], 1000, [12, 0, 0], 1100, walk)).toEqual({ ok: false, reason: "speed" });
  });

  it("rejects a teleport after 60 s idle (credit capped at 0.5 s)", () => {
    expect(checkMove(HOUSE, [-8, 0, 0], 0, [12, 0, 0], 60_000, walk).ok).toBe(false);
    expect(checkMove(HOUSE, [0, 0, 0], 0, [1.7, 0, 0], 60_000, walk).ok).toBe(true);
    expect(checkMove(HOUSE, [0, 0, 0], 0, [1.9, 0, 0], 60_000, walk).ok).toBe(false);
  });

  it("rejects out-of-bounds positions", () => {
    expect(checkMove(HOUSE, [13.5, 0, 0], 0, [14.2, 0, 0], 300, walk)).toEqual({ ok: false, reason: "bounds" });
  });

  it("uses the disguised, carrying and held speeds", () => {
    const base = { disguised: false, carrying: false, held: false } as const;
    expect(walkerMaxSpeed(base)).toBe(MOVE.walkSpeed); // one walking speed: there is no crouch speed
    expect("crouchSpeed" in MOVE).toBe(false);
    expect(walkerMaxSpeed({ ...base, disguised: true })).toBeCloseTo(MOVE.walkSpeed * 0.4);
    expect(walkerMaxSpeed({ ...base, carrying: true })).toBeCloseTo(MOVE.walkSpeed * 0.75);
    expect(walkerMaxSpeed({ ...base, held: true })).toBe(0);
    expect(checkMove(HOUSE, [0, 0, 0], 0, [0.2, 0, 0], 100, { maxSpeed: 0 }).ok).toBe(false);
  });

  it("checks ghost flight in 3D", () => {
    expect(checkMove(HOUSE, [0, 0, 0], 0, [0, 3, 0], 500, { maxSpeed: MOVE.ghostSpeed, flying: true }).ok).toBe(true);
    expect(checkMove(HOUSE, [0, 0, 0], 0, [0, 5, 0], 500, { maxSpeed: MOVE.ghostSpeed, flying: true }).ok).toBe(false);
  });
});
