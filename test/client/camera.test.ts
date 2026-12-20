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

import { LocalPlayer } from "../../src/client/game/controller";
import { parseClientMsg } from "../../src/shared/protocol";

describe("client yaw stays wrapped (re-review)", () => {
  it("many repeated turns keep yaw in [-PI, PI) and moves stay valid for the server", () => {
    const me = new LocalPlayer();
    for (let i = 0; i < 100_000; i++) me.look(0.37, 0);
    expect(Math.abs(me.yaw)).toBeLessThanOrEqual(Math.PI);
    const raw = JSON.stringify({ v: 2, t: "move", p: [0, 0, 0], yaw: me.yaw, pitch: me.pitch, posture: 0 });
    expect(parseClientMsg(raw).ok).toBe(true);
    for (let i = 0; i < 100_000; i++) me.look(-0.91, 0);
    expect(Math.abs(me.yaw)).toBeLessThanOrEqual(Math.PI);
  });
});
