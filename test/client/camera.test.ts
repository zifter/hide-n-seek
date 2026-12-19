import { describe, expect, it } from "vitest";
import { thirdPersonPosition, THIRD_PERSON } from "../../src/client/game/camera";
import type { Box, Vec3 } from "../../src/shared/map";
import { segmentBlocked } from "../../src/shared/los";

describe("hider third-person camera", () => {
  it("stays at full distance in the open", () => {
    const p = thirdPersonPosition([0, 0.5, 0], 0, 0, []);
    expect(Math.hypot(p[0], p[2])).toBeCloseTo(THIRD_PERSON.distance, 1);
  });

  it("pulls in front of a wall behind the hider so the view is never blocked", () => {
    const wall: Box = { tag: "wall", min: [-2, 0, 0.6], max: [2, 3, 0.7] };
    const target: Vec3 = [0, 0.5, 0];
    for (const yaw of [0, 0.3, -0.4]) {
      const p = thirdPersonPosition(target, yaw, 0.2, [wall]);
      expect(p[2]).toBeLessThan(0.6);
      expect(segmentBlocked(target, p, [wall])).toBe(false);
    }
  });
});
