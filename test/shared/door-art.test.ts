// Doors as the art draws them (add-halt-art D4, review of PR #25): an open door folds flat against
// the wall on the side it opened to, and a prank swing turns it into that room, never through the
// wall; a closed door only rattles in its frame. Both wall axes, both maps (the dressed scene, the
// gray-box scene and the prank code all use doorArt and doorPrankYaw).
import { describe, expect, it } from "vitest";
import { doorArt, doorPrankYaw } from "../../src/shared/art/placement";
import { mapFor } from "../../src/shared/level/levels";
import { PRANK } from "../../src/shared/constants";

const dir = (yaw: number) => [Math.cos(yaw), -Math.sin(yaw)] as const; // panel +x in world (x, z)

describe("door art and prank swing (add-halt-art)", () => {
  const peak = (PRANK.doorSwingDeg * Math.PI) / 180;
  for (const level of ["halt", "grandma-house"]) {
    const doors = mapFor(level, "S").doors;
    it(`${level}: open doors stay on their room side through the whole swing, on both wall axes`, () => {
      const open = doors.filter((d) => !d.closed);
      expect(open.length).toBeGreaterThan(2);
      const axes = new Set<string>();
      for (const d of open) {
        // The room side: the direction the compiled open panel points into.
        const [sx, sz] = dir(d.openYaw);
        const [wx, wz] = dir(d.closedYaw ?? 0);
        axes.add(Math.abs(wx) > 0.5 ? "z-wall" : "x-wall");
        for (let k = 0; k <= 12; k++) {
          const swing = (peak * k) / 12;
          const yaw = doorPrankYaw(d, swing);
          const p = doorArt(d).pos;
          const [ex, ez] = dir(yaw);
          for (const t of [0, 0.5, 1]) {
            // Points along the panel, measured from the wall line through the hinge.
            const x = p[0] + ex * d.width * t - d.hinge[0];
            const z = p[2] + ez * d.width * t - d.hinge[2];
            expect(x * sx + z * sz, `${d.id} swing ${swing.toFixed(2)} t ${t}`).toBeGreaterThanOrEqual(0.1);
          }
          // At rest the panel lies along the wall (parallel to the closed panel).
          if (k === 0) expect(Math.abs(ex * wx + ez * wz)).toBeCloseTo(1, 6);
        }
        // The peak is a real swing, and it returns to the folded pose.
        expect(Math.abs(doorPrankYaw(d, peak) - doorArt(d).yaw)).toBeCloseTo(Math.min(peak, Math.PI / 2), 6);
        expect(doorPrankYaw(d, 0)).toBe(doorArt(d).yaw);
      }
      expect(axes).toEqual(new Set(["z-wall", "x-wall"]));
    });

    it(`${level}: closed doors only rattle in their frame`, () => {
      for (const d of doors.filter((x) => x.closed)) {
        expect(Math.abs(doorPrankYaw(d, peak) - (d.closedYaw ?? 0))).toBeLessThan(0.1);
        expect(doorArt(d).pos).toEqual(d.hinge);
      }
    });
  }
});
