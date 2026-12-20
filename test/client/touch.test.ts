import { describe, expect, it } from "vitest";
import { JOY_RADIUS, joyVector } from "../../src/client/input/touch";

describe("touch joystick", () => {
  it("pushing up walks forward, right strafes right", () => {
    expect(joyVector(0, -JOY_RADIUS)).toEqual({ x: 0, z: 1 });
    expect(joyVector(JOY_RADIUS, 0)).toEqual({ x: 1, z: -0 });
  });
  it("clamps to full speed beyond the radius and ignores a resting thumb", () => {
    const v = joyVector(0, -JOY_RADIUS * 3);
    expect(v.z).toBeCloseTo(1, 6);
    expect(joyVector(2, 2)).toEqual({ x: 0, z: 0 });
  });
});
