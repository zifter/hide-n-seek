import { describe, expect, it } from "vitest";
import { PRANK } from "../../src/shared/constants";
import { prankPose } from "../../src/client/game/features";

describe("prank animation poses", () => {
  it("a wobble returns to rest", () => {
    expect(prankPose("wobble", 100).tilt).not.toBe(0);
    expect(prankPose("wobble", PRANK.propWobbleMs + 1).tilt).toBe(0);
  });

  it("a fallen prop lies on its side for 20 s, then stands up", () => {
    expect(prankPose("fall", PRANK.propFallMs + 5000)).toMatchObject({ fallen: true, tilt: Math.PI / 2 });
    expect(prankPose("fall", PRANK.propFallMs + PRANK.fallenResetMs + 1)).toMatchObject({ fallen: false, tilt: 0 });
  });

  it("a door swings open and back; a lamp flickers and comes back on", () => {
    expect(prankPose("swing", PRANK.doorSwingMs / 2).swing).toBeCloseTo((PRANK.doorSwingDeg * Math.PI) / 180);
    expect(prankPose("swing", PRANK.doorSwingMs + 1).swing).toBe(0);
    const lights = Array.from({ length: 20 }, (_, i) => prankPose("flicker", (i * PRANK.lampFlickerMs) / 20).light);
    expect(lights).toContain(0);
    expect(prankPose("flicker", PRANK.lampFlickerMs + 1).light).toBe(1);
  });

  it("two clients with the same server start time see the same pose", () => {
    const startAt = 1_000_000;
    const clientA = prankPose("fall", 1_000_250 - startAt);
    const clientB = prankPose("fall", 1_000_250 - startAt);
    expect(clientA).toEqual(clientB);
  });
});
